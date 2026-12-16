<template>
  <div class="auth-page">
    <div class="auth-frame">
      <aside class="auth-brand" aria-label="职达AI">
        <div class="auth-wordmark">职达<span>AI</span></div>
        <p class="auth-tagline">AI 陪你走完<br />求职每一步</p>
        <span class="auth-accent" aria-hidden="true"></span>
        <p class="auth-features">改简历 · 练面试 · 收回复</p>
        <p class="auth-roles">学生 / 辅导员 / 企业HR<br />院系管理员 / 总权限管理员</p>
      </aside>
      <main class="auth-panel">
        <div class="register-card">
          <div class="header">
            <h1 class="title">创建账号</h1>
          </div>

          <!-- 四类角色切换 -->
          <div class="role-switcher">
            <div
              v-for="r in roles"
              :key="r.value"
              class="role-item"
              :class="{ active: form.role === r.value }"
              @click="changeRole(r.value)"
            >
              {{ r.label }}
            </div>
          </div>

          <el-form ref="formRef" :model="form" :rules="rules" size="large" @keyup.enter="handleRegister">
            <!-- 通用基础字段 -->
            <el-form-item prop="username">
              <el-input v-model="form.username" placeholder="请输入用户名 / 账号" :prefix-icon="User" clearable />
            </el-form-item>
            <el-form-item prop="realName">
              <el-input v-model="form.realName" :placeholder="getRealNamePlaceholder()" :prefix-icon="Postcard" clearable />
            </el-form-item>
            <el-form-item prop="password">
              <el-input v-model="form.password" type="password" placeholder="设置密码（不少于 6 位）" :prefix-icon="Lock" show-password />
            </el-form-item>
            <el-form-item prop="confirmPassword">
              <el-input v-model="form.confirmPassword" type="password" placeholder="再次确认密码" :prefix-icon="Lock" show-password />
            </el-form-item>

            <!-- 邮箱验证：注册后该邮箱也可直接用于邮箱验证码登录 -->
            <el-form-item prop="email">
              <el-input
                v-model="form.email"
                placeholder="请输入邮箱，用于接收注册验证码"
                :prefix-icon="Message"
                clearable
              />
            </el-form-item>

            <el-form-item prop="captchaCode">
              <div class="code-row">
                <el-input v-model="form.captchaCode" placeholder="图形验证码" maxlength="4" />
                <img
                  v-if="captchaImg"
                  class="captcha-img"
                  :src="captchaImg"
                  alt="图形验证码，点击刷新"
                  title="看不清？点击刷新"
                  @click="refreshCaptcha"
                />
                <el-button
                  class="send-btn"
                  :disabled="countdown > 0 || sendingCode"
                  :loading="sendingCode"
                  @click="handleSendEmailCode"
                >
                  {{ countdown > 0 ? countdown + 's 后重发' : '获取邮箱验证码' }}
                </el-button>
              </div>
            </el-form-item>

            <el-form-item prop="emailCode">
              <el-input
                v-model="form.emailCode"
                placeholder="请输入邮箱收到的 6 位验证码"
                maxlength="6"
                :prefix-icon="Key"
                clearable
              />
            </el-form-item>

            <!-- 1. 学生专属字段 -->
            <template v-if="form.role === 'student'">
              <el-form-item prop="studentId">
                <el-input v-model="form.studentId" placeholder="请输入学号（8位数字）" :prefix-icon="Collection" clearable />
              </el-form-item>
              <el-form-item prop="major">
                <el-input v-model="form.major" placeholder="请输入专业（如：软件工程）" :prefix-icon="Reading" clearable />
              </el-form-item>
            </template>

            <!-- 2. 辅导员专属字段 -->
            <template v-else-if="form.role === 'counselor'">
              <el-form-item prop="teacherId">
                <el-input v-model="form.teacherId" placeholder="请输入教工号" :prefix-icon="Collection" clearable />
              </el-form-item>
              <el-form-item prop="department">
                <el-input v-model="form.department" placeholder="所带院系 / 班级（如：信息工程学院）" :prefix-icon="OfficeBuilding" clearable />
              </el-form-item>
            </template>

            <!-- 3. 企业HR专属字段 -->
            <template v-else-if="form.role === 'hr'">
              <el-form-item prop="company">
                <el-input v-model="form.company" placeholder="请输入所属企业全称" :prefix-icon="OfficeBuilding" clearable />
              </el-form-item>
              <el-form-item prop="industry">
                <el-input v-model="form.industry" placeholder="所属行业（如：互联网/金融）" :prefix-icon="Briefcase" clearable />
              </el-form-item>
            </template>

            <!-- 4. 院系管理员专属字段 -->
            <template v-else-if="form.role === 'admin'">
              <el-form-item prop="adminCode">
                <el-input v-model="form.adminCode" placeholder="请输入管理员注册邀请码" :prefix-icon="Lock" clearable />
              </el-form-item>
              <el-form-item prop="department">
                <el-input v-model="form.department" placeholder="管辖院系（如：计算机学院）" :prefix-icon="OfficeBuilding" clearable />
              </el-form-item>
            </template>
          </el-form>

          <el-button type="primary" class="submit-btn" :loading="loading" @click="handleRegister">
            {{ loading ? '正在注册...' : '立即注册并完成认证' }}
          </el-button>

          <div class="footer">
            已有账号？
            <el-link type="primary" :underline="false" @click="$router.push('/login')">直接登录</el-link>
          </div>
        </div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { FormInstance, FormRules } from 'element-plus'
import { register, getCaptcha, sendEmailCode } from '@/api/auth'
import {
  User,
  Lock,
  Postcard,
  OfficeBuilding,
  Collection,
  Reading,
  Briefcase,
  Message,
  Key
} from '@element-plus/icons-vue'

const router = useRouter()
const formRef = ref<FormInstance>()
const loading = ref(false)

/* ==================== 邮箱验证（注册发码 + 图形验证码） ==================== */
const captchaKey = ref('')
const captchaImg = ref('')
const countdown = ref(0)
const sendingCode = ref(false)
let countdownTimer: ReturnType<typeof setInterval> | null = null

/** 刷新图形验证码（验证码一次性，每次校验后都换一张） */
const refreshCaptcha = async () => {
  try {
    const res = await getCaptcha()
    captchaKey.value = res.captchaKey
    captchaImg.value = res.captchaImg
    form.captchaCode = ''
  } catch {
    captchaImg.value = ''
  }
}

/** 启动 60 秒重发倒计时 */
const startCountdown = () => {
  countdown.value = 60
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      if (countdownTimer) clearInterval(countdownTimer)
      countdownTimer = null
      countdown.value = 0
    }
  }, 1000)
}

/** 发送注册邮箱验证码（后端要求：图形验证码正确 + 邮箱未被占用） */
const handleSendEmailCode = async () => {
  if (!form.email) {
    ElMessage.warning('请先输入邮箱')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    ElMessage.warning('邮箱格式不正确')
    return
  }
  if (!form.captchaCode) {
    ElMessage.warning('请先输入图形验证码')
    return
  }
  sendingCode.value = true
  try {
    await sendEmailCode(form.email, {
      scene: 'register',
      captchaKey: captchaKey.value,
      captchaCode: form.captchaCode
    })
    ElMessage.success('验证码已发送，请查收邮箱（5 分钟内有效）')
    startCountdown()
  } catch {
    // 错误提示由请求拦截器统一弹出，这里只负责刷新图形验证码
  } finally {
    sendingCode.value = false
    // 图形验证码读后即删，无论成功失败都要换一张
    refreshCaptcha()
  }
}

onMounted(refreshCaptcha)
onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer)
})

const roles = [
  { label: '学生', value: 'student' },
  { label: '辅导员', value: 'counselor' },
  { label: '企业HR', value: 'hr' },
  { label: '院系管理员', value: 'admin' }
]

const form = reactive({
  role: 'student',
  username: '',
  realName: '',
  password: '',
  confirmPassword: '',
  // 邮箱验证
  email: '',
  captchaCode: '',
  emailCode: '',
  // 角色专属
  studentId: '',
  major: '',
  teacherId: '',
  department: '',
  company: '',
  industry: '',
  adminCode: ''
})

const changeRole = (roleValue: string) => {
  form.role = roleValue
  formRef.value?.clearValidate()
}

const getRealNamePlaceholder = () => {
  if (form.role === 'student') return '学生真实姓名'
  if (form.role === 'counselor') return '辅导员姓名'
  if (form.role === 'hr') return 'HR / 招聘负责人姓名'
  return '管理员姓名'
}

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, message: '用户名至少 3 个字符', trigger: 'blur' }
  ],
  realName: [{ required: true, message: '请输入真实姓名', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码至少 6 位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请确认密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.password) {
          callback(new Error('两次输入的密码不一致'))
        } else {
          callback()
        }
      },
      trigger: 'blur'
    }
  ],
  email: [
    { required: true, message: '请输入邮箱', trigger: 'blur' },
    { type: 'email', message: '邮箱格式不正确', trigger: 'blur' }
  ],
  captchaCode: [{ required: true, message: '请输入图形验证码', trigger: 'blur' }],
  emailCode: [
    { required: true, message: '请输入邮箱验证码', trigger: 'blur' },
    { len: 6, message: '邮箱验证码为 6 位数字', trigger: 'blur' }
  ],
  studentId: [{ required: true, message: '学号不能为空', trigger: 'blur' }],
  major: [{ required: true, message: '专业不能为空', trigger: 'blur' }],
  teacherId: [{ required: true, message: '教工号不能为空', trigger: 'blur' }],
  department: [{ required: true, message: '院系信息不能为空', trigger: 'blur' }],
  company: [{ required: true, message: '企业全称不能为空', trigger: 'blur' }],
  industry: [{ required: true, message: '所属行业不能为空', trigger: 'blur' }],
  adminCode: [{ required: true, message: '管理员注册必须输入校验码', trigger: 'blur' }]
}

const handleRegister = async () => {
  if (!formRef.value) return
  await formRef.value.validate(async (valid) => {
    if (!valid) return
    loading.value = true
    try {
      // 调用真实后端注册：后端会校验邮箱验证码，通过后把邮箱写入账号
      await register({
        username: form.username,
        password: form.password,
        role_code: form.role,
        email: form.email,
        email_code: form.emailCode
      })

      // 注册成功后暂存用户名与角色，跳回登录页自动填充
      localStorage.setItem('registered_username', form.username)
      localStorage.setItem('registered_role', form.role)

      ElMessage.success('注册成功！已为您转至登录')
      router.push('/login')
    } catch {
      ElMessage.error('注册遇到问题，请重试')
    } finally {
      loading.value = false
    }
  })
}
</script>

<style scoped>
.role-switcher {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-bottom: 20px;
  padding: 5px;
  background: #f4f6fa;
  border-radius: 10px;
}

.role-item {
  padding: 8px 0;
  text-align: center;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
  border-radius: 6px;
  transition: all 0.2s ease;
}

.role-item:hover {
  color: var(--el-color-primary);
}

.role-item.active {
  color: #fff;
  font-weight: 600;
  background: var(--el-color-primary);
  box-shadow: 0 4px 10px rgba(57, 118, 189, 0.3);
}

.submit-btn {
  width: 100%;
  height: 44px;
  margin-top: 6px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 2px;
  border: none;
  border-radius: 10px;
  background: var(--el-color-primary);
  transition: all 0.25s;
}

/* 邮箱验证行：图形验证码输入 + 图片 + 发码按钮 */
.code-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.code-row .el-input {
  flex: 1 1 auto;
  min-width: 90px;
}

.captcha-img {
  flex: 0 0 96px;
  width: 96px;
  height: 40px;
  border: 1px solid #dcdfe6;
  border-radius: 6px;
  cursor: pointer;
  object-fit: cover;
  background: #f4f6fa;
}

.send-btn {
  flex: 0 0 auto;
  height: 40px;
  padding: 0 12px;
  font-size: 13px;
  color: var(--el-color-primary);
  border-color: #a5d4f7;
}

.submit-btn:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 18px rgba(57, 118, 189, 0.35);
}

.footer {
  margin-top: 14px;
  text-align: center;
  font-size: 13px;
  color: #909399;
}
</style>
<style src="./auth-shell.css"></style>
