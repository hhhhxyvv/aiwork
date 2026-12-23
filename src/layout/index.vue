<!-- src/layout/index.vue -->
<template>
  <div class="app-layout">
    <!-- 左侧可折叠侧边栏 -->
    <aside class="sidebar" :class="{ collapsed: isCollapse }" :style="sidebarStyle">
      <div class="sidebar-color sidebar-color-top" aria-hidden="true"></div>
      <div class="sidebar-color sidebar-color-bottom" aria-hidden="true"></div>
      <div class="logo-area">
        <img class="logo-icon" src="/image/brand-z.svg" alt="" width="29" height="29" />
        <span v-show="!isCollapse" class="logo-text">职达<span class="logo-ai">AI</span></span>
      </div>

      <el-menu
        :default-active="activeMenu"
        class="menu-vertical"
        :collapse="isCollapse"
        :collapse-transition="false"
        router
      >
        <el-menu-item
          v-for="item in menuList"
          :key="item.path"
          :index="item.path"
        >
          <el-icon><component :is="item.icon" /></el-icon>
          <template #title>{{ item.title }}</template>
        </el-menu-item>
      </el-menu>
      <footer class="sidebar-footer">
        <div v-if="isStudent && !isCollapse && canAccessPath('/resume')" class="sidebar-resume">
          <el-progress type="circle" :width="62" :percentage="resumeScore ?? 0" color="#FFD84D">
            <span class="sidebar-score">{{ resumeScore ?? '—' }}</span>
          </el-progress>
          <div><strong>简历完整度</strong><p>补充项目成果，突出你的贡献。</p></div>
          <el-button round class="optimize" @click="router.push('/resume')">去优化</el-button>
        </div>
        <!-- TODO: 接入帮助与支持入口 -->
        <button type="button" title="帮助与支持" @click="ElMessage.info('帮助与支持暂未开放')"><el-icon><QuestionFilled /></el-icon><span v-if="!isCollapse">帮助与支持</span></button>
        <button type="button" title="退出登录" @click="handleCommand('logout')"><el-icon><SwitchButton /></el-icon><span v-if="!isCollapse">退出登录</span></button>
      </footer>
    </aside>

    <!-- 右侧主体 -->
    <div class="main-container">
      <!-- 顶部 Navbar -->
      <header class="navbar">
        <div class="nav-left">
          <button type="button" class="collapse-btn" :aria-label="isCollapse ? '展开导航' : '折叠导航'" :aria-expanded="!isCollapse" @click="isCollapse = !isCollapse">
            <el-icon>
            <Fold v-if="!isCollapse" />
            <Expand v-else />
            </el-icon>
          </button>
          <el-breadcrumb v-show="!(isStudent && activeMenu === '/dashboard')" separator="/" class="breadcrumb">
            <el-breadcrumb-item :to="{ path: getLandingPath() }">首页</el-breadcrumb-item>
            <el-breadcrumb-item>{{ currentRouteTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
          <form v-if="isStudent && activeMenu === '/dashboard' && hasPermission('job:post:view')"
                class="workspace-search" @submit.prevent="router.push({ path: '/job', query: { keyword: dashboardKeyword.trim() || undefined } })">
            <el-input v-model="dashboardKeyword" maxlength="100" aria-label="搜索岗位" placeholder="搜索岗位 / 公司 / 技能" clearable />
            <el-button native-type="submit" type="primary" round>搜索</el-button>
          </form>
        </div>

        <div class="nav-right">
          <InternshipInbox />
          <el-badge v-if="canAccessPath('/chat')" :value="unreadTotal" :hidden="!unreadTotal"><el-button link type="primary" @click="router.push('/chat')"><el-icon><Bell /></el-icon><span>招聘消息</span></el-button></el-badge>
          <el-button v-if="canAccessPath('/file-demo')" link type="primary" @click="router.push('/file-demo')">文件传输演示</el-button>
          <el-tag effect="dark" type="primary" class="role-badge">
            {{ userSession.roles.map(r => roleNameMap[r.replace(/^ROLE_/i, '').toLowerCase()] || r).join(' / ') || '未分配角色' }}
          </el-tag>
          <el-dropdown @command="handleCommand">
            <span class="user-profile">
              <el-avatar :size="32" class="user-avatar">
                <el-icon><UserFilled /></el-icon>
              </el-avatar>
              <span class="username">{{ workspaceDisplayName }}</span>
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人中心</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <PersonalProfileDialog v-model="profileOpen" />
        </div>
      </header>

      <!-- 主体内容区 -->
      <main class="content-body">
        <div class="workspace-content"><router-view /></div>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import InternshipInbox from './InternshipInbox.vue'
import PersonalProfileDialog from './PersonalProfileDialog.vue'
import { useChatConnection, unreadTotal } from "@/composables/useChatConnection"
useChatConnection()
import { ref, computed, provide, readonly, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { canAccessPath, getLandingPath } from '@/utils/permission'
import { userSession, clearSession } from '@/store/user'
import { workspaceDisplayName, workspaceRole } from '@/utils/workspacePresentation'
import { getMyResume } from '@/api/resume'
import { hasPermission } from '@/utils/permission'
import {
  Bell,
  QuestionFilled,
  SwitchButton,
  DataAnalysis,
  Document,
  Briefcase,
  OfficeBuilding,
  ChatDotRound,
  Reading,
  Fold,
  Expand,
  ArrowDown,
  UserFilled,
  Key
} from '@element-plus/icons-vue'

const route = useRoute()
const router = useRouter()
const profileOpen = ref(false)

// 折叠状态
const isCollapse = ref(window.matchMedia('(max-width: 760px)').matches)

// 展示共享会话的用户信息

// 角色名称映射
const roleNameMap: Record<string, string> = {
  student: '学生',
  counselor: '辅导员',
  hr: '企业 HR',
  admin: '院系管理员',
  permission_admin: '总权限管理员'
}

// 菜单只按服务器实际授权过滤
const isStudent = computed(() => workspaceRole.value === 'student')
const studentMenuOrder = ['/dashboard', '/job', '/resume', '/ai-interview', '/practice', '/chat', '/policy']
const menuList = computed(() => {
  const menus = userSession.menus.filter(item => item.showInSidebar && canAccessPath(item.path))
  if (!isStudent.value) return menus
  const rank = (path: string) => {
    const index = studentMenuOrder.indexOf(path)
    return index < 0 ? studentMenuOrder.length : index
  }
  return menus.sort((a, b) => rank(a.path) - rank(b.path))
})
const activeMenu = computed(() => route.path)
const dashboardKeyword = ref('')
watch(activeMenu, () => { dashboardKeyword.value = '' })
const activeIndex = computed(() => menuList.value.findIndex(item => item.path === activeMenu.value))
const sidebarStyle = computed(() => ({
  '--selected-index': activeIndex.value,
  '--channel-height': activeIndex.value < 0 ? '0px' : 'var(--menu-row)',
  '--join-radius': activeIndex.value < 0 ? '0px' : 'var(--channel-corner)'
}))
const resumeScore = ref<number | null>(null)
provide("workspaceResumeScore", readonly(resumeScore))
watch([() => isStudent.value && hasPermission('student:profile:view'), activeMenu],
  async ([allowed], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    if (!allowed) {
      resumeScore.value = null
      return
    }
    if (route.path === '/resume' && resumeScore.value !== null) return
    try {
      const resume = await getMyResume()
      if (current) resumeScore.value = resume?.integrityScore ?? null
    } catch {
      if (current) resumeScore.value = null
    }
  }, { immediate: true })

// 当前路由标题
const currentRouteTitle = computed(() => userSession.menus.find(menu => menu.path === route.path)?.title
  || (route.meta.title as string) || '工作台')

// 下拉菜单命令处理
const handleCommand = (command: string) => {
  if (command === 'logout') {
    clearSession()
    void router.replace('/login')
  } else if (command === 'profile') {
    profileOpen.value = true
  }
}
</script>

<style scoped>
.app-layout {
  display: flex;
  box-sizing: border-box;
  margin: 8px;
  height: calc(100dvh - 16px);
  border: 8px solid #12aaa5;
  border-radius: 28px;
  overflow: hidden;
  background: #fff;
}
.workspace-search { display: flex; gap: 8px; width: clamp(200px, 27vw, 360px); }
.sidebar {
  --menu-top: 82px;
  --menu-row: 50px;
  --channel-corner: 36px;
  --rail-fill: 40px;
  --channel-top: calc(var(--menu-top) + max(0, var(--selected-index)) * var(--menu-row));
  position: relative;
  isolation: isolate;
  flex: 0 0 auto;
  width: 236px;
  display: flex;
  flex-direction: column;
  overflow: auto;
  scrollbar-width: none;
  background: linear-gradient(#fff, #fff) right / calc(100% - var(--rail-fill)) 100% no-repeat,
              linear-gradient(145deg, #0e9b9b, #17b8b0) top / 100% calc(100dvh - 32px) no-repeat;
  transition: width .24s ease;
}
.sidebar.collapsed {
  --channel-corner: 29px;
  /* Keep the colored base left of both rounded joins, including the 58px rail. */
  --rail-fill: 24px;
  width: 64px;
}
:global(body:has(.app-layout)) { overflow: hidden; }
.sidebar-color {
  position: absolute;
  inset-inline: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(145deg, #0e9b9b, #17b8b0) no-repeat;
  background-size: 100% calc(100dvh - 32px);
  transition: top .24s ease, height .24s ease;
}
.sidebar-color-top {
  top: 0;
  height: var(--channel-top);
  border-bottom-right-radius: var(--join-radius);
}
.sidebar-color-bottom {
  top: calc(var(--channel-top) + var(--channel-height));
  bottom: 0;
  border-top-right-radius: var(--join-radius);
  background-position: bottom;
}
.logo-area {
  flex: 0 0 var(--menu-top);
  display: flex;
  align-items: center;
  padding-inline: 18px;
  gap: 10px;
  color: #fff;
}
.logo-icon { flex: none; width: 29px; height: 29px; box-sizing: border-box; padding: 4px; border-radius: 8px; background: #fff; }
.logo-text { font-size: 26px; font-weight: 750; white-space: nowrap; }
.logo-ai { color: #ffd84d; }
.menu-vertical,
.menu-vertical.el-menu--collapse {
  width: 100%;
  flex-shrink: 0;
  border: 0;
  --el-menu-bg-color: transparent;
  --el-menu-hover-bg-color: #ffffff21;
  --el-menu-text-color: #f1ffff;
  --el-menu-active-color: #087e7e;
}
:deep(.el-menu-item) {
  margin-inline-start: 10px;
  border-radius: 28px 0 0 28px;
  height: var(--menu-row);
  line-height: var(--menu-row);
  font-size: 17px;
}
:deep(.el-menu-item.is-active) { background: #fff; font-weight: 700; }
.sidebar.collapsed :deep(.el-menu-item) {
  margin-inline-start: 4px;
  padding-inline: 0 !important;
  justify-content: center;
}
.sidebar-footer {
  margin-top: auto;
  padding: 12px;
  color: #fff;
}
.sidebar-footer > button {
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 9px;
  cursor: pointer;
}
.sidebar-resume {
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 10px;
  padding: 11px;
  margin-bottom: 8px;
  background: #ffffff26;
  border-radius: 18px;
}
.sidebar-resume p { margin: 4px 0 0; font-size: 14px; }
.sidebar-score { color: #fff; font-size: 20px; }
.optimize { grid-column: 1 / -1; justify-self: end; background: #ffd84d; border: 0; color: #16233f; }

/* 右侧主体 */
.main-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  min-width: 0;
}

/* 顶部导航 */
.navbar {
  height: 60px;
  background: #fff;
  border-bottom: 1px solid var(--el-border-color-light);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  flex-shrink: 0;
}

.nav-left {
  display: flex;
  align-items: center;
  gap: 16px;
}

.collapse-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  background: var(--page-background);
  border: 0;
  border-radius: 8px;
  font-size: 18px;
  cursor: pointer;
  color: #4b5563;
  transition: color 0.2s;
}

.collapse-btn:hover {
  color: var(--el-color-primary);
}

.breadcrumb {
  font-size: 14px;
}

.nav-right {
  display: flex;
  align-items: center;
  gap: 16px;
}

.role-badge {
  font-size: 14px;
}

.user-profile {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.user-avatar {
  background-color: var(--el-color-primary);
}

.username {
  font-size: 14px;
  color: #374151;
}

/* 内容区 */
.content-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--page-padding);
  scrollbar-gutter: stable;
}
.workspace-content {
  min-width: 0;
  max-width: 1440px;
  margin-inline: auto;
}
@media (max-width: 760px) {
  .app-layout { position: relative; padding-left: 58px; width: auto; }
  .sidebar { position: absolute; inset: 0 auto 0 0; z-index: 5; box-sizing: border-box; box-shadow: 12px 0 26px #36567919; }
  .sidebar.collapsed { width: 58px; box-shadow: none; }
  .content-body { scrollbar-gutter: auto; }
  .logo-area { padding-inline: 12px; }
  .navbar { height: auto; min-height: 60px; padding: 8px 12px; flex-wrap: wrap; gap: 8px; }
  .nav-left, .nav-right { gap: 8px; flex-wrap: wrap; }
  .username { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .sidebar, .sidebar-color { transition: none; }
}
</style>
