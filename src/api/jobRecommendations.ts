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

// 用游标继续加载关键词结果，数据库回退时使用页码。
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
interface ApplicationSubmission {
  requestId: string | null
  eventId: string | null
}

interface ApplicationStatus {
  status: 'PROCESSING' | 'SUCCEEDED' | 'FAILED'
  applicationId: number | null
  failureMessage: string | null
}

const pendingApplications = new Map<string, string>()

export function pendingApplication(studentId: string, jobId: number) {
  return pendingApplications.get(studentId + ':' + jobId)
}

export async function submitJobApplication(studentId: string, jobId: number) {
  const result = await request.post<unknown, ApplicationSubmission | string | null>('/job/apply', { jobId })
  if (result === null || typeof result === 'string') {
    trackEvent(result)
    return null
  }
  if (result.requestId) pendingApplications.set(studentId + ':' + jobId, result.requestId)
  trackEvent(result.eventId)
  return result.requestId
}

export async function waitForJobApplication(studentId: string, jobId: number, requestId: string,
                                            signal: AbortSignal) {
  let delay = 750
  while (!signal.aborted) {
    const result = await request.get<unknown, ApplicationStatus>('/job/apply/requests/' + requestId, { signal })
    if (signal.aborted) return
    if (result.status !== 'PROCESSING') {
      pendingApplications.delete(studentId + ':' + jobId)
      if (result.status === 'SUCCEEDED') trackEvent(requestId)
      return result
    }
    await new Promise(resolve => setTimeout(resolve, delay))
    delay = Math.min(delay * 2, 8000)
  }
}
