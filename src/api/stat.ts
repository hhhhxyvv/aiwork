import request from '@/utils/request'
import type { DashboardStats } from './types'

/** 后端 MetricItem 结构（DashboardVO.MetricItem：label/value/sampleTotal） */
interface BackendMetricItem {
  label: string
  value: number | string
  sampleTotal?: number | string
}

/** 判断字段是否为后端的 MetricItem 数组（而非前端已适配的结构） */
const isMetricList = (v: unknown): v is BackendMetricItem[] =>
  Array.isArray(v) && v.length > 0 && typeof (v[0] as BackendMetricItem)?.label === 'string'

// 按样本人数汇总就业率，并把分布指标转换成图表数据。
const adaptDashboardStats = (raw: Record<string, unknown>): DashboardStats => {
  // ---- 就业率：按学院分组 → 样本数加权平均 ----
  const rates = isMetricList(raw.employmentRate) ? raw.employmentRate : null
  const totalGraduates = rates
    ? rates.reduce((s, i) => s + Number(i.sampleTotal || 0), 0)
    : Number(raw.totalGraduates || 0)
  const employmentRate = rates
    ? totalGraduates > 0
      ? Number(
          (rates.reduce((s, i) => s + Number(i.value || 0) * Number(i.sampleTotal || 0), 0) / totalGraduates).toFixed(1)
        )
      : 0
    : Number(raw.employmentRate || 0)
  const employedCount = Math.round((totalGraduates * employmentRate) / 100)

  // ---- 行业分布：label/value → name/value ----
  const industryDistribution = isMetricList(raw.industryDist)
    ? raw.industryDist.map((i) => ({ name: i.label, value: Number(i.value || 0) }))
    : (raw.industryDistribution as DashboardStats['industryDistribution']) || []

  const salaryDistribution = isMetricList(raw.salaryAnalysis)
    ? raw.salaryAnalysis.map(i => ({ name: i.label, value: Number(i.value || 0) }))
    : []

  return { employmentRate, totalGraduates, employedCount, industryDistribution, salaryDistribution }
}

/**
 * 获取就业数据大屏统计（就业率 / 行业分布 / 薪资聚合）
 * 真实后端: GET /api/stat/dashboard
 */
export async function getDashboardStats(signal?: AbortSignal) {
  const raw = await request.get<unknown, Record<string, unknown>>('/stat/dashboard', { signal, silentBusinessError: true })
  return adaptDashboardStats(raw)
}

export interface StatSnapshotTask {
  id: string
  status: 'QUEUED' | 'COMPLETED' | 'FAILED'
}

//定义创建任务的请求方法
export function createStatSnapshotTask(requestId: string) {
  return request.post('/stat/snapshot-tasks', undefined, {
    headers: { 'Idempotency-Key': requestId }
  }) as unknown as Promise<StatSnapshotTask>
}

export function getStatSnapshotTask(id: string) {
  return request.get(`/stat/snapshot-tasks/${encodeURIComponent(id)}`, {
    allowMissingSnapshot: true
  }) as unknown as Promise<StatSnapshotTask | undefined>
}
