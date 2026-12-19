<template>
  <el-dialog v-model="visible" :title="job ? displayJobTitle(job.jobTitle) : ''" width="min(660px, 94vw)" class="job-detail-dialog">
    <template v-if="job">
      <div class="detail-summary">
        <p v-if="job.minSalary != null && job.maxSalary != null" class="detail-pay">
          {{ job.minSalary }}–{{ job.maxSalary }} <small>元/月</small>
        </p>
        <div class="detail-tags">
          <el-tag type="info">{{ job.city || '地点待补充' }}</el-tag>
          <el-tag type="info">{{ job.industryType || '行业待补充' }}</el-tag>
        </div>
      </div>
      <section class="detail-description">
        <h3>岗位要求</h3>
        <p class="requirements">{{ job.requirements || '暂无岗位要求' }}</p>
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
import { onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { canAccessPath, hasPermission } from '@/utils/permission'
import {
  pendingApplication, recordJobView, submitJobApplication, waitForJobApplication, type StudentJob
} from '@/api/jobRecommendations'
import { userSession } from '@/store/user'
import { displayJobTitle, workspaceRole } from '@/utils/workspacePresentation'

import { listApplications, openChat } from '@/api/chat'

const router = useRouter()
const emit = defineEmits<{ applied: [] }>()
const job = ref<StudentJob>()
const visible = ref(false)
const applying = ref(false)
const processing = ref(false)
let disposed = false
let statusRequest: AbortController | undefined

onUnmounted(() => {
  disposed = true
  statusRequest?.abort()
})

function open(selected: StudentJob) {
  if (applying.value) return
  job.value = selected
  visible.value = true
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
.detail-summary { padding: 18px; border-radius: 12px; background: var(--el-color-primary-light-9); }
.detail-pay { margin: 0 0 10px; font-size: 24px; font-weight: 700; color: var(--el-color-primary); }
.detail-pay small { font-size: 14px; font-weight: 500; }
.detail-tags { display: flex; flex-wrap: wrap; gap: 8px; }
.detail-description { margin-top: 24px; }
.detail-description h3 { margin: 0 0 10px; font-size: 17px; color: var(--el-text-color-primary); }
.requirements { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.8; }
</style>
