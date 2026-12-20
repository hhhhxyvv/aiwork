<template>
  <div class="interview-container">
    <h1 class="workspace-heading">{{ mode === 'simulation' ? 'AI 模拟面试' : '面试辅导' }}</h1>
    <template v-if="mode !== 'simulation'">
      <el-card v-if="hasPermission('interview:question:manage')" style="margin:16px 0">
        <template #header>模拟题库（本地演示）</template>
        <el-input v-model="questionDraft" type="textarea" :rows="4" placeholder="每行一个题目" />
        <el-button type="primary" @click="saveQuestions">保存本地题库</el-button>
      </el-card>
      <el-empty v-if="hasPermission('interview:candidate:review') && !hasPermission('interview:candidate:view')" description="已获得候选人复核权限；请配置候选人查看权限以选择记录。" />
      <el-empty v-if="hasAnyPermission(['interview:coaching:record','interview:training:remind','interview:ledger:export']) && !hasPermission('student:warning:view')" description="已获得帮扶操作权限；请配置学生预警查看权限以选择对象。" />
      <el-empty v-if="hasPermission('interview:supervision:send') && !hasPermission('interview:stats:view')" description="已获得督办权限；请配置面试统计查看权限以选择对象。" />
      <!-- ================= 1. 院系管理员：全院各专业 AI 面试学情与工作督办 ================= -->
      <div v-if="hasPermission('interview:stats:view')" class="role-box">
        <el-card shadow="hover">
          <template #header>
            <div class="header-flex">
              <div>
                <span class="section-title">全院各专业毕业生模拟面试学情诊断总览</span>
                <span class="sub-tip">监控各专业参训率、面试均分与辅导员帮扶台账落实度</span>
              </div>
              <el-button v-permission="'interview:supervision:send'" type="danger" plain @click="sendSupervisionOrder">一键下发学院重点督办令</el-button>
            </div>
          </template>
          <el-table :data="adminMajorStats" stripe style="width: 100%">
            <el-table-column prop="major" label="专业名称" width="160" />
            <el-table-column prop="counselor" label="辅导员" width="110" />
            <el-table-column prop="total" label="毕业生总数" width="110" align="center" />
            <el-table-column prop="rate" label="模考参训率" width="150">
              <template #default="{ row }">
                <el-progress :percentage="row.rate" :status="row.rate >= 80 ? 'success' : 'exception'" />
              </template>
            </el-table-column>
            <el-table-column prop="avgScore" label="平均分" width="110" align="center">
              <template #default="{ row }">
                <span :class="row.avgScore < 70 ? 'text-danger font-bold' : 'font-bold'">{{ row.avgScore }} 分</span>
              </template>
            </el-table-column>
            <el-table-column prop="warnCount" label="低分预警人数" width="120" align="center">
              <template #default="{ row }">
                <el-tag type="danger">{{ row.warnCount }} 人</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="taskRate" label="帮扶完成度" width="150">
              <template #default="{ row }">
                <el-progress :percentage="row.taskRate" :status="row.taskRate === 100 ? 'success' : 'warning'" />
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </div>

      <!-- ================= 2. 企业 HR：AI 校招视频初筛中心 ================= -->
      <div v-if="hasPermission('interview:candidate:view')" class="role-box">
        <el-card shadow="hover">
          <template #header>
            <div class="header-flex">
              <div>
                <span class="section-title">候选人 AI 视频初面评估库</span>
                <span class="sub-tip">AI 自动提取回答逐字稿、情绪分析与防作弊切片</span>
              </div>
            </div>
          </template>
          <el-table :data="hrCandidateList" stripe style="width: 100%">
            <el-table-column prop="name" label="姓名" width="100" />
            <el-table-column prop="school" label="毕业院校/专业" width="180" />
            <el-table-column prop="jobTitle" label="应聘岗位" width="140" />
            <el-table-column prop="aiScore" label="AI 胜任分" width="100" align="center">
              <template #default="{ row }">
                <el-tag :type="row.aiScore >= 80 ? 'success' : 'danger'">{{ row.aiScore }} 分</el-tag>
              </template>
            </el-table-column>
            <el-table-column prop="summary" label="AI 面评摘要" min-width="260" />
            <el-table-column prop="status" label="流程状态" width="110" align="center">
              <template #default="{ row }">
                <el-tag v-if="row.status === 'passed'" type="success">已发复试</el-tag>
                <el-tag v-else-if="row.status === 'rejected'" type="info">已淘汰</el-tag>
                <el-tag v-else type="primary">待复核</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="200" fixed="right" align="center">
              <template #default="{ row }">
                <el-button link type="primary" @click="previewVideo(row)">看切片</el-button>
                <el-button v-permission="'interview:candidate:review'" link type="success" :disabled="row.status !== 'pending'" @click="passCandidate(row)">发复试</el-button>
                <el-button v-permission="'interview:candidate:review'" link type="danger" :disabled="row.status !== 'pending'" @click="rejectCandidate(row)">淘汰</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </div>

      <!-- ================= 3. 辅导员：班级面试学情与帮扶台账 ================= -->
      <div v-if="workspaceRole === 'counselor' && hasAnyPermission(['student:warning:view','interview:stats:view'])" class="role-box">
        <el-card shadow="hover">
          <template #header>
            <div class="header-flex">
              <div>
                <span class="section-title">班级面试学情监控与帮扶台账</span>
                <span v-if="counselorParticipantCount !== null" class="sub-tip">参加练习 {{ counselorParticipantCount }} 人，低分预警 {{ counselorStudents.length }} 人</span>
              </div>
              <div>
                <el-button v-permission="'interview:training:remind'" type="primary" plain disabled title="催促接口暂未接入">一键催促未参训</el-button>
                <el-button v-permission="'interview:ledger:export'" type="success" disabled title="台账导出暂未接入">导出帮扶台账 (Excel)</el-button>
              </div>
            </div>
          </template>
          <el-table :data="counselorStudents" v-loading="counselorStatsLoading" stripe style="width: 100%" :empty-text="counselorEmptyText">
            <el-table-column prop="name" label="姓名" width="100" />
            <el-table-column prop="className" label="班级" width="150" />
            <el-table-column prop="avgScore" label="答题均分" width="110" align="center">
              <template #default="{ row }">
                <span>{{ row.avgScore == null ? '—' : row.avgScore + ' 分' }}</span>
              </template>
            </el-table-column>
            <el-table-column prop="lowCount" label="低于 60 分的答题轮数" min-width="180" />
            <el-table-column label="管理操作" width="140" align="center">
              <template #default="{ row }">
                <el-button v-permission="'interview:coaching:record'" link type="primary" disabled title="约谈接口暂未接入">一键约谈</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </div>

      <!-- ================= 4. 学生：真视频摄像头实战面试 ================= -->
    </template>
    <div v-if="workspaceRole === 'student' && mode !== 'management' && hasPermission('interview:practice:use')" class="role-box">
      <!-- 准备接通卡片 -->
      <div v-if="mode === 'simulation' && !isInterviewing" class="interview-preparation">
        <ol class="prep-steps" aria-label="面试进度">
          <li aria-current="step">面试准备</li><li>模拟问答</li><li>评估报告</li>
        </ol>
        <div class="prep-grid">
          <div class="prep-camera-column">
            <div class="prep-preview">
              <video v-show="cameraPreview" ref="previewVideoRef" autoplay playsinline muted></video>
              <span v-if="!cameraPreview">摄像头尚未开启</span>
            </div>
            <p class="prep-note">摄像头画面仅在本机预览</p>
          </div>
          <div class="prep-settings-column">
            <div class="prep-pet">
              <slot name="interviewer-avatar" :speaking="false" :mouth-open="0" :volume="0">
                <img class="interviewer-pet" :src="interviewerPetUrl" alt="AI 面试官桌宠" draggable="false" />
              </slot>
              <p>面试官会根据你的简历和练习岗位提问。</p>
            </div>
            <el-card shadow="never" class="prep-card">
              <h3>设备检查</h3>
              <div v-for="device in devices" :key="device.kind" class="prep-device">
                <span>{{ device.label }}</span>
                <el-tag :type="device.status === '正常' ? 'success' : device.status === '异常' ? 'danger' : 'info'">{{ device.status }}</el-tag>
                <template v-if="device.status === '异常'">
                  <span class="prep-note">{{ device.error }}</span>
                  <el-button link type="primary" :disabled="checking" @click="checkDevices([device])">重试</el-button>
                </template>
              </div>
              <el-button class="prep-full" :loading="checking" :disabled="starting" @click="checkDevices(devices)">检测设备</el-button>
              <div class="prep-options">
                <label for="practice-scene">面试场景</label>
                <select id="practice-scene" v-model="practiceScene" class="prep-job" :disabled="starting">
                  <option value="tech">技术岗</option>
                  <option value="management">管理岗</option>
                  <option value="general">综合素质</option>
                  <option value="resume">按简历与投递岗位练习</option>
                </select>
              </div>
              <div v-if="practiceScene === 'resume'" class="prep-options">
                <label for="practice-job">本次练习岗位</label>
                <select id="practice-job" v-model="selectedApplication" class="prep-job" :disabled="starting || jobsLoading">
                  <option :value="null">通用简历练习</option>
                  <option v-for="job in practiceJobs" :key="job.applicationId" :value="job.applicationId">{{ displayJobTitle(job.jobTitle) }}</option>
                </select>
                <p v-if="jobsLoading" class="prep-note">正在读取已投递岗位…</p>
                <p v-else-if="jobsFailed" class="prep-note">岗位读取失败 <el-button link type="primary" @click="loadPracticeJobs">重试</el-button></p>
                <p v-else-if="!practiceJobs.length" class="prep-note">你还没有投递岗位，可以先用简历练习。</p>
                <strong>{{ selectedApplication ? '出题依据：你的简历和岗位要求' : '出题依据：你的简历' }}</strong>
                <p v-if="resumeReady && resume?.integrityScore != null" class="prep-note">简历完整度 {{ resume.integrityScore }} 分</p>
                <p v-if="resumeLoading" class="prep-note">正在读取简历…</p>
                <p v-else-if="resumeFailed" class="prep-note">简历读取失败 <el-button link type="primary" @click="loadResume">重试</el-button></p>
                <p v-else-if="!resumeReady" class="prep-note">请先填写简历正文 <router-link to="/resume">去简历中心</router-link></p>
                <div class="prep-difficulty" role="group" aria-label="面试难度">
                  <button v-for="level in levels" :key="level" type="button" :disabled="starting" :aria-pressed="difficulty === level" @click="difficulty = level">{{ level }}</button>
                </div>
              </div>
              <div class="prep-voice">
                <label for="interview-voice">面试官音色</label>
                <div class="prep-voice-controls">
                  <select id="interview-voice" v-model="voicePreference" class="prep-job" :disabled="starting">
                    <option value="male">云希 · 男声</option>
                    <option value="female">晓晓 · 女声</option>
                  </select>
                  <el-button :disabled="starting" @click="previewVoice">{{ (speechLoading || isSpeaking) ? '停止试听' : '试听' }}</el-button>
                </div>
              </div>
              <el-button class="prep-full" type="primary" :loading="starting"
                         :disabled="(practiceScene === 'resume' && (!resumeReady || jobsLoading)) || checking || devices.some(device => device.status !== '正常')"
                         @click="startInterview">{{ starting ? (speechPreparation || '正在生成面试题…') : '开始模拟面试' }}</el-button>
              <el-button class="prep-full" :disabled="starting" @click="openHistory">历史练习</el-button>
            </el-card>
            <div class="prep-tips">
              <div><strong>环境安静</strong><p>减少背景噪音和干扰。</p></div>
              <div><strong>正对镜头</strong><p>确保面部居中、光线充足。</p></div>
              <div><strong>准备项目经历</strong><p>梳理你的职责和实际成果。</p></div>
            </div>
          </div>
        </div>
      </div>
      <div v-else-if="!isInterviewing" class="student-center">
        <el-card shadow="hover" class="student-card">
          <h2>🎯 AI 全真模拟视频面试 (学生实战)</h2>
          <p class="desc">点击下方按钮接通面试，系统将启动高清摄像头与麦克风，由 AI 面试官实时提问并生成诊断报告</p>
          <el-button v-permission="'interview:practice:use'" type="primary" size="large" @click="startInterview">接通面试 (开启音视频通话)</el-button>
        </el-card>
      </div>

      <Teleport v-else to="body" :disabled="mode !== 'simulation'">
        <section class="video-room" :class="{ 'video-room-fullscreen': mode === 'simulation' }" aria-label="AI 模拟面试通话">
          <header class="room-header">
            <strong>AI 模拟面试</strong>
            <span class="room-progress">第 {{ currentQuestionIndex + 1 }} / {{ questionList.length }} 题</span>
            <span class="room-timer">作答剩余 {{ countdown }} 秒</span>
          </header>

          <div class="room-stage">
            <video ref="videoRef" autoplay playsinline muted class="camera-stream" aria-label="你的摄像头画面"></video>
            <span class="room-self">你的画面</span>
            <div class="room-pet">
              <slot name="interviewer-avatar" :speaking="isSpeaking" :mouth-open="0" :volume="0">
                <img class="interviewer-pet" :src="interviewerPetUrl" alt="AI 面试官桌宠" draggable="false" />
              </slot>
              <span class="room-interviewer-status">{{ isSpeaking ? '面试官正在提问' : '面试官' }}</span>
            </div>
          </div>

          <footer class="room-footer" :class="{ 'room-footer--answer': mode === 'simulation' }">
            <div class="subtitle-box">
              <div class="sub-label">{{ speechLoading ? '正在生成语音…' : '面试官提问' }}</div>
              <div class="sub-text">{{ currentQuestion }}</div>
            </div>
            <div v-if="mode === 'simulation'" class="answer-panel">
              <el-input v-if="!currentScore" v-model="answerText" type="textarea" :rows="3"
                        maxlength="2000" show-word-limit aria-label="本题回答" placeholder="填写本题回答"
                        :disabled="scoring" />
              <div v-else class="feedback-box" aria-live="polite">
                <strong>{{ scoreSummary(currentScore) }}</strong>
                <div class="feedback-text">{{ currentScore.realtimeFeedback }}</div>
              </div>
            </div>
            <div class="ctrl-btns">
              <el-button v-if="mode === 'simulation'" :disabled="speechLoading || isSpeaking" @click="speakQuestion(currentQuestion, currentQuestionIndex, true)">重播提问</el-button>
              <el-button plain type="danger" :disabled="scoring" @click="mode === 'simulation' && answeredCount ? finishReport() : stopInterview()">结束并退出面试</el-button>
              <el-button v-if="mode === 'simulation' && !currentScore" type="primary"
                         :loading="scoring" :disabled="!answerText.trim()" @click="submitAnswer">提交本题</el-button>
              <el-button v-if="mode !== 'simulation' || currentScore" v-permission="'interview:practice:use'" type="primary" @click="nextQuestion">
                {{ currentQuestionIndex < questionList.length - 1 ? '下一题' : '完成面试，查看报告' }}
              </el-button>
            </div>
          </footer>
        </section>
      </Teleport>

      <el-dialog v-model="historyVisible" title="历史面试练习" width="min(760px, 94vw)" @closed="closeHistory">
        <div v-loading="historyLoading">
          <el-alert v-if="historyError" type="error" :title="historyError" :closable="false" />
          <template v-if="historyDetail">
            <el-button link type="primary" @click="historyDetail = null">返回场次</el-button>
            <div v-if="historyDetail.report" class="feedback-box">
              <h3>训练报告</h3>
              <strong>{{ scoreSummary(historyDetail.report) }}</strong>
              <p class="feedback-text">{{ historyDetail.report.realtimeFeedback }}</p>
            </div>
            <p v-else>本场尚未生成报告。</p>
            <el-empty v-if="!historyDetail.answers.length" description="本场暂无已评分的作答" />
            <article v-for="(answer, index) in historyDetail.answers" :key="answer.id" class="feedback-box">
              <h3>第 {{ index + 1 }} 题 · {{ answer.questionText }}</h3>
              <p class="feedback-text">{{ answer.studentAnswer }}</p>
              <strong>{{ scoreSummary(answer) }}</strong>
              <p class="feedback-text">{{ answer.realtimeFeedback }}</p>
            </article>
          </template>
          <template v-else>
            <el-table :data="historySessions" empty-text="暂无历史练习">
              <el-table-column label="面试场景">
                <template #default="{ row }">{{ sceneLabels[row.scenarioType] ?? row.scenarioType }}</template>
              </el-table-column>
              <el-table-column label="开始时间" min-width="160">
                <template #default="{ row }">{{ row.startTime?.replace('T', ' ') }}</template>
              </el-table-column>
              <el-table-column label="状态">
                <template #default="{ row }">{{ row.status === 2 ? '已生成报告' : row.status === 3 ? '已退出' : '未完成' }}</template>
              </el-table-column>
              <el-table-column label="操作">
                <template #default="{ row }">
                  <el-button link type="primary" :disabled="historyLoading" @click="loadHistoryDetail(row.id)">查看详情</el-button>
                </template>
              </el-table-column>
            </el-table>
            <el-pagination v-if="historyTotal > 10" layout="prev, pager, next" :total="historyTotal"
                           :page-size="10" :current-page="historyPage" :disabled="historyLoading"
                           @current-change="loadHistory" />
          </template>
        </div>
      </el-dialog>

      <!-- AI 面试评分报告（新契约：roundScore / logicScore / completenessScore / expressionScore / realtimeFeedback） -->
      <el-dialog v-model="reportVisible" title="AI 模拟面试评估报告" width="620px" :close-on-click-modal="false">
        <el-alert v-if="reportError" :title="reportError" type="error" :closable="false" show-icon />
        <p v-else-if="reportLoading">正在读取已保存的面试评分…</p>
        <template v-else-if="report">
          <div class="report-grid">
          <div class="score-card main">
            <div class="score-num">{{ report.roundScore }}</div>
            <div class="score-label">综合得分</div>
          </div>
          <div class="score-card">
            <div class="score-num">{{ report.logicScore }}</div>
            <div class="score-label">逻辑思维</div>
          </div>
          <div class="score-card">
            <div class="score-num">{{ report.completenessScore }}</div>
            <div class="score-label">作答完整度</div>
          </div>
          <div class="score-card">
            <div class="score-num">{{ report.expressionScore }}</div>
            <div class="score-label">语言表达</div>
          </div>
        </div>
        <div class="feedback-box">
          <div class="feedback-title">模型评分记录</div>
          <div class="feedback-text">{{ report.realtimeFeedback }}</div>
        </div>
        </template>
        <template #footer>
          <el-button v-if="reportError" :loading="reportLoading" @click="loadReport">重试读取报告</el-button>
          <el-button type="primary" @click="reportVisible = false">完成并退出</el-button>
        </template>
      </el-dialog>
    </div>
  </div>
</template>

<script setup lang="ts">
import { hasPermission, hasAnyPermission } from '@/utils/permission'
import { displayJobTitle, workspaceRole } from '@/utils/workspacePresentation'

import { computed, ref, onBeforeUnmount, onMounted, nextTick, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { finishInterview, getInterviewHistory, getInterviewHistoryDetail, submitInterviewAnswer, type InterviewHistorySession, type InterviewScene, getInterviewSpeech, type InterviewVoice, listInterviewPracticeJobs, prepareInterviewQuestions, type InterviewPracticeJob, type InterviewDifficulty } from '@/api/interview'
import { useRoute } from 'vue-router'
import { getMyResume } from '@/api/resume'
import type { InterviewRecord, ResumeVO } from '@/api/types'
import request from '@/utils/request'

const route = useRoute()
const { mode } = defineProps<{ mode?: 'simulation' | 'management' }>()


// 1. 管理员数据
const adminMajorStats = ref([
  { major: '计算机科学与技术', counselor: '王老师', total: 120, rate: 91, avgScore: 78.5, warnCount: 6, taskRate: 83 },
  { major: '大数据科学与技术', counselor: '赵老师', total: 85, rate: 64, avgScore: 68.4, warnCount: 14, taskRate: 42 }
])
const sendSupervisionOrder = () => ElMessage.warning('已向参训率落后的辅导员（赵老师）下达《重点就业帮扶督办单》！')

// 2. HR 数据
const hrCandidateList = ref([
  { name: '陈同学', school: '计科 / 本科', jobTitle: '前端实习生', aiScore: 88, summary: 'Vue3 与工程化熟练，STAR 逻辑清晰，推荐复试。', status: 'pending' },
  { name: '刘同学', school: '信管 / 本科', jobTitle: '产品助理', aiScore: 56, summary: '作答多次严重停顿，缺乏项目实战沉淀，匹配度较低。', status: 'pending' }
])
const previewVideo = (row: any) => ElMessage.info(`正在加载 ${row.name} 的面试回答高光切片视频与逐字稿...`)
const passCandidate = (row: any) => { row.status = 'passed'; ElMessage.success(`已向 ${row.name} 发送技术复试通知！`) }
const rejectCandidate = (row: any) => { row.status = 'rejected'; ElMessage.info(`已淘汰该候选人并归档至人才库`) }

// 3. 辅导员数据
interface CounselorWarning {
  realName: string | null
  className: string | null
  avgScore: number | null
  lowCount: number
}
const counselorWarnings = ref<CounselorWarning[]>([])
const counselorParticipantCount = ref<number | null>(null)
const counselorStatsLoading = ref(false)
const counselorEmptyText = computed(() => {
  if (!hasPermission('interview:stats:view')) return '当前账号缺少面试统计查看权限'
  if (counselorStatsLoading.value) return '正在加载面试统计'
  if (counselorParticipantCount.value === null) return '面试统计加载失败，请刷新重试'
  return '暂无达到预警条件的学生（至少两轮得分低于 60 分）'
})
const counselorStudents = computed(() => counselorWarnings.value.map(row => ({
  ...row, name: row.realName?.trim() || '未登记姓名'
})))
onMounted(async () => {
  if (workspaceRole.value !== 'counselor' || !hasPermission('interview:stats:view')) return
  counselorStatsLoading.value = true
  try {
    const result = await request.get<unknown, { participantCount: number; lowScoreStudents: CounselorWarning[] }>('/interview/counselor/stats')
    counselorWarnings.value = result.lowScoreStudents ?? []
    counselorParticipantCount.value = result.participantCount
  } catch {
    counselorParticipantCount.value = null
  } finally {
    counselorStatsLoading.value = false
  }
})

// ================= 4. 学生实战视频面试核心逻辑 =================
const isSpeaking = ref(false)
let speakingUtterance: SpeechSynthesisUtterance | null = null
const isInterviewing = ref(false)
const videoRef = ref<HTMLVideoElement | null>(null)
let mediaStream: MediaStream | null = null

// 题库与倒计时
const questionList = ref([
  '请简要用 1 分钟做个自我介绍，并重点说明你最熟悉的前端技术栈与亮点。',
  '在你的项目经历中，遇到的最大技术难题是什么？你是如何定位并解决的？',
  '谈谈你对 Vue3 响应式原理与组合式 API（Composition API）设计思想的理解。'
])
const questionDraft = ref(questionList.value.join('\n'))
function saveQuestions() {
  if (!hasPermission('interview:question:manage')) return
  const questions = questionDraft.value.split('\n').map(s => s.trim()).filter(Boolean)
  if (!questions.length) return ElMessage.warning('至少保留一道题目')
  questionList.value = questions; ElMessage.success('本地演示题库已更新，刷新页面后恢复')
}
const currentQuestionIndex = ref(0)
const currentQuestion = ref(questionList.value[0])
const countdown = ref(60)
let timer: any = null

const interviewerPetUrl = `${import.meta.env.BASE_URL}image/interviewer-pet.png`
const speechAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window
const voicePreference = ref<InterviewVoice>(window.localStorage.getItem('interview-voice-uri') === 'female' ? 'female' : 'male')
const speechLoading = ref(false)
const speechPreparation = ref('')
let speechRequest: AbortController | null = null
let questionAudio: HTMLAudioElement | null = null
let interviewSpeechSession: AbortController | null = null
const questionSpeech = new Map<number, Promise<string | null>>()

watch(voicePreference, value => {
  cancelSpeech()
  window.localStorage.setItem('interview-voice-uri', value)
})

function cancelSpeech() {
  speechRequest?.abort()
  speechRequest = null
  questionAudio?.pause()
  questionAudio = null
  speechLoading.value = false
  if (speakingUtterance) window.speechSynthesis.cancel()
  speakingUtterance = null
  isSpeaking.value = false
}

function resetQuestionSpeech() {
  interviewSpeechSession?.abort()
  interviewSpeechSession = null
  questionSpeech.clear()
}

function prepareQuestionSpeech(index: number) {
  const session = interviewSpeechSession
  const text = questionList.value[index]
  if (!session || !text) return
  const existing = questionSpeech.get(index)
  if (existing) return existing
  const pending = getInterviewSpeech(voicePreference.value, text, session.signal, true).catch(() => {
    if (interviewSpeechSession === session) questionSpeech.delete(index)
    return null
  })
  questionSpeech.set(index, pending)
  return pending
}

async function playInterviewSpeech(text: string, index?: number, retry = false) {
  const prepared = index === undefined ? undefined : questionSpeech.get(index)
  if (index !== undefined && !prepared && !retry) return
  const controller = new AbortController()
  speechRequest = controller
  speechLoading.value = true
  try {
    const wav = index === undefined
      ? await getInterviewSpeech(voicePreference.value, text, controller.signal)
      : await (prepared ?? prepareQuestionSpeech(index))
    if (controller.signal.aborted) return
    if (!wav) {
      ElMessage.warning('本题语音暂未生成，请点击重播提问重试')
      return
    }
    const audio = new Audio(`data:audio/wav;base64,${wav}`)
    questionAudio = audio
    audio.onended = () => {
      if (questionAudio !== audio) return
      questionAudio = null
      isSpeaking.value = false
    }
    audio.onerror = () => {
      if (questionAudio !== audio) return
      questionAudio = null
      isSpeaking.value = false
      ElMessage.warning('面试语音无法播放，请重试')
    }
    try {
      await audio.play()
      if (questionAudio === audio) isSpeaking.value = true
    } catch {
      if (questionAudio === audio) {
        questionAudio = null
        ElMessage.warning('面试语音无法播放，请点击重播提问重试')
      }
    }
  } catch {
    // 业务接口错误已由请求拦截器提示，题目文字继续显示。
  } finally {
    if (speechRequest === controller) {
      speechRequest = null
      speechLoading.value = false
    }
  }
}

function speakQuestion(text: string, index?: number, retry = false) {
  cancelSpeech()
  if (mode === 'simulation') {
    void playInterviewSpeech(text, index, retry)
    return
  }
  if (!speechAvailable) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'zh-CN'
  speakingUtterance = utterance
  utterance.onstart = () => {
    if (speakingUtterance === utterance) isSpeaking.value = true
  }
  const clearSpeaking = () => {
    if (speakingUtterance !== utterance) return
    speakingUtterance = null
    isSpeaking.value = false
  }
  utterance.onend = clearSpeaking
  utterance.onerror = event => {
    if (speakingUtterance !== utterance) return
    clearSpeaking()
    if (event.error !== 'canceled' && event.error !== 'interrupted') {
      ElMessage.warning('当前音色无法播放，请切换音色后重试')
    }
  }
  window.speechSynthesis.speak(utterance)
}

function previewVoice() {
  if (speechRequest || questionAudio) {
    cancelSpeech()
    return
  }
  speakQuestion('你好，欢迎参加模拟面试。请介绍一下你在最近一个项目中负责的工作。')
}

const levels = ['简单', '标准', '压力'] as const
const difficulty = ref<(typeof levels)[number]>('标准')
const difficultyCodes: Record<(typeof levels)[number], InterviewDifficulty> = {
  简单: 'easy',
  标准: 'standard',
  压力: 'pressure'
}
const resume = ref<ResumeVO | null>(null)
const resumeLoading = ref(false)
const resumeFailed = ref(false)
const resumeText = computed(() => resume.value?.parsedContent?.replace(/^【简历原件】[^\r\n]*/u, '').trim() ?? '')
const resumeReady = computed(() => Boolean(resumeText.value) && !resumeLoading.value && !resumeFailed.value)
async function loadResume() {
  resumeLoading.value = true
  resumeFailed.value = false
  try {
    resume.value = await getMyResume()
  } catch {
    resumeFailed.value = true
  } finally {
    resumeLoading.value = false
  }
}
const practiceJobs = ref<InterviewPracticeJob[]>([])
const selectedApplication = ref<number | null>(null)
const jobsLoading = ref(false)
const jobsFailed = ref(false)
async function loadPracticeJobs() {
  jobsLoading.value = true
  jobsFailed.value = false
  try {
    practiceJobs.value = await listInterviewPracticeJobs()
  } catch {
    jobsFailed.value = true
  } finally {
    jobsLoading.value = false
  }
}
watch(() => mode === 'simulation' && hasPermission('interview:practice:use'), allowed => {
  if (allowed) void loadPracticeJobs()
}, { immediate: true })
watch([practiceJobs, () => route.query.applicationId], ([jobs, id]) => {
  selectedApplication.value = typeof id === 'string'
    ? jobs.find(job => String(job.applicationId) === id)?.applicationId ?? null
    : null
})

type DeviceCheck = { kind: 'video' | 'audio'; label: string; status: string; error: string }
const devices = ref<DeviceCheck[]>([
  { kind: 'video', label: '摄像头', status: '待检测', error: '' },
  { kind: 'audio', label: '麦克风', status: '待检测', error: '' }
])
const checking = ref(false)
const starting = ref(false)
const practiceScene = ref<InterviewScene | 'resume'>('general')
const answerText = ref('')
const currentScore = ref<InterviewRecord | null>(null)
const scoring = ref(false)
const answeredCount = ref(0)

function scoreSummary(result: InterviewRecord) {
  return `综合 ${result.roundScore ?? '—'} · 逻辑性 ${result.logicScore ?? '—'} · 完整性 ${result.completenessScore ?? '—'} · 表达力 ${result.expressionScore ?? '—'}`
}

async function submitAnswer() {
  if (reportSessionId == null || !answerText.value.trim() || scoring.value || currentScore.value) return
  scoring.value = true
  try {
    currentScore.value = await submitInterviewAnswer(reportSessionId, currentQuestion.value, answerText.value.trim())
    answeredCount.value++
  } catch {
    // 请求拦截器展示错误，保留本题回答以便重试。
  } finally {
    scoring.value = false
  }
}

const sceneLabels: Record<string, string> = { TECH: '技术岗', MANAGEMENT: '管理岗', GENERAL: '综合素质' }
const historyVisible = ref(false)
const historyLoading = ref(false)
const historyError = ref('')
const historySessions = ref<InterviewHistorySession[]>([])
const historyPage = ref(1)
const historyTotal = ref(0)
const historyDetail = ref<Awaited<ReturnType<typeof getInterviewHistoryDetail>> | null>(null)
let historyRequest = 0

function openHistory() {
  historyVisible.value = true
  void loadHistory(1)
}

function closeHistory() {
  historyRequest++
  historyDetail.value = null
  historyLoading.value = false
}

async function readHistory(load: (isCurrent: () => boolean) => Promise<void>) {
  const version = ++historyRequest
  const isCurrent = () => version === historyRequest && historyVisible.value
  historyLoading.value = true
  historyError.value = ''
  try {
    await load(isCurrent)
  } catch {
    if (isCurrent()) historyError.value = '历史练习读取失败，请重试。'
  } finally {
    if (isCurrent()) historyLoading.value = false
  }
}

function loadHistory(page: number) {
  return readHistory(async isCurrent => {
    const result = await getInterviewHistory(page)
    if (!isCurrent()) return
    historyPage.value = page
    historyTotal.value = result.total
    historySessions.value = result.records
  })
}

function loadHistoryDetail(id: number) {
  return readHistory(async isCurrent => {
    const result = await getInterviewHistoryDetail(id)
    if (isCurrent()) historyDetail.value = result
  })
}
const cameraPreview = ref<MediaStream | null>(null)
const previewVideoRef = ref<HTMLVideoElement | null>(null)
let disposed = false
function releasePreview() {
  cameraPreview.value?.getTracks().forEach(track => track.stop())
  cameraPreview.value = null
  if (previewVideoRef.value) previewVideoRef.value.srcObject = null
}
watch(() => mode === 'simulation' && hasPermission('interview:practice:use') && hasPermission('student:profile:view'), allowed => {
  if (allowed) void loadResume()
}, { immediate: true })
async function checkDevices(selection: DeviceCheck[]) {
  if (checking.value || starting.value) return
  checking.value = true
  for (const device of selection) {
    if (disposed || !hasPermission('interview:practice:use')) break
    device.status = '检测中'
    device.error = ''
    if (device.kind === 'video') releasePreview()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ [device.kind]: true })
      if (disposed || !hasPermission('interview:practice:use')) {
        stream.getTracks().forEach(track => track.stop())
        break
      }
      if (device.kind === 'video' && previewVideoRef.value) {
        cameraPreview.value = stream
        previewVideoRef.value.srcObject = stream
      } else {
        stream.getTracks().forEach(track => track.stop())
      }
      device.status = '正常'
    } catch (error) {
      device.status = '异常'
      device.error = error instanceof DOMException && error.name === 'NotAllowedError' ? '请允许浏览器访问设备' : '设备不可用，请检查连接'
    }
  }
  checking.value = false
}
watch(() => hasPermission('interview:practice:use'), allowed => { if (!allowed) releasePreview() })

// 开启面试与摄像头
const startInterview = async () => {
  if (!hasPermission('interview:practice:use')) return
  if (mode === 'simulation') {
    if (starting.value || checking.value || (practiceScene.value === 'resume' && (jobsLoading.value || !resumeReady.value)) || devices.value.some(device => device.status !== '正常')) return
    starting.value = true
    cancelSpeech()
    try {
      const questions = await prepareInterviewQuestions(selectedApplication.value, difficultyCodes[difficulty.value],
        practiceScene.value === 'resume' ? undefined : practiceScene.value)
      if (disposed || !hasPermission('interview:practice:use')) {
        starting.value = false
        return
      }
      if (!Array.isArray(questions) || questions.length < 2 || questions.length > 5) {
        ElMessage.error('暂时没有可用的面试题，请重试')
        starting.value = false
        return
      }
      questionList.value = questions.map(question => question.text)
      reportSessionId = questions[0].sessionId
      resetQuestionSpeech()
      const session = new AbortController()
      interviewSpeechSession = session
      speechPreparation.value = '正在准备首题语音…'
      const audio = questions.map((_, index) => prepareQuestionSpeech(index))
      const first = await audio[0]
      if (session.signal.aborted || disposed || !hasPermission('interview:practice:use')) {
        starting.value = false
        return
      }
      if (!first) ElMessage.warning('首题语音暂不可用，可以阅读题目后开始作答')
      releasePreview()
    } catch {
      resetQuestionSpeech()
      starting.value = false
      return
    } finally {
      speechPreparation.value = ''
    }
  }
  try {
    isInterviewing.value = true
    await nextTick()

    // 1. 请求音视频权限
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { width: 1280, height: 720 },
      audio: true
    })

    if (mode === 'simulation' && (disposed || !hasPermission('interview:practice:use'))) {
      mediaStream.getTracks().forEach(track => track.stop())
      mediaStream = null
      return
    }

    // 2. 绑定到 video 标签播放画面
    if (videoRef.value) {
      videoRef.value.srcObject = mediaStream
      await videoRef.value.play()
    }

    ElMessage.success('摄像头与麦克风接通成功，面试正式开始！')

    // 3. 开始第一题与倒计时
    answerText.value = ''
    currentScore.value = null
    answeredCount.value = 0
    currentQuestionIndex.value = 0
    currentQuestion.value = questionList.value[0]
    countdown.value = 60
    speakQuestion(currentQuestion.value, 0)

    clearInterval(timer)
    timer = setInterval(() => {
      if (mode === 'simulation' && (isSpeaking.value || scoring.value || currentScore.value)) return
      if (countdown.value > 0) {
        countdown.value--
      } else if (mode !== 'simulation') {
        nextQuestion()
      }
    }, 1000)

  } catch (err: any) {
    console.error('获取摄像头失败:', err)
    isInterviewing.value = false
    if (mode === 'simulation') {
      resetQuestionSpeech()
      mediaStream?.getTracks().forEach(track => track.stop())
      mediaStream = null
      devices.value.forEach(device => { device.status = '待检测' })
    }
    if (err.name === 'NotAllowedError') {
      ElMessage.error('请在浏览器地址栏允许摄像头和麦克风权限！')
    } else if (err.name === 'NotFoundError') {
      ElMessage.error('未检测到可用的摄像头或麦克风硬件设备！')
    } else {
      ElMessage.error('接通失败: ' + err.message)
    }
  } finally {
    starting.value = false
  }
}

// 下一题
const nextQuestion = () => {
  if (mode === 'simulation' && !currentScore.value) return
  if (currentQuestionIndex.value < questionList.value.length - 1) {
    answerText.value = ''
    currentScore.value = null
    currentQuestionIndex.value++
    currentQuestion.value = questionList.value[currentQuestionIndex.value]
    countdown.value = 60
    speakQuestion(currentQuestion.value, currentQuestionIndex.value)
    ElMessage.info(`进入第 ${currentQuestionIndex.value + 1} 题`)
  } else {
    // 面试完毕，提交并展示本场评分报告
    finishReport()
  }
}

// ================= AI 面试评分报告 =================
const reportVisible = ref(false)
const report = ref<InterviewRecord | null>(null)
const reportLoading = ref(false)
const reportError = ref('')
let reportSessionId: number | undefined

async function loadReport() {
  if (reportLoading.value || !hasPermission('interview:practice:use')) return
  report.value = null
  reportError.value = ''
  reportLoading.value = true
  try {
    report.value = await finishInterview(reportSessionId)
  } catch (error) {
    reportError.value = error instanceof Error ? error.message : '面试报告暂时无法读取，请重试'
  } finally {
    reportLoading.value = false
  }
}

const finishReport = async () => {
  if (!hasPermission('interview:practice:use')) return
  stopInterview()
  reportVisible.value = true
  await loadReport()
}

// 退出并关闭摄像头硬件
const stopInterview = () => {
  cancelSpeech()
  resetQuestionSpeech()
  if (timer) clearInterval(timer)
  if (mediaStream) {
    mediaStream.getTracks().forEach(track => track.stop())
    mediaStream = null
  }
  isInterviewing.value = false
}

// 组件卸载时释放硬件
watch(() => hasPermission('interview:practice:use'), allowed => { if (!allowed) stopInterview() })
onBeforeUnmount(() => {
  disposed = true
  releasePreview()
  stopInterview()
})
</script>

<style scoped>
.interview-container { min-width: 0; }
.header-flex { display: flex; justify-content: space-between; align-items: center; }
.section-title { font-size: 16px; font-weight: bold; }
.sub-tip { font-size: 12px; color: #909399; margin-left: 10px; }
.text-danger { color: #f56c6c; }
.font-bold { font-weight: bold; }
.student-center { display: flex; justify-content: center; align-items: center; min-height: 480px; }
.student-card { text-align: center; padding: 40px; max-width: 600px; }
.desc { color: #909399; margin: 16px 0 24px; line-height: 1.6; }

/* 视频通话 */
.video-room {
  position: relative;
  isolation: isolate;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  min-height: 540px;
  height: calc(100dvh - 160px);
  overflow: hidden;
  border-radius: 16px;
  background: #0e1821;
  color: #f3f8fa;
}
.video-room-fullscreen {
  position: fixed;
  z-index: 1800;
  inset: 0;
  height: auto;
  min-height: 0;
  border-radius: 0;
}
.room-header {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: center;
  padding: 14px clamp(14px, 3vw, 38px);
  min-height: 52px;
  box-sizing: border-box;
  gap: 12px;
  border-bottom: 1px solid #ffffff1c;
}
.room-progress { color: #c1d4da; }
.room-timer { justify-self: end; color: #ffe498; font-variant-numeric: tabular-nums; }
.room-stage {
  position: relative;
  min-height: 0;
  background: #0a1119;
}
.camera-stream {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  transform: scaleX(-1);
}
.room-self {
  position: absolute;
  padding: 8px 12px;
  border: 1px solid #ffffff26;
  border-radius: 12px;
  background: #0e1821e6;
}
.room-self { bottom: 14px; left: 16px; font-size: 14px; }
.room-pet {
  position: absolute;
  top: 14px;
  right: 16px;
}
.room-footer {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 16px 26px;
  align-items: center;
  border-top: 1px solid #ffffff1c;
  padding: 14px clamp(14px, 3vw, 38px);
}
.room-footer--answer { grid-template-columns: minmax(0, 1fr); gap: 10px; }
.subtitle-box { min-width: 0; }
.sub-label { color: #88d3ce; font-size: 14px; margin-bottom: 4px; }
.sub-text { font-size: clamp(16px, 1.55vw, 22px); line-height: 1.45; overflow-wrap: anywhere; }
.ctrl-btns { display: flex; gap: 10px; flex-wrap: wrap; }
.ctrl-btns :deep(.el-button) { margin-left: 0; }
@media (max-width: 820px) {
  .room-footer { grid-template-columns: minmax(0, 1fr); }
}

/* AI 面试评分报告 */
.report-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
.score-card { padding: 18px 8px; text-align: center; background: #f5f7fa; border-radius: 10px; }
.score-card.main { background: linear-gradient(135deg, #548bc7 0%, #3976bd 100%); color: #fff; }
.score-num { font-size: 34px; font-weight: 700; line-height: 1.2; }
.score-label { margin-top: 6px; font-size: 13px; color: #909399; }
.score-card.main .score-label { color: rgba(255, 255, 255, 0.85); }
.feedback-box { margin-top: 16px; padding: 14px 16px; background: #f5f7fa; border-radius: 10px; }
.feedback-title { font-size: 14px; font-weight: 600; color: #303133; margin-bottom: 8px; }
.answer-panel .feedback-box { margin: 0; color: #303133; }
.feedback-text { white-space: pre-wrap; overflow-wrap: anywhere; font-size: 13px; line-height: 1.8; color: #606266; }

.prep-steps { display: flex; justify-content: flex-end; gap: 24px; list-style: none; padding: 0; margin: 0 0 16px; color: var(--body-color); font-size: 14px; }
.prep-steps [aria-current] { color: var(--brand-blue); font-weight: 700; }
.interview-preparation { container-type: inline-size; }
.prep-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 35%); gap: 18px; min-height: max(0px, calc(100dvh - 218px)); }
.prep-grid > * { min-width: 0; }
@container (max-width: 575px) { .prep-grid { grid-template-columns: minmax(0, 1fr); min-height: 0; } }
.prep-camera-column { display: flex; flex-direction: column; }
.prep-settings-column { align-self: start; }
.prep-settings-column > .prep-pet { margin-bottom: 14px; }
.prep-options { flex: 1; }
.prep-preview { position: relative; display: grid; place-items: center; width: 100%; min-width: 0; min-height: 260px; aspect-ratio: 16 / 10; flex: 1 0 auto; border-radius: 20px; background: #e2edf7; color: #526c85; overflow: hidden; }
.prep-preview video { position: absolute; width: 100%; height: 100%; object-fit: contain; transform: scaleX(-1); }
.prep-note { font-size: 14px; color: var(--body-color); margin: 8px 0; }
.prep-card h2, .prep-card h3 { margin: 0; font-size: 18px; }
.prep-pet {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 12px;
  border-radius: 16px;
  background: #f1faf8;
}
.interviewer-pet {
  display: block;
  flex: none;
  width: 92px;
  height: 92px;
  object-fit: contain;
}
.room-pet > .interviewer-pet {
  width: clamp(92px, 12vw, 144px);
  height: auto;
  margin-inline: auto;
}
.room-interviewer-status { display: block; margin-top: 6px; text-align: center; font-size: 14px; }
.prep-pet p { margin: 0; color: var(--body-color); font-size: 14px; }
.prep-device { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding-block: 7px; }
.prep-device > span:first-child { margin-right: auto; }
.prep-full { width: 100%; margin: 5px 0 0; }
.prep-options { border-top: 1px solid #e8f0f0; margin-top: 12px; padding-top: 12px; }
.prep-job { display: block; box-sizing: border-box; width: 100%; min-width: 0; margin: 6px 0 10px; padding: 7px 10px; border: 1px solid #dcebea; border-radius: 9px; background: #fff; color: inherit; font: inherit; }
.prep-options a { color: var(--brand-blue); }
.prep-voice { margin: 10px 0 6px; }\n.prep-voice-controls { display: flex; align-items: center; gap: 8px; margin-top: 5px; }\n.prep-voice-controls .prep-job { flex: 1; margin: 0; }\n.prep-difficulty { display: flex; gap: 4px; padding: 4px; margin: 8px 0; border-radius: 10px; background: #e9f8f6; }
.prep-difficulty button { flex: 1; border: 0; border-radius: 7px; background: transparent; color: #087f80; padding: 7px; cursor: pointer; font: inherit; }
.prep-difficulty button[aria-pressed="true"] { background: #0fa3a3; color: #fff; }
.prep-tips { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; padding: 14px 12px; margin-top: 14px; border-radius: 16px; background: #e9f8f6; }
.prep-tips p { margin: 4px 0 0; font-size: 14px; color: var(--body-color); }
</style>
