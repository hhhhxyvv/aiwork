<template>
  <el-card shadow="never">
    <template #header><strong>我的个人档案</strong></template>
    <el-form label-position="top" v-loading="loading" :disabled="!ready || saving || !hasPermission('student:profile:edit')">
      <el-form-item v-for="(label, key) in labels" :key="key" :label="label">
        <el-input v-model="form[key]" :type="key === 'displayName' ? 'text' : 'textarea'"
          :maxlength="key === 'displayName' ? 64 : 6000" :rows="2" />
      </el-form-item>
      <el-button v-permission="'student:profile:edit'" type="primary" :loading="saving" @click="save">保存档案</el-button>
    </el-form>
    <el-button v-if="!loading && !ready" @click="load">重新读取档案</el-button>
  </el-card>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { hasPermission } from '@/utils/permission'
import request from '@/utils/request'

const labels = { displayName: '姓名', introduction: '个人简介', education: '教育背景', skills: '技能与证书', intention: '求职意向' }
const form = reactive({ displayName: '', introduction: '', education: '', skills: '', intention: '' })
const loading = ref(false)
const ready = ref(false)
const saving = ref(false)

async function load() {
  loading.value = true
  try {
    Object.assign(form, await request.get('/student-profile/me'))
    ready.value = true
  } catch {
    ready.value = false
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    await request.put('/student-profile/me', form)
    ElMessage.success('个人档案已保存')
  } catch {
    // 请求拦截器展示服务端错误。
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>
