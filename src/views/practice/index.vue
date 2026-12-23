<template>
  <div class="practice-page">
    <header class="page-header workspace-heading">
      <div>
        <h1>实习实践</h1>
      </div>
      <div class="header-actions">
        <!-- 学生才显示申报按钮 -->
        <el-button v-if="workspaceRole === 'student' && hasPermission('internship:apply:submit')" type="primary" @click="openApplication()">
          <el-icon><Plus /></el-icon> 提交新的实习申请
        </el-button>
      </div>
    </header>

    <!-- 顶部标签页切换 -->
    <el-tabs v-model="activeTab" class="practice-tabs">
      <el-tab-pane v-if="hasAnyPermission(['internship:apply:view','internship:apply:submit','internship:apply:audit'])" label="实习申请与审批流" name="applyFlow">
        <!-- 辅导员/管理员视角：审批大厅 -->
        <div v-if="hasPermission('internship:apply:audit')" class="approval-panel">
          <el-card shadow="never">
            <template #header>
              <div class="panel-header">
                <span>学生实习多级审批工作台</span>
                <el-tag type="warning">待您处理：{{ pendingList.length }} 笔</el-tag>
                <el-switch v-model="onlyPending" active-text="仅看待办" />
              </div>
            </template>
            <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" /><el-table :data="onlyPending ? pendingList : entries" stripe>
              <el-table-column prop="studentName" label="学生姓名" width="110" />
              <el-table-column prop="studentId" label="学号" width="110" />
              <el-table-column prop="company" label="实习单位" min-width="150" />
              <el-table-column prop="position" label="岗位" width="130" />
              <el-table-column prop="duration" label="实习起止周期" min-width="180" />
              <el-table-column prop="currentNode" label="当前审批节点" width="140">
                <template #default="{ row }">
                  <el-tag>{{ statusName(row.currentStatus) }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column label="多级审批操作" min-width="320">
                <template #default="{ row }">
                  <el-button v-if="row.canReview" v-permission="'internship:apply:audit'" type="success" size="small" @click="handlePassNode(row)">通过节点</el-button>
                  <el-button v-if="row.canReview" v-permission="'internship:apply:audit'" type="danger" size="small" plain @click="handleRejectNode(row)">退回学生</el-button>
                  <el-button v-if="row.canReview && row.currentNode === 'DEPT_ADMIN'" size="small" @click="handleRejectNode(row, 'ROLLBACK_PREV')">退回辅导员</el-button>
                  <el-button size="small" @click="selected = row">材料与记录</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
        </div>

        <div v-if="workspaceRole === 'student'" class="student-apply-panel">
          <el-alert v-if="loadError" :title="loadError" type="error" :closable="false" />
          <el-empty v-else-if="!entries.length" description="还没有实习申请">
            <el-button v-if="maySubmit" type="primary" @click="openApplication()">提交新的实习申请</el-button>
          </el-empty>
          <el-card v-for="row in entries" :key="row.id" shadow="never">
            <header class="internship-summary">
              <h3>{{ row.position }} · {{ row.company }}</h3>
              <el-tag>{{ statusName(row.currentStatus) }}</el-tag>
            </header>
            <p>申请编号 {{ row.id }} · {{ row.duration }}</p>
            <p v-if="row.lastReturn">最近退回原因：{{ row.lastReturn }}</p>
            <el-steps :active="step(row.currentStatus)" finish-status="success" align-center>
              <el-step title="提交申请" /><el-step title="辅导员审核" />
              <el-step title="院系审批" /><el-step title="审批完成" />
            </el-steps>
            <el-button @click="selected = row">审批记录</el-button>
            <el-button v-if="maySubmit && row.currentNode === 'STUDENT'" type="primary" @click="openApplication(row)">修改并重新提交</el-button>
          </el-card>
        </div>
        <!-- 企业 HR 视角：企业接收实习生名单 -->
        <div v-if="workspaceRole === 'hr' && hasPermission('internship:apply:view')" class="hr-panel">
          <el-card shadow="never">
            <template #header>
              <span>本公司在岗实习生管理</span>
            </template>
            <el-table :data="hrInternList" stripe>
              <el-table-column prop="name" label="实习生姓名" width="120" />
              <el-table-column prop="school" label="所在院系" min-width="160" />
              <el-table-column prop="post" label="岗位" width="140" />
              <el-table-column prop="startDate" label="入职日期" width="130" />
              <el-table-column prop="status" label="在职状态" width="110">
                <template #default>
                  <el-tag type="success">正常在岗</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </el-card>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="canFollowup && hasAnyPermission(['internship:log:view','internship:log:submit','internship:log:review'])"
        label="实习日志与周报批阅" name="logReport" lazy><InternshipFollowup mode="weekly" /></el-tab-pane>
      <el-tab-pane v-if="canFollowup && hasAnyPermission(['internship:evaluate:view','internship:evaluate:submit'])"
        label="校企三方综合评价汇总" name="evaluation" lazy><InternshipFollowup mode="evaluations" /></el-tab-pane>
    </el-tabs>

    <!-- 弹窗1：学生申报弹窗 -->
    <el-dialog v-model="applyDialogVisible" title="发起实习申报" width="min(560px, 94vw)">
      <el-form label-width="150px">
        <el-form-item label="企业名称">
          <el-select v-model="companyChoice" filterable :loading="companiesLoading"
                     placeholder="请选择企业或手动填写" style="width: 100%" @change="chooseCompany">
            <el-option v-for="company in companies" :key="company.id"
                       :label="company.companyName" :value="company.id" />
            <el-option label="其他企业（手动填写）" :value="manualCompany" />
          </el-select>
          <el-input v-if="companyChoice === manualCompany" v-model.trim="form.companyName"
                    maxlength="128" placeholder="请输入企业全称" style="margin-top: 8px" />
        </el-form-item>
        <el-form-item label="申报岗位">
          <el-select v-if="selectedCompany" v-model="jobChoice" filterable
                     placeholder="请选择实习岗位或手动填写" style="width: 100%" @change="chooseJob">
            <el-option v-for="job in selectedCompany.jobs" :key="job.id" :label="job.title" :value="job.id" />
            <el-option label="其他岗位（手动填写）" :value="manualJob" />
          </el-select>
          <el-input v-if="companyChoice === manualCompany || jobChoice === manualJob"
                    v-model.trim="form.jobTitle" maxlength="64" placeholder="请输入申报岗位名称"
                    :style="{ marginTop: selectedCompany ? '8px' : undefined }" />
          <span v-if="companyChoice === undefined">请先选择企业</span>
        </el-form-item>
        <el-form-item label="统一社会信用代码">
          <el-input v-model.trim="form.creditCode" maxlength="18" :readonly="Boolean(selectedCompany?.creditCode)"
                    placeholder="请输入 18 位企业统一社会信用代码" />
        </el-form-item>
        <el-form-item label="企业导师"><el-input v-model="form.mentorContact" maxlength="200" placeholder="姓名及联系方式（选填）" /></el-form-item>
        <el-form-item label="实习周期"><el-date-picker v-model="form.dates" value-format="YYYY-MM-DD" type="daterange" range-separator="至" start-placeholder="开始" end-placeholder="结束" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button v-permission="'internship:apply:submit'" @click="applyDialogVisible = false">取消</el-button>
        <el-button v-permission="'internship:apply:submit'" type="primary" :loading="saving" @click="handleApplySubmit">确认提交审批</el-button>
      </template>
    </el-dialog>

    <el-dialog :model-value="!!selected" title="申请材料与审批记录" width="620px" @close="closeApplication">
      <template v-if="selected">
        <p>申请编号 {{ selected.id }} · {{ selected.company }} · {{ selected.position }}</p>
        <p>{{ selected.duration }}</p>
        <p>企业统一社会信用代码：{{ selected.creditCode || '未填写' }}</p>
        <p v-if="selected.mentorContact">企业导师：{{ selected.mentorContact }}</p>
        <el-empty v-if="!selected.history.length" description="暂无审批记录" />
        <el-timeline v-else>
          <el-timeline-item v-for="record in selected.history" :key="record.id" :timestamp="record.operateTime">
            {{ nodeNames[record.operatorRole] || record.operatorRole }} · {{ actionNames[record.actionType] || record.actionType }} → {{ statusName(record.toStatus) }}
            <p v-if="record.comment">{{ record.comment }}</p>
          </el-timeline-item>
        </el-timeline>
      </template>
    </el-dialog>

  </div>
</template>

<script setup lang="ts">
import { hasPermission, hasAnyPermission } from '@/utils/permission'
import { workspaceRole } from '@/utils/workspacePresentation'

import { computed, onMounted, ref, watchEffect, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import InternshipFollowup from './InternshipFollowup.vue'
import request from '@/utils/request'
import { Plus } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'

const canFollowup = computed(() => ['student', 'counselor'].includes(workspaceRole.value))
const activeTab = ref('applyFlow')
watchEffect(() => {
  const tabs = [ ['applyFlow',['internship:apply:view','internship:apply:submit','internship:apply:audit']], ['logReport',['internship:log:view','internship:log:submit','internship:log:review']], ['evaluation',['internship:evaluate:view','internship:evaluate:submit']] ] as const
  const visible = tabs.filter(([tab,codes]) => (tab === 'applyFlow' || canFollowup.value) && hasAnyPermission(codes))
  if (!visible.some(([tab]) => tab === activeTab.value)) activeTab.value = visible[0]?.[0] || ''
})
const applyDialogVisible = ref(false)




type Materials = { companyName: string; jobTitle: string; mentorContact?: string; creditCode: string; startDate: string; endDate: string }
type Application = Materials & { id: number; currentStatus: number; currentNode: string }
type FlowRecord = { id: number; operatorRole: string; actionType: string; toStatus: number; comment?: string; operateTime: string }
type Entry = { application: Application; studentName: string; studentNo: string; history: FlowRecord[]; canReview: boolean }
type Row = Application & { company: string; position: string; duration: string; studentName: string; studentId: string; history: FlowRecord[]; canReview: boolean; lastReturn?: string }

const nodeNames: Record<string, string> = { COUNSELOR: '辅导员', DEPT_ADMIN: '院系管理员', STUDENT: '学生' }
const actionNames: Record<string, string> = { SUBMIT: '提交申请', APPROVE: '通过', ROLLBACK_PREV: '退回辅导员', REJECT_STUDENT: '退回学生' }
const statuses: Record<number, string> = { 10: '待辅导员初审', 20: '待院系终审', 30: '审批通过', 40: '退回学生', 41: '退回辅导员', 42: '退回学生' }
const statusName = (status: number) => statuses[status] || '未知状态'
const step = (status: number) => status === 30 ? 4 : status === 20 ? 2 : 1
const entries = ref<Row[]>([])
const pendingList = computed(() => entries.value.filter(row => row.canReview))
const selected = ref<Row>()
const onlyPending = ref(true)
const loadError = ref('')
const saving = ref(false)
const reviewing = ref(false)
const maySubmit = computed(() => hasPermission('internship:apply:submit'))
const form = ref({ companyName: '', jobTitle: '', mentorContact: '', creditCode: '', dates: [] as string[], id: undefined as number | undefined, submissionKey: '' })
type JobOption = { id: number; title: string }
type CompanyOption = { id: number; companyName: string; creditCode: string | null; jobs: JobOption[] }
const manualCompany = 'manual'
const manualJob = 'manual'
const companies = ref<CompanyOption[]>([])
const companyChoice = ref<number | typeof manualCompany>()
const jobChoice = ref<number | typeof manualJob>()
const companiesLoading = ref(false)
const selectedCompany = computed(() => companies.value.find(company => company.id === companyChoice.value))

function chooseCompany() {
  form.value.companyName = selectedCompany.value?.companyName ?? ''
  form.value.creditCode = selectedCompany.value?.creditCode ?? ''
  jobChoice.value = undefined
  form.value.jobTitle = ''
}

function chooseJob() {
  form.value.jobTitle = selectedCompany.value?.jobs.find(job => job.id === jobChoice.value)?.title ?? ''
}

async function loadCompanies() {
  if (companiesLoading.value) return
  companiesLoading.value = true
  try {
    companies.value = await request.get<unknown, CompanyOption[]>('/internship-apply/companies', {
      silentBusinessError: true
    })
  } catch {
    // The manual option stays available when the company directory cannot be loaded.
  } finally {
    companiesLoading.value = false
  }
}

// 加载当前账号可见的申请、审批记录和待处理标记。
async function loadApplications() {
  if (workspaceRole.value === 'hr' || !hasAnyPermission(['internship:apply:view','internship:apply:submit','internship:apply:audit'])) return
  try {
    const data = await request.get<unknown, Entry[]>('/internship-apply/workflow')
    entries.value = data.map(({ application: a, studentName, studentNo, history, canReview }) => ({
      ...a, company: a.companyName, position: a.jobTitle, duration: [a.startDate, a.endDate].filter(Boolean).join(' 至 '),
      studentName, studentId: studentNo, history, canReview, lastReturn: [...history].reverse().find(r => r.actionType === 'REJECT_STUDENT' || r.actionType === 'ROLLBACK_PREV')?.comment
    }))
    loadError.value = ''
  } catch (error) {
    loadError.value = error instanceof Error ? error.message : '读取实习申请失败'
  }
}

const route = useRoute()
const router = useRouter()
function closeApplication() {
  selected.value = undefined
  if (route.query.internship) {
    const query = { ...route.query }
    delete query.internship
    void router.replace({ query })
  }
}
async function openLinkedApplication() {
  const id = Number(route.query.internship)
  if (!id) return
  activeTab.value = 'applyFlow'
  await loadApplications()
  selected.value = entries.value.find(row => row.id === id)
  if (!selected.value && !loadError.value) ElMessage.warning('当前账号无法查看该申请')
}
onMounted(() => route.query.internship ? openLinkedApplication() : loadApplications())
watch(() => route.query.internship, openLinkedApplication)

// 新建时初始化表单，退回重提时回填原申请。
function openApplication(row?: Row) {
  form.value = { companyName: row?.companyName || '', jobTitle: row?.jobTitle || '',
    mentorContact: row?.mentorContact || '', creditCode: row?.creditCode || '', dates: row ? [row.startDate, row.endDate] : [],
    id: row?.id, submissionKey: crypto.randomUUID() }
  companyChoice.value = row ? manualCompany : undefined
  jobChoice.value = undefined
  applyDialogVisible.value = true
  void loadCompanies()
}

async function handleApplySubmit() {
  if (saving.value) return
  const { id, dates, ...material } = form.value
  if (!material.companyName.trim() || !material.jobTitle.trim() || !material.creditCode.trim() || dates?.length !== 2) {
    ElMessage.warning('请填写单位、岗位、企业信用代码和实习起止日期')
    return
  }
  const creditCode = material.creditCode.trim().toUpperCase()
  if (!/^[0-9A-HJ-NP-RTUW-Y]{18}$/.test(creditCode)) {
    ElMessage.warning('请输入有效格式的 18 位企业统一社会信用代码')
    return
  }
  material.creditCode = creditCode
  saving.value = true
  try {
    // 有申请 ID 就更新原申请，否则新建申请。
    await request.post(id ? '/internship-apply/' + id + '/resubmit' : '/internship-apply/submit',
      { ...material, startDate: dates[0], endDate: dates[1] })
    applyDialogVisible.value = false
    ElMessage.success('申请已提交，等待辅导员初审')
    await loadApplications()
  } catch {
    // 请求拦截器显示服务端原因，保留表单供重试。
  } finally { saving.value = false }
}

// 提交审批动作和意见，成功后刷新申请列表。
async function review(row: Row, action: string, comment?: string) {
  if (reviewing.value) return
  reviewing.value = true
  try {
    await request.post('/internship-apply/' + row.id + '/review', { action, comment })
    ElMessage.success('审批结果已保存')
    await loadApplications()
  } catch {
    // 请求拦截器显示审批失败原因。
  } finally { reviewing.value = false }
}
const handlePassNode = (row: Row) => review(row, 'APPROVE')
async function handleRejectNode(row: Row, action = 'REJECT_STUDENT') {
  try {
    const { value } = await ElMessageBox.prompt('请输入退回原因', actionNames[action], {
      inputValidator: (text) => !!text?.trim() && text.trim().length <= 500 || '请填写 1–500 字的原因'
    })
    await review(row, action, value)
  } catch {
    // 用户取消退回。
  }
}
// 企业实习生与评分
const hrInternList = ref([
  { name: '张子轩', school: '软件工程学院', post: 'Java后端实习生', startDate: '2026-07-01' },
  { name: '林依晨', school: '计算机科学学院', post: 'Web前端实习生', startDate: '2026-07-15' }
])

</script>

<style scoped>
.practice-page { padding: 8px 4px; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; }
.title { margin: 0 0 6px; font-size: 22px; color: #2c3e50; }
.subtitle { margin: 0; font-size: 13px; color: #909399; }
.header-actions { display: flex; align-items: center; gap: 12px; }
.panel-header { display: flex; justify-content: space-between; align-items: center; font-weight: 600; }
.log-card { border: 1px solid #ebeef5; border-radius: 8px; padding: 16px; margin-bottom: 16px; background: #fafbfc; }
.log-top { display: flex; justify-content: space-between; margin-bottom: 8px; font-weight: 600; color: #2c3e50; }
.log-date { font-size: 12px; color: #909399; font-weight: normal; }
.log-body { font-size: 14px; color: #606266; line-height: 1.6; margin-bottom: 12px; }
.log-reply { background: #fff; padding: 10px 14px; border-radius: 6px; border-left: 3px solid #409EFF; font-size: 13px; }
.reply-header { display: flex; justify-content: space-between; margin-bottom: 4px; color: #409EFF; font-weight: 600; }
.reply-date { font-size: 12px; color: #909399; font-weight: normal; }
.reply-box { display: flex; gap: 8px; margin-top: 6px; }
.internship-summary { display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; }
.internship-summary h3 { margin: 0 0 4px; font-size: var(--text-card); color: var(--title-color); }
.internship-meta { display: flex; flex-wrap: wrap; gap: 8px 16px; margin: 14px 0; color: var(--body-color); }
.internship-meta strong { color: var(--warning-orange); }
.internship-section-title { margin: 16px 0; }
.apply-info :deep(.el-step__head.is-success) { color: var(--ai-teal); border-color: var(--ai-teal); }
.evaluation-entry + .evaluation-entry { margin-top: var(--workspace-gap); padding-top: var(--workspace-gap); border-top: 1px solid var(--workspace-panel-border); }
.evaluation-scores { margin: 12px 0 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.evaluation-scores > div { padding: 12px; border-radius: 9px; background: var(--page-background); }
.evaluation-scores dd { margin: 5px 0 0; color: var(--title-color); font-weight: 700; }
</style>
