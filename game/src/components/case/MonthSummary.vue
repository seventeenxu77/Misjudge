<script setup lang="ts">
/**
 * 月度结算面板：展示最近一次 advanceToNextMonth 产出的 CaseResolution 列表。
 *
 * 由 caseStore.lastResolutions 驱动；玩家点"知道了"调 dismissLastResolutions。
 */
import { computed } from 'vue'
import type { CaseResolution, Transaction, NewsItem } from '@/types'
import { NEWS_CATEGORY_LABELS } from '@/types'

const props = defineProps<{
  resolutions: CaseResolution[]
  /** 当月所有流水（包含案件入账 + 月度支出） */
  walletEntries?: Transaction[]
  /** 本月净变化 */
  walletDelta?: number
  /** 用于把 caseId 解析回案件标题 */
  getCaseTitle?: (id: number) => string | undefined
  /** [每月新闻] 本月头条 */
  news?: NewsItem[]
}>()

const emit = defineEmits<{ dismiss: [] }>()

const totalEarnings = computed(() =>
  props.resolutions.reduce(
    (sum, r) => sum + r.earnings + r.performanceBonus,
    0,
  ),
)

const incomeEntries = computed(() =>
  (props.walletEntries ?? []).filter((t) => t.delta > 0),
)
const expenseEntries = computed(() =>
  (props.walletEntries ?? []).filter((t) => t.delta < 0),
)

const hasFinancialData = computed(
  () =>
    (props.walletEntries && props.walletEntries.length > 0) ||
    props.walletDelta !== undefined,
)

function title(id: number): string {
  return props.getCaseTitle?.(id) ?? `案件 #${id}`
}
</script>

<template>
  <div
    v-if="resolutions.length > 0 || hasFinancialData"
    class="month-summary"
  >
    <div class="head">
      <h3>📜 上个月度结算</h3>
      <span class="total" :class="{ neg: (walletDelta ?? 0) < 0 }">
        净变化：
        {{ (walletDelta ?? 0) >= 0 ? '+' : '' }}¥{{ walletDelta ?? totalEarnings }}
      </span>
    </div>

    <div v-if="resolutions.length > 0" class="resolutions">
      <div
        v-for="r in resolutions"
        :key="r.caseId"
        class="res-row"
        :class="{ obeyed: r.obeyedOpinion, defied: !r.obeyedOpinion }"
      >
        <div class="res-head">
          <span class="case-title">#{{ r.caseId }} {{ title(r.caseId) }}</span>
          <span class="verdict" :class="r.finalResult">
            最终判决：{{ r.finalResult === 'guilty' ? '有罪' : '无罪' }}
          </span>
        </div>

        <div class="res-meta">
          <span class="badge" :class="r.obeyedOpinion ? 'good' : 'bad'">
            {{ r.obeyedOpinion ? '✓ 顺应舆论' : '✗ 逆舆论' }}
          </span>
          <span class="earn">
            基础 ¥{{ r.earnings }}
            <template v-if="r.performanceBonus > 0">
              + 顺舆论奖金 ¥{{ r.performanceBonus }}
            </template>
            <template v-else>
              （无奖金）
            </template>
          </span>
          <span v-if="r.forcedLossDueToHeartAttack" class="heart-attack">
            ⚡ 心脏病强制判负
          </span>
        </div>
      </div>
    </div>

    <!-- [每月新闻] 本月头条 -->
    <div v-if="news && news.length > 0" class="news-feed">
      <div class="news-head">📰 本月头条</div>
      <div
        v-for="(n, i) in news"
        :key="i"
        class="news-item"
        :class="`cat-${n.category}`"
      >
        <span class="news-cat">{{ NEWS_CATEGORY_LABELS[n.category] }}</span>
        <span class="news-line">{{ n.headline }}</span>
      </div>
    </div>

    <!-- 财务明细 -->
    <div v-if="hasFinancialData" class="financial">
      <div v-if="incomeEntries.length > 0" class="fin-col">
        <div class="fin-head income">收入</div>
        <div
          v-for="t in incomeEntries"
          :key="t.id"
          class="fin-row income"
        >
          <span class="fin-desc">{{ t.description }}</span>
          <span class="fin-delta">+¥{{ t.delta }}</span>
        </div>
      </div>
      <div v-if="expenseEntries.length > 0" class="fin-col">
        <div class="fin-head expense">支出</div>
        <div
          v-for="t in expenseEntries"
          :key="t.id"
          class="fin-row expense"
        >
          <span class="fin-desc">{{ t.description }}</span>
          <span class="fin-delta">−¥{{ -t.delta }}</span>
        </div>
      </div>
    </div>

    <button class="btn-dismiss" @click="emit('dismiss')">
      知道了，进入本月
    </button>
  </div>
</template>

<style scoped>
.month-summary {
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: var(--shadow-red);
  padding: 14px 16px;
  font-family: var(--font-mono);
  margin-bottom: 18px;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 10px;
  padding-bottom: 8px;
  border-bottom: var(--border-thin);
}
.head h3 {
  margin: 0;
  color: var(--ink-black);
  font-size: var(--font-size-md);
  letter-spacing: 0.08em;
  font-weight: var(--font-weight-bold);
}
.total {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 3px 12px;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
}
.total.neg {
  background: var(--accent-red);
}
.resolutions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
}
.res-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-black);
  padding: 8px 12px;
}
.res-row.obeyed {
  border-left-color: var(--accent-green);
}
.res-row.defied {
  border-left-color: var(--accent-red);
}
.res-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 4px;
}
.case-title {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
}
.verdict {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  padding: 1px 8px;
  border: var(--border-thin);
}
.verdict.guilty {
  color: var(--paper-white);
  background: var(--accent-red);
  border-color: var(--accent-red);
}
.verdict.innocent {
  color: var(--paper-white);
  background: var(--accent-green);
  border-color: var(--accent-green);
}
.res-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
}
.badge {
  font-size: var(--font-size-xs);
  padding: 2px 6px;
  font-weight: var(--font-weight-bold);
  border: var(--border-thin);
}
.badge.good {
  background: var(--accent-green-light);
  color: var(--accent-green-dark);
  border-color: var(--accent-green);
}
.badge.bad {
  background: var(--accent-red-light);
  color: var(--accent-red-dark);
  border-color: var(--accent-red);
}
.heart-attack {
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
}
.financial {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 8px 0 12px;
}
.fin-col {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 6px 10px;
}
.fin-head {
  font-size: var(--font-size-sm);
  letter-spacing: 0.05em;
  margin-bottom: 4px;
  font-weight: var(--font-weight-bold);
  padding-bottom: 2px;
  border-bottom: 1px dotted var(--ink-faint);
}
.fin-head.income {
  color: var(--accent-green-dark);
}
.fin-head.expense {
  color: var(--accent-red-dark);
}
.fin-row {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: var(--font-size-sm);
  padding: 2px 0;
  color: var(--ink-black);
}
.fin-row.income .fin-delta {
  color: var(--accent-green-dark);
  font-weight: var(--font-weight-bold);
}
.fin-row.expense .fin-delta {
  color: var(--accent-red-dark);
  font-weight: var(--font-weight-bold);
}
.fin-desc {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.btn-dismiss {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 10px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  width: 100%;
  letter-spacing: 0.08em;
  box-shadow: var(--shadow-red);
  transition: all var(--transition-fast);
}
.btn-dismiss:hover {
  background: var(--accent-red-dark);
  box-shadow: 4px 4px 0 var(--ink-black);
}
.btn-dismiss:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--accent-red);
}

/* [每月新闻] 本月头条 */
.news-feed {
  margin-bottom: 12px;
  border: var(--border-thin);
  border-left: 6px solid var(--ink-graphite);
  background: var(--paper-bg);
  padding: 8px 12px;
}
.news-head {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  letter-spacing: 0.08em;
  margin-bottom: 6px;
  color: var(--ink-black);
}
.news-item {
  display: flex;
  gap: 8px;
  align-items: baseline;
  font-size: var(--font-size-sm);
  line-height: 1.5;
  padding: 2px 0;
  color: var(--ink-black);
}
.news-cat {
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  padding: 0 5px;
  border: var(--border-thin);
  color: var(--ink-graphite);
}
.news-item.cat-verdict .news-cat {
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.news-item.cat-exposure .news-cat {
  color: var(--accent-amber, #b8860b);
}
.news-line {
  flex: 1;
}
</style>
