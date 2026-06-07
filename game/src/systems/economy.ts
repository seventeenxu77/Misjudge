/**
 * 经济 - 纯逻辑层
 *
 * Wallet 不可变操作。所有函数返回新 Wallet + 新增的 Transaction 数组。
 * 月度流水批量入账由 orchestrator.advanceMonth 编排。
 */

import type {
  CaseResolution,
  Transaction,
  TransactionCategory,
  Wallet,
} from '../types';
import {
  BANKRUPTCY_THRESHOLD,
  INITIAL_BALANCE,
  MONTHLY_PILL_COST,
  MONTHLY_PRISON_COST,
  SECURITY_TIER_MONTHLY_COST,
} from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 工厂
// ─────────────────────────────────────────────────────────────

export function createInitialWallet(): Wallet {
  return {
    balance: INITIAL_BALANCE,
    transactions: [],
    nextTxId: 1,
  };
}

// ─────────────────────────────────────────────────────────────
// 流水
// ─────────────────────────────────────────────────────────────

/**
 * 追加一笔流水，返回新 Wallet。delta 为 0 视作无效，不入账。
 */
export function applyTransaction(
  wallet: Wallet,
  month: number,
  delta: number,
  category: TransactionCategory,
  description: string,
): Wallet {
  if (delta === 0) return wallet;
  const tx: Transaction = {
    id: wallet.nextTxId,
    month,
    delta,
    category,
    description,
  };
  return {
    balance: wallet.balance + delta,
    transactions: [...wallet.transactions, tx],
    nextTxId: wallet.nextTxId + 1,
  };
}

/**
 * 案件结算入账：基础工资 + 顺民意奖金（如有）。
 * 注：心脏病强制判负的 case (forcedLossDueToHeartAttack=true) 不给基础工资。
 */
export function applyCaseEarnings(
  wallet: Wallet,
  resolution: CaseResolution,
  month: number,
  caseTitle: string,
): Wallet {
  let next = wallet;
  if (!resolution.forcedLossDueToHeartAttack && resolution.earnings > 0) {
    next = applyTransaction(
      next,
      month,
      resolution.earnings,
      'case_earnings',
      `案件 #${resolution.caseId}「${caseTitle}」基础工资`,
    );
  }
  if (resolution.performanceBonus > 0) {
    next = applyTransaction(
      next,
      month,
      resolution.performanceBonus,
      'case_bonus',
      `案件 #${resolution.caseId}「${caseTitle}」顺民意奖金`,
    );
  }
  return next;
}

/**
 * 一次性扣除当月的所有固定支出。返回新钱包 + 本次扣的总额（正数）。
 * @param securityLevel 私人安保等级（决定本月安保月费，见 SECURITY_TIER_MONTHLY_COST）
 */
export function applyMonthlyExpenses(
  wallet: Wallet,
  month: number,
  securityLevel = 0,
): { wallet: Wallet; totalExpense: number; breakdown: Transaction[] } {
  const breakdown: Transaction[] = [];
  let next = wallet;
  if (MONTHLY_PILL_COST > 0) {
    next = applyTransaction(
      next,
      month,
      -MONTHLY_PILL_COST,
      'monthly_pills',
      `第 ${month} 月药片支出`,
    );
    breakdown.push(next.transactions[next.transactions.length - 1]);
  }
  const securityCost = SECURITY_TIER_MONTHLY_COST[securityLevel] ?? 0;
  if (securityCost > 0) {
    next = applyTransaction(
      next,
      month,
      -securityCost,
      'monthly_security',
      `第 ${month} 月私人安保（${securityLevel} 级）`,
    );
    breakdown.push(next.transactions[next.transactions.length - 1]);
  }
  if (MONTHLY_PRISON_COST > 0) {
    next = applyTransaction(
      next,
      month,
      -MONTHLY_PRISON_COST,
      'monthly_prison',
      `第 ${month} 月监狱维护`,
    );
    breakdown.push(next.transactions[next.transactions.length - 1]);
  }
  const totalExpense = breakdown.reduce((s, t) => s - t.delta, 0);
  return { wallet: next, totalExpense, breakdown };
}

// ─────────────────────────────────────────────────────────────
// 破产判定
// ─────────────────────────────────────────────────────────────

export function isBankrupt(wallet: Wallet): boolean {
  return wallet.balance < BANKRUPTCY_THRESHOLD;
}
