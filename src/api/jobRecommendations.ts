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

export function getStudentJobs(pageNum: number) {
  return request.get<unknown, { records: StudentJob[]; total: number }>('/job/list', {
    params: { pageNum, pageSize: 10 }
  })
}

export function getStudentRecommendations(eventId?: string, signal?: AbortSignal) {
  return request.get<unknown, RecommendationPage>('/job/recommendations', { params: { eventId }, signal })
}

export async function recordJobView(jobId: number) {
  trackEvent(await request.post<unknown, string | null>(`/job/${jobId}/view`))
}

export async function submitJobApplication(jobId: number) {
  trackEvent(await request.post<unknown, string | null>('/job/apply', { jobId }))
}
