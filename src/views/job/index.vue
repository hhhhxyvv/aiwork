<template>
  <div class="job-container">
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
          <el-table-column prop="jobTitle" label="岗位名称" min-width="150" />
          <el-table-column prop="publisherId" label="发布人 ID" width="100" />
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
              <el-button link type="danger" :disabled="auditing !== null" @click="reviewJob(row, 2)">驳回</el-button>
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
          <el-table-column prop="jobTitle" label="岗位名称" min-width="150" />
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
                {{ jobStatuses[row.status as ManagedJob['status']] }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column v-if="hasPermission('job:post:edit')" label="操作" width="90">
            <template #default="{ row }">
              <el-button link type="primary" @click="openJobForm(row)">修改</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="ownTotal > 10" v-model:current-page="ownPage" :page-size="10"
                       :total="ownTotal" layout="prev, pager, next" class="mt-4" />
      </el-card>

      <el-dialog v-model="publishVisible" :title="editingId === null ? '发布新岗位' : '修改岗位'" width="min(560px, 92vw)"
                 :show-close="!publishing" :close-on-click-modal="!publishing" :close-on-press-escape="!publishing">
        <el-form :model="jobForm" :disabled="publishing" label-width="90px">
          <el-form-item label="岗位名称" required><el-input v-model="jobForm.jobTitle" maxlength="100" /></el-form-item>
          <el-form-item label="行业" required><el-input v-model="jobForm.industryType" maxlength="50" /></el-form-item>
          <el-form-item label="工作城市" required><el-input v-model="jobForm.city" maxlength="50" /></el-form-item>
          <el-form-item label="薪资范围" required>
            <div class="salary-range">
              <el-input-number v-model="jobForm.minSalary" :min="0" :max="100000" :step="500" controls-position="right" />
              <span>–</span>
              <el-input-number v-model="jobForm.maxSalary" :min="0" :max="100000" :step="500" controls-position="right" />
              <span class="salary-unit">元/月</span>
            </div>
          </el-form-item>
          <el-form-item label="截止时间" required>
            <el-date-picker v-model="jobForm.deadline" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" />
          </el-form-item>
          <el-form-item label="岗位要求" required>
            <el-input v-model="jobForm.requirements" type="textarea" :rows="4" maxlength="2000" />
          </el-form-item>
        </el-form>
        <template #footer>
          <el-button :disabled="publishing" @click="publishVisible = false">取消</el-button>
          <el-button type="primary" :loading="publishing" @click="submitJobPublish">提交审核</el-button>
        </template>
      </el-dialog>
    </div>

    <!-- ================= 3. 辅导员/学生 视角：岗位大厅与内推 ================= -->
    <div v-if="canBrowse" class="role-box">
      <el-card shadow="hover">
        <span class="section-title">校园招聘与实习岗位大厅</span>
        <form class="search-form mt-4" @submit.prevent="searchStudentJobs">
          <el-input v-model="keyword" aria-label="岗位关键词" placeholder="搜索岗位名称、行业或技能" maxlength="100" clearable />
          <el-input v-model="city" aria-label="工作城市" placeholder="工作城市" maxlength="50" clearable />
          <el-button type="primary" native-type="submit" :loading="jobsLoading">搜索</el-button>
        </form>
        <el-alert v-if="jobsFailed" title="岗位加载失败" type="error" :closable="false">
          <el-button link type="primary" @click="loadStudentJobs">重试</el-button>
        </el-alert>
        <el-table v-loading="jobsLoading" :data="studentJobs" stripe class="mt-4" row-key="id" empty-text="没有匹配的在招岗位">
          <el-table-column prop="jobTitle" label="岗位名称" min-width="160" />
          <el-table-column prop="industryType" label="行业" min-width="100" />
          <el-table-column prop="city" label="工作地点" min-width="100" />
          <el-table-column label="操作" width="120">
            <template #default="{ row }">
              <el-button link type="primary" @click="jobDetail?.open(row)">查看详情</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="jobTotal > 10" v-model:current-page="jobPage" :page-size="10"
                       :total="jobTotal" layout="prev, pager, next" class="mt-4" />
      </el-card>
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
  </div>
</template>

<script setup lang="ts">
import { hasPermission, hasAnyPermission } from '@/utils/permission'

import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getStudentJobs, type StudentJob } from '@/api/jobRecommendations'
import { auditJob, createJob, editJob, getOwnJobs, getPendingJobs, type CommandOutcome, type JobForm, type ManagedJob } from '@/api/jobWorkflow'
import StudentJobDetail from './StudentJobDetail.vue'

const canBrowse = computed(() => hasPermission('job:post:view'))
const studentJobs = ref<StudentJob[]>([])
const jobDetail = ref<InstanceType<typeof StudentJobDetail>>()
const jobPage = ref(1)
const jobTotal = ref(0)
const jobsLoading = ref(false)
const jobsFailed = ref(false)
const keyword = ref('')
const city = ref('')
const searchFilters = ref({ keyword: '', city: '' })
let loadSequence = 0

function searchStudentJobs() {
  searchFilters.value = { keyword: keyword.value.trim(), city: city.value.trim() }
  if (jobPage.value === 1) void loadStudentJobs()
  else jobPage.value = 1
}

async function loadStudentJobs() {
  const sequence = ++loadSequence
  jobsLoading.value = true
  jobsFailed.value = false
  try {
    const page = await getStudentJobs(jobPage.value, searchFilters.value.keyword, searchFilters.value.city)
    if (sequence !== loadSequence) return
    studentJobs.value = page.records
    jobTotal.value = page.total
  } catch {
    if (sequence === loadSequence) jobsFailed.value = true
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

async function reviewJob(row: ManagedJob, decision: 1 | 2) {
  if (!canAudit.value || auditing.value !== null) return
  auditing.value = row.id
  try {
    if (!jobCommandSucceeded(await auditJob(row.id, decision))) return
    ElMessage.success(decision === 1 ? '岗位审核通过' : '岗位已驳回')
    await loadAuditJobs()
    if (canManage.value) void loadOwnJobs()
    if (canBrowse.value) void loadStudentJobs()
  } catch {
    // 请求拦截器已提示审核失败。
  } finally {
    auditing.value = null
  }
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
.job-container { padding: 20px; }
.mt-4 { margin-top: 16px; }
.header-flex { display: flex; justify-content: space-between; align-items: center; }
.search-form { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) auto; gap: 10px; }
@media (max-width: 600px) {
  .search-form { grid-template-columns: 1fr; }
}
.section-title { font-size: 16px; font-weight: bold; }
.sub-tip { font-size: 12px; color: #909399; margin-left: 10px; }
.salary-range { display: flex; align-items: center; gap: 6px; }
.salary-unit { color: #909399; font-size: 13px; }
</style>
