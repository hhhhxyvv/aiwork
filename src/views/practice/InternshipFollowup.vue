<template>
  <el-alert v-if="error" :title="error" type="error" :closable="false" />
  <el-empty v-else-if="!rows.length" description="暂无已通过的实习申请" />
  <el-card v-for="row in rows" :key="row.placement.id" shadow="never" class="placement">
    <template #header>
      <strong>{{ row.placement.studentName }} · {{ row.placement.position }}</strong>
      <div>{{ row.placement.company }} · {{ row.placement.start }} 至 {{ row.placement.end }}</div>
    </template>
    <template v-if="mode === 'weekly'">
      <p v-if="row.missedWeeks.length">缺交记录 {{ row.missedWeeks.map(week => '第' + week + '周').join('、') }}</p>
      <el-button v-if="row.canSubmit" type="primary" @click="editWeekly(row)">填写周报</el-button>
      <el-empty v-if="!row.reports.length" description="暂无已交周报" :image-size="56" />
      <article v-for="report in row.reports" :key="report.id" class="entry">
        <strong>{{ report.week ? '第' + report.week + '周' : '历史周报' }}</strong>
        <el-tag>{{ logStatus[report.status] }}</el-tag>
        <el-tag v-if="row.missedWeeks.includes(report.week)" type="warning">补交</el-tag>
        <p>实际提交时间 {{ formatTime(report.submittedAt) }}</p>
        <p class="body">{{ report.content }}</p>
        <el-button v-if="report.attachmentName" link @click="download(row, report)">{{ report.attachmentName }}</el-button>
        <p v-if="report.returnedReason">打回原因 {{ report.returnedReason }}</p>
        <p v-if="report.status === 2">批阅评语 {{ report.comment }} · {{ report.score ?? '未评分' }}{{ report.score == null ? '' : ' 分' }}</p>
        <el-button v-if="row.canSubmit && report.week && report.status !== 2" @click="editWeekly(row, report)">修改周报</el-button>
        <template v-if="row.canReview && report.status === 1">
          <el-button @click="editReview(row, report, false)">批阅</el-button>
          <el-button @click="editReview(row, report, true)">打回重写</el-button>
        </template>
      </article>
    </template>
    <template v-else>
      <p>学生自评 20% · 企业评价 50% · 校方评价 30%</p>
      <p>{{ row.evaluation.final_score == null ? '暂未汇总' : '总分 ' + row.evaluation.final_score + ' 分' }}</p>
      <div class="ratings">
        <article v-for="party in parties" :key="party.code" class="entry">
          <strong>{{ party.code === 'MENTOR' && row.evaluation.mentor_score != null && !row.evaluation.mentor_evidence ? '历史企业评价' : party.label }}</strong>
          <p>{{ row.evaluation[party.score] == null ? '待评价' : row.evaluation[party.score] + ' 分' }}</p>
          <p class="body" v-if="row.evaluation[party.comment]">{{ row.evaluation[party.comment] }}</p>
          <template v-if="party.code === 'MENTOR' && row.evaluation.mentor_evidence">
            <p>代录人 {{ row.evaluation.mentor_recorder }} · {{ formatTime(row.evaluation.mentor_recorded_at) }}</p>
            <p class="body">来源 {{ row.evaluation.mentor_evidence }}</p>
          </template>
          <p v-if="party.code === 'MENTOR' && row.evaluation.mentor_score != null && !row.evaluation.mentor_evidence">历史记录未留存代录来源</p>
          <el-button v-if="party.code === 'STUDENT' ? row.canRateSelf : row.canRateSchool" @click="editRating(row, party)">填写评价</el-button>
        </article>
      </div>
    </template>
  </el-card>

  <el-dialog v-model="dialog" :title="title" width="560px">
    <el-form label-position="top">
      <el-form-item v-if="kind === 'weekly'" label="周次">
        <el-input-number v-model="week" :min="1" :disabled="!!editingId" />
      </el-form-item>
      <el-form-item v-if="kind === 'rating' || (kind === 'review' && !returned)" label="分数">
        <el-input-number v-model="score" :min="0" :max="100" :precision="kind === 'rating' ? 2 : 0" />
      </el-form-item>
      <el-form-item :label="kind === 'weekly' ? '周报正文' : returned ? '打回原因' : '评语'">
        <el-input v-model="content" type="textarea" :rows="4" />
      </el-form-item>
      <el-form-item v-if="kind === 'weekly'" label="附件（选填，PDF 或 DOCX，最多 1 MB）">
        <input type="file" accept=".pdf,.docx" :key="fileInputKey" @change="chooseAttachment" />
      </el-form-item>
      <el-form-item v-if="kind === 'rating' && partyCode === 'MENTOR'" label="来源依据（必填）">
        <el-input v-model="source" type="textarea" :rows="4" placeholder="填写企业书面评语原文，并注明材料名称和日期" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="dialog = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="save">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import request from '@/utils/request'

const props = defineProps<{ mode: 'weekly' | 'evaluations' }>()
type Weekly = { id: number; week: number; content: string; status: number; submittedAt: string; comment?: string; score?: number; returnedReason?: string; attachmentName?: string }
type Row = { placement: { id: number; studentName: string; position: string; company: string; start: string; end: string };
  reports: Weekly[]; missedWeeks: number[]; evaluation: Record<string, string | number | undefined>;
  canSubmit: boolean; canReview: boolean; canRateSelf: boolean; canRateSchool: boolean }
const rows = ref<Row[]>([])
const error = ref('')
const dialog = ref(false)
const saving = ref(false)
const title = ref('')
const content = ref('')
const source = ref('')
const score = ref<number>()
const week = ref(1)
const activeId = ref(0)
const editingId = ref(0)
const returned = ref(false)
const attachment = ref<File>()
const fileInputKey = ref(0)
const kind = ref<'weekly' | 'review' | 'rating'>('weekly')
const partyCode = ref('')
const logStatus: Record<number, string> = { 1: '已交 · 待批阅', 2: '已批阅 · 已锁定', 3: '打回重写' }
const parties = [
  { code: 'STUDENT', label: '学生自评', score: 'student_score', comment: 'student_summary' },
  { code: 'MENTOR', label: '企业评价（辅导员代录）', score: 'mentor_score', comment: 'mentor_comment' },
  { code: 'SCHOOL', label: '校方评价', score: 'school_score', comment: 'school_comment' }
]
const formatTime = (value?: string | number) => String(value || '').replace('T', ' ').slice(0, 19)
// 按当前标签页加载获批实习的周报或评价。
async function load() {
  try {
    rows.value = await request.get<unknown, Row[]>('/internship-followup/' + props.mode)
    error.value = ''
  } catch (reason) {
    error.value = reason instanceof Error ? reason.message : '读取实习数据失败'
  }
}
onMounted(load)

// 新建时填写周次，修改时回填原周报。
function editWeekly(row: Row, report?: Weekly) {
  kind.value = 'weekly'
  attachment.value = undefined
  fileInputKey.value++
  activeId.value = row.placement.id
  editingId.value = report?.id || 0
  title.value = report ? '修改周报' : '填写实习周报'
  returned.value = false
  week.value = report?.week || 1
  content.value = report?.content || ''
  dialog.value = true
}
// 打开批阅弹窗，区分正常评分和打回重写。
function editReview(row: Row, report: Weekly, sendBack: boolean) {
  kind.value = 'review'
  activeId.value = row.placement.id
  editingId.value = report.id
  returned.value = sendBack
  title.value = sendBack ? '打回重写' : '批阅实习周报'
  score.value = undefined
  content.value = ''
  dialog.value = true
}
// 按评价方回填已有分数和评语，企业评价还可填写来源。
function editRating(row: Row, party: typeof parties[number]) {
  kind.value = 'rating'
  activeId.value = row.placement.id
  returned.value = false
  title.value = party.label
  partyCode.value = party.code
  const current = row.evaluation[party.score]
  score.value = current == null ? undefined : Number(current)
  content.value = String(row.evaluation[party.comment] || '')
  source.value = String(row.evaluation.mentor_evidence || '')
  dialog.value = true
}
function chooseAttachment(event: Event) {
  attachment.value = (event.target as HTMLInputElement).files?.[0]
}
async function download(row: Row, report: Weekly) {
  try {
    const file = await request.get<unknown, Blob>(
      '/internship-followup/' + row.placement.id + '/weekly/' + report.id + '/attachment', { responseType: 'blob' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = report.attachmentName || '周报附件'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  } catch {
    // 请求拦截器显示错误。
  }
}
async function save() {
  if (saving.value) return
  saving.value = true
  const root = '/internship-followup/' + activeId.value
  try {
    // 按操作类型提交周报、批阅结果或三方评价。
    if (kind.value === 'weekly') {
      const form = new FormData()
      form.append('week', String(week.value))
      form.append('content', content.value)
      const file = attachment.value
      if (file) {
        if (file.size === 0 || file.size > 1024 * 1024 || !/\.(pdf|docx)$/i.test(file.name)) {
          ElMessage.error('请选择不超过 1 MB 的非空 PDF 或 DOCX 文件')
          return
        }
        if (!globalThis.crypto?.subtle) {
          ElMessage.error('请通过 HTTPS 或 localhost 上传附件')
          return
        }
        let digest: ArrayBuffer
        try {
          digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
        } catch {
          ElMessage.error('无法读取附件，请重新选择文件')
          return
        }
        form.append('attachment', file)
        form.append('sha256', Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join(''))
      }
      await request.post(root + '/weekly', form)
    }
    else if (kind.value === 'review') await request.post(root + '/weekly/' + editingId.value + '/review',
      { returnForRewrite: returned.value, comment: content.value, score: score.value })
    else await request.post(root + '/evaluation',
      { party: partyCode.value, score: score.value, comment: content.value, source: source.value })
    dialog.value = false
    ElMessage.success('已保存')
    await load()
  } catch {
    // 请求拦截器显示错误，保留表单。
  } finally { saving.value = false }
}
</script>

<style scoped>
.placement { margin-bottom: 18px; }
.entry { padding: 14px; margin-top: 12px; border: 1px solid #e8f0f0; border-radius: 14px; min-width: 0; }
.entry .el-tag { margin-left: 8px; }
.ratings { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.body { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
