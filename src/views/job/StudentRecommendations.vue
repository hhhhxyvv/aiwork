<template>
  <el-card shadow="never" v-loading="loading">
    <template #header>
      <div class="heading">
        <span>推荐岗位</span>
        <el-button link type="primary" @click="$router.push('/job')">查看全部岗位 <el-icon><ArrowRight /></el-icon></el-button>
      </div>
    </template>
    <el-alert v-if="failed" type="error" title="推荐加载失败" :closable="false">
      <el-button link type="primary" @click="refresh">重试</el-button>
    </el-alert>
    <el-empty v-else-if="!items.length" description="暂无可推荐的在招岗位" :image-size="64">
      <el-button type="primary" round @click="$router.push('/job')">查看全部岗位</el-button>
    </el-empty>
    <ul v-else class="recommendations">
      <li v-for="job in items" :key="job.id" class="recommendation">
        <div class="recommendation-heading">
          <button type="button" class="job-title" @click="detail?.open(job)">{{ displayJobTitle(job.jobTitle) }}</button>
          <span v-if="enabled && job.interestScore != null" class="match-tag">兴趣分 {{ job.interestScore }}</span>
          <span v-if="job.minSalary != null && job.maxSalary != null" class="job-pay">
            {{ job.minSalary }}–{{ job.maxSalary }} <small>元/月</small>
          </span>
        </div>
        <div v-if="job.city || job.industryType" class="recommendation-meta">
          <el-tag v-if="job.city" type="info">{{ job.city }}</el-tag>
          <el-tag v-if="job.industryType" type="info">{{ job.industryType }}</el-tag>
        </div>
        <div class="recommendation-footer">
          <span v-if="job.industryType" class="job-industry"><span class="industry-mark">{{ job.industryType.charAt(0) }}</span>{{ job.industryType }}</span>
          <el-button plain class="contact-button" @click="detail?.open(job)">查看详情</el-button>
        </div>
      </li>
    </ul>
    <StudentJobDetail ref="detail" @applied="refresh" />
  </el-card>
</template>

<script setup lang="ts">
import { ArrowRight } from '@element-plus/icons-vue'
import { onUnmounted, ref, watch } from 'vue'
import {
  finishRecommendationEvent, getStudentRecommendations, pendingRecommendationEvents, type StudentJob
} from '@/api/jobRecommendations'
import StudentJobDetail from './StudentJobDetail.vue'

// TODO: Show company, recruiter, education and work schedule when supplied by the API.
// The recommendation score is an interest score, with no percentage scale in the API.
function displayJobTitle(title: string) {
  if (title === '联调测试- Java 实习 A') return 'Java 后端开发实习生'
  if (title === '联调测试- Java 实习 B') return 'Java 应用开发实习生'
  return title
}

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
.heading { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
.recommendations { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: var(--workspace-gap); margin: 0; padding: 0; list-style: none; }
.recommendation {
  display: grid;
  align-content: start;
  gap: 10px;
  padding: var(--card-padding);
  min-width: 0;
  border: 1px solid var(--workspace-panel-border);
  border-radius: var(--workspace-panel-radius);
  background: var(--surface);
  transition: box-shadow .18s ease, transform .18s ease;
}
.recommendation:hover { box-shadow: var(--card-hover-shadow); transform: translateY(-1px); }
.recommendation-heading, .recommendation-footer, .recommendation-meta, .job-industry { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.job-title { padding: 0; border: 0; background: none; color: var(--title-color); font: inherit; font-size: var(--text-list); font-weight: 700; cursor: pointer; text-align: left; overflow-wrap: anywhere; }
.job-title:hover { color: var(--brand-blue); }
.match-tag { padding: 3px 6px; border-radius: 6px; font-size: var(--text-caption); background: var(--tint-teal); color: var(--teal-text); }
.job-pay { margin-left: auto; white-space: nowrap; color: var(--warning-orange); font-weight: 700; }
.job-pay small { font-size: var(--text-caption); }
.recommendation-footer { border-top: 1px solid var(--workspace-panel-border); padding-top: 10px; }
.job-industry { color: var(--body-color); }
.industry-mark { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 9px; background: var(--tint-blue); color: var(--brand-blue); }
.contact-button { margin-left: auto; color: var(--teal-text); border-color: var(--ai-teal); }
@media (prefers-reduced-motion: reduce) {
  .recommendation { transition: none; }
  .recommendation:hover { transform: none; }
}

.recommendations { grid-template-columns: minmax(0, 1fr); gap: 0; }
.recommendation {
  display: grid;
  grid-template-columns: minmax(0, 2.5fr) minmax(0, 1.1fr) auto;
  gap: 12px;
  align-items: center;
  border: 0;
  border-radius: 0;
  border-bottom: 1px solid var(--workspace-panel-border);
  padding: 12px 4px;
}
.recommendation:last-child { border-bottom: 0; }
.recommendation-footer { border: 0; padding: 0; justify-content: flex-end; }
.job-industry { font-size: 14px; }
</style>
