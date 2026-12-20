import request from '@/utils/request'
import { mockOrReal } from './_mock'
import type { InterviewQuestion, InterviewRecord } from './types'

/** Mock 题库 */
const questionBank: Record<string, InterviewQuestion[]> = {
  tech: [
    { text: '请简述 Vue 3 相比 Vue 2 的主要改进，并说明 Composition API 的优势。', hint: '可从响应式原理、API 设计、TypeScript 支持等角度回答' },
    { text: '什么是事件循环（Event Loop）？请解释宏任务和微任务的执行顺序。', hint: '结合 Promise、setTimeout 举例说明' },
    { text: '如何优化前端页面的首屏加载性能？请列举至少 5 种方法。', hint: '从资源、网络、渲染等维度思考' },
    { text: '请解释 HTTPS 的工作原理，以及它如何保证数据传输安全。', hint: '涉及 TLS 握手、非对称加密、对称加密' },
    { text: '设计一个高并发的秒杀系统，你会考虑哪些技术点？', hint: '限流、削峰、缓存、分布式锁等' }
  ],
  management: [
    { text: '如果你是团队负责人，如何处理团队成员之间的矛盾？', hint: '结合实际案例，体现沟通与协调能力' },
    { text: '当项目进度落后于计划时，你会如何应对？', hint: '分析原因、调整资源、沟通协调' },
    { text: '请描述一次你做过的重要决策，以及决策的依据和结果。', hint: '体现决策思维和复盘能力' },
    { text: '如何激励团队成员保持高绩效？', hint: '从目标、认可、成长等维度回答' }
  ],
  general: [
    { text: '请做一个简短的自我介绍，突出你的核心优势。', hint: '控制在 1-2 分钟，结构清晰' },
    { text: '你遇到过最大的挫折是什么？如何克服的？', hint: '体现抗压能力和成长思维' },
    { text: '你的职业规划是怎样的？', hint: '短期、中期、长期，结合岗位' },
    { text: '如果和领导意见不一致，你会怎么处理？', hint: '体现职业素养和沟通技巧' },
    { text: '你认为自己最大的缺点是什么？如何改进？', hint: '真诚但不致命，有改进措施' }
  ]
}

/**
 * 获取面试题目（AI 生成）
 * 真实后端: POST /api/interview/questions
 */
export function getQuestions(scene: string) {
  return mockOrReal<InterviewQuestion[]>(
    () => questionBank[scene] || questionBank.tech,
    () => request.post('/interview/questions', { scene })
  )
}

export interface InterviewPracticeJob {
  applicationId: number
  jobTitle: string
}

export function listInterviewPracticeJobs() {
  return request.get<unknown, InterviewPracticeJob[]>('/interview/practice-jobs')
}

export type InterviewDifficulty = "easy" | "standard" | "pressure"
export type InterviewScene = 'tech' | 'management' | 'general'
export type InterviewVoice = 'male' | 'female'

export function getInterviewSpeech(voice: InterviewVoice, text: string, signal: AbortSignal, background = false) {
  return request.post<unknown, string>('/interview/practice-speech', { voice, text }, {
    signal, timeout: 80000, silentBusinessError: background
  })
}

export function prepareInterviewQuestions(applicationId: number | null, difficulty: InterviewDifficulty, scene?: InterviewScene) {
  return request.post<unknown, InterviewQuestion[]>('/interview/practice-questions', { applicationId, difficulty, scene }, { timeout: 90000 })
}

export function scoreAnswer(answer: string, sessionId?: number) {
  return request.post<unknown, InterviewRecord>('/interview/score', { answer, sessionId }, { timeout: 35000 })
}

export function submitInterviewAnswer(sessionId: number, questionContent: string, answerContent: string) {
  return request.post<unknown, InterviewRecord>('/interview/record', {
    sessionId, questionContent, answerContent
  }, { timeout: 35000 })
}

export interface InterviewHistorySession {
  id: number
  scenarioType: string
  status: number
  totalRounds: number
  startTime: string
}

export function getInterviewHistory(page: number) {
  return request.get<unknown, { total: number; records: InterviewHistorySession[] }>('/interview/history', { params: { page } })
}

export function getInterviewHistoryDetail(sessionId: number) {
  return request.get<unknown, { answers: InterviewRecord[]; report: InterviewRecord | null }>('/interview/history/detail', {
    params: { sessionId }
  })
}

export function finishInterview(sessionId?: number) {
  return request.post<unknown, InterviewRecord>('/interview/finish', undefined, {
    params: { sessionId },
    silentBusinessError: true
  })
}
