import { shallowRef } from 'vue'
import request from '@/utils/request'

export interface StudentJob {
  id: number
  jobTitle: string
  industryType: string | null
  city: string | null
  minSalary: number | null
  maxSalary: number | null
  requirements: string | null
  interestScore?: number
}

interface RecommendationPage {
  items: StudentJob[]
  enabled: boolean
  processed: boolean
}

export const pendingRecommendationEvents = shallowRef<readonly string[]>([])

export function finishRecommendationEvent(eventId: string) {
  pendingRecommendationEvents.value = pendingRecommendationEvents.value.filter(id => id !== eventId)
}

function trackEvent(eventId: string | null) {
  if (eventId) {
    pendingRecommendationEvents.value = [...pendingRecommendationEvents.value, eventId]
  }
}

export function getStudentJobs(pageNum: number, keyword?: string, city?: string) {
  return request.get<unknown, { records: StudentJob[]; total: number }>('/job/list', {
    params: { pageNum, pageSize: 10, keyword: keyword || undefined, city: city || undefined }
  })
}

export function getStudentJobsByCursor(keyword: string, city: string, cursor?: string, fallbackPage?: number) {
  return request.get<unknown, {
    records: StudentJob[]
    nextCursor: string | null
    cursorMode: boolean
    total: number | null
  }>('/job/list/cursor', { params: { keyword, city: city || undefined, cursor, fallbackPage, pageSize: 10 } })
}

export function getStudentRecommendations(eventId?: string, signal?: AbortSignal) {
  return request.get<unknown, RecommendationPage>('/job/recommendations', { params: { eventId }, signal })
}
//浏览接口
export async function recordJobView(jobId: number) {
  trackEvent(await request.post<unknown, string | null>(`/job/${jobId}/view`))
}
//投递接口
export async function submitJobApplication(jobId: number) {
  trackEvent(await request.post<unknown, string | null>('/job/apply', { jobId }))
}
