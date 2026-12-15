<!-- src/layout/index.vue -->
<template>
  <div class="app-layout">
    <!-- 左侧可折叠侧边栏 -->
    <aside class="sidebar" :class="{ collapsed: isCollapse }">
      <div class="logo-area">
        <el-icon class="logo-icon"><Compass /></el-icon>
        <span v-show="!isCollapse" class="logo-text">AI就业系统</span>
      </div>

      <el-menu
        :default-active="activeMenu"
        class="menu-vertical"
        :collapse="isCollapse"
        :collapse-transition="false"
        router
        background-color="#ffffff"
        text-color="#5B6B82"
        active-text-color="#2F6FED"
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
          <el-breadcrumb separator="/" class="breadcrumb">
            <el-breadcrumb-item :to="{ path: getLandingPath() }">首页</el-breadcrumb-item>
            <el-breadcrumb-item>{{ currentRouteTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>

        <div class="nav-right">
          <el-badge v-if="canAccessPath('/chat')" :value="unreadTotal" :hidden="!unreadTotal"><el-button link type="primary" @click="router.push('/chat')">招聘消息</el-button></el-badge>
          <el-button v-if="canAccessPath('/file-demo')" link type="primary" @click="router.push('/file-demo')">文件传输演示</el-button>
          <el-tag effect="dark" type="primary" class="role-badge">
            {{ userSession.roles.map(r => roleNameMap[r.replace(/^ROLE_/i, '').toLowerCase()] || r).join(' / ') || '未分配角色' }}
          </el-tag>
          <el-dropdown @command="handleCommand">
            <span class="user-profile">
              <el-avatar :size="32" class="user-avatar">
                <el-icon><UserFilled /></el-icon>
              </el-avatar>
              <span class="username">{{ currentUsername }}</span>
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item command="profile">个人中心</el-dropdown-item>
                <el-dropdown-item command="logout" divided>退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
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
import { useChatConnection, unreadTotal } from "@/composables/useChatConnection"
useChatConnection()
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { canAccessPath, getLandingPath } from '@/utils/permission'
import { userSession, clearSession } from '@/store/user'
import {
  Compass,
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

// 折叠状态
const isCollapse = ref(window.matchMedia('(max-width: 760px)').matches)

// 展示共享会话的用户信息
const currentUsername = computed(() => userSession.userInfo.realName || userSession.userInfo.name || userSession.userInfo.username || '用户')

// 角色名称映射
const roleNameMap: Record<string, string> = {
  student: '学生',
  counselor: '辅导员',
  hr: '企业 HR',
  admin: '院系管理员',
  permission_admin: '总权限管理员'
}

// 菜单只按服务器实际授权过滤
const menuList = computed(() => userSession.menus.filter(item => item.showInSidebar && canAccessPath(item.path)))

// 当前激活菜单
const activeMenu = computed(() => route.path)
// 当前路由标题
const currentRouteTitle = computed(() => userSession.menus.find(menu => menu.path === route.path)?.title
  || (route.meta.title as string) || '工作台')

// 下拉菜单命令处理
const handleCommand = (command: string) => {
  if (command === 'logout') {
    ElMessageBox.confirm('确定要退出当前系统吗？', '提示', {
      confirmButtonText: '确定',
      cancelButtonText: '取消',
      type: 'warning'
    })
      .then(() => {
        // 完整清理登录态与 RBAC 缓存（与 Login.vue 写入的 key 一一对应）
        clearSession()
        ElMessage.success('已安全退出')
        router.push('/login')
      })
      .catch(() => {})
  } else if (command === 'profile') {
    ElMessage.info('个人中心开发中')
  }
}
</script>

<style scoped>
.app-layout {
  display: flex;
  width: 100vw;
  height: 100dvh;
  overflow: hidden;
  background: var(--page-background);
}

/* 侧边栏 */
.sidebar {
  width: 220px;
  height: 100%;
  background-color: #fff;
  border-right: 1px solid #dce8f6;
  display: flex;
  flex-direction: column;
  transition: width 0.28s ease;
  user-select: none;
  flex-shrink: 0;
}

.sidebar.collapsed {
  width: 64px;
}

.logo-area {
  height: 60px;
  display: flex;
  align-items: center;
  padding: 0 20px;
  gap: 12px;
  background: #fff;
  border-bottom: 1px solid var(--el-border-color-light);
  flex-shrink: 0;
}

.logo-icon {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--el-color-primary-light-9);
  font-size: 20px;
  color: var(--el-color-primary);
  flex-shrink: 0;
}

.logo-text {
  font-size: 16px;
  font-weight: 700;
  color: var(--el-color-primary);
  white-space: nowrap;
  letter-spacing: 0.2px;
}

.menu-vertical {
  flex: 1;
  border-right: none;
  min-height: 0;
  overflow-y: auto;
  padding-block: 12px;
}

:deep(.el-menu-item) {
  margin: 4px 10px;
  border-radius: 9px;
  height: 44px;
}

:deep(.el-menu-item:hover) {
  background: var(--page-background) !important;
  color: var(--el-color-primary) !important;
}

:deep(.el-menu-item.is-active) {
  background: var(--el-color-primary-light-9) !important;
  font-weight: 650;
}
:deep(.el-menu-item.is-active::before) {
  content: '';
  position: absolute;
  inset: 12px auto 12px 0;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--brand-blue);
}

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
  font-size: 12px;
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
  .sidebar { transition: none; }
}
</style>
