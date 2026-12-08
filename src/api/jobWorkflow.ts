import request from '@/utils/request'
import type { StudentJob } from './jobRecommendations'

export interface ManagedJob extends StudentJob {
  publisherId: number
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

export const createJob = (data: JobForm) => request.post('/job/post', data)

export const editJob = (id: number, data: JobForm) => request.put('/job/update', { ...data, id })

export const auditJob = (jobId: number, auditStatus: 1 | 2) =>
  request.post('/job/admin/audit', { jobId, auditStatus })
