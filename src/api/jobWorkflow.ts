import request from '@/utils/request'
import { userSession } from '@/store/user'
import type { StudentJob } from './jobRecommendations'

export interface ManagedJob extends StudentJob {
  publisherId: number
  publisherRole?: string
  publisherDepartment?: string | null
  rejectionReason?: string | null
  deadline: string | null
  status: 0 | 1 | 2
  createTime: string | null
}

export interface JobForm {
  jobTitle: string
  industryType: string
  city: string
  minSalary: number | undefined
  maxSalary: number | undefined
  requirements: string
  deadline: string
}

interface JobPage {
  records: ManagedJob[]
  total: number
}

export const getOwnJobs = (pageNum: number) =>
  request.get<unknown, JobPage>('/job/hr/postings', { params: { pageNum, pageSize: 10 } })

export const getPendingJobs = (pageNum: number) =>
  request.get<unknown, JobPage>('/job/admin/audit-list', { params: { status: 0, pageNum, pageSize: 10 } })

export interface CommandOutcome {
  status: 'PROCESSING' | 'SUCCEEDED' | 'FAILED'
  failureMessage?: string | null
}

const pendingCommands = new Map<string, { id: string; confirmed: boolean }>()

function newCommandId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6]! & 15) | 64
  bytes[8] = (bytes[8]! & 63) | 128
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

// 同一待确认操作复用请求 ID，拿到任务编号后轮询结果。
async function submitCommand(url: string, method: 'post' | 'put', data: object): Promise<CommandOutcome> {
  const key = JSON.stringify([userSession.userInfo.id, method, url, data])
  const pending = pendingCommands.get(key) ?? { id: newCommandId(), confirmed: false }
  pendingCommands.set(key, pending)
  if (!pending.confirmed) {
    const result = await request.request<unknown, { requestId: string } | null>({
      url, method, data, headers: { 'X-Idempotency-Key': pending.id }
    })
    if (!result?.requestId) {
      pendingCommands.delete(key)
      return { status: 'SUCCEEDED' }
    }
    pending.id = result.requestId
    pending.confirmed = true
  }

  const until = Date.now() + 20_000
  do {
    const outcome = await request.get<unknown, CommandOutcome>(`/job/commands/${pending.id}`)
    if (outcome.status !== 'PROCESSING') {
      pendingCommands.delete(key)
      return outcome
    }
    await new Promise(resolve => setTimeout(resolve, 1000))
  } while (Date.now() < until)
  return { status: 'PROCESSING' }
}

export const createJob = (data: JobForm) => submitCommand('/job/post', 'post', data)

export const editJob = (id: number, data: JobForm) => submitCommand('/job/update', 'put', { ...data, id })

export const auditJob = (jobId: number, auditStatus: 1 | 2, reason?: string) =>
  submitCommand('/job/admin/audit', 'post', { jobId, auditStatus, reason })

export interface JobReview {
  actorId: number
  action: 'SUBMITTED' | 'RETURNED' | 'APPROVED' | 'CLOSED'
  reason: string | null
  createdAt: string
}
export const getJobReviewHistory = (id: number) =>
  request.get<unknown, JobReview[]>(`/job/${id}/review-history`)
export const closeCounselorJob = (id: number) => request.post(`/job/${id}/close`)
