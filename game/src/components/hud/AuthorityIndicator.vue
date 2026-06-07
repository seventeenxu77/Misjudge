<script setup lang="ts">
/**
 * 权威值 HUD 元件。范围 0-100，低于 20 变红。
 */
import { computed } from 'vue'
import { MAX_AUTHORITY } from '@/data/balance'

const props = defineProps<{
  authority: number
}>()

const pct = computed(() => Math.max(0, Math.min(100, (props.authority / MAX_AUTHORITY) * 100)))

const zone = computed<'ok' | 'low' | 'danger'>(() => {
  if (props.authority < 20) return 'danger'
  if (props.authority < 40) return 'low'
  return 'ok'
})
</script>

<template>
  <div class="authority-indicator" :data-zone="zone">
    <div class="header">
      <span class="label">权威</span>
      <span class="value">{{ authority }} / {{ MAX_AUTHORITY }}</span>
    </div>
    <div class="bar">
      <div class="fill" :style="{ width: pct + '%' }" />
    </div>
  </div>
</template>

<style scoped>
.authority-indicator {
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
  background: #b366ff;
  transition: width 0.3s ease, background 0.3s ease;
}
.authority-indicator[data-zone='low'] .fill {
  background: #fcb045;
}
.authority-indicator[data-zone='danger'] {
  border-color: #ff6b6b;
}
.authority-indicator[data-zone='danger'] .fill {
  background: #ff6b6b;
}
.authority-indicator[data-zone='danger'] .value {
  color: #ff6b6b;
}
</style>
