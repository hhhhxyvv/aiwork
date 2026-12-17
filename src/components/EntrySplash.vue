<template>
  <main class="entry-splash" @click="emit('finish', false)">
    <button class="skip" type="button" @click.stop="emit('finish', false)">跳过</button>
    <span class="dot" aria-hidden="true"></span>
    <div class="brand">
      <h1>职达<span>AI</span></h1>
      <p>AI 陪你走完求职每一步</p>
    </div>
  </main>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'

const emit = defineEmits<{ finish: [automatic: boolean] }>()
let timer: ReturnType<typeof setTimeout>
onMounted(() => { timer = setTimeout(() => emit('finish', true), 2800) })
onUnmounted(() => clearTimeout(timer))
</script>

<style scoped>
.entry-splash {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  background: #fff;
  color: #173a3a;
}
.skip {
  position: absolute;
  top: 24px;
  right: 28px;
  background: transparent;
  border: 0;
  padding: 8px 12px;
  color: #617b7b;
  font: inherit;
  cursor: pointer;
}
.brand {
  position: absolute;
  inset: 50% 0 auto;
  transform: translateY(-50%);
  text-align: center;
  padding-inline: 16px;
}
.dot {
  display: block;
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #ffd84d;
  animation: dot-drop 1.45s both;
}
h1 {
  margin: 0;
  font-size: clamp(42px, 7vw, 54px);
  font-weight: 750;
  line-height: 1.2;
  letter-spacing: .1em;
  animation: rise .45s 1.4s ease-out both;
}
h1 span { color: #0fa3a3; }
p {
  position: absolute;
  inset: calc(100% + 15px) 0 auto;
  margin: 0;
  color: #7d9999;
  font-size: 15px;
  letter-spacing: .16em;
  animation: appear .45s 1.85s ease-out both;
}
@keyframes appear { from { opacity: 0; } to { opacity: 1; } }
@keyframes dot-drop {
  0% { top: -8px; opacity: 1; animation-timing-function: cubic-bezier(.45, 0, .85, .5); }
  48%, 56% { top: 50%; opacity: 1; transform: translate(-50%, -50%) scale(1); }
  100% { top: 50%; opacity: 0; transform: translate(-50%, -50%) scale(5); }
}
@keyframes rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  h1, p { animation: none; }
  .dot { display: none; }
}
</style>
