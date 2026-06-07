<script setup lang="ts">
/**
 * 主动舆论操作面板 —— F 段（07 后半）。
 *
 * 4 个舆论维度按钮：花钱引导该维度民意 ±5。
 * 操作 cost + delta 在 balance.ts 定义。
 */
import type { OpinionDimension } from '@/types'
import { OPINION_MANIPULATE_COST, OPINION_MANIPULATE_DELTA } from '@/data/balance'

const DIMS: { key: OpinionDimension; label: string; desc: string }[] = [
  { key: '暴力', label: '暴力犯罪', desc: '公众对暴力案件的态度' },
  { key: '财产', label: '经济财产', desc: '对诈骗/受贿/盗窃的态度' },
  { key: '政治', label: '政治渎职', desc: '对官员渎职的态度' },
  { key: '道德', label: '社会道德', desc: '对道德争议案件的态度' },
]

defineProps<{
  opinion: Record<OpinionDimension, number>
  walletBalance: number
}>()

const emit = defineEmits<{
  push: [dimension: OpinionDimension, direction: 1 | -1]
}>()

const COST = OPINION_MANIPULATE_COST
const DELTA = OPINION_MANIPULATE_DELTA
</script>

<template>
  <div class="opinion-panel">
    <div class="head">
      <span>📢 引导舆论</span>
      <span class="cost-hint">每次 ¥{{ COST }} · 影响 ±{{ DELTA }}</span>
    </div>
    <div class="dim-grid">
      <div v-for="d in DIMS" :key="d.key" class="dim-row">
        <div class="dim-info">
          <span class="dim-label">{{ d.label }}</span>
          <span
            class="dim-value"
            :class="
              (opinion[d.key] ?? 0) > 0
                ? 'guilty'
                : (opinion[d.key] ?? 0) < 0
                  ? 'innocent'
                  : ''
            "
          >
            {{ (opinion[d.key] ?? 0) > 0 ? '+' : '' }}{{ opinion[d.key] ?? 0 }}
          </span>
          <span class="dim-desc">{{ d.desc }}</span>
        </div>
        <div class="dim-actions">
          <button
            class="btn-push up"
            :disabled="walletBalance < COST"
            :title="'推向有罪（+¥' + COST + '）'"
            @click="emit('push', d.key, 1)"
          >
            ▲ 有罪
          </button>
          <button
            class="btn-push down"
            :disabled="walletBalance < COST"
            :title="'推向无罪（+¥' + COST + '）'"
            @click="emit('push', d.key, -1)"
          >
            ▼ 无罪
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.opinion-panel {
  font-family: var(--font-mono);
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 10px;
  color: var(--ink-black);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  padding-bottom: 6px;
  border-bottom: var(--border-thin);
}
.cost-hint {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-normal);
}
.dim-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.dim-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 8px 10px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}
.dim-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.dim-label {
  font-size: var(--font-size-base);
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.dim-value {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.dim-value.guilty {
  color: var(--accent-red);
}
.dim-value.innocent {
  color: var(--accent-green);
}
.dim-desc {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
}
.dim-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}
.btn-push {
  padding: 4px 10px;
  border: var(--border-thin);
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.05em;
  transition: all var(--transition-fast);
}
.btn-push.up {
  background: var(--paper-white);
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.btn-push.up:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
}
.btn-push.down {
  background: var(--paper-white);
  color: var(--accent-green);
  border-color: var(--accent-green);
}
.btn-push.down:hover:not(:disabled) {
  background: var(--accent-green);
  color: var(--paper-white);
}
.btn-push:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
</style>
