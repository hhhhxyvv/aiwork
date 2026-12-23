<template>
  <section class="log-center">
    <header class="page-heading workspace-heading">
      <div>
        <h1>日志中心</h1>
      </div>
      <el-button type="primary" :loading="loading" @click="refresh()">刷新</el-button>
    </header>

    <nav class="log-tabs" aria-label="日志分类">
      <button v-for="tab in tabs" :key="tab.value" type="button"
        :class="{ active: category === tab.value }" :aria-pressed="category === tab.value"
        @click="switchTab(tab.value)">{{ tab.label }}</button>
    </nav>

    <div v-if="!category" class="summary">
      <article v-for="card in metrics" :key="card.key">
        <span>{{ card.label }}</span>
        <strong>{{ overview?.[card.key] ?? '—' }}</strong>
        <small>最近 24 小时</small>
      </article>
    </div>

    <section class="results">
      <div class="results-heading">
        <h2>{{ category ? tabs.find(t => t.value === category)?.label : '最近事件' }}</h2>
        <span>{{ total }} 条记录</span>
      </div>

      <form class="filters" @submit.prevent="applyFilters">
        <el-input v-model="filters.requestId" placeholder="输入完整请求 ID" aria-label="请求 ID" maxlength="36" clearable />
        <el-input v-model="filters.instance" placeholder="实例端口" aria-label="实例端口" maxlength="64" clearable />
        <el-select v-model="filters.outcome" placeholder="全部结果" aria-label="结果" clearable>
          <el-option label="成功" value="SUCCESS" />
          <el-option label="失败" value="FAIL" />
        </el-select>
        <el-date-picker v-model="filters.range" type="datetimerange" range-separator="至"
          start-placeholder="开始时间" end-placeholder="结束时间" />
        <el-button type="primary" native-type="submit">查询</el-button>
        <el-button @click="resetFilters">重置</el-button>
      </form>

      <el-alert v-if="error" :title="error" type="error" :closable="false" show-icon />
      <el-table v-loading="loading" :data="records" row-key="id" empty-text="当前条件下没有日志">
        <el-table-column label="时间" min-width="175">
          <template #default="{ row }">{{ formatTime(row.timestamp) }}</template>
        </el-table-column>
        <el-table-column label="事件" min-width="225">
          <template #default="{ row }">
            <span class="event-name">{{ eventLabels[row.event] ?? row.event }}</span>
            <small class="event-code">{{ row.details.reasonCode ?? row.event }}</small>
          </template>
        </el-table-column>
        <el-table-column label="实例" prop="instance" width="80" />
        <el-table-column label="级别" prop="level" width="75" />
        <el-table-column label="结果" width="82">
          <template #default="{ row }">
            <el-tag :type="row.outcome === 'SUCCESS' ? 'success' : 'danger'" effect="light">
              {{ row.outcome === 'SUCCESS' ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column v-if="category === 'LOGIN'" key="attemptedUsername" label="尝试登录账号" min-width="138" show-overflow-tooltip>
          <template #default="{ row }">{{ row.details.attemptedUsername ?? '—' }}</template>
        </el-table-column>
        <el-table-column v-if="category === 'LOGIN'" key="clientIp" label="来源 IP" min-width="138" show-overflow-tooltip>
          <template #default="{ row }">{{ row.details.clientIp ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="操作人 ID" prop="actorId" width="105">
          <template #default="{ row }">{{ row.actorId ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="请求 ID" prop="requestId" min-width="155" show-overflow-tooltip>
          <template #default="{ row }">{{ row.requestId ?? '—' }}</template>
        </el-table-column>
        <el-table-column label="详情" width="72">
          <template #default="{ row }"><el-button link type="primary" @click="openDetails(row)">查看</el-button></template>
        </el-table-column>
      </el-table>
      <el-pagination v-model:current-page="page" :page-size="20" :total="total"
        layout="prev, pager, next" @current-change="refresh(false)" />
    </section>

    <el-drawer v-model="drawer" title="日志详情" :size="drawerSize">
      <template v-if="selected">
        <h3>{{ eventLabels[selected.event] ?? selected.event }}</h3>
        <dl class="details">
          <dt>事件代码</dt><dd>{{ selected.event }}</dd>
          <dt>时间</dt><dd>{{ formatTime(selected.timestamp) }}</dd>
          <dt>实例</dt><dd>{{ selected.instance }}</dd>
          <dt>结果</dt><dd>{{ selected.outcome === 'SUCCESS' ? '成功' : '失败' }}</dd>
          <dt>操作人 ID</dt><dd>{{ selected.actorId ?? '—' }}</dd>
          <template v-if="selected.event === 'AUTH_LOGIN' && selected.outcome === 'FAIL'">
            <dt>尝试登录账号</dt><dd>{{ selected.details.attemptedUsername ?? '—' }}</dd>
            <dt>来源 IP</dt><dd>{{ selected.details.clientIp ?? '—' }}</dd>
          </template>
          <dt>请求 ID</dt><dd>{{ selected.requestId ?? '—' }}</dd>
        </dl>
        <div v-if="selected.requestId" class="drawer-actions">
          <el-button size="small" @click="copyId(selected.requestId)">复制请求 ID</el-button>
          <el-button size="small" type="primary" @click="showRelated(selected.requestId)">查看关联事件</el-button>
        </div>
        <h4>事件字段</h4>
        <pre>{{ JSON.stringify(selected.details, null, 2) }}</pre>
      </template>
    </el-drawer>
  </section>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/utils/request'

type Category = '' | 'SYSTEM' | 'OPERATION' | 'LOGIN'
interface Entry {
  id: number
  timestamp: string
  event: string
  level: string
  instance: string
  requestId: string | null
  outcome: string
  actorId: number | null
  details: Record<string, unknown>
}
interface Overview { system: number; operation: number; login: number; failedLogin: number }
interface LogPage { records: Entry[]; total: number }

const tabs: { label: string; value: Category }[] = [
  { label: '概览', value: '' }, { label: '系统日志', value: 'SYSTEM' },
  { label: '操作日志', value: 'OPERATION' }, { label: '登录日志', value: 'LOGIN' },
]
const metrics: { label: string; key: keyof Overview }[] = [
  { label: '系统事件', key: 'system' }, { label: '操作事件', key: 'operation' },
  { label: '登录相关事件', key: 'login' }, { label: '登录失败', key: 'failedLogin' },
]
const eventLabels: Record<string, string> = {
  APPLICATION_READY: '应用启动完成', REQUEST_FAILURE: '请求异常', HTTP_ACCESS: '接口访问',
  AUTHZ_DENIED: '权限拒绝', AUTH_REQUIRED: '认证拦截', AUTH_LOGIN: '账号登录', ROLE_ASSIGNMENT: '分配用户角色',
}
const category = ref<Category>('')
const filters = reactive({ requestId: '', instance: '', outcome: '', range: null as [Date, Date] | null })
const approvedFilters = ref<Record<string, string | undefined>>({})
const page = ref(1)
const total = ref(0)
const records = ref<Entry[]>([])
const overview = ref<Overview>()
const loading = ref(false)
const error = ref('')
const selected = ref<Entry>()
const drawer = ref(false)
const drawerSize = 'min(540px, 100vw)'
let latestQuery = 0

function formatTime(timestamp: string) {
  return new Date(timestamp).toLocaleString('zh-CN', { hour12: false })
}

// 按分类和条件分页查日志，总览页同时加载概览。
async function refresh(includeOverview = true) {
  const query = ++latestQuery
  loading.value = true
  error.value = ''
  try {
    const [result, counts] = await Promise.all([
      request.get<unknown, LogPage>('/system/logs', {
        params: { category: category.value || undefined, ...approvedFilters.value, page: page.value, size: 20 },
      }),
      includeOverview && !category.value ? request.get<unknown, Overview>('/system/logs/overview') : undefined,
    ])
    if (query !== latestQuery) return
    records.value = result.records
    total.value = result.total
    if (counts) overview.value = counts
  } catch {
    if (query === latestQuery) {
      records.value = []
      total.value = 0
      if (includeOverview && !category.value) overview.value = undefined
      error.value = '日志读取失败，请重试。'
    }
  } finally {
    if (query === latestQuery) loading.value = false
  }
}

function applyFilters() {
  approvedFilters.value = {
    requestId: filters.requestId?.trim() || undefined, instance: filters.instance?.trim() || undefined,
    outcome: filters.outcome || undefined, from: filters.range?.[0]?.toISOString(),
    to: filters.range?.[1]?.toISOString(),
  }
  page.value = 1
  void refresh()
}

function resetFilters() {
  Object.assign(filters, { requestId: '', instance: '', outcome: '', range: null })
  applyFilters()
}

function switchTab(value: Category) {
  category.value = value
  page.value = 1
  void refresh()
}

function openDetails(row: Entry) {
  selected.value = row
  drawer.value = true
}

// 用同一个请求 ID 找出这次请求的相关事件。
function showRelated(id: string) {
  drawer.value = false
  category.value = ''
  Object.assign(filters, { requestId: id, instance: '', outcome: '', range: null })
  applyFilters()
}

async function copyId(id: string) {
  try {
    await navigator.clipboard.writeText(id)
    ElMessage.success('已复制请求 ID')
  } catch {
    ElMessage.warning('请在详情中手动复制请求 ID')
  }
}

onMounted(() => refresh())
</script>

<style scoped>
.log-center { max-width: 1440px; margin: auto; color: #14263a; }
.page-heading, .results-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-heading { margin-bottom: 24px; }
h1 { margin: 0; font-size: 28px; letter-spacing: .04em; }
.page-heading p { color: #536579; margin: 8px 0 0; line-height: 1.65; }
.log-tabs { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
.log-tabs button { border: 1px solid #dce6ee; border-radius: 8px; background: #fff; color: #374d62; cursor: pointer; padding: 9px 16px; font: inherit; }
.log-tabs button.active { color: #fff; background: #174a68; border-color: #174a68; }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 14px; margin-bottom: 18px; }
.summary article { display: grid; gap: 6px; background: white; border: 1px solid #dce6ee; border-top: 3px solid #277b8c; border-radius: 9px; padding: 15px 17px; }
.summary strong { font-size: 28px; font-variant-numeric: tabular-nums; }
.summary small, .event-code, .results-heading span { color: #536579; }
.results { border: 1px solid #dce6ee; background: #fff; padding: 18px; border-radius: 10px; }
.results-heading h2 { margin: 0 0 12px; font-size: 18px; }
.filters { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
.filters :is(.el-input, .el-select) { width: 155px; }
.filters .el-input:first-child { width: 230px; }
.filters .el-date-editor { max-width: 100%; }
.filters .el-button + .el-button { margin-left: 0; }
.event-name, .event-code { display: block; }
.event-code { font-size: 11px; }
.el-pagination { justify-content: flex-end; margin-top: 12px; }
.details { display: grid; grid-template-columns: 85px 1fr; gap: 10px; }
.details dt { color: #536579; }
.details dd { margin: 0; overflow-wrap: anywhere; }
.drawer-actions { margin-top: 14px; }
pre { white-space: pre-wrap; overflow-wrap: anywhere; background: #f2f6fa; padding: 12px; border-radius: 8px; }
</style>
