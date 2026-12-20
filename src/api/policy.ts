import request from '@/utils/request'
import type { PolicyCitation } from './types'

export interface PolicyTurn {
  role: 'user' | 'ai'
  content: string
}

export function chatPolicy(question: string, history: PolicyTurn[]) {
  return request.post<unknown, { content: string; citations: PolicyCitation[] }>(
    '/ai/policy-qa/conversation', { question, history }, { timeout: 35000 }
  )
}

export interface PolicyEntry {
  id?: number
  title: string
  publisherLevel: string
  category: string
  content: string
  issuingAuthority?: string
  publicationDate?: string
  officialUrl?: string
  sourceSection?: string
  docNumber?: string
}

export function listPolicyEntries(pageNum: number) {
  return request.get<unknown, { total: number; records: PolicyEntry[] }>('/policy-knowledge/page', { params: { pageNum } })
}

export function savePolicyEntry(entry: PolicyEntry) {
  return entry.id ? request.put<unknown, boolean>('/policy-knowledge', entry)
    : request.post<unknown, boolean>('/policy-knowledge', entry)
}
