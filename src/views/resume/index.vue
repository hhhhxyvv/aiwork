<template>
  <div class="resume-container">
    <h1 class="workspace-heading">简历中心</h1>
    <el-empty v-if="hasAnyPermission(['resume:candidate:invite','resume:candidate:reject']) && !hasPermission('resume:candidate:view')" description="已获得候选人操作权限；请配置候选人查看权限以选择记录。" />
    <el-empty v-if="hasPermission('student:archive:remind') && !hasAnyPermission(['student:list:view','student:warning:view'])" description="已获得建档提醒权限；请配置学生列表或预警查看权限以选择对象。" />
    <!-- ================= 1. HR 视角：应聘简历筛选池 ================= -->
    <div v-if="workspaceRole === 'hr' && hasPermission('resume:candidate:view')" class="hr-resume-view">
      <el-card shadow="hover">
        <template #header>
          <div class="header-box">
            <div>
              <span class="title">应聘候选人人才库</span>
              <span class="subtitle">AI 智能提取简历关键技能并计算人岗匹配度 (Match Score)</span>
            </div>
            <div class="actions">
              <el-input v-model="filterKeyword" placeholder="搜索技能(如Vue/Java)/院校" style="width: min(220px, 100%);" clearable />
            </div>
          </div>
        </template>

        <el-table :data="filteredApplicants" stripe style="width: 100%">
          <el-table-column prop="name" label="姓名" width="100" />
          <el-table-column prop="school" label="院校与学历" width="180" />
          <el-table-column prop="jobApplied" label="投递职位" width="140" />
          <el-table-column prop="matchScore" label="AI人岗匹配度" width="130" align="center">
            <template #default="{ row }">
              <el-progress
                :percentage="row.matchScore"
                :color="row.matchScore >= 80 ? '#67c23a' : '#e6a23c'"
              />
            </template>
          </el-table-column>
          <el-table-column prop="highlights" label="AI 提取优势亮点" min-width="260">
            <template #default="{ row }">
              <el-tag v-for="tag in row.tags" :key="tag" size="small" style="margin-right: 6px;">{{ tag }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="status" label="初筛状态" width="110" align="center">
            <template #default="{ row }">
              <el-tag v-if="row.status === 'invited'" type="success">已约面试</el-tag>
              <el-tag v-else-if="row.status === 'rejected'" type="info">已婉拒</el-tag>
              <el-tag v-else type="primary">新投递</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="简历操作" width="220" fixed="right" align="center">
            <template #default="{ row }">
              <el-button link type="primary" @click="previewPdf(row)">查看简历</el-button>
              <el-button v-permission="'resume:candidate:invite'" link type="success" :disabled="row.status !== 'pending'" @click="inviteInterview(row)">邀约</el-button>
              <el-button v-permission="'resume:candidate:reject'" link type="danger" :disabled="row.status !== 'pending'" @click="rejectResume(row)">淘汰</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-card>
    </div>

    <!-- ================= 2. 辅导员视角：班级建档率与督查（班级维度按字符串 className 筛选） ================= -->
    <el-empty v-if="workspaceRole === 'counselor' && !hasPermission('student:list:view')" description="当前账号缺少学生列表查看权限，请联系权限管理员。" />
    <div v-if="workspaceRole !== 'student' && hasPermission('student:list:view')" class="counselor-resume-view">
      <el-card shadow="hover">
        <template #header>
          <div class="header-box">
            <span class="title">班级毕业生简历建档数据库</span>
            <div class="actions">
              <span class="filter-label">按班级筛选：</span>
              <el-select v-model="selectedClassName" placeholder="全部班级" clearable style="width: 160px">
                <el-option v-for="c in classList" :key="c" :label="c" :value="c" />
              </el-select>
            </div>
          </div>
        </template>

        <el-alert v-if="archiveFailed" title="班级简历档案读取失败" type="error" :closable="false" />
        <el-table :data="filteredArchive" v-loading="archiveLoading" stripe style="width: 100%">
          <el-table-column prop="realName" label="姓名" width="100" />
          <el-table-column prop="className" label="班级" width="140" />
          <el-table-column prop="major" label="专业" min-width="160" />
          <el-table-column label="建档状态" width="120">
            <template #default="{ row }">{{ row.hasResume ? '已建档' : '未建档' }}</template>
          </el-table-column>
          <el-table-column prop="integrityScore" label="简历完整度" width="160">
            <template #default="{ row }">
              <el-progress
                v-if="row.integrityScore != null"
                :percentage="row.integrityScore"
                :color="row.integrityScore >= 80 ? '#67c23a' : '#e6a23c'"
              />
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>

        <div v-if="!archiveLoading && !archiveFailed" class="counselor-footer">
          <p>当前范围 {{ filteredArchive.length }} 人，已建档 {{ archivedCount }} 人，未建档 {{ filteredArchive.length - archivedCount }} 人。</p>
          <el-button v-permission="'student:archive:remind'" type="primary" plain disabled title="提醒接口暂未接入">一键督促未建档同学</el-button>
        </div>
      </el-card>
    </div>

    <!-- ================= 3. 学生视角：在线智能写简历（内容统一整合进 parsedContent） ================= -->
    <div v-if="workspaceRole === 'student' && hasAnyPermission(['student:profile:view','student:resume:edit','student:resume:upload','student:resume:download','student:resume:diagnose'])" class="student-resume-view">
      <PersonalArchive v-if="hasPermission('student:profile:view')" />
      <el-card shadow="hover">
        <template #header>
          <div class="header-box">
            <span class="title">我的求职简历</span>
            <el-button v-permission="'student:resume:diagnose'" class="resume-ai" :loading="diagnosing" :disabled="resumeBusy || resumeReadFailed" @click="handleDiagnose">AI 诊断与建议</el-button>
          </div>
        </template>

        <div class="resume-workbench">
          <div class="resume-editor" v-loading="loadingResume">
        <el-alert v-if="resumeReadFailed" title="简历读取失败" type="error" :closable="false">
          <el-button link type="primary" @click="loadMyResume">重试读取</el-button>
        </el-alert>
        <!-- 简历附件上传：从本地电脑选择 Word/PDF 文件，后端保存原件并自动解析内容 -->
        <div class="upload-section">
          <el-upload v-if="hasPermission('student:resume:upload')"
            drag
            accept=".doc,.docx,.pdf"
            :show-file-list="false"
            :disabled="resumeBusy || resumeReadFailed"
            :http-request="handleUploadFile"
          >
            <el-icon class="upload-icon"><UploadFilled /></el-icon>
            <div class="upload-text">
              {{ uploading ? '正在上传解析中...' : '点击或拖拽上传简历文件（Word .doc/.docx、PDF，20MB 以内）' }}
            </div>

          </el-upload>

          <!-- 已上传原件信息条 -->
          <div v-if="attachmentName" class="uploaded-file-bar">
            <el-icon><Document /></el-icon>
            <span class="file-name">{{ attachmentName }}</span>
            <el-tag size="small" type="success" effect="plain">原件已保存</el-tag>
            <el-button v-permission="'student:resume:download'" link type="primary" size="small" :loading="downloading" @click="handleDownloadFile">
              下载原件
            </el-button>
          </div>
        </div>

        <el-form v-if="hasAnyPermission(['student:profile:view','student:resume:edit'])" :disabled="resumeBusy || resumeReadFailed || !hasPermission('student:resume:edit')" label-position="top">
          <el-form-item label="简历标题">
            <el-input v-model="resumeForm.title" maxlength="100" placeholder="如：张同学-前端开发求职简历" />
          </el-form-item>
          <el-form-item label="简历模板">
            <el-radio-group v-model="resumeForm.templateCode">
              <el-radio-button value="classic">经典款</el-radio-button>
              <el-radio-button value="modern">简约款</el-radio-button>
              <el-radio-button value="tech">科技款</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-for="(label, key) in sectionLabels" :key="key" :label="label">
            <el-input v-model="sections[key]" type="textarea" :rows="3" />
          </el-form-item>
        </el-form>

        <el-form v-if="hasPermission('student:resume:diagnose')" :disabled="resumeBusy" label-position="top">
          <el-form-item label="目标岗位"><el-input v-model="targetJob" maxlength="64" /></el-form-item>
          <el-form-item label="岗位要求"><el-input v-model="requirements" type="textarea" maxlength="6000" placeholder="粘贴招聘说明中的任职要求" /></el-form-item>
        </el-form>
        <div class="student-actions resume-actions">
          <el-button v-permission="'student:resume:edit'" type="primary" :loading="saving" :disabled="resumeBusy || resumeReadFailed" @click="handleSaveResume">保存简历</el-button>
        </div>
          </div>
          <aside class="resume-preview" aria-label="简历预览与评分">
            <h3>简历预览</h3>
            <div class="resume-paper" :class="{ modern: resumeForm.templateCode === 'modern', tech: resumeForm.templateCode === 'tech' }">
              <h4 class="paper-title">{{ resumeForm.title || '简历标题' }}</h4>
              <div v-if="previewText.trim()" class="paper-sections">
                <template v-for="(label, key) in sectionLabels" :key="key">
                  <section v-if="sections[key].trim()" class="paper-section">
                    <h5>{{ label }}</h5>
                    <p>{{ sections[key] }}</p>
                  </section>
                </template>
              </div>
              <el-empty v-else description="暂无简历内容" :image-size="54" />
            </div>
            <div class="integrity-box">
              <span class="integrity-label">简历完整度</span>
              <el-progress class="integrity-bar" :percentage="integrityScore" color="var(--ai-teal)" />
            </div>
            <section v-if="report" class="resume-insights">
              <h3>AI 诊断与建议</h3>
              <strong>{{ report.overallScore }} 分</strong>
              <p>{{ report.suggestions }}</p>
            </section>
          </aside>
        </div>
      </el-card>

      <!-- AI 诊断报告弹窗（新契约：overallScore / strengths / shortcomings / suggestions） -->
      <el-dialog v-model="reportVisible" title="AI 简历诊断报告" width="min(640px, 94vw)">
        <div v-if="report" class="report-box">
          <div class="report-score">
            <span class="score-num">{{ report.overallScore }}</span>
            <div class="score-meta">
              <div class="score-label">综合评分</div>
              <div class="score-target">目标岗位：{{ report.targetJobName }}</div>
            </div>
          </div>
          <div class="report-section">
            <div class="section-title strengths">✅ 我的优势</div>
            <div class="section-content">{{ report.strengths }}</div>
          </div>
          <div class="report-section">
            <div class="section-title shortcomings">⚠️ 我的短板</div>
            <div class="section-content">{{ report.shortcomings }}</div>
          </div>
          <div class="report-section">
            <div class="section-title suggestions">💡 提升建议</div>
            <div class="section-content">{{ report.suggestions }}</div>
          </div>
        </div>
        <template #footer>
          <el-button type="primary" @click="reportVisible = false">我知道了</el-button>
        </template>
      </el-dialog>
    </div>
  </div>
</template>

<script setup lang="ts">
import PersonalArchive from './PersonalArchive.vue'
import { hasPermission, hasAnyPermission } from '@/utils/permission'
import { workspaceRole } from '@/utils/workspacePresentation'

import { ref, reactive, computed, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { UploadFilled, Document } from '@element-plus/icons-vue'
import type { UploadRequestOptions } from 'element-plus'
import { updateResume, diagnoseResume, uploadResume, getMyResume, downloadMyResume } from '@/api/resume'
import type { ResumeDTO, ResumeVO, DiagnosisResult } from '@/api/types'
import request from '@/utils/request'

const filterKeyword = ref('')

// HR 应聘库
const applicants = ref([
  { id: 1, name: '张同学', school: '软工 / 2026届本科', jobApplied: '前端开发实习生', matchScore: 92, tags: ['熟悉Vue3生态', '有软考中级', '全栈实训经验'], status: 'pending' },
  { id: 2, name: '李同学', school: '计算机 / 2026届本科', jobApplied: 'Java开发工程师', matchScore: 84, tags: ['熟悉微服务架构', '了解Redis缓存'], status: 'pending' },
  { id: 3, name: '王同学', school: '大数据 / 2026届本科', jobApplied: '前端开发实习生', matchScore: 61, tags: ['有基础但缺项目实战', 'JS语法熟练'], status: 'pending' }
])

const filteredApplicants = computed(() => {
  return applicants.value.filter(a => !filterKeyword.value || a.name.includes(filterKeyword.value) || a.school.includes(filterKeyword.value) || a.tags.some(t => t.includes(filterKeyword.value)))
})

const previewPdf = (row: any) => ElMessage.info(`正在打开 ${row.name} 的《个人简历_标准化排版.pdf》预览窗...`)
const inviteInterview = (row: any) => { row.status = 'invited'; ElMessage.success(`已向 ${row.name} 发送面试邀约通知短信与邮件！`) }
const rejectResume = (row: any) => { row.status = 'rejected'; ElMessage.info(`已标记为不合适并发送感谢信`) }

// ================= 辅导员：班级维度筛选（传字符串 className，不再传数字 classId） =================
// 下拉选项来自后端已返回的授权学生。
const classList = computed(() => [...new Set(archiveList.value.map(row => row.className).filter(Boolean))])
const selectedClassName = ref('')
interface ArchiveRow {
  studentId: number
  realName: string
  className: string
  major: string
  hasResume: boolean
  integrityScore: number | null
}
const archiveList = ref<ArchiveRow[]>([])
const archiveLoading = ref(false)
const archiveFailed = ref(false)
// 在已加载的学生中按选中班级精确筛选。
const filteredArchive = computed(() =>
  archiveList.value.filter(a => !selectedClassName.value || a.className === selectedClassName.value)
)
const archivedCount = computed(() => filteredArchive.value.filter(row => row.hasResume).length)

onMounted(async () => {
  if (workspaceRole.value === 'student' || !hasPermission('student:list:view')) return
  archiveLoading.value = true
  try {
    // 分页读取后端已授权的学生，收齐后再交给表格。
    const rows: ArchiveRow[] = []
    for (let pageNum = 1; ; pageNum++) {
      const page = await request.get<unknown, { records: ArchiveRow[]; total: number }>('/resume/counselor/students', {
        params: { pageNum, pageSize: 50 }
      })
      rows.push(...page.records)
      if (!page.records.length || rows.length >= page.total) break
    }
    archiveList.value = rows
  } catch {
    archiveFailed.value = true
  } finally {
    archiveLoading.value = false
  }
})

// ================= 学生：parsedContent 编辑 + integrityScore + AI 诊断 =================
/** 简历表单（新契约）：教育/项目等经历统一整合进 parsedContent，不再分散填写 */
const resumeForm = reactive<ResumeDTO>({
  title: '我的求职简历',
  parsedContent: '',
  templateCode: 'classic'
})
const sectionLabels = { education: '教育经历', projects: '项目经历', skills: '技能与证书', other: '其他经历与信息' }
const sections = reactive({ education: '', projects: '', skills: '', other: '' })
const targetJob = ref('')
const requirements = ref('')
const previewText = computed(() => Object.values(sections).filter(Boolean).join('\n\n'))
const serialized = () => previewText.value.trim() ? JSON.stringify(sections) : ''
function fillSections(raw: string) {
  Object.assign(sections, { education: '', projects: '', skills: '', other: '' })
  try {
    const data = JSON.parse(raw)
    if (data && typeof data === 'object' && !Array.isArray(data) &&
        Object.keys(data).every(key => Object.prototype.hasOwnProperty.call(sectionLabels, key) && typeof data[key] === 'string')) {
      for (const key of Object.keys(sections) as (keyof typeof sections)[]) sections[key] = data[key] ?? ''
      return
    }
  } catch { /* 历史简历也支持纯文本 */ }
  sections.other = raw
}
const integrityScore = ref(0)

// ================= 简历附件上传（本地 Word/PDF 文件 → 后端保存原件 + 解析文本） =================
const uploading = ref(false)
const downloading = ref(false)
const attachmentName = ref('')
const loadingResume = ref(workspaceRole.value === 'student' && hasPermission('student:profile:view'))
const resumeReadFailed = ref(false)
const saving = ref(false)
const diagnosing = ref(false)
const resumeBusy = computed(() => loadingResume.value || uploading.value || saving.value || diagnosing.value)

function applyResume(detail: ResumeVO) {
  resumeForm.title = detail.title || resumeForm.title
  fillSections(detail.parsedContent || '')
  resumeForm.parsedContent = serialized()
  if (detail.templateCode) resumeForm.templateCode = detail.templateCode
  integrityScore.value = detail.integrityScore ?? 0
  attachmentName.value = detail.attachmentName || ''
}

const handleUploadFile = async (options: UploadRequestOptions) => {
  if (!hasPermission('student:resume:upload') || resumeBusy.value || resumeReadFailed.value) return
  const file = options.file
  if (!/\.(pdf|docx?)$/i.test(file.name) || file.size > 20 * 1024 * 1024 || file.size === 0) {
    ElMessage.warning('请选择 20 MB 以内的 PDF 或 Word 简历')
    return
  }
  uploading.value = true
  try {
    const vo = await uploadResume(file)
    applyResume(vo)
    report.value = null
    ElMessage.success('简历文件上传成功，内容已自动解析到下方编辑框')
  } catch {
    // 请求拦截器已统一弹错
  } finally {
    uploading.value = false
  }
}

const handleDownloadFile = async () => {
  if (!hasPermission('student:resume:download') || !attachmentName.value || downloading.value) return
  downloading.value = true
  try {
    const blob = (await downloadMyResume()) as Blob
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = attachmentName.value
    a.click()
    URL.revokeObjectURL(url)
  } catch {
    // 请求拦截器已统一弹错
  } finally {
    downloading.value = false
  }
}

async function loadMyResume() {
  if (workspaceRole.value !== 'student' || !hasPermission('student:profile:view')) return
  loadingResume.value = true
  resumeReadFailed.value = false
  try {
    const detail = await getMyResume()
    if (detail) applyResume(detail)
  } catch {
    resumeReadFailed.value = true
  } finally {
    loadingResume.value = false
  }
}
onMounted(loadMyResume)

const handleSaveResume = async () => {
  if (!hasPermission('student:resume:edit') || resumeBusy.value || resumeReadFailed.value) return
  if (!resumeForm.title.trim()) return ElMessage.warning('请填写简历标题')
  saving.value = true
  try {
    const parsedContent = serialized()
    await updateResume({ ...resumeForm, title: resumeForm.title.trim(), parsedContent })
    resumeForm.parsedContent = parsedContent
    report.value = null
    ElMessage.success('简历保存成功')
    if (hasPermission('student:profile:view')) {
      const detail = await getMyResume(true).catch(() => null)
      if (detail) applyResume(detail)
    }
  } catch {
    // 请求拦截器已统一弹错，这里不再重复提示
  } finally {
    saving.value = false
  }
}

const reportVisible = ref(false)
const report = ref<DiagnosisResult | null>(null)
const handleDiagnose = async () => {
  if (!hasPermission('student:resume:diagnose') || resumeBusy.value || resumeReadFailed.value) return
  if (!serialized()) return ElMessage.warning('请先填写并保存简历内容')
  if (!targetJob.value.trim() || !requirements.value.trim()) return ElMessage.warning('请填写目标岗位和岗位要求')
  if (serialized() !== resumeForm.parsedContent) return ElMessage.warning('请先保存当前简历修改')
  diagnosing.value = true
  try {
    // 新契约响应：reportId / targetJobName / overallScore / strengths / shortcomings / suggestions
    report.value = await diagnoseResume(targetJob.value.trim(), requirements.value.trim())
    reportVisible.value = true
  } catch {
    // 请求拦截器已统一弹错
  } finally {
    diagnosing.value = false
  }
}
</script>

<style scoped>
.resume-container { min-width: 0; }
.header-box { flex-wrap: wrap; gap: 12px; display: flex; justify-content: space-between; align-items: center; }
.title { font-size: 16px; font-weight: bold; }
.subtitle { font-size: 12px; color: #909399; margin-left: 10px; }
.filter-label { font-size: 13px; color: #606266; margin-right: 6px; }

.counselor-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 16px; }
.counselor-footer p { margin: 0; color: #606266; font-size: 13px; }

.integrity-box { display: flex; align-items: center; gap: 12px; margin: 4px 0 16px; padding: 12px 16px; background: #f5f7fa; border-radius: 8px; }

/* 简历附件上传区 */
.upload-section { margin-bottom: 18px; }
.upload-section :deep(.el-upload-dragger) { padding: 22px 20px; }
.upload-icon { font-size: 40px; color: #3976bd; margin-bottom: 8px; }
.upload-text { font-size: 14px; color: #606266; }
.upload-sub { margin-top: 4px; font-size: 12px; color: #909399; }
.uploaded-file-bar { display: flex; align-items: center; gap: 8px; margin-top: 10px; padding: 8px 14px; background: #edf5ff; border: 1px solid #c8ddf6; border-radius: 8px; font-size: 13px; color: #3976bd; }
.uploaded-file-bar .file-name { font-weight: 600; max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.integrity-label { font-size: 13px; color: #606266; white-space: nowrap; }
.integrity-bar { flex: 1; }
.student-actions { display: flex; gap: 12px; }
.tip { margin: 12px 0 0; font-size: 12px; color: #909399; }

/* AI 诊断报告 */
.report-score { display: flex; align-items: center; gap: 16px; padding: 16px 20px; margin-bottom: 16px; background: linear-gradient(135deg, #548bc7 0%, #3976bd 100%); border-radius: 12px; color: #fff; }
.score-num { font-size: 44px; font-weight: 700; line-height: 1; }
.score-label { font-size: 14px; font-weight: 600; }
.score-target { font-size: 12px; opacity: 0.85; margin-top: 4px; }
.report-section { margin-bottom: 14px; }
.section-title { font-size: 14px; font-weight: 600; margin-bottom: 6px; }
.section-title.strengths { color: #67c23a; }
.section-title.shortcomings { color: #e6a23c; }
.section-title.suggestions { color: #3976bd; }
.section-content { padding: 10px 14px; background: #f5f7fa; border-radius: 8px; font-size: 13px; line-height: 1.8; color: #303133; white-space: pre-wrap; }
.resume-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.resume-actions :deep(.el-button + .el-button) { margin-left: 0; }
.resume-workbench { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: var(--workspace-gap); }
.resume-preview { min-width: 0; padding: var(--card-padding); border-radius: var(--workspace-panel-radius); background: var(--page-background); }
.resume-preview h3 { margin: 0 0 10px; font-size: var(--text-card); }
.resume-paper { background: var(--surface); min-height: 220px; max-height: 370px; overflow: auto; padding: var(--card-padding); border-radius: 10px; }
.resume-paper p, .resume-insights p { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.7; }
.resume-paper { container-type: inline-size; overflow-wrap: anywhere; }
.paper-title { margin: 0 0 1em; padding-bottom: .6em; border-bottom: 3px double currentColor; text-align: center; font: bold 1.45rem/1.4 Georgia, "Songti SC", SimSun, serif; }
.paper-sections { display: grid; gap: 1rem; }
.paper-section h5 { margin: 0 0 .35em; font-size: .94rem; }
.paper-section p { margin: 0; }
.modern .paper-title { text-align: left; border: 0; padding: 0; font-family: inherit; }
.modern .paper-section { display: grid; grid-template-columns: minmax(5em, 28%) minmax(0, 1fr); gap: .75em; border-top: 1px solid #cddbd9; padding-top: .8em; }
.modern .paper-section h5 { color: #21615d; }
.resume-paper.tech { background: #102337; color: #ecf4fa; }
.tech .paper-title { text-align: left; border: 0; padding: .15em .55em; border-left: 4px solid #57dfcd; font-family: ui-monospace, monospace; }
.tech .paper-sections { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; }
.tech .paper-section { background: #19344a; border: 1px solid #345569; padding: .75rem; border-radius: 5px; }
.tech .paper-section h5 { color: #87efdf; }
.tech .paper-section:only-child { grid-column: 1 / -1; }
@container (max-width: 300px) {
  .tech .paper-sections, .modern .paper-section { grid-template-columns: 1fr; }
}
.resume-preview .integrity-box { margin: 10px 0; padding-inline: 0; background: transparent; }
.resume-ai { color: var(--teal-text); background: var(--tint-teal); border-color: var(--ai-teal); }
.upload-section :deep(.el-upload-dragger) { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 12px; }
.upload-section .upload-icon { margin: 0; font-size: 22px; }
.upload-section .upload-text { margin: 0; }
@media (max-width: 900px) { .resume-workbench { grid-template-columns: minmax(0, 1fr); } }

.resume-editor :deep(.el-textarea__inner) { min-height: 320px !important; font-size: 16px; }
.resume-editor :deep(.el-upload-dragger) { padding: 12px 16px; border-radius: 14px; }
</style>
