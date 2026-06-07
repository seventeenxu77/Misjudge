<script setup lang="ts">
/**
 * 心脏病抢救次数：💗 已用 X / 3 次，第 4 次猝死。
 */
import { computed } from 'vue'
import { HEART_ATTACK_LIMIT } from '@/data/balance'

const props = defineProps<{
  used: number
}>()

const slots = computed(() => {
  // 显示 3 颗心，已用的变灰
  const arr: Array<'used' | 'free' | 'fatal'> = []
  for (let i = 0; i < HEART_ATTACK_LIMIT; i++) {
    arr.push(i < props.used ? 'used' : 'free')
  }
  // 第 4 颗 = 猝死警示
  arr.push(props.used >= HEART_ATTACK_LIMIT ? 'fatal' : 'fatal')
  return arr
})

const remaining = computed(() => Math.max(0, HEART_ATTACK_LIMIT - props.used))
const dangerLast = computed(() => remaining.value === 1)
</script>

<template>
  <div class="ha-indicator" :class="{ danger: dangerLast }">
    <div class="header">
      <span class="label">心脏抢救</span>
      <span class="value">{{ remaining }} / {{ HEART_ATTACK_LIMIT }} 次</span>
    </div>
    <div class="hearts">
      <span
        v-for="(s, i) in slots"
        :key="i"
        class="heart"
        :data-state="s"
      >
        <template v-if="s === 'used'">🖤</template>
        <template v-else-if="s === 'free'">❤️</template>
        <template v-else>💀</template>
      </span>
    </div>
  </div>
</template>

<style scoped>
.ha-indicator {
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
  margin-bottom: 0.2rem;
}
.label {
  font-size: 0.8rem;
  color: #b0a796;
}
.value {
  font-size: 0.95rem;
  font-weight: bold;
}
.hearts {
  display: flex;
  gap: 0.2rem;
  font-size: 1rem;
}
.heart {
  filter: saturate(0.9);
}
.ha-indicator.danger {
  border-color: #ff6b6b;
}
.ha-indicator.danger .value {
  color: #ff6b6b;
  animation: blink 0.8s ease-in-out infinite alternate;
}
@keyframes blink {
  from { opacity: 0.5; }
  to { opacity: 1; }
}
</style>
