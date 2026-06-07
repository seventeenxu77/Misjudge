<script setup lang="ts">
/**
 * 钱包 HUD：显示当前余额；接近破产线时变红。
 */
import { computed } from 'vue'
import { BANKRUPTCY_THRESHOLD } from '@/data/balance'

const props = defineProps<{
  balance: number
  /** 上月净变化（可选，显示 ▲/▼ 数额） */
  lastDelta?: number
}>()

const zone = computed<'rich' | 'normal' | 'low' | 'crisis'>(() => {
  if (props.balance < BANKRUPTCY_THRESHOLD + 200) return 'crisis' // 接近破产
  if (props.balance < 300) return 'low'
  if (props.balance > 3000) return 'rich'
  return 'normal'
})

const lastDeltaSign = computed(() => {
  if (props.lastDelta === undefined) return ''
  if (props.lastDelta > 0) return '▲'
  if (props.lastDelta < 0) return '▼'
  return '·'
})
</script>

<template>
  <div class="wallet-display" :data-zone="zone">
    <div class="header">
      <span class="label">钱包</span>
      <span
        v-if="lastDelta !== undefined && lastDelta !== 0"
        class="last-delta"
        :class="lastDelta >= 0 ? 'income' : 'expense'"
      >
        {{ lastDeltaSign }} {{ lastDelta >= 0 ? '+' : '' }}¥{{ lastDelta }}
      </span>
    </div>
    <div class="balance">
      ¥{{ balance }}
    </div>
  </div>
</template>

<style scoped>
.wallet-display {
  background: #2d2a26;
  color: #f0e6d6;
  border: 1px solid #5a4f42;
  border-radius: 4px;
  padding: 0.5rem 0.8rem;
  font-family: 'Courier New', monospace;
  min-width: 140px;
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
.last-delta {
  font-size: 0.72rem;
}
.last-delta.income {
  color: #5fd97a;
}
.last-delta.expense {
  color: #ff8484;
}
.balance {
  font-size: 1.2rem;
  font-weight: bold;
  margin-top: 0.15rem;
  color: #ffd86b;
}
.wallet-display[data-zone='low'] .balance {
  color: #fcb045;
}
.wallet-display[data-zone='crisis'] {
  border-color: #ff6b6b;
}
.wallet-display[data-zone='crisis'] .balance {
  color: #ff6b6b;
  animation: pulse 0.8s ease-in-out infinite alternate;
}
.wallet-display[data-zone='rich'] .balance {
  color: #b8ffc0;
}
@keyframes pulse {
  from { opacity: 0.6; }
  to { opacity: 1; }
}
</style>
