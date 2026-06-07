/**
 * 钱包 Pinia store
 *
 * 持有 Wallet 与"上月入账明细"快照（lastMonthBreakdown / lastMonthDelta），
 * 供 MonthSummary 展示推进后的财务变动。
 *
 * 跨 store 联动（破产 game over）走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  CaseResolution,
  Transaction,
  TransactionCategory,
  Wallet,
} from '@/types';
import * as economy from '@/systems/economy';
import { playSfx } from '@/audio/sfx';

export const useWalletStore = defineStore('wallet', () => {
  // ───── State ─────
  const state = ref<Wallet>(economy.createInitialWallet());
  /** 最近一次 advanceMonth 的明细（收入 + 支出全部） */
  const lastMonthEntries = ref<Transaction[]>([]);
  /** 最近一次月度净变化 */
  const lastMonthDelta = ref<number>(0);

  // ───── Getters ─────
  const balance = computed(() => state.value.balance);
  const transactions = computed(() => state.value.transactions);
  const isBankrupt = computed(() => economy.isBankrupt(state.value));

  /** 上 N 条流水（最近的在前） */
  const recentTransactions = computed(() =>
    state.value.transactions.slice(-20).reverse(),
  );

  // ───── Actions ─────

  function reset(): void {
    state.value = economy.createInitialWallet();
    lastMonthEntries.value = [];
    lastMonthDelta.value = 0;
  }

  /**
   * 一次性的支出/收入入账（如解雇陪审员、贿赂）。
   * 由 orchestrator 或其他 store 调用——本 store 不知道业务语义。
   */
  function addTransaction(
    month: number,
    delta: number,
    category: TransactionCategory,
    description: string,
  ): Transaction | null {
    if (delta === 0) return null;
    if (delta < 0) playSfx('money'); // [音效] 主动支出（贿赂/招募/手术等一次性花钱；月度固定支出/收入走别的方法不触发）
    const prevCount = state.value.transactions.length;
    state.value = economy.applyTransaction(
      state.value,
      month,
      delta,
      category,
      description,
    );
    const newTx = state.value.transactions[prevCount];
    return newTx ?? null;
  }

  /** 案件结算入账（orchestrator.advanceMonth 内调） */
  function applyCaseEarnings(
    resolution: CaseResolution,
    month: number,
    caseTitle: string,
  ): Transaction[] {
    const before = state.value.transactions.length;
    state.value = economy.applyCaseEarnings(
      state.value,
      resolution,
      month,
      caseTitle,
    );
    return state.value.transactions.slice(before);
  }

  /** 月度固定支出（orchestrator.advanceMonth 内调；securityLevel 决定安保月费） */
  function applyMonthlyExpenses(month: number, securityLevel = 0): {
    breakdown: Transaction[];
    totalExpense: number;
  } {
    const { wallet, breakdown, totalExpense } = economy.applyMonthlyExpenses(
      state.value,
      month,
      securityLevel,
    );
    state.value = wallet;
    return { breakdown, totalExpense };
  }

  /** orchestrator 调，重置上月快照（在 advanceMonth 开头清空，结束写入） */
  function clearLastMonthSnapshot(): void {
    lastMonthEntries.value = [];
    lastMonthDelta.value = 0;
  }

  function pushLastMonthEntries(txs: Transaction[]): void {
    lastMonthEntries.value = [...lastMonthEntries.value, ...txs];
    for (const t of txs) lastMonthDelta.value += t.delta;
  }

  return {
    state,
    lastMonthEntries,
    lastMonthDelta,
    balance,
    transactions,
    isBankrupt,
    recentTransactions,
    reset,
    addTransaction,
    applyCaseEarnings,
    applyMonthlyExpenses,
    clearLastMonthSnapshot,
    pushLastMonthEntries,
  };
});
