<script setup lang="ts">
/**
 * 剩余寿命可视化：显示"剩余月数 / 总过月数"，<= 3 月闪烁告警。
 *
 * 这个 HUD 不显示"硬封顶 60"，仅显示剩余（玩家关心的）。
 */
import { computed } from 'vue'

const props = defineProps<{
  monthsRemaining: number
  totalMonthsLived: number
}>()

const isDying = computed(() => props.monthsRemaining > 0 && props.monthsRemaining <= 3)

const yearsRemaining = computed(() => Math.floor(props.monthsRemaining / 12))
const monthsModRemaining = computed(() => props.monthsRemaining % 12)
</script>

<template>
  <div class="lifespan-bar" :class="{ dying: isDying, dead: monthsRemaining === 0 }">
    <div class="header">
      <span class="label">寿命</span>
      <span class="value">
        <template v-if="yearsRemaining > 0">
          {{ yearsRemaining }} 年
        </template>
        <template v-if="monthsModRemaining > 0">
          {{ monthsModRemaining }} 月
        </template>
        <template v-if="monthsRemaining === 0">归零</template>
      </span>
    </div>
    <div class="detail">
      剩 {{ monthsRemaining }} 月 / 已活 {{ totalMonthsLived }} 月
    </div>
  </div>
</template>

<style scoped>
.lifespan-bar {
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
  font-size: 1.05rem;
  font-weight: bold;
  color: #ffd86b;
}
.detail {
  font-size: 0.72rem;
  color: #8a7c6c;
  margin-top: 0.2rem;
}
.lifespan-bar.dying {
  border-color: #ff6b6b;
}
.lifespan-bar.dying .value {
  color: #ff6b6b;
  animation: blink 0.8s ease-in-out infinite alternate;
}
.lifespan-bar.dead .value {
  color: #5a4f42;
}
@keyframes blink {
  from { opacity: 0.5; }
  to { opacity: 1; }
}
</style>
