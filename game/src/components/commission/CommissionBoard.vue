<script setup lang="ts">
/**
 * 任务系统（11）- 委托板（骨架·发现占位）
 *
 * 列出某节点（location）的固定人物委托 + 接取/放弃。
 * 暂代未实装的"地图游荡遇人/事件"——后续换成 NPC(09)/事件(12) 演出。
 */
import { computed } from 'vue'
import { useCommissionStore } from '@/stores/commissionStore'
import { useCaseStore } from '@/stores/caseStore'
import type { CommissionReward } from '@/types'

const props = defineProps<{ location: string }>()
const commissionStore = useCommissionStore()
const caseStore = useCaseStore()

const list = computed(() => commissionStore.atLocation(props.location))

function caseTitle(caseId: number): string {
  return caseStore.getCase(caseId)?.title ?? `#${caseId}`
}

function rewardText(r: CommissionReward): string {
  switch (r.kind) {
    case 'money':
      return `💰 ${r.value} 元`
    case 'authority':
      return `⚖ 权威 +${r.value}`
    case 'stress':
      return `😌 压力 ${r.value}`
    case 'card':
      return `🃏 案件专属卡`
    case 'affinity':
      return `🤝 好感 +${r.value}`
    default:
      return '—'
  }
}
</script>

<template>
  <div v-if="list.length" class="cm-board">
    <h3 class="cm-board-title">📜 可接委托</h3>
    <div
      v-for="c in list"
      :key="c.id"
      class="cm-card"
      :class="{ accepted: commissionStore.isAccepted(c.id) }"
    >
      <div class="cm-head"><b>{{ c.giver }}</b> · 关于「{{ caseTitle(c.caseId) }}」</div>
      <div class="cm-title">{{ c.title }}</div>
      <div class="cm-desc">{{ c.desc }}</div>
      <div class="cm-foot">
        <span class="cm-side">要求判{{ c.side === '原告' ? '有罪' : '无罪' }}</span>
        <span class="cm-reward">{{ rewardText(c.reward) }}</span>
        <button
          v-if="!commissionStore.isAccepted(c.id)"
          class="cm-btn"
          @click="commissionStore.accept(c.id)"
        >
          接取
        </button>
        <button v-else class="cm-btn cm-abandon" @click="commissionStore.abandon(c.caseId)">
          ✓ 已接 · 放弃
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.cm-board {
  background: var(--paper-white);
  border: var(--border-thick);
  padding: 16px 20px;
}
.cm-board-title {
  margin: 0 0 12px 0;
  font-size: var(--font-size-md);
  font-weight: 900;
  letter-spacing: 0.08em;
}
.cm-card {
  border: var(--border-thin);
  background: var(--paper-bg);
  padding: 12px 14px;
  margin-bottom: 10px;
}
.cm-card:last-child {
  margin-bottom: 0;
}
.cm-card.accepted {
  border-color: var(--accent-red);
  box-shadow: var(--shadow-red);
}
.cm-head {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin-bottom: 4px;
}
.cm-title {
  font-weight: 900;
  font-size: var(--font-size-base);
  margin-bottom: 4px;
}
.cm-desc {
  font-size: var(--font-size-sm);
  font-style: italic;
  margin-bottom: 8px;
  line-height: 1.4;
}
.cm-foot {
  display: flex;
  align-items: center;
  gap: 12px;
}
.cm-side {
  font-size: var(--font-size-sm);
  font-weight: 700;
}
.cm-reward {
  font-size: var(--font-size-sm);
  font-weight: 900;
  color: var(--accent-red);
}
.cm-btn {
  margin-left: auto;
  background: var(--ink-black);
  color: var(--paper-white);
  border: var(--border-thin);
  padding: 6px 14px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-red);
}
.cm-btn:hover {
  background: var(--accent-red);
}
.cm-abandon {
  background: var(--accent-red);
}
</style>
