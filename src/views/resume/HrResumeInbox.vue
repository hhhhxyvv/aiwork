<template>
  <el-card shadow="hover">
    <template #header>
      <div class="inbox-header">
        <strong>收到的简历</strong>
        <div class="inbox-actions">
          <el-input v-model="keyword" clearable placeholder="搜索姓名、专业、岗位或技能" />
          <el-button :loading="loading" @click="load">刷新</el-button>
        </div>
      </div>
    </template>
    <el-alert v-if="failed" title="简历投递列表加载失败，请刷新重试" type="error" :closable="false" />
    <el-table v-else :data="visibleRows" v-loading="loading" row-key="applicationId" stripe
              :empty-text="keyword.trim() ? '没有符合搜索条件的投递' : '你的岗位暂未收到简历'">
      <el-table-column prop="realName" label="姓名" min-width="92" />
      <el-table-column prop="major" label="专业" min-width="125" />
      <el-table-column prop="jobTitle" label="投递岗位" min-width="170" />
      <el-table-column label="档案技能与证书" min-width="180">
        <template #default="{ row }">
          <el-tag v-for="skill in row.skills" :key="skill" size="small" class="skill-tag">{{ skill }}</el-tag>
          <span v-if="!row.skills.length">—</span>
        </template>
      </el-table-column>
      <el-table-column label="投递时间" min-width="152">
        <template #default="{ row }">{{ row.applyTime?.replace('T', ' ').slice(0, 16) || '—' }}</template>
      </el-table-column>
      <el-table-column label="投递状态" min-width="145">
        <template #default="{ row }">{{ applicationStatusLabel(row.status) }}</template>
      </el-table-column>
      <el-table-column v-if="hasPermission('chat:view')" label="操作" min-width="148">
        <template #default="{ row }">
          <el-button link type="primary" :loading="opening === row.applicationId" @click="open(row, false)">查看简历</el-button>
          <el-button v-if="canAccessPath('/chat')" link type="primary" :disabled="opening !== undefined"
                     @click="open(row, true)">联系学生</el-button>
        </template>
      </el-table-column>
    </el-table>
  </el-card>

  <el-dialog v-model="previewOpen" :title="preview?.title || '投递简历'" width="min(680px, 94vw)">
    <pre class="resume-preview">{{ previewText || '暂无可展示内容' }}</pre>
    <template v-if="preview" #footer>
      <div class="review-actions">
        <span>{{ applicationStatusLabel(preview.status) }}</span>
        <el-button v-if="preview.attachmentName" :loading="downloading" @click="download">下载原件</el-button>
        <template v-if="[1, 2, 3].includes(preview.status) && hasPermission('resume:application:decide')">
          <el-button type="danger" plain
                     :disabled="deciding" @click="decide('reject')">拒绝</el-button>
          <el-button type="primary"
                     :disabled="deciding" @click="decide('approve')">同意申请</el-button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useRouter } from 'vue-router'
import { downloadChatResume, getChatResume, openChat } from '@/api/chat'
import { userSession } from '@/store/user'
import { canAccessPath, hasPermission } from '@/utils/permission'
import request from '@/utils/request'
import { applicationStatusLabel } from '@/utils/applicationStatus'

interface Applicant {
  applicationId: number
  realName: string | null
  major: string | null
  jobTitle: string
  skillsCerts: string | null
  applyTime: string | null
  status: number
}

const router = useRouter()
const account = computed(() => userSession.userInfo.id)
const applicants = ref<(Applicant & { skills: string[] })[]>([])
const keyword = ref('')
const loading = ref(false)
const failed = ref(false)
const opening = ref<number>()
const previewOpen = ref(false)
const preview = ref<Awaited<ReturnType<typeof getChatResume>> & {
  conversationId: number
  applicationId: number
  status: number
}>()
const downloading = ref(false)
const deciding = ref(false)
let activeRequest: AbortController | undefined
let disposed = false

function parseSkills(raw: string | null): string[] {
  if (!raw) return []
  try {
    const data = JSON.parse(raw)
    if (Array.isArray(data)) {
      return [...new Set<string>(data.flatMap(item => {
        const label = typeof item === 'string' ? item : item?.name
        return typeof label === 'string' && label.trim() ? [label.trim()] : []
      }))]
    }
    return typeof data === 'string' ? [data] : []
  } catch {
    return [raw]
  }
}

const visibleRows = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return term ? applicants.value.filter(row =>
    [row.realName, row.major, row.jobTitle, ...row.skills].some(value => value?.toLowerCase().includes(term))
  ) : applicants.value
})
const previewText = computed(() => {
  const content = preview.value?.content ?? ''
  try {
    const data = JSON.parse(content)
    const sections = { education: '教育经历', projects: '项目经历', skills: '技能与证书', other: '其他经历与信息' }
    const text = Object.entries(sections).flatMap(([key, label]) =>
      typeof data?.[key] === 'string' && data[key].trim() ? [`${label}\n${data[key]}`] : []
    ).join('\n\n')
    return text || content
  } catch {
    return content
  }
})

async function load() {
  activeRequest?.abort()
  const controller = new AbortController()
  activeRequest = controller
  loading.value = true
  failed.value = false
  try {
    const rows = new Map<number, Applicant & { skills: string[] }>()
    for (let pageNum = 1; ; pageNum++) {
      const page = await request.get<unknown, { records: Applicant[]; total: number }>('/job/hr/applicants', {
        params: { pageNum, pageSize: 50 }, signal: controller.signal, silentBusinessError: true
      })
      for (const row of page.records) rows.set(row.applicationId, { ...row, skills: parseSkills(row.skillsCerts) })
      if (!page.records.length || pageNum * 50 >= page.total) break
    }
    if (!controller.signal.aborted) applicants.value = [...rows.values()]
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

async function open(row: Applicant, chat: boolean) {
  if (opening.value !== undefined) return
  const viewer = account.value
  opening.value = row.applicationId
  try {
    const conversation = await openChat(row.applicationId)
    if (disposed || account.value !== viewer) return
    if (chat) {
      await router.push({ path: '/chat', query: { conversation: conversation.id } })
      return
    }
    const details = await getChatResume(conversation.id)
    if (disposed || account.value !== viewer) return
    const status = await updateStatus(row.applicationId, 'read')
    if (disposed || account.value !== viewer) return
    preview.value = { ...details, conversationId: conversation.id, applicationId: row.applicationId, status }
    previewOpen.value = true
  } catch {
    // The request interceptor displays the error.
  } finally {
    opening.value = undefined
  }
}

async function updateStatus(applicationId: number, action: 'read' | 'approve' | 'reject') {
  const viewer = account.value
  const status = await request.put<unknown, number>(`/job/hr/applicants/${applicationId}/${action}`)
  if (!disposed && account.value === viewer) {
    const row = applicants.value.find(item => item.applicationId === applicationId)
    if (row) row.status = status
  }
  return status
}

async function decide(action: 'approve' | 'reject') {
  const current = preview.value
  const viewer = account.value
  if (!current || deciding.value) return
  const label = action === 'approve' ? '同意' : '拒绝'
  deciding.value = true
  try {
    await ElMessageBox.confirm(`确定${label}这份申请？学生会在投递记录中看到结果。`, `${label}申请`, {
      type: 'warning', confirmButtonText: label, cancelButtonText: '取消'
    })
    if (disposed || current !== preview.value || account.value !== viewer) return
    const status = await updateStatus(current.applicationId, action)
    if (disposed || account.value !== viewer) return
    if (current === preview.value) current.status = status
    ElMessage.success(`已${label}申请`)
  } catch {
    // Cancelled confirmations and request errors require no further action here.
  } finally {
    deciding.value = false
  }
}

async function download() {
  const current = preview.value
  if (!current?.attachmentName || downloading.value) return
  downloading.value = true
  try {
    const blob = await downloadChatResume(current.conversationId)
    if (disposed || !previewOpen.value || current !== preview.value || blob.type.startsWith('application/json')) return
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = current.attachmentName
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    // The request interceptor displays the error.
  } finally {
    downloading.value = false
  }
}

watch(account, () => {
  applicants.value = []
  previewOpen.value = false
  preview.value = undefined
  void load()
}, { immediate: true })
onBeforeUnmount(() => {
  disposed = true
  activeRequest?.abort()
})
</script>

<style scoped>
.inbox-header, .inbox-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.inbox-header { justify-content: space-between; }
.inbox-actions .el-input { width: min(230px, 58vw); }
.skill-tag { margin: 2px 6px 2px 0; }
.resume-preview { white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; line-height: 1.65; }
.review-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 8px; }
.review-actions .el-button { margin-left: 0; }
</style>
