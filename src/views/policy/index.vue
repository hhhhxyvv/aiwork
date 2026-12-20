<template>
  <div class="policy-page">
    <h1 class="workspace-heading">就业政策问答</h1>
    <div class="policy-layout with-chat">
      <section class="chat-window" aria-label="就业政策对话">
        <header class="chat-header">
          <el-icon class="header-icon"><Reading /></el-icon>
          <h2>政策对话</h2>
        </header>

      <!-- 消息列表 -->
      <div class="message-list" role="log" aria-label="对话记录">
        <el-empty v-if="!messages.length" :description="canAsk ? '你想了解什么就业政策？' : '当前账号没有政策问答权限'" :image-size="74" />
        <div
          v-for="(msg, idx) in messages"
          :key="idx"
          class="message-item"
          :class="msg.role === 'user' ? 'is-user' : 'is-ai'"
        >
          <!-- AI 头像 -->
          <el-avatar v-if="msg.role === 'ai'" :size="36" class="ai-avatar">
            <el-icon><ChatDotRound /></el-icon>
          </el-avatar>

          <div class="bubble-wrapper">
            <!-- 消息气泡 -->
            <div class="bubble" :class="msg.role === 'user' ? 'user-bubble' : 'ai-bubble'">
              <span v-if="msg.typing" class="typing-dots">
                <i></i><i></i><i></i>
              </span>
              <template v-else>{{ msg.content }}</template>
            </div>

            <!-- 政策引用溯源卡片（仅 AI 消息且有引用时显示） -->
            <div v-if="msg.role === 'ai' && msg.citations?.length && !msg.typing" class="citation-card">
              <div class="citation-title">
                <el-icon><Document /></el-icon>
                <span>政策引用溯源</span>
              </div>
              <div v-for="(cite, cIdx) in msg.citations" :key="cIdx" class="citation-item">
                <div class="cite-left">
                  <button type="button" class="cite-name" @click="showCitationDetail(cite)">{{ cite.name }}</button>
                  <div class="cite-meta">{{ cite.issuer }} · {{ cite.date }} {{ cite.clause }}</div>
                </div>
                <a :href="cite.url" target="_blank" rel="noopener noreferrer" class="cite-source">官方原文</a>
              </div>
            </div>
          </div>
        </div>

        <!-- 滚动到底部的占位 -->
        <el-alert v-if="sendError" :title="sendError" type="error" :closable="false" />
        <div ref="bottomRef"></div>
      </div>

      <!-- 输入区 -->
      <div class="input-area">
        <el-input
          v-model="inputText"
          class="message-input"
          maxlength="1000"
          aria-label="政策问题"
          placeholder="输入想了解的政策问题"
          :disabled="!canAsk || sending"
          :prefix-icon="Search"
          clearable
          @keyup.enter="handleSend"
        />
        <el-button type="primary" class="send-btn" :disabled="!canAsk || !inputText.trim()" :loading="sending" @click="handleSend">
          <el-icon><Promotion /></el-icon>
          <span>发送</span>
        </el-button>
      </div>
      </section>

      <aside class="policy-tools" aria-label="政策问答工具">
        <section v-if="hasPermission('data:policy-knowledge:view')" class="tool-panel">
          <el-button @click="openKnowledge">维护政策知识库</el-button>
        </section>
        <section class="tool-panel">
          <h2>常见问题</h2>
          <button v-for="tag in quickTags" :key="tag" type="button" class="topic-button" :disabled="!canAsk || sending" @click="sendQuick(tag)">
            <span>{{ tag }}</span>
            <el-icon aria-hidden="true"><ArrowRight /></el-icon>
          </button>
        </section>

      </aside>
    </div>

    <el-dialog v-model="knowledgeVisible" title="政策知识库维护" width="min(860px, 94vw)">
      <el-button v-if="hasPermission('data:policy-knowledge:create')" type="primary" @click="editPolicy()">新增政策</el-button>
      <el-table :data="entries" v-loading="entriesLoading">
        <el-table-column prop="title" label="政策名称" min-width="220" />
        <el-table-column prop="issuingAuthority" label="发布机关" min-width="120" />
        <el-table-column prop="publicationDate" label="发布日期" min-width="110" />
        <el-table-column label="操作" min-width="110">
          <template #default="{ row }">
            <el-button v-if="hasPermission('data:policy-knowledge:edit')" link type="primary" @click="editPolicy(row)">编辑</el-button>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination layout="prev, pager, next" :total="entryTotal" :current-page="entryPage"
                     :disabled="entriesLoading" @current-change="loadEntries" />
    </el-dialog>
    <el-dialog v-model="editorVisible" :title="draft.id ? '编辑政策' : '新增政策'" width="min(620px, 94vw)">
      <el-form label-position="top" @submit.prevent="saveEntry">
        <el-form-item label="政策名称" required><el-input v-model.trim="draft.title" maxlength="128" /></el-form-item>
        <el-form-item label="分类" required><el-input v-model.trim="draft.category" maxlength="32" /></el-form-item>
        <el-form-item label="发布层级" required>
          <el-select v-model="draft.publisherLevel" allow-create filterable>
            <el-option label="国家级" value="NATIONAL" />
            <el-option label="省市级" value="PROVINCIAL" />
            <el-option label="高校" value="CAMPUS" />
          </el-select>
        </el-form-item>
        <el-form-item label="发布机关" required><el-input v-model.trim="draft.issuingAuthority" maxlength="255" /></el-form-item>
        <el-form-item label="发布日期" required><el-date-picker v-model="draft.publicationDate" value-format="YYYY-MM-DD" type="date" /></el-form-item>
        <el-form-item label="官方原文链接" required><el-input v-model.trim="draft.officialUrl" maxlength="1024" /></el-form-item>
        <el-form-item label="条款位置"><el-input v-model.trim="draft.sourceSection" maxlength="120" /></el-form-item>
        <el-form-item label="发文字号"><el-input v-model.trim="draft.docNumber" maxlength="64" /></el-form-item>
        <el-form-item label="政策或条款摘要" required><el-input v-model.trim="draft.content" type="textarea" :rows="5" /></el-form-item>
        <el-button type="primary" native-type="submit" :loading="savingEntry"
                   :disabled="!draft.title || !draft.category || !draft.publisherLevel || !draft.issuingAuthority || !draft.publicationDate || !draft.officialUrl || !draft.content">保存</el-button>
      </el-form>
    </el-dialog>

    <!-- 政策详情 Dialog -->
    <el-dialog
      v-model="dialogVisible"
      :title="currentCitation?.name || '政策详情'"
      width="min(560px, 94vw)"
      class="citation-dialog"
    >
      <div v-if="currentCitation" class="detail-content">
        <el-descriptions :column="1" border>
          <el-descriptions-item label="政策名称">{{ currentCitation.name }}</el-descriptions-item>
          <el-descriptions-item label="发文单位">{{ currentCitation.issuer }}</el-descriptions-item>
          <el-descriptions-item label="条款项">{{ currentCitation.clause }}</el-descriptions-item>
          <el-descriptions-item label="发布日期">{{ currentCitation.date }}</el-descriptions-item>
        </el-descriptions>
        <div class="detail-text">
          <h4>条款摘要</h4>
          <a :href="currentCitation.url" target="_blank" rel="noopener noreferrer">打开官方原文</a>
          <p>{{ currentCitation.content }}</p>
        </div>
      </div>
      <template #footer>
        <el-button @click="dialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Reading, ChatDotRound, Document, ArrowRight, Search, Promotion } from '@element-plus/icons-vue'
import { canAskEmploymentPolicy, hasPermission } from '@/utils/permission'
import { chatPolicy, listPolicyEntries, savePolicyEntry, type PolicyEntry } from '@/api/policy'
import type { PolicyCitation } from '@/api/types'

interface Message {
  role: 'user' | 'ai'
  content: string
  citations?: PolicyCitation[]
  typing?: boolean
}

const canAsk = computed(canAskEmploymentPolicy)
const quickTags = ['基层就业有哪些补贴？', '签三方协议前要注意什么？', '毕业生创业有哪些扶持政策？']
const messages = ref<Message[]>([])
const inputText = ref('')
const sending = ref(false)
const sendError = ref('')
const bottomRef = ref<HTMLElement>()
const dialogVisible = ref(false)
const currentCitation = ref<PolicyCitation | null>(null)
const knowledgeVisible = ref(false)
const editorVisible = ref(false)
const entriesLoading = ref(false)
const savingEntry = ref(false)
const entries = ref<PolicyEntry[]>([])
const entryTotal = ref(0)
const entryPage = ref(1)
const draft = ref<PolicyEntry>({ title: '', category: '', content: '', publisherLevel: 'NATIONAL' })

async function loadEntries(page: number) {
  if (entriesLoading.value) return
  entriesLoading.value = true
  try {
    const result = await listPolicyEntries(page)
    entries.value = result.records
    entryTotal.value = result.total
    entryPage.value = page
  } catch { /* 请求拦截器展示错误 */ }
  finally { entriesLoading.value = false }
}

function openKnowledge() {
  knowledgeVisible.value = true
  void loadEntries(1)
}

function editPolicy(entry?: PolicyEntry) {
  draft.value = entry ? { ...entry } : { title: '', category: '', content: '', publisherLevel: 'NATIONAL' }
  editorVisible.value = true
}

async function saveEntry() {
  if (savingEntry.value) return
  savingEntry.value = true
  try {
    if (await savePolicyEntry(draft.value)) {
      editorVisible.value = false
      await loadEntries(entryPage.value)
    }
  } catch { /* 请求拦截器展示错误 */ }
  finally { savingEntry.value = false }
}

function showCitationDetail(cite: PolicyCitation) {
  currentCitation.value = cite
  dialogVisible.value = true
}

function scrollToBottom() {
  void nextTick(() => bottomRef.value?.scrollIntoView({ block: 'nearest' }))
}

async function sendQuestion(question: string) {
  const text = question.trim()
  if (!canAsk.value || sending.value || !text) return

  sending.value = true
  sendError.value = ''
  inputText.value = ''
  const start = messages.value.length
  messages.value.push({ role: 'user', content: text }, { role: 'ai', content: '', typing: true })
  scrollToBottom()

  try {
    const history = messages.value.slice(0, start).slice(-8).map(({ role, content }) => ({ role, content }))
    const reply = await chatPolicy(text, history)
    if (!reply?.content?.trim()) throw new Error('Empty policy reply')
    messages.value.splice(start + 1, 1, { role: 'ai', content: reply.content, citations: reply.citations })
  } catch {
    messages.value.splice(start)
    inputText.value = text
    sendError.value = '政策对话服务暂不可用，请稍后重试。'
  } finally {
    sending.value = false
    scrollToBottom()
  }
}

function handleSend() {
  void sendQuestion(inputText.value)
}

function sendQuick(question: string) {
  inputText.value = question
}
</script>

<style scoped>
.policy-page { max-width: 1380px; margin-inline: auto; }
.policy-page h1 { margin: 0 0 18px; font-size: clamp(26px, 3vw, 36px); color: #334f70; }
.policy-layout { display: grid; gap: 18px; align-items: start; }
.policy-layout.with-chat { grid-template-columns: minmax(0, 1fr) minmax(210px, 285px); }
.policy-tools { display: grid; gap: 14px; min-width: 0; }
.tool-panel { padding: 18px; border: 1px solid #dce9f8; border-radius: 16px; background: #fff; }
.tool-panel h2, .chat-header h2 { margin: 0; font-size: 17px; color: #354e6d; }
.tool-panel h2 { margin-bottom: 12px; }
.topic-button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid #dfeafa;
  border-radius: 10px;
  background: #f5f9ff;
  color: #42617f;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.topic-button + .topic-button { margin-top: 8px; }
.topic-button:not(:disabled):hover, .topic-button:focus-visible { border-color: #9cbde3; background: #eaf3ff; }
.topic-button .el-icon { flex-shrink: 0; color: var(--el-color-primary); }
.chat-window {
  min-width: 0;
  height: clamp(450px, calc(100dvh - 168px), 780px);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border: 1px solid #dce9f8;
  border-radius: 18px;
  background: #fff;
}
.chat-header { display: flex; align-items: center; gap: 10px; padding: 16px 20px; border-bottom: 1px solid #dfeafa; }
.header-icon { padding: 8px; border-radius: 10px; background: #eaf3ff; color: var(--el-color-primary); font-size: 20px; }
.topic-button:disabled { opacity: 0.6; cursor: default; }

/* 消息列表 */
.message-list {
  flex: 1;
  overflow-y: auto;
  padding: 24px;
  background: #f8fbff;
}

.message-item {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
}

.message-item.is-user {
  justify-content: flex-end;
}

.ai-avatar {
  background: linear-gradient(135deg, #74c0fc 0%, #4dabf7 100%);
  color: #fff;
  flex-shrink: 0;
}

.bubble-wrapper {
  max-width: 72%;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.is-user .bubble-wrapper {
  align-items: flex-end;
}

.bubble {
  padding: 12px 16px;
  border-radius: 14px;
  font-size: 14px;
  line-height: 1.7;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.ai-bubble {
  background: #ffffff;
  color: #374151;
  border: 1px solid #e5e7eb;
  border-top-left-radius: 4px;
}

.user-bubble {
  background: linear-gradient(135deg, #74c0fc 0%, #4dabf7 100%);
  color: #ffffff;
  border-top-right-radius: 4px;
}

/* 打字动画 */
.typing-dots {
  display: inline-flex;
  gap: 4px;
  padding: 4px 0;
}

.typing-dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #9ca3af;
  animation: typingBounce 1.4s infinite ease-in-out both;
}

.typing-dots i:nth-child(1) {
  animation-delay: -0.32s;
}

.typing-dots i:nth-child(2) {
  animation-delay: -0.16s;
}

@keyframes typingBounce {
  0%, 80%, 100% {
    transform: scale(0.6);
    opacity: 0.4;
  }
  40% {
    transform: scale(1);
    opacity: 1;
  }
}

/* 政策引用卡片 */
.citation-card {
  background: #f8fafc;
  border: 1px solid #e5e7eb;
  border-radius: 10px;
  padding: 12px 14px;
  box-sizing: border-box;
  width: 100%;
}

.citation-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 600;
  color: #4b5563;
  margin-bottom: 10px;
}

.citation-title .el-icon {
  color: #2563eb;
}

.citation-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background: #ffffff;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  transition: all 0.2s;
  margin-bottom: 8px;
}

.citation-item:last-child {
  margin-bottom: 0;
}

.citation-item:hover {
  border-color: #2563eb;
  background: #eff6ff;
}

.cite-source { flex-shrink: 0; font-size: 13px; color: #2b5c92; }
.cite-name { border: 0; padding: 0; background: transparent; cursor: pointer; text-align: left;
  font-size: 13px;
  font-weight: 600;
  color: #1f2937;
  margin-bottom: 4px;
}

.cite-meta {
  font-size: 12px;
  color: #9ca3af;
}

/* 输入区 */
.input-area {
  display: flex;
  gap: 10px;
  padding: 16px 24px;
  border-top: 1px solid #f0f0f0;
  background: #fff;
}

.message-input {
  flex: 1;
}

.send-btn {
  padding: 0 22px;
}

/* 详情弹窗 */
.detail-content {
  font-size: 14px;
}

.detail-text {
  margin-top: 20px;
}

.detail-text h4 {
  margin: 0 0 10px;
  color: #1f2937;
  font-size: 15px;
}

.detail-text p {
  margin: 0;
  padding: 14px;
  background: #f8fafc;
  border-radius: 8px;
  color: #4b5563;
  line-height: 1.8;
  white-space: pre-line;
}

/* 滚动条美化 */
.message-list::-webkit-scrollbar {
  width: 6px;
}

.message-list::-webkit-scrollbar-thumb {
  background: #d1d5db;
  border-radius: 3px;
}

.message-list::-webkit-scrollbar-track {
  background: transparent;
}
@media (max-width: 860px) {
  .policy-layout.with-chat { grid-template-columns: minmax(0, 1fr); }
  .tool-panel, .chat-header, .message-list, .input-area { padding: 14px; }
  .bubble-wrapper { max-width: 85%; }
}
</style>
