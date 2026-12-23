<template>
  <div class="dashboard-page" :class="{ 'counselor-presentation': currentRole === 'counselor', 'student-presentation': studentPresentation }">
    <header class="workspace-hero">
      <div class="hero-main">
        <p class="hero-date">{{ currentDate }}</p>
        <h1 v-if="studentPresentation">我的求职进度</h1>
        <template v-else>
          <h1>{{ roleText }}工作台</h1>
          <p class="hero-greeting">你好，{{ username }}</p>
        </template>
      </div>
      <!-- TODO: 接入报告导出 -->
      <el-button v-if="studentPresentation" type="primary" round disabled>导出报告</el-button>
      <el-button v-else-if="currentRole === 'hr' && hasPermission('job:post:publish') && canAccessPath('/job')" type="primary" round @click="$router.push({ path: '/job', query: { publish: '1' } })">发布岗位</el-button>
      <el-button v-else-if="currentRole === 'admin' && hasPermission('stat:dashboard:view')" type="primary" round :disabled="!statsReady" @click="exportEmploymentReport">导出就业报表</el-button>
    </header>


    <!-- 1. 学生视角工作台 -->
    <div v-if="studentPresentation" class="role-section" data-section="student-overview">
      <!-- 核心指标 -->
      <el-row :gutter="14" class="metric-row student-metrics">
        <el-col :xs="24" :sm="6">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-header">
              <span>简历完整度</span>
            </div>
            <div class="metric-value">{{ resumeScore ?? "—" }}<span v-if="resumeScore !== null" class="unit">分</span></div>
            <el-progress v-if="resumeScore !== null" :percentage="resumeScore" color="var(--ai-teal)" :show-text="false" />
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="6">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-header">
              <span>已投递岗位</span>
            </div>
            <div class="metric-value">{{ studentApplications?.length ?? '—' }}<span v-if="studentApplications" class="unit">份</span></div>
            <div v-if="studentApplications" class="metric-hint">{{ pendingInterviews }} 项已邀约面试</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="6">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-header">
              <span>AI 面试模拟</span>
            </div>
            <div class="metric-value">—</div>
            <div class="metric-hint">暂无已完成练习统计</div>
          </el-card>
        </el-col>
        <el-col :xs="24" :sm="6">
          <el-card shadow="hover" class="metric-card">
            <div class="metric-header">
              <span>实习申报状态</span>
            </div>
            <div class="metric-value status-text">—</div>
            <div class="metric-hint">暂无实习进度汇总</div>
          </el-card>
        </el-col>
      </el-row>

      <div v-if="studentPresentation" class="student-insights">
        <el-card shadow="never" class="activity-panel">
          <template #header><div class="insight-heading"><span>求职动态</span><span class="activity-period">当前投递进度</span></div></template>
          <el-empty v-if="!studentApplications" description="投递动态暂不可用" />
          <div v-else class="activity-bars" aria-label="各阶段投递数量">
            <div v-for="(step, index) in applicationStages" :key="step.label" class="activity-column">
              <div class="activity-track">
                <div class="activity-bar" :class="{ highlighted: index === applicationStage }"
                     :style="{ height: Math.max(5, (step.count / Math.max(1, applicationStages[0]?.count || 0)) * 100) + '%', animationDelay: index * 80 + 'ms' }">
                  <span>{{ step.count }}</span>
                </div>
              </div>
              <span>{{ step.label }}</span>
            </div>
          </div>
        </el-card>
        <section class="interview-reminder">
          <h2>面试提醒！</h2>
          <p v-if="studentApplications">{{ pendingInterviews }} 项已邀约面试</p>
          <p v-else>面试邀约暂不可用</p>
          <p>梳理岗位要求，提前练习项目介绍。</p>
          <el-button v-if="canAccessPath('/ai-interview')" round @click="$router.push('/ai-interview')">去准备</el-button>
        </section>
      </div>

    <StudentRecommendations v-if="hasPermission('job:post:view')" class="content-card recommendations-panel" />

      <!-- 投递进度跟踪表格 -->
      <el-card shadow="never" class="content-card">
        <template #header>
          <div class="card-header">
            <span>我的求职投递动态追踪</span>
          </div>
        </template>
        <el-empty v-if="!studentApplications?.length" :description="studentApplications ? '暂无投递记录' : '投递记录暂不可用'" />
        <ol v-else class="application-progress" aria-label="求职投递进度">
          <li v-for="(step, index) in applicationStages" :key="step.label"
              :class="{ reached: index < applicationStage, current: index === applicationStage }"
              :aria-current="index === applicationStage ? 'step' : undefined">
            <span class="application-node" aria-hidden="true"></span>
            <strong>{{ step.label }}</strong>
            <span>{{ step.count }} 份</span>
          </li>
        </ol>
        <ul class="application-list">
          <li v-for="item in studentApplications" :key="item.applicationId">
            <strong>{{ displayJobTitle(item.jobTitle) }}</strong>
            <el-tag type="info">{{ applicantStatus[item.status] ?? '状态待更新' }}</el-tag>
          </li>
        </ul>
      </el-card>
    </div>

    <div v-if="currentRole === 'counselor'" class="role-section" data-section="counselor-overview">
      <el-row :gutter="14" class="metric-row">
        <el-col v-for="metric in counselorMetrics" :key="metric.label" :span="6">
          <el-card shadow="never" class="metric-card">
            <div class="metric-header">{{ metric.label }}</div>
            <div class="metric-value">{{ metric.value }}</div>
            <div class="metric-hint">{{ metric.note }}</div>
          </el-card>
        </el-col>
      </el-row>
      <!-- 辅导员待审批列表快捷操作 -->
      <el-card v-if="hasPermission('internship:apply:audit')" shadow="never" class="content-card">
        <template #header>
          <div class="card-header">
            <span>待审批学生实习申请（辅导员一审）</span>
          </div>
        </template>
        <el-table :data="counselorOverview?.pending ?? []" :empty-text="counselorOverview ? '所带班级暂无待审批申请' : '待审批名单暂不可用'">
          <el-table-column prop="studentName" label="学生姓名" width="110" />
          <el-table-column prop="studentId" label="学号" width="120" />
          <el-table-column prop="company" label="实习企业" min-width="160" />
          <el-table-column prop="post" label="申报岗位" min-width="140" />
          <el-table-column prop="submitTime" label="提交时间" width="130" />
          <el-table-column label="操作" width="180" fixed="right">
            <template #default="{ row }">
              <el-button type="success" size="small" :disabled="reviewing" @click="handleReview(row.id, true)">通过</el-button>
              <el-button type="danger" size="small" plain :disabled="reviewing" @click="handleReview(row.id, false)">退回申请</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-card>

      <el-card shadow="never" class="content-card">
        <template #header>需要跟进的学生</template>
        <el-table :data="counselorOverview?.followUps ?? []" :empty-text="counselorOverview ? '所带班级暂无符合条件的跟进记录' : '跟进名单暂不可用'">
          <el-table-column prop="realName" label="姓名" min-width="100" />
          <el-table-column prop="className" label="班级" min-width="130" />
          <el-table-column label="原因" min-width="200">
            <template #default="{ row }">{{ row.reasons.join('；') }}</template>
          </el-table-column>
          <el-table-column label="跟进" width="135">
            <template #default>
            </template>
          </el-table-column>
        </el-table>
        <p class="metric-hint">汇总缺交周报、近 30 天无投递及有权限查看的面试低分记录。</p>
      </el-card>
      <el-card shadow="never" class="content-card">
        <template #header>三方实习评价</template>
        <el-table :data="counselorOverview?.evaluations ?? []" :empty-text="counselorOverview ? '所带班级暂无已获批实习' : '三方评价暂不可用'">
          <el-table-column prop="studentName" label="学生" min-width="110" />
          <el-table-column prop="company" label="实习企业" min-width="160" />
          <el-table-column label="提交情况" min-width="150">
            <template #default="{ row }">{{ row.missing.length ? row.missing.join('、') + '未提交' : '三方已提交' }}</template>
          </el-table-column>
          <el-table-column label="总分" width="90">
            <template #default="{ row }">{{ row.score ?? '—' }}</template>
          </el-table-column>
        </el-table>
      </el-card>
      <el-card shadow="never" class="content-card">
        <template #header>全班求职状态分布</template>
        <dl class="dashboard-distribution">
          <div v-for="item in counselorDistribution" :key="item.label"><dt>{{ item.label }}</dt><dd>{{ item.value }}</dd></div>
        </dl>
        <p class="metric-hint">学生按录用意向、实习中、求职中依次归类。需要关注人数可与前三项重叠。</p>
      </el-card>
    </div>

    <div v-if="currentRole === 'hr'" class="role-section" data-section="hr-overview">
      <el-row :gutter="14" class="metric-row">
        <el-col v-for="metric in hrMetrics" :key="metric.label" :span="6">
          <el-card shadow="never" class="metric-card">
            <div class="metric-header">{{ metric.label }}</div>
            <div class="metric-value">{{ metric.value }}</div>
          </el-card>
        </el-col>
      </el-row>
      <el-card v-if="hasPermission('resume:candidate:view')" shadow="never" class="content-card">
        <template #header>候选人投递</template>
        <el-table :data="applicants?.slice((applicantPage - 1) * 6, applicantPage * 6) ?? []" :empty-text="applicants === null ? '候选人数据未加载' : '当前没有候选人投递'">
          <el-table-column prop="realName" label="姓名" min-width="100" />
          <el-table-column prop="major" label="专业" min-width="125" />
          <el-table-column label="投递岗位" min-width="155"><template #default="{ row }">{{ displayJobTitle(row.jobTitle) }}</template></el-table-column>
          <el-table-column label="匹配度" width="90"><template #default>—</template></el-table-column>
          <el-table-column label="状态" width="130">
            <template #default="{ row }"><el-tag :type="row.status === 3 ? 'warning' : row.status === 4 ? 'success' : 'info'">{{ applicantStatus[row.status] ?? '状态未知' }}</el-tag></template>
          </el-table-column>
          <el-table-column label="操作" min-width="180">
            <template #default="{ row }">
              <el-button v-if="canAccessPath('/chat') && hasPermission('resume:candidate:invite')" link type="primary" @click="openCandidate(row.applicationId, 'invite')">邀约面试</el-button>
              <el-button v-if="canAccessPath('/chat')" link type="primary" @click="openCandidate(row.applicationId, 'resume')">查看简历</el-button>
              <el-button v-else-if="canAccessPath('/resume')" link type="primary" @click="$router.push('/resume')">简历中心</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-pagination v-if="(applicants?.length ?? 0) > 6" v-model:current-page="applicantPage" :page-size="6" :total="applicants?.length ?? 0" layout="prev, pager, next" />
        <p class="metric-hint">TODO · 候选人接口未返回匹配度。待面试按已邀请面试统计，Offer 按录用意向统计。</p>
      </el-card>
      <el-card shadow="never" class="content-card">
        <template #header><div class="card-header"><span>本企业岗位</span><el-button v-if="canAccessPath('/job')" link type="primary" @click="$router.push('/job')">岗位管理</el-button></div></template>
        <el-table :data="companyJobs?.slice((postingPage - 1) * 6, postingPage * 6) ?? []" :empty-text="companyJobs === null ? '企业岗位数据未加载或无查看权限' : '当前没有岗位'">
          <el-table-column label="岗位" min-width="160"><template #default="{ row }">{{ displayJobTitle(row.jobTitle) }}</template></el-table-column>
          <el-table-column prop="city" label="城市" min-width="110" />
          <el-table-column label="发布状态" width="125"><template #default="{ row }">{{ postingStatus[row.status] ?? '状态未知' }}</template></el-table-column>
          <el-table-column label="可见投递量" width="120"><template #default="{ row }">{{ applicants === null ? '—' : (applicantsByJob.get(row.id) ?? 0) }}</template></el-table-column>
        </el-table>
        <el-pagination v-if="(companyJobs?.length ?? 0) > 6" v-model:current-page="postingPage" :page-size="6" :total="companyJobs?.length ?? 0" layout="prev, pager, next" />
      </el-card>
    </div>

    <div v-if="currentRole === 'admin'" class="role-section" data-section="department-overview">
      <el-alert v-if="departmentFailed" type="warning" title="院系统计刷新失败，将自动重试" :closable="false" />
      <el-row :gutter="14" class="metric-row">
        <el-col v-for="metric in departmentMetrics" :key="metric.label" :span="6">
          <el-card shadow="never" class="metric-card">
            <div class="metric-header">{{ metric.label }}</div>
            <div class="metric-value">{{ metric.value }}</div>
            <div class="metric-hint">{{ metric.note }}</div>
          </el-card>
        </el-col>
      </el-row>
      <el-card shadow="never" class="content-card">
        <template #header>各专业就业率对比</template>
        <el-table :data="departmentOverview?.majors ?? []" :empty-text="departmentOverview ? '暂无专业数据' : departmentFailed ? '专业数据加载失败' : '正在加载专业数据'">
          <el-table-column prop="department" label="院系" min-width="130" />
          <el-table-column prop="major" label="专业" min-width="160" />
          <el-table-column prop="students" label="学生人数" width="100" />
          <el-table-column prop="offers" label="收到录用意向" width="120" />
          <el-table-column label="录用意向率" min-width="155">
            <template #default="{ row }"><el-progress :percentage="cohortRate(row.offers, row.students)" /></template>
          </el-table-column>
        </el-table>
      </el-card>
      <el-card shadow="never" class="content-card">
        <template #header>需要关注的班级与专业</template>
        <el-table :data="departmentOverview?.attention ?? []" :empty-text="departmentOverview ? '暂无需要关注的学生' : departmentFailed ? '关注数据加载失败' : '正在加载关注数据'">
          <el-table-column prop="department" label="院系" min-width="130" />
          <el-table-column prop="major" label="专业" min-width="160" />
          <el-table-column prop="className" label="班级" min-width="140" />
          <el-table-column prop="students" label="需关注人数" width="115" />
        </el-table>
      </el-card>
      <!-- 就业数据大屏统计（真实接口 GET /api/stat/dashboard：就业率 / 行业分布 / 薪资聚合） -->
      <el-card v-if="hasPermission('stat:dashboard:view')" shadow="never" class="content-card stats-card">
        <template #header>
          <div class="card-header">
            <span>就业数据统计</span>
            <el-tag :type="statsReady ? 'success' : 'info'">{{ statsRefreshFailed ? '刷新失败，等待重试' : statsLastUpdated ? '更新于 ' + statsLastUpdated : '正在加载' }}</el-tag>
          </div>
        </template>

        <div v-if="hasPermission('stat:snapshot:create')" class="snapshot-task">
          <el-button type="primary" :loading="snapshotSubmitting"
                     :disabled="snapshotTask?.status === 'QUEUED'" @click="submitSnapshot">
            生成统计快照
          </el-button>
          <span v-if="snapshotTask" role="status">{{ snapshotStatusLabels[snapshotTask.status] }}</span>
          <el-button v-if="snapshotPollFailed && snapshotTask?.status === 'QUEUED'"
                     link type="primary" @click="pollSnapshot">重新查询状态</el-button>
        </div>
        <el-row v-if="statsReady" :gutter="20">
          <el-col :xs="24" :md="7">
            <div class="stat-block">
              <div class="stat-title">毕业生去向</div>
              <div class="stat-line">毕业生 <b>{{ stats.totalGraduates }}</b> 人 · 已落实 <b>{{ stats.employedCount }}</b> 人</div>
              <el-progress :percentage="stats.employmentRate" status="success" />
            </div>
          </el-col>
          <el-col :xs="24" :md="9">
            <div class="stat-block">
              <div class="stat-title">行业分布</div>
              <p class="stat-line">有录用意向时按录用记录统计，其余按投递记录统计。</p>
              <el-empty v-if="!stats.industryDistribution.length" description="暂无行业样本" :image-size="42" />
              <div v-for="item in stats.industryDistribution" :key="item.name" class="metric-bar">
                <span>{{ item.name }} · {{ item.value }} 条</span>
                <el-progress :percentage="barPercent(item.value, stats.industryDistribution)" :show-text="false" />
              </div>
            </div>
          </el-col>
          <el-col :xs="24" :md="8">
            <div class="stat-block">
              <div class="stat-title">岗位薪资分布</div>
              <p class="stat-line">按岗位月薪区间的中点统计。</p>
              <el-empty v-if="!stats.salaryDistribution.some(item => item.value > 0)" description="暂无薪资样本" :image-size="42" />
              <template v-else>
                <div v-for="item in stats.salaryDistribution" :key="item.name" class="metric-bar">
                  <span>{{ item.name }} · {{ item.value }} 个岗位</span>
                  <el-progress :percentage="barPercent(item.value, stats.salaryDistribution)" :show-text="false" color="#428375" />
                </div>
              </template>
            </div>
          </el-col>
        </el-row>
      </el-card>


    </div>
    <el-empty v-if="!['student', 'counselor', 'hr', 'admin'].includes(currentRole)" description="当前角色没有统计看板" />

  </div>
</template>

<script setup lang="ts">
import { inject, ref, computed, watch, onUnmounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createStatSnapshotTask, getDashboardStats, getStatSnapshotTask, type StatSnapshotTask } from '@/api/stat'
import { canAccessPath, hasAnyPermission, hasPermission } from '@/utils/permission'
import { userSession } from '@/store/user'
import StudentRecommendations from '@/views/job/StudentRecommendations.vue'
import type { DashboardStats } from '@/api/types'
import type { ManagedJob } from '@/api/jobWorkflow'
import { getCompanyApplicants, getCompanyPostings, getCounselorOverview, getDepartmentOverview, reviewCounselorInternship, type CompanyApplicant, type CounselorOverview, type DepartmentOverview } from '@/api/workspaceDashboard'
import { displayJobTitle, workspaceDisplayName as username, workspaceRole as currentRole } from '@/utils/workspacePresentation'
import { useRouter } from 'vue-router'
import { listApplications, type Application } from '@/api/chat'


const router = useRouter()
const resumeScore = inject('workspaceResumeScore', ref<number | null>(null))
const studentPresentation = computed(() => currentRole.value === 'student' && hasPermission('student:profile:view'))

const roleLabels: Record<string, string> = {
  student: '学生',
  counselor: '辅导员',
  hr: '招聘',
  admin: '院系管理',
  permission_admin: '权限管理'
}

const roleText = computed(() => roleLabels[currentRole.value] || userSession.roles[0] || '就业')
const currentDate = computed(() => new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }))

const studentApplications = ref<Application[] | null>(null)
const countStudentApplications = (...statuses: number[]) =>
  studentApplications.value?.filter(item => statuses.includes(item.status)).length ?? 0
const pendingInterviews = computed(() => countStudentApplications(3))

const applicationStages = computed(() => [
  { label: '已投递', count: studentApplications.value?.length ?? 0 },
  { label: '已查看及后续', count: countStudentApplications(2, 3, 4) },
  { label: '已邀约面试', count: pendingInterviews.value },
  { label: '录用意向', count: countStudentApplications(4) }
])
const applicationStage = computed(() => applicationStages.value.reduce((last, step, index) => step.count ? index : last, -1))

// 2. 辅导员数据
const counselorOverview = ref<CounselorOverview | null>(null)
const reviewing = ref(false)
let dashboardSignal: AbortSignal
async function loadCounselor(signal: AbortSignal) {
  const result = await getCounselorOverview(signal)
  if (!signal.aborted) counselorOverview.value = result
}
async function handleReview(id: number, approve: boolean) {
  const signal = dashboardSignal
  reviewing.value = true
  try {
    const comment = approve
      ? (await ElMessageBox.confirm('通过后将送院系审批。', '确认通过'), '')
      : (await ElMessageBox.prompt('请输入退回原因', '退回实习申请', {
          inputValidator: value => !!value?.trim() && value.trim().length <= 500 || '请填写 1–500 字的退回原因'
        })).value.trim()
    if (signal.aborted) return
    await reviewCounselorInternship(id, approve, comment)
    ElMessage.success(approve ? '已送院系审批' : '已退回学生')
    await loadCounselor(signal)
  } catch (error) {
    if (error !== 'cancel' && error !== 'close' && !signal.aborted) {
      void loadCounselor(signal).catch(() => { counselorOverview.value = null })
    }
  } finally {
    reviewing.value = false
  }
}
const applicants = ref<CompanyApplicant[] | null>(null)
const companyJobs = ref<ManagedJob[] | null>(null)
const applicantPage = ref(1)
const postingPage = ref(1)
const applicantStatus: Record<number, string> = { 1: '待初筛', 2: '已查看', 3: '已邀约面试', 4: '已发录用意向', 5: '已结束' }
const postingStatus: Record<number, string> = { 0: '待审核', 1: '已发布', 2: '已下线' }
const counselorMetrics = computed(() => [
  { label: '待处理实习审批', value: counselorOverview.value?.pendingCount ?? '—', note: '所带班级待辅导员审批' },
  { label: '班级录用意向率', value: counselorOverview.value?.students ? (100 * counselorOverview.value.offers / counselorOverview.value.students).toLocaleString('zh-CN', { maximumFractionDigits: 1 }) + '%' : '—', note: '收到录用意向的学生数 ÷ 班级可见学生数' },
  { label: '实习周报未交', value: counselorOverview.value?.missingWeeks ?? '—', note: '获批实习每满 7 天应交一篇' },
  { label: '已完成三方评价', value: counselorOverview.value?.completedEvaluations ?? '—', note: '学生、企业、学校均已提交' }
])
const counselorDistribution = computed(() => [
  { label: '收到录用意向', value: counselorOverview.value?.offers ?? '—' },
  { label: '实习中', value: counselorOverview.value?.interning ?? '—' },
  { label: '求职中', value: counselorOverview.value?.seeking ?? '—' },
  { label: '需要关注', value: counselorOverview.value?.followUps.length ?? '—' }
])
const hrMetrics = computed(() => [
  { label: '已发布岗位', value: companyJobs.value?.filter(job => job.status === 1).length ?? '—' },
  { label: '收到简历', value: applicants.value?.length ?? '—' },
  { label: '待面试', value: applicants.value?.filter(row => row.status === 3).length ?? '—' },
  { label: '已发 Offer', value: applicants.value?.filter(row => row.status === 4).length ?? '—' }
])
const applicantsByJob = computed(() => {
  const totals = new Map<number, number>()
  for (const row of applicants.value ?? []) totals.set(row.jobId, (totals.get(row.jobId) ?? 0) + 1)
  return totals
})
const departmentOverview = ref<DepartmentOverview | null>(null)
const departmentFailed = ref(false)
const cohortRate = (offers: number, students: number) => students ? Math.round(10000 * offers / students) / 100 : 0
const departmentMetrics = computed(() => {
  const data = departmentOverview.value
  return [
    { label: '全院就业率', value: data?.students ? `${cohortRate(data.offers, data.students)}%` : '—', note: '按收到录用意向人数计算' },
    { label: '实习中', value: data?.interning ?? '—', note: '已获批且在实习期内，尚未收到录用意向' },
    { label: '求职中', value: data?.seeking ?? '—', note: '尚未收到录用意向，且当前未在实习' },
    { label: '需要关注', value: data?.needsAttention ?? '—', note: '周报缺交、近期无投递或有查看权限的面试预警' }
  ]
})

function openCandidate(applicationId: number, action: 'invite' | 'resume') {
  void router.push({ path: '/chat', query: { applicationId: String(applicationId), action } })
}
// ================= 就业数据大屏统计（GET /api/stat/dashboard） =================
// 统计未加载时显示零值与明确状态，不以演示数字冒充接口结果。
const statsReady = ref(false)
const statsLastUpdated = ref('')
const statsRefreshFailed = ref(false)

function barPercent(value: number, distribution: { value: number }[]) {
  const total = distribution.reduce((sum, item) => sum + item.value, 0)
  return total > 0 ? Math.round(value * 100 / total) : 0
}
const stats = ref<DashboardStats>({
  employmentRate: 0,
  totalGraduates: 0,
  employedCount: 0,
  industryDistribution: [],
  salaryDistribution: []
})

// 用当前看板数据生成 CSV，点击即可下载。
function exportEmploymentReport() {
  if (currentRole.value !== 'admin' || !hasPermission('stat:dashboard:view') || !statsReady.value) return
  const data = stats.value
  const csv = ['指标,数值', `毕业生人数,${data.totalGraduates}`, `录用意向人数（估算）,${data.employedCount}`,
    `就业率（录用意向口径）,${data.totalGraduates ? data.employmentRate + '%' : '无样本'}`].join('\r\n')
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = '院系就业报表.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const snapshotStatusLabels = { QUEUED: '等待生成', COMPLETED: '快照已保存', FAILED: '生成失败，可重新提交' }
const snapshotTask = ref<StatSnapshotTask>()
const snapshotSubmitting = ref(false)
const snapshotPollFailed = ref(false)
let snapshotTimer: ReturnType<typeof setTimeout> | undefined
let dashboardClosed = false
let snapshotRequestId: string | undefined
let snapshotAcceptedAt = 0

// 提交快照任务，拿到任务 ID 后开始查询状态。
async function submitSnapshot() {
  if (!hasPermission('stat:dashboard:view') || !hasPermission('stat:snapshot:create')
      || snapshotSubmitting.value || snapshotTask.value?.status === 'QUEUED') return
  snapshotSubmitting.value = true
  try {
    snapshotRequestId ??= crypto.randomUUID()
    snapshotTask.value = await createStatSnapshotTask(snapshotRequestId)
    snapshotRequestId = undefined
    snapshotAcceptedAt = Date.now()
    void pollSnapshot()
  } catch {
    // 请求拦截器显示提交失败原因。
  } finally {
    snapshotSubmitting.value = false
  }
}

// 等待中的任务继续轮询，查询失败时可继续查询。
async function pollSnapshot() {
  const task = snapshotTask.value
  if (dashboardClosed || task?.status !== 'QUEUED'
      || !hasPermission('stat:dashboard:view') || !hasPermission('stat:snapshot:create')) return
  snapshotPollFailed.value = false
  try {
    const status = await getStatSnapshotTask(task.id)
    if (dashboardClosed) return
    if (status) snapshotTask.value = status
    else if (Date.now() - snapshotAcceptedAt >= 30_000) {
      snapshotPollFailed.value = true
      return
    }
    if (!dashboardClosed && snapshotTask.value?.status === 'QUEUED') {
      snapshotTimer = setTimeout(pollSnapshot, 2000)
    }
  } catch {
    snapshotPollFailed.value = true
  }
}

onUnmounted(() => {
  dashboardClosed = true
  if (snapshotTimer !== undefined) clearTimeout(snapshotTimer)
})

watch([currentRole, () => userSession.revision], ([role], _, onCleanup) => {
  const controller = new AbortController()
  onCleanup(() => controller.abort())
  const { signal } = controller
  statsReady.value = false
  statsLastUpdated.value = ''
  statsRefreshFailed.value = false
  counselorOverview.value = null
  departmentOverview.value = null
  departmentFailed.value = false
  dashboardSignal = signal
  companyJobs.value = null
  applicants.value = null
  studentApplications.value = null
  applicantPage.value = 1
  postingPage.value = 1
  if (role === 'student') {
    void listApplications().then(result => {
      if (!signal.aborted) studentApplications.value = result
    }).catch(() => {})
  }
  if (role === 'admin' && hasPermission('stat:dashboard:view')) {
    // 院系管理员看板定时刷新，离开页面时停止。
    let refreshTimer: ReturnType<typeof setTimeout> | undefined
    signal.addEventListener('abort', () => clearTimeout(refreshTimer), { once: true })
    const refresh = async () => {
      try {
        if (document.visibilityState !== 'hidden' || !statsReady.value || !departmentOverview.value) {
          const [overview, dashboard] = await Promise.allSettled([getDepartmentOverview(signal), getDashboardStats(signal)])
          if (signal.aborted) return
          departmentFailed.value = overview.status === 'rejected'
          if (overview.status === 'fulfilled') departmentOverview.value = overview.value
          statsRefreshFailed.value = dashboard.status === 'rejected'
          if (dashboard.status === 'fulfilled') {
            stats.value = dashboard.value
            statsReady.value = true
            statsLastUpdated.value = new Date().toLocaleTimeString('zh-CN')
          }
        }
      } finally {
        if (!signal.aborted) refreshTimer = setTimeout(refresh, 30_000)
      }
    }
    void refresh()
  }
  if (role === 'counselor' && hasPermission('stat:dashboard:view')) {
    void loadCounselor(signal).catch(() => {})
  }
  if (role === 'hr') {
    if (hasAnyPermission(['job:post:publish', 'job:post:edit'])) {
      void getCompanyPostings(signal).then(result => {
        if (!signal.aborted) companyJobs.value = result
      }).catch(() => {})
    }
    if (hasPermission('resume:candidate:view')) {
      void getCompanyApplicants(signal).then(result => {
        if (!signal.aborted) applicants.value = result
      }).catch(() => {})
    }
  }
}, { immediate: true })

</script>

<style scoped>
.dashboard-distribution { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 0; }
.dashboard-distribution > div { background: var(--tint-teal); border-radius: 14px; padding: 14px; }
.dashboard-distribution dd { margin: 4px 0 0; color: var(--title-color); font-size: 24px; font-weight: 700; }
.dashboard-page {
  max-width: 1440px;
  margin-inline: auto;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 20px;
}
.dashboard-page > * { min-width: 0; }
.workspace-hero {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--workspace-gap);
  min-height: 72px;
  padding: 12px 18px;
  border: 1px solid var(--workspace-panel-border);
  border-radius: var(--workspace-panel-radius);
  background: linear-gradient(115deg, var(--tint-blue), #F4F9FF 65%, var(--tint-teal));
}
.hero-main { min-width: 0; }
.hero-date { margin: 0 0 4px; color: var(--body-color); font-size: var(--text-caption); }
.hero-main h1 { margin: 0; color: var(--title-color); font-size: var(--text-page); }
.hero-greeting { margin: 5px 0 0; color: var(--body-color); }
.student-presentation .workspace-hero { background: #fff; border: 0; padding-inline: 0; }
.metric-row { row-gap: var(--workspace-gap); margin-bottom: var(--workspace-gap); }
.student-metrics .metric-value { font-size: var(--text-metric); margin: 8px 0 5px; }
.student-metrics .status-text { font-size: 17px; color: var(--brand-blue); }
.recommendations-panel { margin-bottom: var(--workspace-gap); }
.application-progress {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0 0 15px;
  padding: 0;
  list-style: none;
}
.application-progress li { position: relative; display: grid; justify-items: center; gap: 5px; text-align: center; color: var(--body-color); }
.application-progress li:not(:last-child)::after { position: absolute; content: ''; top: 6px; left: calc(50% + 9px); width: calc(100% - 18px); height: 2px; background: var(--workspace-panel-border); }
.application-progress li.reached::after { background: var(--ai-teal); }
.application-progress li > span:last-child { font-size: var(--text-caption); color: var(--muted-color); }
.application-node { box-sizing: border-box; width: 14px; height: 14px; border: 2px solid var(--workspace-panel-border); border-radius: 50%; background: var(--surface); }
.reached .application-node { background: var(--ai-teal); border-color: var(--ai-teal); }
.current .application-node { border-color: var(--ai-teal); }
.application-list { list-style: none; padding: 0; margin: 0; }
.application-list li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto auto; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--workspace-panel-border); }
.application-list li > div { display: grid; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
.application-list li > div span { color: var(--body-color); font-size: var(--text-caption); }
@media (max-width: 520px) { .application-list li { grid-template-columns: 1fr 1fr; } }
.application-pay { color: var(--warning-orange); font-weight: 650; }
.snapshot-task {
  align-items: center;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 16px;
}
.metric-card {
  height: 100%;
  box-sizing: border-box;
  border-radius: 16px;
  border: 1px solid #ebeef5;
}
.metric-header {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: #606266;
}
.metric-value {
  font-size: clamp(27px, 3vw, 38px);
  letter-spacing: -0.04em;
  font-variant-numeric: tabular-nums;
  font-weight: 700;
  color: #2c3e50;
  margin: 12px 0 8px;
}
.metric-value .unit {
  font-size: 14px;
  font-weight: normal;
  color: #909399;
  margin-left: 4px;
}
.status-text {
  font-size: 18px;
  color: #409EFF;
}
.metric-hint {
  font-size: 12px;
  color: #909399;
}
.content-card {
  border-radius: 12px;
  border: 1px solid #ebeef5;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 600;
  color: #2c3e50;
}
.stats-card {
  margin-bottom: 24px;
}
.stat-block {
  padding: 4px 2px;
}
.stat-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  margin-bottom: 10px;
}
.stat-line {
  font-size: 13px;
  color: #909399;
  margin-bottom: 8px;
}
.stat-line b {
  color: #2c3e50;
}
.metric-bar { display: grid; gap: 4px; margin-block: 8px; font-size: 13px; }
.counselor-presentation > [data-section="counselor-overview"] { order: -1; }
.counselor-presentation > .workspace-hero { order: -2; }

.student-insights { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 14px; margin-block: 14px; }
.insight-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.activity-period { font-size: 14px; color: var(--body-color); font-weight: 400; }
.activity-bars { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; text-align: center; }
.activity-column { min-width: 0; font-size: 14px; color: var(--body-color); }
.activity-track { height: 104px; display: flex; align-items: end; justify-content: center; margin-bottom: 8px; border-bottom: 1px solid #e8f0f0; }
.activity-bar { position: relative; width: min(75%, 48px); border-radius: 8px 8px 0 0; background: #bfe6f5; transform-origin: bottom; animation: bar-grow .4s both ease-out; }
.activity-bar.highlighted { background: #ffd84d; }
.activity-bar span { position: absolute; top: 0; left: 50%; transform: translate(-50%, -100%); }
.interview-reminder { border-radius: 20px; background: linear-gradient(140deg, #dcefff, #bfe3ff); padding: 20px; color: var(--title-color); }
.interview-reminder h2 { font-size: 23px; margin: 0 0 12px; }
.interview-reminder p { margin: 0 0 10px; }
.interview-reminder :deep(.el-button) { background: #ffd84d; color: #16233f; border: 0; }
.student-metrics .status-text { color: var(--title-color); }
@keyframes bar-grow { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@media (prefers-reduced-motion: reduce) { .activity-bar { animation: none; } }
</style>
