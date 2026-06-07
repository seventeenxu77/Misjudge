<script setup lang="ts">
/**
 * 压力条 0-100：< 60 普通；60-80 黄；80-95 橙；>= 95 红闪烁。
 * 100 触发心脏病（外部 orchestrator 处理）。
 */
import { computed } from 'vue'

const props = defineProps<{
  value: number
}>()

const clampedValue = computed(() => Math.max(0, Math.min(100, props.value)))

const zone = computed<'calm' | 'warn' | 'danger' | 'critical'>(() => {
  const v = clampedValue.value
  if (v >= 95) return 'critical'
  if (v >= 80) return 'danger'
  if (v >= 60) return 'warn'
  return 'calm'
})

const zoneLabel = computed(() => {
  switch (zone.value) {
    case 'calm':
      return '平稳'
    case 'warn':
      return '紧张'
    case 'danger':
      return '危险'
    case 'critical':
      return '濒临心脏病'
  }
})
</script>

<template>
  <div class="stress-meter" :data-zone="zone">
    <div class="header">
      <span class="label">压力</span>
      <span class="value">{{ clampedValue }} / 100</span>
      <span class="zone">{{ zoneLabel }}</span>
    </div>
    <div class="bar">
      <div class="fill" :style="{ width: clampedValue + '%' }" />
    </div>
  </div>
</template>

<style scoped>
.stress-meter {
  background: #2d2a26;
  color: #f0e6d6;
  border: 1px solid #5a4f42;
  border-radius: 4px;
  padding: 0.5rem 0.8rem;
  font-family: 'Courier New', monospace;
  min-width: 180px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
}
.label {
  font-size: 0.8rem;
  color: #b0a796;
}
.value {
  font-size: 1rem;
  font-weight: bold;
}
.zone {
  font-size: 0.7rem;
  color: #b0a796;
}
.bar {
  position: relative;
  width: 100%;
  height: 10px;
  background: #14110f;
  border-radius: 5px;
  overflow: hidden;
}
.fill {
  height: 100%;
  background: #6bcfff;
  transition: width 0.3s ease, background 0.3s ease;
}
.stress-meter[data-zone='warn'] .fill {
  background: #ffd86b;
}
.stress-meter[data-zone='danger'] .fill {
  background: #fcb045;
}
.stress-meter[data-zone='danger'] .zone {
  color: #fcb045;
}
.stress-meter[data-zone='critical'] {
  border-color: #ff6b6b;
}
.stress-meter[data-zone='critical'] .fill {
  background: #ff6b6b;
  animation: pulse 0.8s ease-in-out infinite alternate;
}
.stress-meter[data-zone='critical'] .zone {
  color: #ff6b6b;
  font-weight: bold;
  animation: pulse 0.8s ease-in-out infinite alternate;
}
@keyframes pulse {
  from {
    opacity: 0.6;
  }
  to {
    opacity: 1;
  }
}
</style>
