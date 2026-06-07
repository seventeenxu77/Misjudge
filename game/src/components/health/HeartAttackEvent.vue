<script setup lang="ts">
/**
 * 心脏病发作弹窗（非死亡情形）。死亡情形由 DeathScreen 接管，不会经过本组件。
 */
import { computed, onMounted } from 'vue'
import { HEART_ATTACK_LIMIT } from '@/data/balance'
import { playSfx } from '@/audio/sfx'
import type { HeartAttackResult } from '@/types'

const props = defineProps<{
  result: HeartAttackResult
}>()

const emit = defineEmits<{ dismiss: [] }>()

const remainingAfter = computed(
  () => HEART_ATTACK_LIMIT - props.result.heartAttacksUsedAfter,
)

// 弹窗出现即心脏病发作 → 播警报音
onMounted(() => playSfx('heartattack'))

function onConfirm() {
  emit('dismiss')
}
</script>

<template>
  <div class="overlay" @click.self="onConfirm">
    <div class="panel">
      <div class="header">
        <span class="emoji">💔</span>
        <h2>心脏病发作</h2>
      </div>

      <p class="lead">
        胸口一阵剧痛——你瘫倒在法官席上。随身的硝酸甘油片救了你一命，但代价不小。
      </p>

      <div class="grid">
        <div class="cell">
          <span class="cell-label">已用抢救额度</span>
          <span class="cell-value">
            {{ result.heartAttacksUsedAfter }} / {{ HEART_ATTACK_LIMIT }} 次
          </span>
        </div>
        <div class="cell">
          <span class="cell-label">剩余抢救额度</span>
          <span class="cell-value" :class="{ danger: remainingAfter <= 1 }">
            {{ remainingAfter }} 次
          </span>
        </div>
        <div class="cell">
          <span class="cell-label">压力回落</span>
          <span class="cell-value">-{{ result.stressReduction }}</span>
        </div>
        <div class="cell">
          <span class="cell-label">扣寿命</span>
          <span class="cell-value warn">-{{ result.lifeMonthsPenalty }} 月</span>
        </div>
      </div>

      <p v-if="result.trialForcedLoss" class="forced-loss">
        ⚠ 庭审被迫中断 — 案件按"逆舆论判负"处理（不计绩效奖金，权威与舆论受损）。
      </p>

      <p v-if="remainingAfter === 1" class="warning">
        ⚠ 只剩 1 次抢救额度——下次心脏病发作将当场猝死。
      </p>
      <p v-else-if="remainingAfter === 0" class="warning">
        ⚠ 抢救额度已耗尽——下次心脏病将致命。
      </p>

      <div class="actions">
        <button class="btn-confirm" @click="onConfirm">
          知道了，继续游戏
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 17, 17, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
  font-family: var(--font-mono);
}
.panel {
  background: var(--paper-white);
  border: var(--border-thick);
  padding: 22px 28px 18px;
  max-width: 500px;
  width: 90%;
  color: var(--ink-black);
  box-shadow: var(--shadow-red);
}
.header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: var(--border-thin);
}
.emoji {
  font-size: 2.4rem;
  line-height: 1;
}
.header h2 {
  margin: 0;
  color: var(--accent-red);
  font-size: var(--font-size-xl);
  letter-spacing: 0.08em;
  font-weight: var(--font-weight-bold);
}
.lead {
  font-size: var(--font-size-md);
  line-height: 1.5;
  color: var(--ink-black);
  margin: 0 0 14px 0;
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 14px;
}
.cell {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.cell-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  letter-spacing: 0.05em;
}
.cell-value {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
}
.cell-value.warn {
  color: var(--accent-amber);
}
.cell-value.danger {
  color: var(--accent-red);
}
.forced-loss {
  background: var(--accent-red-light);
  border: var(--border-thin);
  border-left: 6px solid var(--accent-red);
  padding: 10px 14px;
  margin: 0 0 10px 0;
  font-size: var(--font-size-base);
  color: var(--accent-red-dark);
  font-weight: var(--font-weight-bold);
}
.warning {
  background: var(--accent-red);
  border: var(--border-thick);
  padding: 10px 14px;
  margin: 0 0 14px 0;
  font-size: var(--font-size-md);
  color: var(--paper-white);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.05em;
  box-shadow: var(--shadow-card);
}
.actions {
  display: flex;
  justify-content: flex-end;
}
.btn-confirm {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 10px 22px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
  letter-spacing: 0.08em;
  box-shadow: var(--shadow-red);
  transition: all var(--transition-fast);
}
.btn-confirm:hover {
  background: var(--accent-red-dark);
  box-shadow: 4px 4px 0 var(--ink-black);
}
.btn-confirm:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--accent-red);
}
</style>
