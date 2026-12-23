<template>
  <el-dialog v-model="visible" title="个人中心" width="min(440px, calc(100vw - 32px))" append-to-body>
    <div v-if="loading" role="status" class="profile-status">正在加载个人资料…</div>
    <div v-else-if="failed" class="profile-status">
      <span role="status">个人资料加载失败</span>
      <el-button link type="primary" @click="loadProfile">重试</el-button>
    </div>
    <dl v-else-if="profile" class="profile-fields">
      <div v-for="field in fields" :key="field.key" class="profile-row">
        <dt>{{ field.label }}</dt>
        <dd>{{ profile[field.key]?.trim() || '未设置' }}</dd>
      </div>
    </dl>
  </el-dialog>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import request from '@/utils/request'

const visible = defineModel<boolean>({ required: true })
const fields = [
  { key: 'username', label: '用户名' },
  { key: 'realName', label: '真实姓名' },
  { key: 'email', label: '邮箱' },
  { key: 'phone', label: '电话号码' },
  { key: 'department', label: '院系' },
  { key: 'className', label: '班级' }
] as const
type Profile = Record<(typeof fields)[number]['key'], string | null>

const profile = ref<Profile>()
const loading = ref(false)
const failed = ref(false)
let activeRequest: AbortController | undefined

async function loadProfile() {
  activeRequest?.abort()
  const controller = new AbortController()
  activeRequest = controller
  profile.value = undefined
  failed.value = false
  loading.value = true
  try {
    const data = await request.get<Profile, Profile>('/auth/profile', {
      signal: controller.signal,
      silentBusinessError: true
    })
    if (!controller.signal.aborted) profile.value = data
  } catch {
    if (!controller.signal.aborted) failed.value = true
  } finally {
    if (!controller.signal.aborted) loading.value = false
  }
}

watch(visible, (open) => {
  if (open) {
    void loadProfile()
  } else {
    activeRequest?.abort()
    profile.value = undefined
  }
})
onBeforeUnmount(() => activeRequest?.abort())
</script>

<style scoped>
.profile-fields {
  margin: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}

.profile-row {
  display: grid;
  grid-template-columns: 6em minmax(0, 1fr);
  gap: 12px;
  padding: 11px 14px;
}

.profile-row + .profile-row {
  border-top: 1px solid var(--el-border-color-lighter);
}

.profile-row dt,
.profile-status {
  color: var(--el-text-color-secondary);
}

.profile-row dd {
  margin: 0;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.profile-status {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 48px;
}
</style>
