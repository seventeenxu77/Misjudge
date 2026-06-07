<script setup lang="ts">
/**
 * 日历视图：长条多格 + 案件 uiColor 色块。
 *
 * 每个案件占用 scheduledTrialMonths 个连续格子；同一月可叠多个案件。
 * 当前月份用顶部三角 + 高亮列标识。
 */
import { computed } from 'vue'
import type { ActiveCase } from '@/types'

const props = defineProps<{
  activeCases: ActiveCase[]
  currentMonth: number
  /** 至少展示到第几月（含），默认 currentMonth + 2 */
  maxMonth?: number
}>()

const months = computed<number[]>(() => {
  let max = (props.maxMonth ?? props.currentMonth + 2)
  for (const ac of props.activeCases) {
    for (const m of ac.scheduledTrialMonths) {
      if (m > max) max = m
    }
  }
  const start = Math.max(1, props.currentMonth - 1)
  const out: number[] = []
  for (let m = start; m <= max; m++) out.push(m)
  return out
})

function isMonthInCase(ac: ActiveCase, month: number): boolean {
  return ac.scheduledTrialMonths.includes(month)
}

function cellState(ac: ActiveCase, month: number): 'empty' | 'scheduled' | 'done' {
  if (!isMonthInCase(ac, month)) return 'empty'
  const done = ac.completedTrials.some((t) => t.trialMonth === month)
  return done ? 'done' : 'scheduled'
}

function difficultyLabel(d: 'normal' | 'medium' | 'boss'): string {
  switch (d) {
    case 'normal':
      return '普通'
    case 'medium':
      return '中等'
    case 'boss':
      return 'BOSS'
  }
}
</script>

<template>
  <div class="case-calendar">
    <div class="cal-header">
      <span class="row-label">案件 \ 月份</span>
      <div class="month-cells">
        <div
          v-for="m in months"
          :key="m"
          class="month-cell-head"
          :class="{ current: m === currentMonth }"
        >
          <span class="month-num">{{ m }}</span>
          <span v-if="m === currentMonth" class="arrow">▼</span>
        </div>
      </div>
    </div>

    <div v-if="activeCases.length === 0" class="empty-row">
      （目前没有受理中的案件）
    </div>

    <div
      v-for="ac in activeCases"
      :key="ac.case.id"
      class="case-row"
    >
      <div class="row-label">
        <span class="case-title">#{{ ac.case.id }} {{ ac.case.title }}</span>
        <span class="case-diff" :data-diff="ac.case.difficulty">
          {{ difficultyLabel(ac.case.difficulty) }} · {{ ac.case.durationMonths }}月
        </span>
      </div>
      <div class="month-cells">
        <div
          v-for="m in months"
          :key="m"
          class="month-cell"
          :class="{
            current: m === currentMonth,
            empty: cellState(ac, m) === 'empty',
            scheduled: cellState(ac, m) === 'scheduled',
            done: cellState(ac, m) === 'done',
          }"
          :style="cellState(ac, m) !== 'empty' ? { background: ac.case.uiColor } : undefined"
          :title="cellState(ac, m) === 'done' ? '本月庭审已完成' : isMonthInCase(ac, m) ? '本月需开庭' : ''"
        >
          <span v-if="cellState(ac, m) === 'done'" class="done-mark">✓</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.case-calendar {
  font-family: var(--font-mono);
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 10px;
}
.cal-header,
.case-row {
  display: grid;
  grid-template-columns: 220px 1fr;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
}
.row-label {
  font-size: var(--font-size-base);
  color: var(--ink-graphite);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.case-title {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
}
.case-diff {
  font-size: var(--font-size-xs);
  letter-spacing: 0.05em;
  color: var(--ink-graphite);
  padding: 1px 5px;
  border: var(--border-thin);
  background: var(--paper-white);
  width: max-content;
}
.case-diff[data-diff='medium'] {
  color: var(--accent-amber);
  border-color: var(--accent-amber);
}
.case-diff[data-diff='boss'] {
  color: var(--paper-white);
  background: var(--accent-red);
  border-color: var(--accent-red);
}
.month-cells {
  display: flex;
  gap: 4px;
}
.month-cell-head,
.month-cell {
  width: 42px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-base);
}
.month-cell-head {
  flex-direction: column;
  color: var(--ink-black);
  background: var(--paper-white);
  border: var(--border-thin);
  height: 42px;
}
.month-cell-head .month-num {
  font-weight: var(--font-weight-bold);
}
.month-cell-head .arrow {
  color: var(--accent-red);
  font-size: var(--font-size-xs);
  line-height: 0.7;
}
.month-cell-head.current {
  background: var(--ink-black);
  border-color: var(--ink-black);
  color: var(--paper-white);
}
.month-cell-head.current .arrow {
  color: var(--paper-white);
}
.month-cell {
  background: var(--paper-white);
  border: var(--border-thin);
}
.month-cell.empty {
  background: var(--paper-bg-deep);
  border-style: dashed;
  border-color: var(--ink-faint);
  opacity: 0.5;
}
.month-cell.scheduled {
  border: var(--border-medium);
}
.month-cell.done {
  border: var(--border-medium);
  opacity: 0.55;
}
.month-cell.current {
  outline: 2px solid var(--accent-red);
  outline-offset: -2px;
}
.done-mark {
  color: var(--paper-white);
  font-weight: var(--font-weight-bold);
  text-shadow: 1px 1px 0 var(--ink-black);
  font-size: var(--font-size-md);
}
.empty-row {
  padding: 14px 8px;
  color: var(--ink-mute);
  font-style: italic;
  text-align: center;
}
</style>
