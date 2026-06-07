/**
 * 黑市下注（地下盘口）Pinia store（08）
 *
 * 只持有下注状态 + 调纯逻辑（systems/betting）。
 * 扣本金 / 派彩入账 / 在 finishTrialV2 结算 等跨 store 联动走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { BetDirection, BettingState, BlackMarketBet } from '@/types';
import * as betting from '@/systems/betting';

export const useBettingStore = defineStore('betting', () => {
  // ───── State ─────
  const state = ref<BettingState>(betting.createInitialBetting());

  // ───── Getters ─────
  /** 活跃（未结算）下注 */
  const activeBets = computed(() => betting.activeBets(state.value));
  /** 已结算下注（最近的在前，供历史展示） */
  const settledBets = computed(() =>
    state.value.bets.filter((b) => b.result !== undefined).slice().reverse(),
  );

  // ───── Actions ─────
  function reset(): void {
    state.value = betting.createInitialBetting();
  }

  function hasActiveBetForCase(caseId: number): boolean {
    return betting.hasActiveBetForCase(state.value, caseId);
  }

  /** [M2' 手动开盘] 该案是否已开盘（模板内读 state.value，自动追踪响应） */
  function isOpened(caseId: number): boolean {
    return betting.isBoardOpened(state.value, caseId);
  }

  /** [M2' 手动开盘] 开盘某案（资格校验在 orchestrator.openBettingBoard）。 */
  function openBoard(caseId: number): void {
    state.value = betting.openBoard(state.value, caseId);
  }

  /** 追加一笔下注（orchestrator 已扣本金后调）。 */
  function addBet(params: {
    caseId: number;
    caseTitle: string;
    direction: BetDirection;
    amount: number;
    odds: number;
    month: number;
  }): BlackMarketBet {
    const { state: next, bet } = betting.addBet(state.value, params);
    state.value = next;
    return bet;
  }

  /**
   * 结算某案件全部活跃下注（orchestrator 在 finishTrialV2 调）。
   * 返回刚结算的明细，供 orchestrator 给赢家派彩入账。
   */
  function settleForCase(
    caseId: number,
    verdict: BetDirection,
  ): BlackMarketBet[] {
    const { state: next, settled } = betting.settleBetsForCase(
      state.value,
      caseId,
      verdict,
    );
    state.value = next;
    return settled;
  }

  return {
    state,
    activeBets,
    settledBets,
    reset,
    hasActiveBetForCase,
    isOpened,
    openBoard,
    addBet,
    settleForCase,
  };
});
