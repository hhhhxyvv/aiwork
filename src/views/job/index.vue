<template>
  <div class="job-container">
    <h1 class="workspace-heading">岗位推荐</h1>
    <div v-if="canAudit" class="role-box">
      <el-card shadow="hover">
        <template #header>
          <div class="header-flex">
            <span class="section-title">待审核岗位（{{ auditTotal }}）</span>
            <el-button :loading="auditLoading" @click="loadAuditJobs">刷新</el-button>
          </div>
        </template>
        <el-alert v-if="auditFailed" title="待审核岗位加载失败，请刷新重试" type="error" :closable="false" />
        <el-table v-loading="auditLoading" :data="adminAuditList" row-key="id" stripe empty-text="暂无待审核岗位">
          <el-table-column label="岗位名称" min-width="150"><template #default="{ row }">{{ displayJobTitle(row.jobTitle) }}</template></el-table-column>
          <el-table-column prop="publisherId" label="发布人 ID" width="100" />
          <el-table-column prop="publisherDepartment" label="发布院系" min-width="125" />
          <el-table-column prop="industryType" label="行业" min-width="110" />
          <el-table-column prop="city" label="城市" width="100" />
          <el-table-column label="月薪（元）" width="140">
            <template #default="{ row }">{{ row.minSalary }} – {{ row.maxSalary }}</template>
          </el-table-column>
          <el-table-column prop="requirements" label="岗位要求" min-width="180" show-overflow-tooltip />
          <el-table-column label="截止时间" width="160">
            <template #default="{ row }">{{ row.deadline || '—' }}</template>
          </el-table-column>
          <el-table-column label="审核操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="success" :disabled="auditing !== null" @click="reviewJob(row, 1)">批准</el-button>
              <el-button link type="danger" :disabled="auditing !== null" @click="reviewJob(row, 2)">{{ row.publisherRole === 'COUNSELOR' ? '退回' : '驳回' }}</el-button>
              <el-button v-if="row.publisherRole === 'COUNSELOR'" link @click="showHistory(row.id)">记录</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="auditTotal > 10" v-model:current-page="auditPage" :page-size="10"
                       :total="auditTotal" layout="prev, pager, next" class="mt-4" />
      </el-card>
    </div>

    <div v-if="canManage" class="role-box">
      <el-card shadow="hover">
        <template #header>
          <div class="header-flex">
            <span class="section-title">我发布的岗位</span>
            <div>
              <el-button :loading="ownLoading" @click="loadOwnJobs">刷新</el-button>
              <el-button v-if="hasPermission('job:post:publish')" type="primary" @click="openJobForm()">发布新岗位</el-button>
            </div>
          </div>
        </template>
        <el-alert v-if="ownFailed" title="岗位加载失败，请刷新重试" type="error" :closable="false" />
        <el-table v-loading="ownLoading" :data="hrJobList" row-key="id" stripe empty-text="暂无发布岗位">
          <el-table-column label="岗位名称" min-width="150"><template #default="{ row }">{{ displayJobTitle(row.jobTitle) }}</template></el-table-column>
          <el-table-column prop="industryType" label="行业" min-width="110" />
          <el-table-column prop="city" label="城市" width="100" />
          <el-table-column label="月薪（元）" width="140">
            <template #default="{ row }">{{ row.minSalary }} – {{ row.maxSalary }}</template>
          </el-table-column>
          <el-table-column label="截止时间" width="160">
            <template #default="{ row }">{{ row.deadline || '—' }}</template>
          </el-table-column>
          <el-table-column label="岗位状态" width="100">
            <template #default="{ row }">
              <el-tag :type="row.status === 1 ? 'success' : row.status === 0 ? 'warning' : 'info'">
                {{ row.rejectionReason ? '已退回' : jobStatuses[row.status as ManagedJob['status']] }}
              </el-tag>
              <p v-if="row.rejectionReason" class="job-return-reason">{{ row.rejectionReason }}</p>
            </template>
          </el-table-column>
          <el-table-column v-if="hasPermission('job:post:edit')" label="操作" min-width="145">
            <template #default="{ row }">
              <el-button link type="primary" @click="openJobForm(row)">{{ row.rejectionReason ? '修改重提' : '修改' }}</el-button>
              <el-button v-if="row.publisherRole === 'COUNSELOR'" link @click="showHistory(row.id)">记录</el-button>
              <el-button v-if="row.publisherRole === 'COUNSELOR' && row.status === 1" link type="danger" @click="closePosting(row.id)">下架</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="ownTotal > 10" v-model:current-page="ownPage" :page-size="10"
                       :total="ownTotal" layout="prev, pager, next" class="mt-4" />
      </el-card>

      <el-dialog v-model="publishVisible" :title="editingId === null ? '发布新岗位' : '修改岗位'" width="min(720px, 94vw)" class="job-publish-dialog"
                 :show-close="!publishing" :close-on-click-modal="!publishing" :close-on-press-escape="!publishing">
        <el-form :model="jobForm" :disabled="publishing" label-position="top" class="publish-form">
          <section class="form-section">
            <h3>岗位信息</h3>
            <el-form-item label="岗位名称" required><el-input v-model="jobForm.jobTitle" maxlength="100" /></el-form-item>
            <div class="form-grid">
              <el-form-item label="行业" required><el-input v-model="jobForm.industryType" maxlength="50" /></el-form-item>
              <el-form-item label="截止时间" required>
                <el-date-picker v-model="jobForm.deadline" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" />
              </el-form-item>
            </div>
          </section>
          <section class="form-section">
            <h3>薪资与地点</h3>
            <el-form-item label="工作城市" required><el-input v-model="jobForm.city" maxlength="50" /></el-form-item>
            <el-form-item label="薪资范围（元/月）" required>
              <div class="salary-range">
                <el-input-number v-model="jobForm.minSalary" aria-label="最低月薪" :min="0" :max="100000" :step="500" controls-position="right" />
                <span aria-hidden="true">–</span>
                <el-input-number v-model="jobForm.maxSalary" aria-label="最高月薪" :min="0" :max="100000" :step="500" controls-position="right" />
              </div>
            </el-form-item>
          </section>
          <section class="form-section">
            <el-form-item label="岗位要求" required>
              <el-input v-model="jobForm.requirements" type="textarea" :rows="6" maxlength="2000" show-word-limit />
            </el-form-item>
          </section>
        </el-form>
        <template #footer>
          <el-button :disabled="publishing" @click="publishVisible = false">取消</el-button>
          <el-button type="primary" :loading="publishing" @click="submitJobPublish">提交审核</el-button>
        </template>
      </el-dialog>
    </div>

    <!-- ================= 3. 辅导员/学生 视角：岗位大厅与内推 ================= -->
    <div v-if="canBrowse" class="role-box">
      <section class="job-browse">
        <span class="section-title">校园招聘与实习岗位大厅</span>
        <form class="search-form mt-4" @submit.prevent="searchStudentJobs">
          <el-input v-model="keyword" aria-label="岗位关键词" placeholder="搜索岗位名称、行业或技能" maxlength="100" clearable />
          <el-select v-model="city" aria-label="工作城市" placeholder="全部城市" filterable allow-create clearable>
            <el-option v-for="option in cityOptions" :key="option" :label="option" :value="option" />
          </el-select>
          <el-button class="search-submit" native-type="submit" :loading="jobsLoading">搜索</el-button>
        </form>
        <el-alert v-if="jobsFailed" title="岗位加载失败" type="error" :closable="false">
          <el-button link type="primary" @click="loadStudentJobs(failedCursor)">重试</el-button>
          <el-button v-if="failedCursor" link type="primary" @click="searchStudentJobs">重新搜索</el-button>
        </el-alert>
        <div v-loading="jobsLoading" class="student-job-results mt-4" :aria-busy="jobsLoading">
          <ul v-if="studentJobs.length" class="student-job-list">
            <li v-for="job in studentJobs" :key="job.id" class="student-job-card">
              <div class="student-job-content">
                <h3>{{ displayJobTitle(job.jobTitle) }}</h3>
                <div class="job-meta">
                  <el-tag v-if="job.city" type="info">{{ job.city }}</el-tag>
                  <el-tag v-if="job.industryType" type="info">{{ job.industryType }}</el-tag>
                </div>
              </div>
              <p v-if="job.minSalary != null && job.maxSalary != null" class="job-pay">
                {{ job.minSalary }}–{{ job.maxSalary }} <small>元/月</small>
              </p>
              <el-button plain type="primary" @click="jobDetail?.open(job)">查看详情</el-button>
            </li>
          </ul>
          <el-empty v-else-if="!jobsLoading && !jobsFailed && !nextCursor" description="暂无匹配岗位，试试放宽筛选">
            <el-button v-if="searchFilters.keyword || searchFilters.city" @click="clearStudentSearch">清除筛选</el-button>
          </el-empty>
        </div>
        <el-button v-if="nextCursor && !jobsFailed" class="mt-4" :loading="jobsLoading" @click="loadStudentJobs(nextCursor)">
          加载更多
        </el-button>
        <el-pagination v-if="!cursorMode && jobTotal > 10" v-model:current-page="jobPage" :page-size="10"
                       :total="jobTotal" layout="prev, pager, next" class="mt-4" />
      </section>
      <StudentJobDetail ref="jobDetail" />
    </div>
    <div v-if="hasPermission('job:recommend:push')" class="role-box">
      <el-card shadow="hover">
        <div class="header-flex">
          <span class="section-title">校园招聘与实习岗位大厅</span>
          <el-tag v-if="hasPermission('job:recommend:push')" type="warning">班级推送演示</el-tag>
        </div>
        <el-table :data="publicJobList" stripe class="mt-4" style="width: 100%">
          <el-table-column prop="company" label="企业名称" width="180" />
          <el-table-column prop="jobTitle" label="岗位名称" min-width="160" />
          <el-table-column label="薪资" width="170">
            <template #default="{ row }">{{ row.minSalary }} - {{ row.maxSalary }} 元/月</template>
          </el-table-column>
          <el-table-column prop="location" label="工作地点" width="120" />
          <el-table-column label="操作" width="160" align="center">
            <template #default="{ row }">
              <el-button v-if="hasPermission('job:recommend:push')" link type="primary" @click="pushToClass(row)">一键推给全班</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </div>
    <el-dialog v-model="historyVisible" title="岗位审核记录" width="min(660px, 94vw)">
      <el-table :data="jobHistory">
        <el-table-column label="操作" width="100">
          <template #default="{ row }">{{ reviewActions[row.action as JobReview['action']] }}</template>
        </el-table-column>
        <el-table-column prop="actorId" label="操作人 ID" width="100" />
        <el-table-column prop="reason" label="退回原因" min-width="155" />
        <el-table-column prop="createdAt" label="时间" min-width="150" />
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { hasPermission, hasAnyPermission } from '@/utils/permission'

import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { displayJobTitle } from '@/utils/workspacePresentation'
import { ElMessage, ElMessageBox } from 'element-plus'
import { getStudentJobs, getStudentJobsByCursor, type StudentJob } from '@/api/jobRecommendations'
import { auditJob, closeCounselorJob, createJob, editJob, getJobReviewHistory, getOwnJobs, getPendingJobs, type CommandOutcome, type JobForm, type JobReview, type ManagedJob } from '@/api/jobWorkflow'
import StudentJobDetail from './StudentJobDetail.vue'

const canBrowse = computed(() => hasPermission('job:post:view'))
const studentJobs = ref<StudentJob[]>([])
const jobDetail = ref<InstanceType<typeof StudentJobDetail>>()
const jobPage = ref(1)
const jobTotal = ref(0)
const jobsLoading = ref(false)
const jobsFailed = ref(false)
const cursorMode = ref<boolean | null>(null)
const nextCursor = ref<string>()
const failedCursor = ref<string>()
const route = useRoute()
const router = useRouter()
const keyword = ref(typeof route?.query?.keyword === 'string' ? route.query.keyword.slice(0, 100).trim() : '')
const city = ref('')
// TODO: Replace common city suggestions with the complete location catalogue when available.
const cityOptions = computed(() => [...new Set([
  '北京', '上海', '广州', '深圳', '杭州', '南京', '苏州', '成都', '武汉', '西安',
  ...studentJobs.value.flatMap(job => job.city ? [job.city] : [])
])])
const searchFilters = ref({ keyword: keyword.value, city: '' })
let loadSequence = 0

// 应用关键词和城市条件，清掉旧结果及游标，从第一页开始。
function searchStudentJobs() {
  searchFilters.value = { keyword: keyword.value.trim(), city: city.value?.trim() ?? '' }
  cursorMode.value = null
  nextCursor.value = undefined
  studentJobs.value = []
  jobTotal.value = 0
  if (jobPage.value === 1) void loadStudentJobs()
  else jobPage.value = 1
}

function clearStudentSearch() {
  keyword.value = ''
  city.value = ''
  searchStudentJobs()
}

async function loadStudentJobs(cursor?: string) {
  const sequence = ++loadSequence
  jobsLoading.value = true
  jobsFailed.value = false
  failedCursor.value = undefined
  try {
    // 有关键词就走搜索接口，无关键词就按普通列表分页。
    if (searchFilters.value.keyword) {
      const page = await getStudentJobsByCursor(searchFilters.value.keyword, searchFilters.value.city, cursor,
        cursorMode.value === false ? jobPage.value : undefined)
      // 忽略迟到的旧请求，避免覆盖最新搜索结果。
      if (sequence !== loadSequence) return
      cursorMode.value = page.cursorMode
      nextCursor.value = page.nextCursor ?? undefined
      jobTotal.value = page.total ?? 0
      studentJobs.value = cursor
        ? [...studentJobs.value, ...page.records]
        : page.records
      return
    }
    const page = await getStudentJobs(jobPage.value, searchFilters.value.keyword, searchFilters.value.city)
    if (sequence !== loadSequence) return
    studentJobs.value = page.records
    jobTotal.value = page.total
  } catch {
    if (sequence === loadSequence) {
      jobsFailed.value = true
      failedCursor.value = cursor
    }
  } finally {
    if (sequence === loadSequence) jobsLoading.value = false
  }
}

watch([canBrowse, jobPage], ([allowed]) => {
  if (allowed) void loadStudentJobs()
}, { immediate: true })


const canAudit = computed(() => hasPermission('job:post:audit'))
const canManage = computed(() => hasAnyPermission(['job:post:publish', 'job:post:edit']))
const adminAuditList = ref<ManagedJob[]>([])
const hrJobList = ref<ManagedJob[]>([])
const auditPage = ref(1)
const ownPage = ref(1)
const auditTotal = ref(0)
const ownTotal = ref(0)
const auditLoading = ref(false)
const ownLoading = ref(false)
const auditFailed = ref(false)
const ownFailed = ref(false)
const auditing = ref<number | null>(null)
const jobStatuses = { 0: '待审核', 1: '招聘中', 2: '已下线' }
let auditRequest = 0
let ownRequest = 0

// 分页加载待审核岗位供管理员处理。
async function loadAuditJobs() {
  if (!canAudit.value) return
  const requestId = ++auditRequest
  auditLoading.value = true
  auditFailed.value = false
  try {
    const result = await getPendingJobs(auditPage.value)
    if (requestId !== auditRequest || !canAudit.value) return
    auditTotal.value = result.total
    const lastPage = Math.max(1, Math.ceil(result.total / 10))
    if (auditPage.value > lastPage) {
      auditPage.value = lastPage
    } else {
      adminAuditList.value = result.records
    }
  } catch {
    if (requestId === auditRequest) auditFailed.value = true
  } finally {
    if (requestId === auditRequest) auditLoading.value = false
  }
}

async function loadOwnJobs() {
  if (!canManage.value) return
  const requestId = ++ownRequest
  ownLoading.value = true
  ownFailed.value = false
  try {
    const result = await getOwnJobs(ownPage.value)
    if (requestId !== ownRequest || !canManage.value) return
    hrJobList.value = result.records
    ownTotal.value = result.total
  } catch {
    if (requestId === ownRequest) ownFailed.value = true
  } finally {
    if (requestId === ownRequest) ownLoading.value = false
  }
}

watch([canAudit, auditPage], ([allowed]) => {
  if (allowed) void loadAuditJobs()
  else adminAuditList.value = []
}, { immediate: true })
watch([canManage, ownPage], ([allowed]) => {
  if (allowed) void loadOwnJobs()
  else hrJobList.value = []
}, { immediate: true })

// 提交通过或驳回结果，处理成功后刷新列表。
async function reviewJob(row: ManagedJob, decision: 1 | 2) {
  if (!canAudit.value || auditing.value !== null) return
  auditing.value = row.id
  try {
    let reason: string | undefined
    if (decision === 2 && row.publisherRole === 'COUNSELOR') {
      const result = await ElMessageBox.prompt('请输入退回原因', '退回岗位', {
        inputValidator: value => !!value?.trim() && value.trim().length <= 500 || '请填写 1–500 字的退回原因'
      })
      reason = result.value.trim()
    }
    if (!jobCommandSucceeded(await auditJob(row.id, decision, reason))) return
    ElMessage.success(decision === 1 ? '岗位审核通过' : row.publisherRole === 'COUNSELOR' ? '岗位已退回' : '岗位已驳回')
    await loadAuditJobs()
    if (canManage.value) void loadOwnJobs()
    if (canBrowse.value) void loadStudentJobs()
  } catch {
    // 请求拦截器已提示审核失败。
  } finally {
    auditing.value = null
  }
}

const historyVisible = ref(false)
const jobHistory = ref<JobReview[]>([])
const reviewActions: Record<JobReview['action'], string> = { SUBMITTED: '提交', RETURNED: '退回', APPROVED: '通过', CLOSED: '下架' }
async function showHistory(id: number) {
  try {
    jobHistory.value = await getJobReviewHistory(id)
    historyVisible.value = true
  } catch { /* 请求拦截器显示失败原因。 */ }
}
async function closePosting(id: number) {
  try {
    await ElMessageBox.confirm('下架后学生端将无法查看和投递。', '确认下架')
    await closeCounselorJob(id)
    ElMessage.success('岗位已下架')
    await loadOwnJobs()
    if (canBrowse.value) void loadStudentJobs()
  } catch { /* 取消不提交，下架失败由请求拦截器提示。 */ }
}

function jobCommandSucceeded(result: CommandOutcome) {
  if (result.status === 'PROCESSING') {
    ElMessage.warning('请求仍在处理，再次点击同一操作可查询结果')
    return false
  }
  if (result.status === 'FAILED') {
    ElMessage.error(result.failureMessage || '岗位操作失败')
    return false
  }
  return true
}

const publishVisible = ref(false)
const publishing = ref(false)
const editingId = ref<number | null>(null)
const jobForm = ref<JobForm>({
  jobTitle: '', industryType: '', city: '', minSalary: 3000, maxSalary: 6000, requirements: '', deadline: ''
})

// 新建时打开空表单，编辑时回填岗位并记住原 ID。
function openJobForm(job?: ManagedJob) {
  editingId.value = job?.id ?? null
  jobForm.value = {
    jobTitle: job?.jobTitle ?? '',
    industryType: job?.industryType ?? '',
    city: job?.city ?? '',
    minSalary: job?.minSalary ?? 3000,
    maxSalary: job?.maxSalary ?? 6000,
    requirements: job?.requirements ?? '',
    deadline: job?.deadline ?? ''
  }
  publishVisible.value = true
}

watch(() => route.query.publish, value => {
  if (value !== '1' || !hasPermission('job:post:publish')) return
  openJobForm()
  const { publish, ...query } = route.query
  void router.replace({ path: route.path, query })
}, { immediate: true })

// 校验岗位材料后，按有无岗位 ID 选择新建或修改。
async function submitJobPublish() {
  const id = editingId.value
  if (publishing.value || !hasPermission(id === null ? 'job:post:publish' : 'job:post:edit')) return
  const data = {
    ...jobForm.value,
    jobTitle: jobForm.value.jobTitle.trim(),
    industryType: jobForm.value.industryType.trim(),
    city: jobForm.value.city.trim(),
    requirements: jobForm.value.requirements.trim()
  }
  if (!data.jobTitle || !data.industryType || !data.city || !data.requirements || !data.deadline) {
    ElMessage.warning('请填写岗位名称、行业、工作城市、截止时间和岗位要求')
    return
  }
  if (data.minSalary == null || data.maxSalary == null || data.minSalary > data.maxSalary) {
    ElMessage.warning('请填写有效薪资，最低薪资不能高于最高薪资')
    return
  }

  publishing.value = true
  try {
    const result = id === null ? await createJob(data) : await editJob(id, data)
    if (!jobCommandSucceeded(result)) return
    publishVisible.value = false
    ElMessage.success('岗位已提交审核')
    if (id === null && ownPage.value !== 1) ownPage.value = 1
    else void loadOwnJobs()
    if (canAudit.value) void loadAuditJobs()
    if (id !== null && canBrowse.value) void loadStudentJobs()
  } catch {
    // 保留表单，便于修正后重试。
  } finally {
    publishing.value = false
  }
}

// 3. 学生与辅导员通用数据
const publicJobList = ref([
  { company: '华智未来科技', jobTitle: '前端开发实习生', minSalary: 4400, maxSalary: 6600, location: '北京' },
  { company: '腾讯科技', jobTitle: '全栈开发工程师', minSalary: 15000, maxSalary: 20000, location: '深圳' }
])
const pushToClass = (row: any) => ElMessage.success(`已将“${row.company} - ${row.jobTitle}”定向推送给全班！`)
</script>

<style scoped>
.job-container { display: grid; gap: var(--workspace-gap); }
.job-container > h1 { margin: 0; }
.role-box { min-width: 0; }
.mt-4 { margin-top: 16px; }
.header-flex { display: flex; flex-wrap: wrap; gap: 12px; justify-content: space-between; align-items: center; }
.search-form { display: grid; grid-template-columns: minmax(0, 2fr) minmax(115px, 1fr) auto; gap: 12px; }
.section-title { font-size: 18px; font-weight: 700; }
.student-job-results { min-height: 64px; }
.student-job-list { display: grid; gap: 12px; padding: 0; margin: 0; list-style: none; }
.student-job-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 16px;
  padding: 18px 20px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 12px;
}
.student-job-card:hover, .student-job-card:focus-within { border-color: var(--el-color-primary-light-5); background: var(--el-color-primary-light-9); }
.student-job-content h3 { margin: 0 0 8px; font-size: 17px; overflow-wrap: anywhere; }
.job-meta { display: flex; flex-wrap: wrap; gap: 8px; }
.job-pay { margin: 0; color: var(--warning-orange); font-size: var(--text-list); font-weight: 700; white-space: nowrap; }
.job-pay small { font-weight: 500; }
.publish-form { display: grid; gap: 12px; }
.form-section { padding: 16px; border: 1px solid var(--el-border-color-light); border-radius: 12px; }
.form-section h3 { margin: 0 0 12px; font-size: 15px; }
.form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.form-section > :last-child, .form-grid > :last-child { margin-bottom: 0; }
.form-section :deep(.el-date-editor.el-input) { width: 100%; }
.salary-range { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 10px; width: 100%; }
.salary-range :deep(.el-input-number) { width: 100%; }
@media (max-width: 600px) {
  .search-form, .form-grid { grid-template-columns: 1fr; }
  .student-job-card { grid-template-columns: minmax(0, 1fr) auto; padding: 14px; gap: 10px; }
  .student-job-content { grid-column: 1 / -1; }
  .student-job-card > .el-button { grid-column: 2; }
}
.job-browse .search-form { background: var(--surface); padding: var(--card-padding); border: 1px solid var(--workspace-panel-border); border-radius: var(--workspace-panel-radius); }
.search-submit { --el-button-bg-color: var(--ai-teal); --el-button-border-color: var(--ai-teal); --el-button-text-color: var(--title-color); }
.student-job-card { background: var(--surface); border-radius: var(--workspace-panel-radius); }
.student-job-card:hover { background: var(--surface); box-shadow: var(--card-hover-shadow); }
</style>
