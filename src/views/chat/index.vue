<template>
  <div class="chat-page">
    <header class="heading workspace-heading">
      <div>
        <h1>招聘消息</h1>
        <span class="muted">{{ chatStatus }}</span>
      </div>
      <el-button v-if="hasPermission('chat:settings')" @click="showSettings"
        >离线自动回复</el-button
      >
    </header>
    <el-alert
      v-if="error"
      :title="error"
      type="error"
      show-icon
      :closable="false"
    />
    <div class="chat-layout" :class="{ 'has-selection': selected }">
      <aside class="conversation-list">
        <div class="list-title">
          会话
          <el-badge :value="unreadTotal" :hidden="!unreadTotal" /><el-button
            link
            @click="load"
            >刷新</el-button
          >
        </div>
        <el-empty
          v-if="!conversations.length"
          description="投递后即可在这里沟通"
          :image-size="70"
        />
        <button
          v-for="item in conversations"
          :key="item.conversation.id"
          class="conversation"
          :class="{ active: selected === item.conversation.id }"
          @click="select(item.conversation.id)"
        >
          <div>
            <strong>{{ item.peerName }}</strong
            ><el-badge :value="item.unread" :hidden="!item.unread" />
          </div>
          <p>{{ displayJobTitle(item.job.jobTitle) }}</p>
          <small>{{ item.lastMessage?.content || "开始沟通吧" }}</small>
        </button>
        <details v-if="workspaceRole === 'student' && applications.length">
          <summary>我的投递 · 查看进度</summary>
          <div v-for="app in applications" :key="app.applicationId">
            <button
              class="application"
              :disabled="app.publisherRole !== 'HR'"
              @click="openApplication(app.applicationId)"
            >
              {{ displayJobTitle(app.jobTitle) }}
              <small>{{
                app.publisherRole === "HR" ? "进入会话" : "暂不支持 HR 聊天"
              }}</small>
            </button>
            <el-tag size="small" effect="plain" class="application-status">{{ applicationStatusLabel(app.status) }}</el-tag>
            <el-button v-if="canAccessPath('/ai-interview')" link type="primary"
              @click="router.push({ path: '/ai-interview', query: { applicationId: String(app.applicationId) } })">
              模拟面试
            </el-button>
          </div>
        </details>
        <details v-if="workspaceRole === 'hr' && applicants.length">
          <summary>投递候选人</summary>
          <button
            v-for="app in applicants"
            :key="app.applicationId"
            class="application"
            @click="openApplication(app.applicationId)"
          >
            {{ app.realName }} · {{ displayJobTitle(app.jobTitle) }}
          </button>
        </details>
      </aside>
      <section class="thread" v-if="current">
        <div class="thread-header">
          <el-button class="back" link @click="selected = 0">返回列表</el-button
          ><strong>{{ current.peerName }}</strong
          ><span class="muted"
            >{{ current.peerOnline ? "在线" : "离线" }} ·
            {{ displayJobTitle(current.job.jobTitle) }}</span
          >
        </div>
        <div class="messages" ref="messagePane" @scroll="onScroll">
          <el-button v-if="hasOlder" link :loading="loadingOlder" @click="older"
            >加载更早消息</el-button
          ><el-empty
            v-if="!messages.length && !queuedMessages.length"
            description="还没有消息，打个招呼吧"
            :image-size="65"
          />
          <div
            v-for="m in messages"
            :key="m.id"
            class="message-row"
            :class="{ mine: m.senderId === userId }"
          >
            <div class="message">
              <small
                >{{ m.type === "AUTO_REPLY" ? "自动回复 · " : ""
                }}{{ formatTime(m.createdAt) }}</small
              >
              <div class="bubble">{{ m.content }}</div>
              <small v-if="m.senderId === userId">{{
                m.id <=
                (current.conversation.studentUserId === userId
                  ? current.conversation.hrReadId
                  : current.conversation.studentReadId)
                  ? "已读"
                  : "已发送"
              }}</small>
            </div>
          </div>
          <div v-for="m in queuedMessages" :key="m.id" class="message-row mine">
            <div class="message">
              <div class="bubble">{{ m.content }}</div>
              <small>{{
                syncClock - m.acceptedAt > 30000
                  ? "保存延迟，可使用原消息标识重新发送"
                  : "已接收，等待保存。保存后会自动更新"
              }}</small>
              <el-button
                v-if="syncClock - m.acceptedAt > 30000"
                link
                :disabled="sending"
                @click="retryQueued(m)"
                >重试保存</el-button
              >
            </div>
          </div>
        </div>
        <form class="composer" @submit.prevent="send">
          <el-input
            v-model="draft"
            type="textarea"
            :rows="3"
            :maxlength="2000"
            show-word-limit
            placeholder="围绕岗位和简历聊一聊（Ctrl + Enter 发送）"
            :disabled="!hasPermission('chat:send')"
            @keydown.ctrl.enter.prevent="send"
          />
          <div class="composer-actions">
            <span class="muted">{{
              pending ? "发送未确认，可重试原消息" : "消息仅对双方可见"
            }}</span
            ><el-button
              type="primary"
              native-type="submit"
              :loading="sending"
              :disabled="!draft.trim() || !hasPermission('chat:send')"
              >{{ pending ? "重试发送" : "发送" }}</el-button
            >
          </div>
        </form>
      </section>
      <section class="thread empty-thread" v-else>
        <el-empty description="选择一个会话，开始沟通" />
      </section>
      <aside class="context" v-if="current">
        <h3>沟通岗位</h3>
        <h4>{{ displayJobTitle(current.job.jobTitle) }}</h4>
        <p>{{ current.job.city }}</p>
        <p class="salary">
          {{ current.job.minSalary }}–{{ current.job.maxSalary }} 元/月
        </p>
        <p class="requirements">
          {{ current.job.requirements || "暂无岗位说明" }}
        </p>
        <el-divider />
        <h3>投递简历</h3>
        <p>关联简历 #{{ current.conversation.resumeId }}</p>
        <el-button v-if="canReadResume" @click="showResume"
          >查看投递简历</el-button
        >
      </aside>
    </div>
    <el-dialog
      v-model="settingVisible"
      title="离线自动回复"
      width="min(520px,95vw)"
      ><p class="muted">
        所有设备离线后自动回复，同一岗位会话每 30 分钟最多一次。
      </p>
      <el-switch
        v-model="setting.enabled"
        active-text="启用自动回复"
      /><el-input
        v-model="setting.content"
        class="setting-input"
        type="textarea"
        :rows="5"
        maxlength="500"
        show-word-limit
        placeholder="例如：你好，消息已收到，我上线后会尽快回复。"
      /><template #footer
        ><el-button @click="settingVisible = false">取消</el-button
        ><el-button
          type="primary"
          :loading="savingSetting"
          @click="saveSettings"
          >保存</el-button
        ></template
      ></el-dialog
    >
    <el-dialog
      v-model="resumeVisible"
      :title="resume.title"
      width="min(720px,95vw)"
    >
      <pre class="resume-content">{{ resume.content || "暂无可展示内容" }}</pre>
      <template #footer>
        <el-button
          v-if="resume.attachmentName && canDownloadResume"
          type="primary"
          :loading="downloadingResume"
          @click="downloadResumeAttachment"
          >下载原件 · {{ resume.attachmentName }}</el-button
        >
        <span v-else-if="!resume.attachmentName" class="muted"
          >这次投递没有可下载的简历原件</span
        >
      </template>
    </el-dialog>
  </div>
</template>
<script setup lang="ts">
import {
  computed,
  ref,
  onMounted,
  onBeforeUnmount,
  nextTick,
  watch,
} from "vue";
import { useRoute, useRouter } from "vue-router";
import { ElMessage } from "element-plus";
import { userSession } from "@/store/user";
import { displayJobTitle, workspaceRole } from "@/utils/workspacePresentation";
import { applicationStatusLabel } from "@/utils/applicationStatus";
import { canAccessPath, hasPermission } from "@/utils/permission";
import request from "@/utils/request";
import {
  conversations,
  unreadTotal,
  chatStatus,
  syncChats,
} from "@/composables/useChatConnection";
import {
  listMessages,
  sendMessage,
  getMessageReceipts,
  markRead,
  openChat,
  listApplications,
  getSetting,
  saveSetting,
  getChatResume,
  downloadChatResume,
  type Message,
  type Application,
} from "@/api/chat";
const route = useRoute(),
  router = useRouter(),
  selected = ref(0),
  messages = ref<Message[]>([]),
  draft = ref(""),
  error = ref(""),
  sending = ref(false),
  hasOlder = ref(false),
  loadingOlder = ref(false),
  messagePane = ref<HTMLElement>(),
  applications = ref<Application[]>([]),
  applicants = ref<
    { applicationId: number; realName: string; jobTitle: string }[]
  >([]);
const userId = computed(() => Number(userSession.userInfo.id)),
  current = computed(() =>
    conversations.value.find((i) => i.conversation.id === selected.value),
  ),
  canReadResume = computed(() =>
    current.value?.conversation.studentUserId === userId.value
      ? hasPermission("student:profile:view")
      : hasPermission("resume:candidate:view"),
  ),
  canDownloadResume = computed(
    () =>
      canReadResume.value &&
      (current.value?.conversation.studentUserId !== userId.value ||
        hasPermission("student:resume:download")),
  );
const pending = ref<{
  id: string;
  content: string;
  conversation: number;
} | null>(null);
const pendingByConversation = new Map<
  number,
  { id: string; content: string; conversation: number }
>();
type QueuedMessage = {
  id: string;
  content: string;
  conversation: number;
  acceptedAt: number;
};
const queued = ref<QueuedMessage[]>([]);
const syncClock = ref(Date.now());
const queuedMessages = computed(() =>
  queued.value.filter((m) => m.conversation === selected.value),
);
const queuedStorageKey = `chat-queued:${userId.value}`;
try {
  const saved = JSON.parse(sessionStorage.getItem(queuedStorageKey) || "[]");
  if (Array.isArray(saved))
    queued.value = saved
      .filter(
        (m) =>
          typeof m?.id === "string" &&
          typeof m?.content === "string" &&
          Number.isSafeInteger(m?.conversation),
      )
      .map((m) => ({ ...m, acceptedAt: Number(m.acceptedAt) || Date.now() }));
} catch {
  /* Storage is optional; RabbitMQ and MySQL remain authoritative. */
}
function saveQueued() {
  try {
    sessionStorage.setItem(queuedStorageKey, JSON.stringify(queued.value));
  } catch {}
}
function reconcileQueued() {
  const saved = new Set(
    messages.value
      .filter((m) => m.senderId === userId.value)
      .map((m) => m.clientMessageId),
  );
  queued.value = queued.value.filter(
    (m) => m.conversation !== selected.value || !saved.has(m.id),
  );
  saveQueued();
}
async function checkQueuedReceipts(id: number, epoch: number) {
  const waiting = queued.value.filter((m) => m.conversation === id);
  for (let start = 0; start < waiting.length; start += 100) {
    const saved = await getMessageReceipts(
      id,
      waiting.slice(start, start + 100).map((m) => m.id),
    );
    if (selected.value !== id || epoch !== selectionEpoch || stopped) return;
    const cursor = messages.value.at(-1)?.id || 0;
    if (saved.some((m) => m.id > cursor)) syncAgain = true;
    // A receipt ahead of our history cursor schedules a fresh incremental read.
    // Keep its waiting bubble until that read includes all intervening messages.
    const ids = new Set(
      saved.filter((m) => m.id <= cursor).map((m) => m.clientMessageId),
    );
    queued.value = queued.value.filter(
      (m) => m.conversation !== id || !ids.has(m.id),
    );
    saveQueued();
  }
}
const drafts = new Map<number, string>();
let syncing = false,
  syncAgain = false,
  stopped = false,
  selectionEpoch = 0,
  loadingConversation = false;
const settingVisible = ref(false),
  savingSetting = ref(false),
  setting = ref({ enabled: false, content: "" }),
  resumeVisible = ref(false),
  downloadingResume = ref(false),
  resume = ref({
    conversationId: 0,
    title: "投递简历",
    content: "",
    attachmentName: null as string | null,
  });
const formatTime = (s: string) =>
  new Date(s).toLocaleString("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
async function readVisible() {
  if (
    !current.value ||
    document.visibilityState !== "visible" ||
    !messages.value.length
  )
    return;
  const pane = messagePane.value;
  if (pane && pane.scrollHeight - pane.scrollTop - pane.clientHeight > 100)
    return;
  const id = selected.value,
    last = messages.value.at(-1)!.id,
    own =
      current.value.conversation.studentUserId === userId.value
        ? "studentReadId"
        : "hrReadId";
  if (last > current.value.conversation[own]) {
    await markRead(id, last);
    if (current.value && current.value.conversation.id === id) {
      current.value.conversation[own] = last;
      current.value.unread = 0;
    }
  }
}
async function bottom() {
  await nextTick();
  if (messagePane.value)
    messagePane.value.scrollTop = messagePane.value.scrollHeight;
  await readVisible();
}
async function select(id: number) {
  if (sending.value) {
    ElMessage.info("请等待当前消息发送完成");
    return;
  }
  const epoch = ++selectionEpoch;
  loadingConversation = true;
  drafts.set(selected.value, draft.value);
  selected.value = id;
  draft.value = drafts.get(id) || "";
  messages.value = [];
  pending.value = pendingByConversation.get(id) || null;
  error.value = "";
  try {
    await router.replace({ query: { conversation: id } });
    const result = await listMessages(id);
    if (epoch !== selectionEpoch || stopped) return;
    messages.value = result;
    reconcileQueued();
    hasOlder.value = result.length === 50;
    await bottom();
  } catch {
    if (epoch === selectionEpoch) error.value = "消息加载失败，请刷新重试";
  } finally {
    if (epoch === selectionEpoch) {
      loadingConversation = false;
      if (!stopped) void syncMessages();
    }
  }
}
async function syncMessages() {
  if (syncing) {
    syncAgain = true;
    return;
  }
  if (loadingConversation || !selected.value || stopped) return;
  syncing = true;
  syncClock.value = Date.now();
  const id = selected.value,
    epoch = selectionEpoch;
  try {
    let cursor = messages.value.at(-1)?.id || 0;
    let page: Message[];
    do {
      page = await listMessages(id, { afterId: cursor, limit: 100 });
      if (selected.value !== id || epoch !== selectionEpoch || stopped) return;
      const pane = messagePane.value,
        atBottom =
          !pane || pane.scrollHeight - pane.scrollTop - pane.clientHeight < 100;
      const ids = new Set(messages.value.map((m) => m.id));
      messages.value.push(...page.filter((m) => !ids.has(m.id)));
      messages.value.sort((a, b) => a.id - b.id);
      reconcileQueued();
      if (page.length) cursor = page.at(-1)!.id;
      if (atBottom) await bottom();
    } while (page.length === 100);
    // Pending receipts may be older than the latest history page after a reload.
    await checkQueuedReceipts(id, epoch);
    await readVisible();
  } catch {
    error.value = "消息同步暂时失败，将自动重试";
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      if (!stopped && !loadingConversation) void syncMessages();
    }
  }
}
async function load() {
  try {
    await syncChats();
    await syncMessages();
    error.value = "";
  } catch {
    error.value = "无法加载会话，请检查连接后重试";
  }
}
async function older() {
  if (!messages.value.length) return;
  loadingOlder.value = true;
  const id = selected.value,
    pane = messagePane.value,
    height = pane?.scrollHeight || 0;
  try {
    const page = await listMessages(id, { beforeId: messages.value[0]!.id });
    if (selected.value !== id) return;
    messages.value.unshift(...page);
    hasOlder.value = page.length === 50;
    await nextTick();
    if (pane) pane.scrollTop = pane.scrollHeight - height;
  } finally {
    loadingOlder.value = false;
  }
}
async function send() {
  if (sending.value || !draft.value.trim() || !selected.value) return;
  if (pending.value && pending.value.content !== draft.value) {
    ElMessage.warning("请先重试原消息，确认发送结果后再编辑");
    return;
  }
  const item = pending.value || {
    id: crypto.randomUUID(),
    content: draft.value,
    conversation: selected.value,
  };
  pending.value = item;
  pendingByConversation.set(item.conversation, item);
  sending.value = true;
  try {
    await sendMessage(item.conversation, item.id, item.content);
    if (!queued.value.some((m) => m.id === item.id))
      queued.value.push({ ...item, acceptedAt: Date.now() });
    saveQueued();
    if (draft.value === item.content) {
      draft.value = "";
      drafts.delete(item.conversation);
    } else {
      drafts.set(item.conversation, draft.value);
    }
    pendingByConversation.delete(item.conversation);
    pending.value = null;
    await load();
    await bottom();
  } catch {
    error.value = "发送未确认，点击重试可避免重复发送";
  } finally {
    sending.value = false;
  }
}
async function retryQueued(item: QueuedMessage) {
  if (sending.value) return;
  sending.value = true;
  try {
    await sendMessage(item.conversation, item.id, item.content);
    item.acceptedAt = Date.now();
    syncClock.value = Date.now();
    saveQueued();
    await load();
  } catch {
    error.value = "重试结果未确认，保留原消息标识，可稍后再试";
  } finally {
    sending.value = false;
  }
}
async function openApplication(id: number, previewResume = false) {
  try {
    const c = await openChat(id);
    await syncChats();
    await select(c.id);
    if (previewResume && canReadResume.value) await showResume();
  } catch {
    error.value = "无法打开该投递的会话";
  }
}
async function showSettings() {
  try {
    setting.value = await getSetting();
    settingVisible.value = true;
  } catch {}
}
async function saveSettings() {
  if (setting.value.enabled && !setting.value.content.trim()) {
    ElMessage.warning("请填写回复文案");
    return;
  }
  savingSetting.value = true;
  try {
    await saveSetting(setting.value);
    settingVisible.value = false;
    ElMessage.success("已保存自动回复设置");
  } finally {
    savingSetting.value = false;
  }
}
async function showResume() {
  const conversationId = selected.value;
  const account = userId.value;
  try {
    const details = await getChatResume(conversationId);
    if (
      stopped ||
      selected.value !== conversationId ||
      userId.value !== account
    )
      return;
    resume.value = { ...details, conversationId };
    resumeVisible.value = true;
  } catch {}
}

async function downloadResumeAttachment() {
  const { conversationId, attachmentName } = resume.value;
  if (!attachmentName || downloadingResume.value) return;
  const account = userId.value;
  downloadingResume.value = true;
  try {
    const blob = await downloadChatResume(conversationId);
    if (
      stopped ||
      userId.value !== account ||
      !resumeVisible.value ||
      resume.value.conversationId !== conversationId
    )
      return;
    if (blob.type.startsWith("application/json")) {
      ElMessage.error("无法下载该简历原件");
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = attachmentName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    // 请求拦截器已提示下载失败。
  } finally {
    downloadingResume.value = false;
  }
}
let applicationPoll: ReturnType<typeof setInterval> | undefined;
let refreshingApplications = false;
async function refreshApplications() {
  if (stopped || refreshingApplications || workspaceRole.value !== "student" ||
      document.visibilityState !== "visible") return;
  const account = userId.value;
  refreshingApplications = true;
  try {
    const rows = await listApplications(true);
    if (!stopped && userId.value === account) applications.value = rows;
  } catch {
    // Keep the last visible status while the connection recovers.
  } finally {
    refreshingApplications = false;
  }
}

const onScroll = () => {
    void readVisible().catch(() => {});
  },
  onSync = () => void syncMessages(),
  foreground = () => {
    if (document.visibilityState === "visible") {
      void syncMessages();
      void refreshApplications();
    }
  };
onMounted(async () => {
  window.addEventListener("chat-sync", onSync);
  document.addEventListener("visibilitychange", foreground);
  if (workspaceRole.value === "student") {
    void refreshApplications();
    applicationPoll = setInterval(() => void refreshApplications(), 5000);
  }
  await load();
  try {
    if (workspaceRole.value === "hr" && hasPermission("resume:candidate:view")) {
      const page = (await request.get("/job/hr/applicants", {
        params: { pageSize: 100 },
      })) as any;
      applicants.value = page.records || [];
    }
  } catch {}
  const id = Number(route.query.conversation);
  if (id && conversations.value.some((i) => i.conversation.id === id))
    await select(id);
  const applicationId = Number(route.query.applicationId);
  const action = route.query.action;
  if (workspaceRole.value === "hr" && hasPermission("resume:candidate:view")
      && Number.isSafeInteger(applicationId) && applicationId > 0
      && (action === "resume" || (action === "invite" && hasPermission("resume:candidate:invite")))) {
    await openApplication(applicationId, action === "resume");
    const { applicationId: ignoredId, action: ignoredAction, ...query } = route.query;
    await router.replace({ path: route.path, query });
  }
});
watch(
  () => route.query.conversation,
  (id) => {
    const n = Number(id);
    if (
      n &&
      n !== selected.value &&
      conversations.value.some((i) => i.conversation.id === n)
    )
      void select(n);
  },
);
onBeforeUnmount(() => {
  stopped = true;
  clearInterval(applicationPoll);
  window.removeEventListener("chat-sync", onSync);
  document.removeEventListener("visibilitychange", foreground);
});
</script>
<style scoped>
.application-status { margin: 0 0 6px 8px; }
.chat-page {
  max-width: 1600px;
  margin: auto;
}
.heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 18px;
}
.heading h2 {
  margin: 0 0 6px;
}
.muted {
  color: #7c899a;
  font-size: 13px;
}
.chat-layout {
  display: grid;
  grid-template-columns: clamp(190px, 20%, 260px) minmax(0, 1fr) clamp(180px, 20%, 250px);
  height: calc(100vh - 190px);
  min-height: 480px;
  background: white;
  border: 1px solid #e5eaf1;
  border-radius: var(--workspace-panel-radius);
  overflow: hidden;
}
.conversation-list {
  overflow: auto;
  border-right: 1px solid #e5eaf1;
}
.list-title {
  padding: 18px;
  display: flex;
  gap: 15px;
  align-items: center;
}
.conversation {
  display: block;
  width: 100%;
  border: 0;
  background: white;
  text-align: left;
  padding: 18px;
  cursor: pointer;
  border-bottom: 1px solid #f0f3f7;
}
.conversation:hover,
.conversation.active {
  background: #edf6ff;
}
.conversation > div {
  display: flex;
  justify-content: space-between;
}
.conversation p {
  margin: 8px 0;
  color: #477099;
}
.conversation small {
  display: block;
  color: #8792a0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.thread {
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.thread-header {
  padding: 18px;
  border-bottom: 1px solid #edf0f4;
  display: flex;
  gap: 14px;
  align-items: center;
  flex-wrap: wrap;
}
.messages {
  flex: 1;
  overflow: auto;
  padding: 20px;
  background: #f8fafc;
}
.message-row {
  display: flex;
  margin-bottom: 18px;
}
.message-row.mine {
  justify-content: flex-end;
}
.message {
  max-width: 85%;
}
.message small {
  font-size: 11px;
  color: #8390a2;
  display: block;
  margin: 5px 2px;
}
.bubble {
  background: white;
  border: 1px solid #e5eaf1;
  border-radius: 10px;
  padding: 12px 15px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: 14px;
  line-height: 1.6;
}
.mine .bubble {
  background: #e3f0ff;
  border-color: #cfe4ff;
}
.composer {
  padding: 15px;
  border-top: 1px solid #e5eaf1;
}
.composer-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
}
.context {
  padding: 22px;
  border-left: 1px solid #edf0f4;
  overflow: auto;
}
.context h3 {
  font-size: 14px;
  color: #8290a2;
}
.salary {
  color: #2878ce;
}
.requirements {
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.empty-thread {
  justify-content: center;
}
.back {
  display: none;
}
.application {
  background: none;
  border: 0;
  display: block;
  padding: 12px;
  text-align: left;
  cursor: pointer;
  width: 100%;
}
.application small {
  color: #8792a0;
}
details {
  padding: 16px 8px;
  border-top: 1px solid #edf0f4;
}
summary {
  cursor: pointer;
  color: #477099;
}
.setting-input {
  margin-top: 20px;
}
.resume-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: inherit;
  line-height: 1.8;
}
@media (max-width: 1100px) {
  .chat-layout {
    grid-template-columns: clamp(150px, 26%, 240px) minmax(0, 1fr);
  }
  .context {
    display: none;
  }
}
@media (max-width: 700px) {
  .chat-page {
    padding: 8px;
  }
  .heading {
    gap: 10px;
  }
  .heading h2 {
    font-size: 19px;
  }
  .chat-layout {
    display: block;
    height: calc(100dvh - 175px);
    min-height: 400px;
  }
  .conversation-list {
    height: 100%;
  }
  .thread {
    display: none;
    height: 100%;
  }
  .has-selection .conversation-list {
    display: none;
  }
  .has-selection .thread {
    display: flex;
  }
  .back {
    display: inline-flex;
  }
  .heading .muted {
    font-size: 11px;
  }
}
</style>
