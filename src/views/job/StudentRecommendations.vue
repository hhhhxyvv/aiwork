<template>
  <el-card shadow="never" v-loading="loading">
    <template #header>
      <div class="heading">
        <span>推荐岗位</span>
        <el-button link type="primary" @click="$router.push('/job')">岗位大厅</el-button>
      </div>
    </template>
    <el-alert v-if="failed" type="error" title="推荐加载失败" :closable="false">
      <el-button link type="primary" @click="refresh">重试</el-button>
    </el-alert>
    <el-empty v-else-if="!items.length" description="暂无可推荐的在招岗位" :image-size="64" />
    <el-table v-else :data="items" row-key="id">
      <el-table-column prop="jobTitle" label="岗位" min-width="145" />
      <el-table-column prop="industryType" label="行业" min-width="100" />
      <el-table-column prop="city" label="地点" min-width="90" />
      <el-table-column v-if="enabled" prop="interestScore" label="兴趣分" width="90" />
      <el-table-column label="操作" width="100">
        <template #default="{ row }">
          <el-button link type="primary" @click="detail?.open(row)">查看详情</el-button>
        </template>
      </el-table-column>
    </el-table>
    <StudentJobDetail ref="detail" @applied="refresh" />
  </el-card>
</template>

<script setup lang="ts">
import { onUnmounted, ref, watch } from 'vue'
import {
  finishRecommendationEvent, getStudentRecommendations, pendingRecommendationEvents, type StudentJob
} from '@/api/jobRecommendations'
import StudentJobDetail from './StudentJobDetail.vue'

const detail = ref<InstanceType<typeof StudentJobDetail>>()
const items = ref<StudentJob[]>([])
const loading = ref(true)
const failed = ref(false)
const enabled = ref(false)
let activeRequest: AbortController | undefined
let retry: ReturnType<typeof setTimeout> | undefined
let pollingEvent: string | undefined
let delay = 750

async function refresh() {
  clearTimeout(retry)
  activeRequest?.abort()
  const controller = new AbortController()
  activeRequest = controller
  const eventId = pendingRecommendationEvents.value[0]
  if (eventId !== pollingEvent) {
    pollingEvent = eventId
    delay = 750
  }
  try {
    const result = await getStudentRecommendations(eventId, controller.signal)
    if (controller.signal.aborted) return
    items.value = result.items
    enabled.value = result.enabled
    failed.value = false
    if (eventId && result.processed) {
      finishRecommendationEvent(eventId)
    } else if (eventId) {
      retry = setTimeout(refresh, delay)
      delay = Math.min(delay * 2, 8000)
    }
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

watch(pendingRecommendationEvents, refresh, { immediate: true })
onUnmounted(() => {
  clearTimeout(retry)
  activeRequest?.abort()
})
</script>

<style scoped>
.heading { display: flex; justify-content: space-between; align-items: center; }
</style>
