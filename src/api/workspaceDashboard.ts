import request from '@/utils/request'
import type { ManagedJob } from './jobWorkflow'

interface Page<T> { records: T[]; total: number }

export interface CompanyApplicant {
  applicationId: number
  jobId: number
  jobTitle: string
  studentId: number
  realName: string | null
  major: string | null
  status: number
}

export interface CounselorOverview {
  pendingCount: number | null
  pending: { id: number; studentName: string; studentId: string; company: string; post: string; submitTime: string }[]
  missingWeeks: number
  completedEvaluations: number
  evaluations: { id: number; studentName: string; company: string; missing: string[]; score: number | null }[]
  followUps: { studentId: number; realName: string; className: string; reasons: string[] }[]
  students: number
  offers: number
  interning: number
  seeking: number
}

export interface DepartmentOverview {
  students: number
  offers: number
  interning: number
  seeking: number
  needsAttention: number
  majors: { department: string; major: string; students: number; offers: number }[]
  attention: { department: string; major: string; className: string; students: number }[]
}

async function readAll<T>(path: string, signal: AbortSignal) {
  const records: T[] = []
  for (let pageNum = 1; ; pageNum++) {
    const page = await request.get<unknown, Page<T>>(path, { params: { pageNum, pageSize: 50 }, signal })
    records.push(...page.records)
    if (!page.records.length || records.length >= page.total) return records
  }
}

export const getCompanyPostings = (signal: AbortSignal) => readAll<ManagedJob>('/job/hr/postings', signal)
export const getCompanyApplicants = (signal: AbortSignal) => readAll<CompanyApplicant>('/job/hr/applicants', signal)
export const getCounselorOverview = (signal: AbortSignal) =>
  request.get<unknown, CounselorOverview>('/stat/counselor-dashboard', { signal })
export const getDepartmentOverview = (signal: AbortSignal) =>
  request.get<unknown, DepartmentOverview>('/stat/department-dashboard', { signal, silentBusinessError: true })
export const reviewCounselorInternship = (id: number, approve: boolean, comment: string) =>
  request.post('/stat/counselor-dashboard/internships/' + id + '/review', { approve, comment })
