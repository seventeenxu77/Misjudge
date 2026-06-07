/**
 * 黑市下注（地下盘口）- 纯逻辑层（08）
 *
 * 纯函数：开盘判定 + 赔率计算（与舆论反向）+ 结算。无副作用、不碰其他 store。
 * 跨 store 调度（扣本金 / 派彩入账 / 在 finishTrialV2 结算）见 stores/bettingStore.ts + orchestrator。
 */

import type { AttentionLevel, BetDirection, BettingState, BlackMarketBet } from '../types';
import {
  BET_ACTIVATION_MARGIN,
  BET_BUZZ_AVG_STAKE,
  BET_BUZZ_BASE_PUNTERS,
  BET_MAX_ODDS,
  BET_MIN_ODDS,
  BET_PAYOUT_MULTIPLIER,
  BET_PROB_CLAMP_HI,
  BET_PROB_CLAMP_LO,
} from '../data/balance';

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function createInitialBetting(): BettingState {
  return { bets: [], nextBetId: 1, openedCaseIds: [] };
}

/**
 * [开盘资格] 舆论是否够极端 → 该案能否手动开盘。
 * opinionStrength：0-100，认为有罪的比例。偏离 50 越远，舆论越极端、越有盘口。
 * M2'：这只是「能不能开」；是否真开盘见 isBoardOpened（玩家手动 openBoard）。
 */
export function isBettingActive(opinionStrength: number): boolean {
  return Math.abs(opinionStrength - 50) >= BET_ACTIVATION_MARGIN;
}

/** [M2' 手动开盘] 该案是否已被玩家开盘。 */
export function isBoardOpened(state: BettingState, caseId: number): boolean {
  return state.openedCaseIds.includes(caseId);
}

/** [M2' 手动开盘] 开盘某案（幂等：已开盘原样返回）。资格校验由调用方（orchestrator）完成。 */
export function openBoard(state: BettingState, caseId: number): BettingState {
  if (state.openedCaseIds.includes(caseId)) return state;
  return { ...state, openedCaseIds: [...state.openedCaseIds, caseId] };
}

/**
 * [盘口热度·纯展示] 估算某案盘口的「投注人数 + 总注额」——基于关注度 + 舆论极端度，
 * 确定性（同输入同输出、不随机），仅烘托地下赌盘氛围，不参与赔率/结算。
 */
export function estimateBetBuzz(
  attentionLevel: AttentionLevel,
  opinionStrength: number,
): { punters: number; pool: number } {
  const base = BET_BUZZ_BASE_PUNTERS[attentionLevel];
  // 舆论越极端（偏离 50 越远）→ 围观下注越热（×1.0 ~ ×1.5）
  const extremity = Math.abs(opinionStrength - 50) / 50;
  const punters = Math.round(base * (1 + 0.5 * extremity));
  return { punters, pool: punters * BET_BUZZ_AVG_STAKE };
}

/**
 * 计算某方向的赔率（总回报倍数，amount × odds = 总派彩）。
 * 与舆论反向：押人群不看好的方向，赔率更高（"一千万进去，八千万出来"）。
 *   opinionStrength=80（八成认为有罪）→ 押 innocent（逆民意）高赔率，押 guilty 低赔率。
 * 乘上 BET_PAYOUT_MULTIPLIER（庄家抽水），再 clamp 到 [BET_MIN_ODDS, BET_MAX_ODDS]。
 */
export function calculateBettingOdds(
  opinionStrength: number,
  direction: BetDirection,
): number {
  const pGuilty = clamp(
    opinionStrength / 100,
    BET_PROB_CLAMP_LO,
    BET_PROB_CLAMP_HI,
  );
  const pDir = direction === 'guilty' ? pGuilty : 1 - pGuilty;
  const raw = (1 / pDir) * BET_PAYOUT_MULTIPLIER;
  const rounded = Math.round(raw * 100) / 100;
  return clamp(rounded, BET_MIN_ODDS, BET_MAX_ODDS);
}

/** 派彩（赢：本金 × 赔率取整；输：0）。 */
export function calcPayout(bet: BlackMarketBet): number {
  return Math.round(bet.amount * bet.odds);
}

/** 活跃（未结算）下注列表。 */
export function activeBets(state: BettingState): BlackMarketBet[] {
  return state.bets.filter((b) => b.result === undefined);
}

/** 该案是否已有未结算的活跃下注。 */
export function hasActiveBetForCase(
  state: BettingState,
  caseId: number,
): boolean {
  return state.bets.some(
    (b) => b.caseId === caseId && b.result === undefined,
  );
}

/**
 * 追加一笔下注（返回新 state + 新 bet）。
 * 本金扣款由调用方（orchestrator）在调用前完成——本函数只记账。
 */
export function addBet(
  state: BettingState,
  params: {
    caseId: number;
    caseTitle: string;
    direction: BetDirection;
    amount: number;
    odds: number;
    month: number;
  },
): { state: BettingState; bet: BlackMarketBet } {
  const bet: BlackMarketBet = {
    id: state.nextBetId,
    caseId: params.caseId,
    caseTitle: params.caseTitle,
    direction: params.direction,
    amount: params.amount,
    odds: params.odds,
    placedAtMonth: params.month,
  };
  return {
    state: { ...state, bets: [...state.bets, bet], nextBetId: state.nextBetId + 1 },
    bet,
  };
}

/**
 * 结算某案件的所有活跃下注（用本场判决方向）。
 * 返回新 state + 本次刚结算的下注明细（供 orchestrator 给赢家派彩入账）。
 */
export function settleBetsForCase(
  state: BettingState,
  caseId: number,
  verdict: BetDirection,
): { state: BettingState; settled: BlackMarketBet[] } {
  const settled: BlackMarketBet[] = [];
  const bets = state.bets.map((b) => {
    if (b.caseId !== caseId || b.result !== undefined) return b;
    const won = b.direction === verdict;
    const next: BlackMarketBet = {
      ...b,
      result: won ? 'won' : 'lost',
      payout: won ? calcPayout(b) : 0,
      settledVerdict: verdict,
    };
    settled.push(next);
    return next;
  });
  return { state: { ...state, bets }, settled };
}
