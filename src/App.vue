<template>
  <Transition name="entry-handoff" :css="animateLogin">
    <EntrySplash v-if="showSplash && route.path === '/login'" @finish="finishSplash" />
  </Transition>
  <router-view v-if="!showSplash || route.path !== '/login'"
               :class="{ 'entry-login-reveal': animateLogin && route.path === '/login' }" />
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import EntrySplash from '@/components/EntrySplash.vue'

const route = useRoute()
const showSplash = ref(!localStorage.getItem('token'))
const animateLogin = ref(false)
watch(() => route.path, path => { if (path !== '/login') animateLogin.value = false })

function finishSplash(automatic: boolean) {
  animateLogin.value = automatic && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  showSplash.value = false
}
</script>

<style>
.entry-handoff-leave-active {
  z-index: 100;
  pointer-events: none;
  transition: opacity 180ms ease-out;
}
.entry-handoff-leave-to { opacity: 0; }
.entry-login-reveal .auth-frame { animation: entry-login-in 280ms ease-out both; }
@keyframes entry-login-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .entry-handoff-leave-active { transition: none; }
  .entry-login-reveal .auth-frame { animation: none; }
}

:root {
  --page-background: #F0F8F8;
  --surface: #FFFFFF;
  --workspace-panel-border: #E8F0F0;
  --workspace-panel-radius: 20px;
  --workspace-gap: 14px;
  --page-padding: 18px;
  --card-padding: 17px 18px;
  --card-hover-shadow: 0 8px 22px rgba(29, 43, 69, .07);
  --brand-blue: #087F80;
  --ai-teal: #17B8B0;
  --teal-text: #009E90;
  --warning-orange: #F2542D;
  --title-color: #16233F;
  --body-color: #5B6B82;
  --muted-color: #93A1B5;
  --tint-blue: #EAF1FE;
  --tint-teal: #E9F8F6;
  --tint-orange: #FFF1EC;
  --text-page: 36px;
  --text-card: 20px;
  --text-list: 15.5px;
  --text-body: 16px;
  --text-caption: 14px;
  --text-metric: 34px;
  --el-color-primary: var(--brand-blue);
  --el-color-primary-light-3: #35A4A4;
  --el-color-primary-light-5: #75C4C4;
  --el-color-primary-light-7: #A7DBDB;
  --el-color-primary-light-8: #CDEDED;
  --el-color-primary-light-9: var(--tint-teal);
  --el-color-primary-dark-2: #066C6C;
  --el-color-success: var(--teal-text);
  --el-color-success-light-9: var(--tint-teal);
  --el-color-warning: var(--warning-orange);
  --el-color-warning-light-9: var(--tint-orange);
  --el-text-color-primary: var(--title-color);
  --el-text-color-regular: var(--body-color);
  --el-text-color-secondary: var(--muted-color);
  --el-border-color-light: var(--workspace-panel-border);
  --el-border-radius-base: 9px;
  --el-font-size-base: var(--text-body);
  --el-font-family: "Inter", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
}

body {
  background: var(--page-background);
  color: var(--el-text-color-primary);
  font-family: var(--el-font-family);
}

.workspace-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 var(--workspace-gap);
  color: var(--title-color);
}
.workspace-heading h1, h1.workspace-heading {
  margin-block-start: 0;
  font-size: var(--text-page);
  font-weight: 720;
  line-height: 1.2;
  letter-spacing: -0.035em;
}
.workspace-heading h1 { margin-block-end: 0; }
.workspace-content .el-card {
  --el-card-border-radius: var(--workspace-panel-radius);
  --el-card-border-color: var(--workspace-panel-border);
}
.workspace-content .el-card__header {
  padding: var(--card-padding);
  color: var(--title-color);
  font-size: var(--text-card);
  font-weight: 650;
}
.workspace-content .el-card__body { padding: var(--card-padding); }
.workspace-content .el-card.is-hover-shadow {
  box-shadow: none;
  transition: box-shadow .18s ease, transform .18s ease;
}
.workspace-content .el-card.is-hover-shadow:hover {
  box-shadow: var(--card-hover-shadow);
  transform: translateY(-1px);
}
.workspace-content .el-tag {
  --el-tag-border-radius: 999px;
  font-size: var(--text-caption);
}
.workspace-content .el-tag--info.el-tag--light {
  --el-tag-bg-color: var(--page-background);
  --el-tag-border-color: transparent;
  --el-tag-text-color: var(--body-color);
}
@media (prefers-reduced-motion: reduce) {
  .workspace-content .el-card.is-hover-shadow { transition: none; }
  .workspace-content .el-card.is-hover-shadow:hover { transform: none; }
}
.workspace-content .el-table { --el-table-header-text-color: #526985; }
.workspace-content .el-pagination { flex-wrap: wrap; row-gap: 6px; }

.el-card {
  --el-card-border-radius: var(--workspace-panel-radius);
  --el-card-border-color: var(--el-border-color-light);
}

.el-dialog {
  --el-dialog-border-radius: 20px;
}

.el-dialog__title { font-weight: 700; }

.el-table th.el-table__cell { background: var(--page-background); }

.job-publish-dialog,
.job-detail-dialog {
  --el-dialog-margin-top: 5dvh;
  max-height: 90dvh;
  display: flex;
  flex-direction: column;
}

.job-publish-dialog .el-dialog__body,
.job-detail-dialog .el-dialog__body {
  min-height: 0;
  overflow-y: auto;
}

html,
body,
#app {
  margin: 0;
  padding: 0;
  height: 100%;
}
</style>
