<template>
  <el-dialog v-model="visible" :title="job?.jobTitle" width="min(560px, 92vw)">
    <template v-if="job">
      <p>{{ job.industryType || '行业待补充' }} · {{ job.city || '地点待补充' }}</p>
      <p v-if="job.minSalary != null && job.maxSalary != null">
        {{ job.minSalary }}–{{ job.maxSalary }} 元/月
      </p>
      <p class="requirements">{{ job.requirements || '暂无岗位要求' }}</p>
    </template>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="hasPermission('job:apply:submit')" type="primary" :loading="applying"
                 @click="apply">投递简历</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { canAccessPath, hasPermission } from '@/utils/permission'
import { recordJobView, submitJobApplication, type StudentJob } from '@/api/jobRecommendations'

import { listApplications, openChat } from '@/api/chat'

const router = useRouter()
const emit = defineEmits<{ applied: [] }>()
const job = ref<StudentJob>()
const visible = ref(false)
const applying = ref(false)
//学生点击「查看详情」，前端采集浏览次数,
function open(selected: StudentJob) {
  if (applying.value) return
  job.value = selected
  visible.value = true
  void recordJobView(selected.id).catch(() => {
    // The request interceptor reports the failure. The job details remain usable.
  })
}
//学生点击「投递简历」
async function apply() {
  if (!job.value || applying.value) return
  applying.value = true
  try {
    const jobId = job.value.id
    const canOpenChat = canAccessPath('/chat') && hasPermission('chat:view')
    let application = canOpenChat
      ? (await listApplications()).find(item => item.jobId === jobId)
      : undefined
    if (!application) {
      await submitJobApplication(jobId)
      ElMessage.success('简历已投递')
      emit('applied')
      if (canOpenChat) {
        application = (await listApplications()).find(item => item.jobId === jobId)
      }
    }
    visible.value = false
    if (application?.publisherRole === 'HR') {
      const conversation = await openChat(application.applicationId)
      await router.push({ path: '/chat', query: { conversation: conversation.id } })
    }
  } catch {
    // The request interceptor reports business errors.
  } finally {
    applying.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.requirements { white-space: pre-wrap; }
</style>
