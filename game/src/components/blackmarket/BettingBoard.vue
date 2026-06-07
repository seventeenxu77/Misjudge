<script setup lang="ts">
/**
 * 地下盘口 · 庭审下注（08）。
 *
 * 对受理中、舆论够强、即将开庭的案件下注「有罪 / 无罪」。
 * 赔率与舆论反向（systems/betting.calculateBettingOdds），下注即扣本金；
 * 本场庭审出 verdict 后由 orchestrator.finishTrialV2 派彩结算。
 *
 * 组件直接读 store（CLAUDE.md：不 storeToRefs / 不二次包 computed），下注走 orchestrator。
 */
import { computed, reactive, watch } from 'vue'
import { useCaseStore } from '@/stores/caseStore'
import { useWalletStore } from '@/stores/walletStore'
import { useBettingStore } from '@/stores/bettingStore'
import * as orchestrator from '@/stores/orchestrator'
import * as betting from '@/systems/betting'
import { BET_MIN_STAKE, BET_MAX_STAKE } from '@/data/balance'
import type { ActiveCase, AttentionLevel, BetDirection } from '@/types'

const caseStore = useCaseStore()
const walletStore = useWalletStore()
const bettingStore = useBettingStore()

/** 是否有即将开庭（尚未审过）的庭审 */
function hasUpcomingTrial(ac: ActiveCase): boolean {
  return ac.scheduledTrialMonths.some(
    (m) => !ac.completedTrials.some((t) => t.trialMonth === m),
  )
}

/** 可下注案件：受理中 + 舆论开盘 + 有即将开庭 */
const bettableCases = computed(() =>
  caseStore.activeCases.filter(
    (ac) => hasUpcomingTrial(ac) && betting.isBettingActive(ac.case.opinionStrength),
  ),
)

/** 每个案件的下注金额输入（默认最小注；案件出现时初始化一次） */
const stakes = reactive<Record<number, number>>({})
watch(
  bettableCases,
  (cases) => {
    for (const ac of cases) {
      if (stakes[ac.case.id] === undefined) stakes[ac.case.id] = BET_MIN_STAKE
    }
  },
  { immediate: true },
)
function stakeFor(caseId: number): number {
  return stakes[caseId] ?? BET_MIN_STAKE
}

const msg = reactive<{ text: string; ok: boolean }>({ text: '', ok: false })

function oddsFor(ac: ActiveCase, dir: BetDirection): number {
  return betting.calculateBettingOdds(ac.case.opinionStrength, dir)
}
function potentialPayout(ac: ActiveCase, dir: BetDirection): number {
  return Math.round(stakeFor(ac.case.id) * oddsFor(ac, dir))
}
/** 逆民意 = 押的方向与案件预期舆论相反（高赔率，但额外喂反腐暴露） */
function isDefy(ac: ActiveCase, dir: BetDirection): boolean {
  return dir !== ac.case.expectedOpinion
}
function activeBetFor(caseId: number) {
  return bettingStore.activeBets.find((b) => b.caseId === caseId)
}
function canPlace(ac: ActiveCase): boolean {
  const amt = stakeFor(ac.case.id)
  return (
    Number.isInteger(amt) &&
    amt >= BET_MIN_STAKE &&
    amt <= BET_MAX_STAKE &&
    amt <= walletStore.balance &&
    !activeBetFor(ac.case.id)
  )
}

function place(ac: ActiveCase, dir: BetDirection): void {
  const res = orchestrator.placeBet(ac.case.id, dir, stakeFor(ac.case.id))
  msg.ok = res.ok
  if (res.ok && res.bet) {
    msg.text = `已下注 ¥${res.bet.amount} 押「${dirLabel(dir)}」@${res.bet.odds}——本场庭审出结果后结算。`
  } else {
    msg.text = res.reason ?? '下注失败。'
  }
}

/** [M2' 手动开盘] 对某案开盘坐庄——开盘后才能下注，且本案逆判将累积民愤。 */
function openBoard(ac: ActiveCase): void {
  const res = orchestrator.openBettingBoard(ac.case.id)
  msg.ok = res.ok
  msg.text = res.ok
    ? `已对「${ac.case.title}」开盘坐庄——逆民意判决将激起民愤，慎之。`
    : res.reason ?? '开盘失败。'
}

function dirLabel(d: BetDirection): string {
  return d === 'guilty' ? '有罪' : '无罪'
}
function attentionText(level: AttentionLevel): string {
  switch (level) {
    case 'low':
      return '关注度·一般'
    case 'medium':
      return '关注度·较高'
    case 'high':
      return '关注度·极高'
    case 'critical':
      return '关注度·全网直播'
  }
}

/** [盘口热度·纯展示] 投注人数 + 总注额（氛围数字，不影响赔率/结算） */
function buzzFor(ac: ActiveCase): { punters: number; pool: number } {
  return betting.estimateBetBuzz(ac.case.attentionLevel, ac.case.opinionStrength)
}
function fmtCount(n: number): string {
  return n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : n.toLocaleString('en-US')
}
function fmtMoney(n: number): string {
  return n >= 10000 ? `¥${(n / 10000).toFixed(0)} 万` : `¥${n.toLocaleString('en-US')}`
}
</script>

<template>
  <div class="betting-board">
    <p class="bb-intro">
      须先<strong>开盘坐庄</strong>才能下注；开盘后本案的<strong>逆民意判决会激起民愤</strong>（民愤填满→命丧街头）。赔率<strong>与舆论反向</strong>——押大众不看好的方向回报更高（庄家抽水）。下注是不明金钱，<strong>会抬高反腐部门暴露</strong>，<strong>逆民意</strong>下注尤甚。本场庭审出判决即结算。
    </p>

    <!-- 可下注案件 -->
    <div v-if="bettableCases.length === 0" class="bb-empty">
      当前没有可开盘的案件——需有「舆论足够极端」且「即将开庭」的受理案件。
    </div>

    <div v-for="ac in bettableCases" :key="ac.case.id" class="bet-case">
      <div class="bc-head">
        <span class="bc-title">#{{ ac.case.id }} {{ ac.case.title }}</span>
        <span class="bc-attention">{{ attentionText(ac.case.attentionLevel) }}</span>
      </div>

      <!-- 舆论条 -->
      <div class="opinion-row">
        <span class="op-label">舆论：{{ ac.case.opinionStrength }}% 认为有罪</span>
        <div class="op-bar">
          <div class="op-fill" :style="{ width: ac.case.opinionStrength + '%' }" />
        </div>
      </div>

      <!-- 未开盘：开盘坐庄 -->
      <template v-if="!bettingStore.isOpened(ac.case.id)">
        <div class="buzz-row preopen">
          🎲 预计 {{ fmtCount(buzzFor(ac).punters) }} 人在押 · {{ fmtMoney(buzzFor(ac).pool) }} 在盘
        </div>
        <div class="open-warn">
          ⚠ 开盘即<strong>亲自坐庄</strong>。开盘后本案<strong>逆民意判决</strong>会激起民愤——民愤填满，你将命丧街头。
        </div>
        <button class="open-btn" @click="openBoard(ac)">开盘坐庄</button>
      </template>

      <!-- 已开盘：热度 + 下注 -->
      <template v-else>
        <div class="opened-tag">● 已开盘 · 你正在坐庄</div>

        <!-- 盘口热度（纯氛围，不影响赔率） -->
        <div class="buzz-row">
          🎲 {{ fmtCount(buzzFor(ac).punters) }} 人在押 · {{ fmtMoney(buzzFor(ac).pool) }} 在盘
        </div>

        <!-- 已有活跃下注 -->
        <div v-if="activeBetFor(ac.case.id)" class="active-bet">
          <span class="ab-tag">已下注</span>
          押「{{ dirLabel(activeBetFor(ac.case.id)!.direction) }}」¥{{ activeBetFor(ac.case.id)!.amount }}
          @{{ activeBetFor(ac.case.id)!.odds }}
          <span class="ab-win">若中 ¥{{ Math.round(activeBetFor(ac.case.id)!.amount * activeBetFor(ac.case.id)!.odds) }}</span>
          <span class="ab-hint">本场庭审结算</span>
        </div>

        <!-- 下注表单 -->
        <template v-else>
          <div class="stake-row">
            <label>金额</label>
            <input
              v-model.number="stakes[ac.case.id]"
              type="number"
              :min="BET_MIN_STAKE"
              :max="BET_MAX_STAKE"
              :step="100"
            />
            <span class="stake-hint">¥{{ BET_MIN_STAKE }} ~ ¥{{ BET_MAX_STAKE }}</span>
          </div>
          <div class="bet-actions">
            <button
              class="bet-btn guilty"
              :class="{ defy: isDefy(ac, 'guilty') }"
              :disabled="!canPlace(ac)"
              @click="place(ac, 'guilty')"
            >
              <span class="bet-dir">押「有罪」<span v-if="isDefy(ac, 'guilty')" class="defy-tag">逆·暴露↑</span></span>
              <span class="bet-odds">@{{ oddsFor(ac, 'guilty') }}</span>
              <span class="bet-payout">潜在 ¥{{ potentialPayout(ac, 'guilty') }}</span>
            </button>
            <button
              class="bet-btn innocent"
              :class="{ defy: isDefy(ac, 'innocent') }"
              :disabled="!canPlace(ac)"
              @click="place(ac, 'innocent')"
            >
              <span class="bet-dir">押「无罪」<span v-if="isDefy(ac, 'innocent')" class="defy-tag">逆·暴露↑</span></span>
              <span class="bet-odds">@{{ oddsFor(ac, 'innocent') }}</span>
              <span class="bet-payout">潜在 ¥{{ potentialPayout(ac, 'innocent') }}</span>
            </button>
          </div>
        </template>
      </template>
    </div>

    <p v-if="msg.text" class="bb-msg" :class="{ ok: msg.ok }">{{ msg.text }}</p>

    <!-- 已结算历史 -->
    <div v-if="bettingStore.settledBets.length > 0" class="settled">
      <div class="settled-head">结算记录</div>
      <div
        v-for="b in bettingStore.settledBets"
        :key="b.id"
        class="settled-row"
        :data-result="b.result"
      >
        <span class="sr-result">{{ b.result === 'won' ? '✓ 赢' : '✗ 输' }}</span>
        <span class="sr-desc">押「{{ dirLabel(b.direction) }}」¥{{ b.amount }} @{{ b.odds }}</span>
        <span class="sr-case">{{ b.caseTitle }}</span>
        <span v-if="b.result === 'won'" class="sr-payout win">+¥{{ b.payout }}</span>
        <span v-else class="sr-payout lose">−¥{{ b.amount }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.betting-board {
  font-family: var(--font-mono);
}
.bb-intro {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin: 0 0 12px;
  line-height: 1.5;
}
.bb-intro strong {
  color: var(--accent-red);
}
.bb-empty {
  font-size: var(--font-size-sm);
  color: var(--ink-mute);
  font-style: italic;
  padding: 16px 0;
  text-align: center;
}

/* ── 单案下注卡 ── */
.bet-case {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 12px 14px;
  margin-bottom: 10px;
}
.bc-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 8px;
}
.bc-title {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
  color: var(--ink-black);
}
.bc-attention {
  font-size: var(--font-size-xs);
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
}

/* 舆论条 */
.opinion-row {
  margin-bottom: 6px;
}
.buzz-row {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
  letter-spacing: 0.03em;
  margin-bottom: 10px;
}
.buzz-row.preopen {
  font-style: italic;
  margin-bottom: 8px;
}

/* ── 开盘坐庄（未开盘） ── */
.open-warn {
  font-size: var(--font-size-xs);
  line-height: 1.5;
  color: var(--ink-graphite);
  background: var(--accent-amber-light, #fff6e0);
  border-left: 3px solid var(--accent-amber);
  padding: 6px 10px;
  margin-bottom: 8px;
}
.open-warn strong {
  color: var(--accent-red);
}
.open-btn {
  width: 100%;
  padding: 8px 10px;
  border: var(--border-medium);
  border-color: var(--accent-gold-dark);
  background: var(--paper-white);
  color: var(--accent-gold-dark);
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-base);
  letter-spacing: 0.08em;
  cursor: pointer;
  transition: all var(--transition-fast);
}
.open-btn:hover {
  background: var(--accent-gold-dark);
  color: var(--paper-white);
}
.open-btn:active {
  transform: translate(1px, 1px);
}

/* ── 已开盘标记 ── */
.opened-tag {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--accent-gold-dark);
  letter-spacing: 0.06em;
  margin-bottom: 6px;
}
.op-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.op-bar {
  width: 100%;
  height: 7px;
  background: var(--accent-green-light, #e6f0e6);
  border: var(--border-thin);
  overflow: hidden;
  margin-top: 3px;
}
.op-fill {
  height: 100%;
  background: var(--accent-red);
  transition: width var(--transition-base);
}

/* 金额输入 */
.stake-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: var(--font-size-sm);
}
.stake-row label {
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.stake-row input {
  width: 110px;
  padding: 4px 8px;
  border: var(--border-thin);
  background: var(--paper-white);
  font-family: inherit;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
}
.stake-hint {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
}

/* 下注按钮 */
.bet-actions {
  display: flex;
  gap: 8px;
}
.bet-btn {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  padding: 8px 10px;
  border: var(--border-medium);
  cursor: pointer;
  font-family: inherit;
  background: var(--paper-white);
  transition: all var(--transition-fast);
}
.bet-btn .bet-dir {
  font-weight: 900;
  font-size: var(--font-size-base);
}
.bet-btn .bet-odds {
  font-size: var(--font-size-md);
  font-weight: 900;
}
.bet-btn .bet-payout {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
}
.bet-btn.guilty {
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.bet-btn.guilty:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
}
.bet-btn.guilty:hover:not(:disabled) .bet-payout {
  color: var(--paper-white);
}
.bet-btn.innocent {
  color: var(--accent-green-dark);
  border-color: var(--accent-green);
}
.bet-btn.innocent:hover:not(:disabled) {
  background: var(--accent-green);
  color: var(--paper-white);
}
.bet-btn.innocent:hover:not(:disabled) .bet-payout {
  color: var(--paper-white);
}
.bet-btn:active:not(:disabled) {
  transform: translate(1px, 1px);
}
.bet-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.bet-btn.defy {
  border-style: dashed;
}
.defy-tag {
  display: inline-block;
  margin-left: 4px;
  font-size: var(--font-size-xs);
  background: var(--accent-amber);
  color: var(--ink-black);
  padding: 0 4px;
  font-weight: var(--font-weight-bold);
  font-style: normal;
  vertical-align: middle;
}

/* 已下注条 */
.active-bet {
  background: var(--paper-white);
  border: var(--border-medium);
  border-color: var(--accent-gold-dark);
  padding: 8px 12px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ab-tag {
  background: var(--accent-gold-dark);
  color: var(--paper-white);
  padding: 1px 8px;
  font-size: var(--font-size-xs);
}
.ab-win {
  color: var(--accent-green-dark);
}
.ab-hint {
  margin-left: auto;
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
  font-style: italic;
  font-weight: var(--font-weight-normal);
}

/* 提示消息 */
.bb-msg {
  margin: 10px 0 0;
  padding: 8px 12px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  background: var(--accent-red-light);
  border-left: 4px solid var(--accent-red);
  color: var(--accent-red-dark);
}
.bb-msg.ok {
  background: var(--accent-green-light);
  border-left-color: var(--accent-green);
  color: var(--accent-green-dark);
}

/* 结算记录 */
.settled {
  margin-top: 14px;
  padding-top: 10px;
  border-top: var(--border-thin);
}
.settled-head {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  letter-spacing: 0.08em;
  margin-bottom: 6px;
}
.settled-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  font-size: var(--font-size-xs);
  border-bottom: 1px dotted var(--ink-faint);
}
.sr-result {
  font-weight: 900;
  width: 36px;
  flex-shrink: 0;
}
.settled-row[data-result='won'] .sr-result {
  color: var(--accent-green-dark);
}
.settled-row[data-result='lost'] .sr-result {
  color: var(--ink-mute);
}
.sr-desc {
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
}
.sr-case {
  color: var(--ink-graphite);
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.sr-payout {
  font-weight: 900;
  flex-shrink: 0;
}
.sr-payout.win {
  color: var(--accent-green-dark);
}
.sr-payout.lose {
  color: var(--ink-mute);
}
</style>
