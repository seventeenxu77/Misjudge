<script setup lang="ts">
/**
 * 资源预加载页 — paper-noir 风格全屏覆盖 + 真实进度条。
 *
 * onMounted 触发关键资源预加载（usePreloader），进度到 100% 后淡出并 emit('done')，
 * 由 App.vue 编排层切入游戏主体。结局图/音频不在预加载范围（懒加载）。
 */
import { onMounted, ref, watch } from 'vue'
import { usePreloader } from '@/composables/usePreloader'

const emit = defineEmits<{ done: [] }>()

const { total, loaded, progress, start } = usePreloader()
const fadingOut = ref(false)

onMounted(() => {
  start()
})

// 到 100% 后先播淡出动画，再交棒，避免硬切闪烁
watch(progress, (p) => {
  if (p >= 100 && !fadingOut.value) {
    fadingOut.value = true
    window.setTimeout(() => emit('done'), 450)
  }
})
</script>

<template>
  <div class="loading-screen" :class="{ 'is-fading': fadingOut }">
    <div class="brand">MISJUDGE</div>

    <div class="bar-wrap">
      <div class="bar-track">
        <div class="bar-fill" :style="{ width: progress + '%' }" />
      </div>
      <div class="bar-meta">
        <span class="pct">{{ progress }}%</span>
        <span class="count">归档证物 {{ loaded }} / {{ total }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.loading-screen {
  position: fixed;
  inset: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2xl);
  background: var(--paper-bg);
  /* 与全局 body 一致的圆点纸纹，衔接 index.html 静态占位不跳色 */
  background-image: radial-gradient(var(--paper-bg-deep) 2px, transparent 2px);
  background-size: 24px 24px;
  transition: opacity 0.45s ease-out;
}

.loading-screen.is-fading {
  opacity: 0;
  pointer-events: none;
}

.brand {
  font-family: var(--font-mono);
  font-size: 44px;
  font-weight: var(--font-weight-bold);
  letter-spacing: 8px;
  color: var(--ink-black);
  /* paper-noir 标志性朱砂红偏移阴影 */
  text-shadow: var(--shadow-red);
}

.bar-wrap {
  width: min(440px, 70vw);
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.bar-track {
  height: 22px;
  border: var(--border-thick);
  background: var(--paper-white);
  box-shadow: var(--shadow-card);
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  background: var(--ink-black);
  transition: width var(--transition-base);
}

.bar-meta {
  display: flex;
  justify-content: space-between;
  font-family: var(--font-mono);
  font-size: var(--font-size-sm);
  letter-spacing: 1px;
  color: var(--ink-graphite);
}

.bar-meta .pct {
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
}
</style>
