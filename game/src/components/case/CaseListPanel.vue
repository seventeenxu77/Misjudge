<script setup lang="ts">
/**
 * 案件受理列表：列出 pendingCases，点击"受理"加入 activeCases。
 * Boss 案件并行限制在 disabled prop 中传入由上层决定。
 */
import type { Case } from '@/types'

defineProps<{
  pendingCases: Case[]
  /** 是否禁止全部受理（如 Boss 案件已在跑） */
  acceptanceDisabled?: boolean
  disabledReason?: string
}>()

const emit = defineEmits<{
  accept: [caseId: number]
}>()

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

function onAccept(caseId: number) {
  emit('accept', caseId)
}
</script>

<template>
  <div class="case-list-panel">
    <div class="panel-head">
      <h3>待受理案件</h3>
      <span class="count">{{ pendingCases.length }} 件</span>
    </div>

    <div v-if="acceptanceDisabled" class="disabled-banner">
      ⚠ {{ disabledReason ?? '当前不可受理新案件' }}
    </div>

    <div v-if="pendingCases.length === 0" class="empty">
      （没有待受理的新案件）
    </div>

    <div class="case-grid">
      <div
        v-for="c in pendingCases"
        :key="c.id"
        class="case-card"
        :style="{ borderLeftColor: c.uiColor ?? '#999' }"
      >
        <div class="card-top">
          <div class="card-title-row">
            <span class="case-id">#{{ c.id }}</span>
            <span class="case-title">{{ c.title }}</span>
          </div>
          <span class="case-diff" :data-diff="c.difficulty">
            {{ difficultyLabel(c.difficulty) }} · {{ c.durationMonths }}月
          </span>
        </div>
        <p class="card-desc">{{ c.description }}</p>
        <div class="card-charges">
          罪名：<span>{{ c.charges.join('、') }}</span>
        </div>
        <div class="card-meta">
          <span>
            舆论倾向：
            <b :class="c.expectedOpinion">
              {{ c.expectedOpinion === 'guilty' ? '有罪' : '无罪' }}
            </b>
          </span>
          <span>基础工资：{{ c.baseSalary }}</span>
          <span>顺应奖金：+{{ c.performanceBonusOnWin }}</span>
        </div>
        <button
          class="btn-accept"
          :disabled="acceptanceDisabled"
          @click="onAccept(c.id)"
        >
          {{ acceptanceDisabled ? '不可受理' : '受理' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.case-list-panel {
  font-family: var(--font-mono);
}
.panel-head {
  display: none; /* 标题由父 .section-head 提供 */
}
.disabled-banner {
  background: var(--accent-red-light);
  border: var(--border-medium);
  border-color: var(--accent-red);
  color: var(--accent-red-dark);
  padding: 8px 12px;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  margin-bottom: 12px;
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  padding: 14px 0;
  text-align: center;
}
.case-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
.case-card {
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-black);
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: var(--shadow-sm);
  transition: transform var(--transition-fast);
}
.case-card:hover {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}
.card-title-row {
  display: flex;
  align-items: baseline;
  gap: 6px;
  flex-wrap: wrap;
}
.case-id {
  color: var(--ink-mute);
  font-size: var(--font-size-sm);
}
.case-title {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
}
.case-diff {
  font-size: var(--font-size-xs);
  letter-spacing: 0.05em;
  padding: 1px 6px;
  border: var(--border-thin);
  background: var(--paper-white);
  white-space: nowrap;
  color: var(--ink-graphite);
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
.card-desc {
  color: var(--ink-graphite);
  font-size: var(--font-size-sm);
  line-height: 1.4;
  margin: 0;
}
.card-charges {
  color: var(--ink-graphite);
  font-size: var(--font-size-sm);
}
.card-charges span {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.card-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--ink-graphite);
  font-size: var(--font-size-sm);
  padding-top: 4px;
  border-top: 1px dotted var(--ink-faint);
}
.card-meta b.guilty {
  color: var(--accent-red);
}
.card-meta b.innocent {
  color: var(--accent-green);
}
.btn-accept {
  margin-top: 4px;
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 8px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  box-shadow: var(--shadow-red);
  letter-spacing: 0.05em;
  transition: all var(--transition-fast);
}
.btn-accept:hover:not(:disabled) {
  background: var(--accent-red-dark);
  box-shadow: 4px 4px 0 var(--ink-black);
}
.btn-accept:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--accent-red);
}
.btn-accept:disabled {
  background: var(--ink-mute);
  color: var(--paper-bg);
  cursor: not-allowed;
  box-shadow: 2px 2px 0 var(--ink-mute);
}
</style>
