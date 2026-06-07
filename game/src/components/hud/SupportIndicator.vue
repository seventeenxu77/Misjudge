<script setup lang="ts">
/**
 * 支持率 HUD 元件。范围 0-100。
 */
import { computed } from 'vue'
import { MAX_SUPPORT } from '@/data/balance'

const props = defineProps<{
  support: number
}>()

const pct = computed(() => Math.max(0, Math.min(100, (props.support / MAX_SUPPORT) * 100)))
</script>

<template>
  <div class="support-indicator">
    <div class="header">
      <span class="label">支持率</span>
      <span class="value">{{ support }} / {{ MAX_SUPPORT }}</span>
    </div>
    <div class="bar">
      <div class="fill" :style="{ width: pct + '%' }" />
    </div>
  </div>
</template>

<style scoped>
.support-indicator {
  background: #2d2a26;
  color: #f0e6d6;
  border: 1px solid #5a4f42;
  border-radius: 4px;
  padding: 0.5rem 0.8rem;
  font-family: 'Courier New', monospace;
  min-width: 150px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
.label {
  font-size: 0.8rem;
  color: #b0a796;
}
.value {
  font-size: 0.95rem;
  font-weight: bold;
}
.bar {
  width: 100%;
  height: 8px;
  background: #14110f;
  border-radius: 4px;
  overflow: hidden;
  margin-top: 0.2rem;
}
.fill {
  height: 100%;
  background: #5fd97a;
  transition: width 0.3s ease;
}
</style>
