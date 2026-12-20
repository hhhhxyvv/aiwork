<template>
  <el-popover v-if="enabled" trigger="click" placement="bottom-end" :width="365" @show="load">
    <template #reference>
      <el-badge :value="unread" :hidden="!unread">
        <el-button link type="primary"><el-icon><Bell /></el-icon>实习通知</el-button>
      </el-badge>
    </template>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-empty v-else-if="!items.length" description="暂无实习通知" :image-size="60" />
    <div v-else class="notices">
      <button v-for="notice in items" :key="notice.id" type="button" class="notice" @click="open(notice)">
        <strong>{{ notice.title }}</strong><el-tag v-if="!notice.readAt" size="small">未读</el-tag>
        <span>申请 {{ notice.applyId }} · {{ notice.createdAt.replace('T', ' ') }}</span>
        <span v-if="notice.summary">{{ notice.summary }}</span>
      </button>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Bell } from '@element-plus/icons-vue'
import { hasAnyPermission } from '@/utils/permission'
import request from '@/utils/request'
type Notice = { id: number; applyId: number; title: string; summary?: string; readAt?: string; createdAt: string }
const enabled = computed(() => hasAnyPermission(['internship:apply:view', 'internship:apply:submit', 'internship:apply:audit']))
const unread = ref(0)
const items = ref<Notice[]>([])
const error = ref('')
const router = useRouter()
let timer: number | undefined
let sequence = 0
let socket: WebSocket | undefined
let heartbeat: number | undefined
let connection = 0
async function load() {
  const current = ++sequence
  if (!enabled.value) return
  try {
    const result = await request.get<unknown, { unread: number; items: Notice[] }>('/internship-followup/notifications',
      { silentBusinessError: true })
    if (current !== sequence) return
    unread.value = result.unread
    items.value = result.items
    error.value = ''
  } catch {
    if (current === sequence) error.value = '读取实习通知失败'
  }
}
function disconnect() {
  window.clearInterval(heartbeat)
  socket?.close()
  socket = undefined
}
async function connect() {
  const version = ++connection
  disconnect()
  if (!enabled.value) return
  try {
    const { ticket } = await request.post<unknown, { ticket: string }>('/internship-followup/notifications/ticket',
      undefined, { silentBusinessError: true })
    if (version !== connection || !enabled.value) return
    const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const stream = new WebSocket(protocol + '//' + location.host + '/api/chat/ws?ticket=' + encodeURIComponent(ticket))
    socket = stream
    stream.onmessage = (event) => {
      try { if (JSON.parse(event.data).type === 'internship-sync') void load() } catch { /* ignore invalid frame */ }
    }
    stream.onopen = () => {
      void load()
      heartbeat = window.setInterval(() => { if (stream.readyState === WebSocket.OPEN) stream.send('ping') }, 20000)
    }
    stream.onclose = () => {
      if (socket === stream) disconnect()
    }
  } catch {
    // 数据库收件箱继续通过定期刷新同步。
  }
}
watch(enabled, () => { void load(); void connect() })
onMounted(() => { void load(); void connect(); timer = window.setInterval(() => { void load(); if (!socket) void connect() }, 15000) })
onBeforeUnmount(() => { window.clearInterval(timer); ++sequence; ++connection; disconnect() })
async function open(notice: Notice) {
  try {
    if (!notice.readAt) await request.post('/internship-followup/notifications/' + notice.id + '/read')
    await router.push({ path: '/practice', query: { internship: String(notice.applyId) } })
    await load()
  } catch {
    // 请求拦截器显示错误。
  }
}
</script>

<style scoped>
.notices { max-height: 440px; overflow: auto; }
.notice { width: 100%; text-align: left; background: white; border: 0; border-bottom: 1px solid #e8f0f0; cursor: pointer; padding: 10px; color: #173a3a; }
.notice:hover { background: #eef9f8; }
.notice span:not(.el-tag) { display: block; margin-top: 5px; overflow-wrap: anywhere; }
.notice .el-tag { margin-left: 8px; }
</style>
