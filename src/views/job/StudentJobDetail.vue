<template>
  <el-dialog v-model="visible" :title="job ? displayJobTitle(job.jobTitle) : ''" width="min(660px, 94vw)" class="job-detail-dialog">
    <template v-if="job">
      <div class="detail-summary">
        <p v-if="job.minSalary != null && job.maxSalary != null" class="detail-pay">
          {{ job.minSalary }}–{{ job.maxSalary }} <small>元/月</small>
        </p>
        <div class="detail-tags">
          <el-tag v-if="company?.companyName" type="primary">{{ company.companyName }}</el-tag>
          <el-tag type="info">{{ job.city || '地点待补充' }}</el-tag>
          <el-tag type="info">{{ job.industryType || '行业待补充' }}</el-tag>
        </div>
        <p v-if="company?.companyName" class="company-credit">
          企业统一社会信用代码 <span>{{ company.creditCode || '待补充' }}</span>
        </p>
      </div>
      <section class="detail-description">
        <h3>岗位要求</h3>
        <p class="requirements">{{ job.requirements || '暂无岗位要求' }}</p>
      </section>
      <section v-if="isStudent" class="job-match" aria-live="polite">
        <h3>岗位匹配</h3>
        <p v-if="matchLoading">正在计算岗位匹配…</p>
        <p v-else-if="matchError">{{ matchError }}
          <el-button link type="primary" @click="loadMatch">重试</el-button>
        </p>
        <template v-else-if="match">
          <template v-if="match.status === 'DONE'">
            <strong class="match-score">{{ match.score }}<small> / 100</small></strong>
            <p>基于 {{ match.evaluableCount }} 项可评估条件计算</p>
            <div v-for="part in match.breakdown" :key="part.label" class="match-part">
              <span>{{ part.label }}</span>
              <progress :value="part.score" :max="part.max"></progress>
              <span>{{ Number(part.score.toFixed(1)) }} / {{ part.max }}</span>
            </div>
            <p>{{ matchOverview }}</p>
          </template>
          <template v-else>
            <p><strong>暂无法评估</strong> · {{ match.summary }}</p>
            <el-button v-if="match.needsResume && canAccessPath('/resume')" link type="primary" @click="openResume">
              去完善简历
            </el-button>
          </template>
          <div v-for="group in matchGroups" :key="group.title" class="match-group">
            <h4>{{ group.title }}</h4>
            <ul>
              <li v-for="(item, index) in group.items" :key="index">{{ describeMatchFact(item) }}</li>
            </ul>
          </div>
        </template>
      </section>
    </template>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="workspaceRole === 'student' && hasPermission('job:apply:submit')" type="primary" :loading="applying"
                 @click="apply">{{ processing ? '投递处理中' : applying ? '提交中' : '投递简历' }}</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { canAccessPath, hasPermission } from '@/utils/permission'
import {
  pendingApplication, recordJobView, submitJobApplication, waitForJobApplication, type StudentJob
} from '@/api/jobRecommendations'
import { userSession } from '@/store/user'
import { displayJobTitle, workspaceRole } from '@/utils/workspacePresentation'

import { listApplications, openChat } from '@/api/chat'
import request from '@/utils/request'

const router = useRouter()
const emit = defineEmits<{ applied: [] }>()
const job = ref<StudentJob>()
const visible = ref(false)
type JobCompany = { companyName: string | null; creditCode: string | null }
const company = ref<JobCompany>()
const applying = ref(false)
const processing = ref(false)
let disposed = false
let statusRequest: AbortController | undefined
type MatchFact = { condition: string; evidence: string; bonus: boolean }
type JobMatch = {
  status: 'DONE' | 'UNASSESSABLE'
  score: number | null
  evaluableCount: number
  matched: MatchFact[]
  gaps: MatchFact[]
  pending: MatchFact[]
  breakdown: { label: string; score: number; max: number }[]
  summary: string
  needsResume: boolean
}
type MatchResponse = JobMatch | { status: 'COMPUTING'; version: string }
const isStudent = computed(() => workspaceRole.value === 'student')
const match = ref<JobMatch>()
const matchLoading = ref(false)
const matchError = ref('')
const matchDetails = computed(() => {
  const result = match.value
  const major = result?.breakdown.find(part => part.label === '专业')
  const partialMajor = result?.matched.find(item => item.evidence.startsWith('档案专业：'))
  const partial = major && partialMajor && major.score > 0 && major.score < major.max
    ? [{ ...partialMajor, evidence: `${partialMajor.evidence}，专业得 ${major.score} / ${major.max} 分` }]
    : []
  const requiredSkillsWithoutEvidence = (result?.pending ?? []).filter(item =>
    !item.bonus && item.evidence === `简历暂未体现 ${item.condition} 经验`
  )
  return {
    matched: (result?.matched ?? []).filter(item => !partial.length || item !== partialMajor),
    partial,
    gaps: result?.gaps ?? [],
    unscoredSkills: requiredSkillsWithoutEvidence.map(item => result?.status === 'DONE'
      ? { ...item, evidence: `${item.evidence}，该技能本次未得分` }
      : item),
    pending: (result?.pending ?? []).filter(item => !requiredSkillsWithoutEvidence.includes(item))
  }
})
const matchGroups = computed(() => {
  const { matched, partial, gaps, unscoredSkills, pending } = matchDetails.value
  return [
    { title: '符合条件', items: matched },
    { title: '部分匹配', items: partial },
    { title: '明确差距', items: gaps },
    { title: match.value?.status === 'DONE' ? '技能未得分（缺少简历证据）' : '技能待核实（缺少简历证据）', items: unscoredSkills },
    { title: '其他待核实条件', items: pending }
  ].filter(group => group.items.length > 0)
})
const matchOverview = computed(() => {
  const { matched, partial, gaps, unscoredSkills, pending } = matchDetails.value
  return [
    matched.length && `符合 ${matched.length} 项`,
    partial.length && `部分匹配 ${partial.length} 项`,
    gaps.length && `明确差距 ${gaps.length} 项`,
    unscoredSkills.length && `${unscoredSkills.length} 项必需技能缺少简历证据，本次未得分`,
    pending.length && `其他待核实 ${pending.length} 项`
  ].filter(Boolean).join('，') + '。'
})
function describeMatchFact(item: MatchFact) {
  const evidence = item.evidence.startsWith('档案') || item.evidence.includes('暂未体现')
    ? item.evidence
    : `简历证据：${item.evidence}`
  return `岗位要求 ${item.condition}${item.bonus ? '（加分项）' : ''}，${evidence}`
}
let matchRequest: AbortController | undefined
let matchTimer: ReturnType<typeof setTimeout> | undefined
function stopMatch() {
  matchRequest?.abort()
  clearTimeout(matchTimer)
}
function loadMatch() {
  stopMatch()
  match.value = undefined
  matchError.value = ''
  if (!visible.value || !job.value || !isStudent.value) return
  const controller = new AbortController()
  matchRequest = controller
  const jobId = job.value.id
  const deadline = Date.now() + 15000
  const finish = (error = '') => {
    if (controller.signal.aborted) return
    matchError.value = error
    matchLoading.value = false
    clearTimeout(matchTimer)
  }
  const poll = async (version?: string) => {
    try {
      const result = await request.get<unknown, MatchResponse>('/job/' + jobId + '/match', {
        params: { version }, signal: controller.signal, timeout: Math.max(1, deadline - Date.now())
      })
      if (controller.signal.aborted) return
      if (result.status !== 'COMPUTING') {
        match.value = result
        finish()
      } else if (Date.now() + 1500 >= deadline) finish('计算超时，请刷新')
      else matchTimer = setTimeout(() => void poll(result.version), 1500)
    } catch {
      finish(Date.now() >= deadline ? '计算超时，请刷新' : '岗位匹配暂时无法加载')
    }
  }
  matchLoading.value = true
  void poll()
}
function openResume() {
  visible.value = false
  void router.push('/resume')
}
watch(visible, value => { if (!value) stopMatch() })
watch([visible, () => job.value?.id], async ([open, jobId], _, onCleanup) => {
  company.value = undefined
  if (!open || jobId == null) return
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  try {
    const data = await request.get<unknown, JobCompany>(`/job/${jobId}/company`, {
      signal: controller.signal, silentBusinessError: true
    })
    if (!controller.signal.aborted) company.value = data
  } catch {
    // The job details remain available while company information is unavailable.
  }
})

onUnmounted(() => {
  stopMatch()
  disposed = true
  statusRequest?.abort()
})

function open(selected: StudentJob) {
  if (applying.value) return
  job.value = selected
  visible.value = true
  loadMatch()
  void recordJobView(selected.id).catch(() => {
    // The request interceptor reports the failure. The job details remain usable.
  })
  if (pendingApplication(String(userSession.userInfo.id ?? ''), selected.id)) void apply()
}

async function apply() {
  if (!job.value || applying.value) return
  applying.value = true
  try {
    const jobId = job.value.id
    const studentId = String(userSession.userInfo.id ?? '')
    const canOpenChat = canAccessPath('/chat') && hasPermission('chat:view')
    const pendingId = pendingApplication(studentId, jobId)
    let application = canOpenChat && !pendingId
      ? (await listApplications()).find(item => item.jobId === jobId)
      : undefined
    if (disposed) return
    if (!application) {
      const requestId = pendingId ?? await submitJobApplication(studentId, jobId)
      if (disposed) return
      if (requestId) {
        processing.value = true
        statusRequest = new AbortController()
        const result = await waitForJobApplication(studentId, jobId, requestId, statusRequest.signal)
        if (!result || disposed) return
        if (result.status === 'FAILED') {
          ElMessage.error(result.failureMessage || '投递失败')
          return
        }
      }
      ElMessage.success('简历已投递')
      emit('applied')
      if (canOpenChat) {
        application = (await listApplications()).find(item => item.jobId === jobId)
      }
    }
    const openConversation = visible.value && !disposed
    visible.value = false
    if (openConversation && application?.publisherRole === 'HR') {
      const conversation = await openChat(application.applicationId)
      await router.push({ path: '/chat', query: { conversation: conversation.id } })
    }
  } catch {
    // The request interceptor reports business errors.
  } finally {
    applying.value = false
    processing.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.job-match { margin-top: 20px; border-top: 1px solid #e8f0f0; padding-top: 16px; overflow-wrap: anywhere; }
.match-score { font-size: 36px; color: #087e82; }
.match-score small { font-size: 14px; color: #5b6b82; }
.match-part { display: grid; grid-template-columns: 42px minmax(0, 1fr) 75px; align-items: center; gap: 12px; margin-block: 8px; }
.match-part progress { width: 100%; accent-color: #0fa3a3; }
.match-group h4 { margin-bottom: 6px; }
.match-group ul { margin-block: 6px; padding-inline-start: 20px; }
.match-group li { margin-block: 4px; }
.detail-summary { padding: 18px; border-radius: 12px; background: var(--el-color-primary-light-9); }
.detail-pay { margin: 0 0 10px; font-size: 24px; font-weight: 700; color: var(--el-color-primary); }
.detail-pay small { font-size: 14px; font-weight: 500; }
.detail-tags { display: flex; flex-wrap: wrap; gap: 8px; }
.company-credit { margin: 10px 0 0; color: var(--el-text-color-secondary); }
.company-credit span { margin-inline-start: 6px; overflow-wrap: anywhere; }
.detail-description { margin-top: 24px; }
.detail-description h3 { margin: 0 0 10px; font-size: 17px; color: var(--el-text-color-primary); }
.requirements { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.8; }
</style>
