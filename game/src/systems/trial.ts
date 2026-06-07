/**
 * 庭审 - 纯逻辑层
 *
 * top-level 函数（initTrial / nextPhase / playCard / settleRound）structuredClone state 后返回新对象；
 * 内部委托给 jury.ts 的就地变更助手。
 *
 * scale 不存于 state，由 trialStore.scale computed 派生（jury.computeScale）。
 */

import type {
  Card,
  CardTarget,
  Case,
  Juror,
  JuryBoard,
  JurorSlot,
  PlayedCard,
  TrialState,
  Verdict,
} from '../types';
import { TRIAL_ROUNDS } from '../data/balance';
import * as jury from './jury';

/**
 * 深拷贝 TrialState - 用 JSON 序列化而非 structuredClone。
 * 原因：当 state 来自 Pinia ref（Vue Proxy 包装）时，structuredClone 会抛
 * DataCloneError；JSON.stringify 会透明穿透 proxy 拿到原始值。
 * 前提：TrialState 中所有字段都是 JSON-safe（无 Date/Map/Set/Function/undefined）。
 */
function cloneState(state: TrialState): TrialState {
  return JSON.parse(JSON.stringify(state)) as TrialState;
}

// ─────────────────────────────────────────────────────────────
// 初始化
// ─────────────────────────────────────────────────────────────

/**
 * 用案件 + 陪审员 + 法官初始手牌建立一场庭审。
 * 流程：seat → 应用 self-buff → 重算 leaning → 传播 contagious → 再重算
 */
export function initTrial(
  caseData: Case,
  jurors: Juror[],
  judgeHand: Card[],
): TrialState {
  const board = jury.createEmptyBoard();
  jury.seatJurors(board, jurors);
  jury.applySelfBuffs(board);
  jury.recomputeAllLeaning(board);
  jury.propagateBuffs(board);
  jury.recomputeAllLeaning(board);
  return {
    caseId: caseData.id,
    currentRound: 1,
    currentPhase: '原告回合',
    jury: board,
    judgeHand: judgeHand.slice(),
    judgeCardsPlayedThisRound: [],
    prosecutorCardsPlayedThisRound: [],
    defendantCardsPlayedThisRound: [],
    allPlayedCards: [],
    pillsUsed: 0,
  };
}

// ─────────────────────────────────────────────────────────────
// 阶段推进
// ─────────────────────────────────────────────────────────────

/** 推进到下一阶段；进入新回合时自动传播 contagious + 重算 leaning */
export function nextPhase(state: TrialState): TrialState {
  const next = cloneState(state);
  switch (next.currentPhase) {
    case '原告回合':
      next.currentPhase = '被告回合';
      break;
    case '被告回合':
      next.currentPhase = '法官回合';
      break;
    case '法官回合':
      next.currentPhase = '回合结算';
      break;
    case '回合结算':
      if (next.currentRound >= TRIAL_ROUNDS) {
        next.currentPhase = '庭审结束';
      } else {
        next.currentRound += 1;
        next.currentPhase = '原告回合';
        next.judgeCardsPlayedThisRound = [];
        next.prosecutorCardsPlayedThisRound = [];
        next.defendantCardsPlayedThisRound = [];
        jury.propagateBuffs(next.jury);
        jury.recomputeAllLeaning(next.jury);
      }
      break;
    case '庭审结束':
      break;
  }
  return next;
}

// ─────────────────────────────────────────────────────────────
// 打牌
// ─────────────────────────────────────────────────────────────

/**
 * 打出一张牌（任一方）。
 * target 由 UI（玩家选）或剧本 AI（cases.json 中预定义）提供。
 * 返回新 TrialState；cardInstanceId 自动生成（= allPlayedCards.length + 1）。
 */
export function playCard(
  state: TrialState,
  card: Card,
  target?: CardTarget,
): TrialState {
  const next = cloneState(state);
  const cardInstanceId = next.allPlayedCards.length + 1;

  applyCardEffect(next, card, target, cardInstanceId);

  const played: PlayedCard = {
    card,
    byRound: next.currentRound,
    target,
    cardInstanceId,
  };
  next.allPlayedCards.push(played);
  switch (card.side) {
    case '原告':
      next.prosecutorCardsPlayedThisRound.push(played);
      break;
    case '被告':
      next.defendantCardsPlayedThisRound.push(played);
      break;
    case '法官':
      next.judgeCardsPlayedThisRound.push(played);
      break;
  }
  return next;
}

function applyCardEffect(
  state: TrialState,
  card: Card,
  target: CardTarget | undefined,
  cardInstanceId: number,
): void {
  const eff = card.effect;
  switch (eff.kind) {
    case 'leaning': {
      const slots = resolveTargetSlots(state.jury, eff.targetKind, target);
      for (const slot of slots) {
        slot.appliedBuffs.push({
          kind: 'leaning',
          delta: eff.delta,
          sourceCardInstanceId: cardInstanceId,
        });
      }
      jury.recomputeAllLeaning(state.jury);
      break;
    }
    case 'witness': {
      const slots = resolveTargetSlots(state.jury, eff.targetKind, target);
      for (const slot of slots) {
        slot.appliedBuffs.push({
          kind: 'leaning',
          delta: eff.delta,
          sourceCardInstanceId: cardInstanceId,
        });
      }
      jury.recomputeAllLeaning(state.jury);
      break;
    }
    case 'buff': {
      const slots = resolveTargetSlots(state.jury, eff.targetKind, target);
      for (const slot of slots) {
        slot.appliedBuffs.push({
          ...eff.buff,
          sourceCardInstanceId: cardInstanceId,
        });
      }
      jury.recomputeAllLeaning(state.jury);
      break;
    }
    case 'remove': {
      if (target && target.kind === 'card') {
        removePlayedCardAndUndoEffects(state, target.cardInstanceId);
        jury.recomputeAllLeaning(state.jury);
      }
      break;
    }
    case 'push_modifier': {
      // 不影响陪审团；modifier 队列由 cardStore 管理（trial.ts 不持有此状态）
      break;
    }
  }
}

/** 把 effect.targetKind + 实际 target 解析为受影响的 slot 列表 */
function resolveTargetSlots(
  board: JuryBoard,
  targetKind: 'juror' | 'trait' | 'side' | 'card' | 'none',
  target: CardTarget | undefined,
): JurorSlot[] {
  const slots: JurorSlot[] = [];
  if (targetKind === 'card' || targetKind === 'none') return slots;
  for (const slot of jury.settlementOrder(board)) {
    if (targetKind === 'side') {
      slots.push(slot); // 影响全场陪审员
    } else if (
      targetKind === 'juror' &&
      target?.kind === 'juror' &&
      slot.juror?.id === target.jurorId
    ) {
      slots.push(slot);
    } else if (
      targetKind === 'trait' &&
      target?.kind === 'trait' &&
      slot.juror?.traits.includes(target.trait)
    ) {
      slots.push(slot);
    }
  }
  return slots;
}

/** 敲锤禁言 / 权威抹除：从 played 数组移除指定卡，并撤销其副作用 buff */
function removePlayedCardAndUndoEffects(
  state: TrialState,
  targetInstanceId: number,
): void {
  const arrays: PlayedCard[][] = [
    state.prosecutorCardsPlayedThisRound,
    state.defendantCardsPlayedThisRound,
    state.judgeCardsPlayedThisRound,
  ];
  for (const arr of arrays) {
    const idx = arr.findIndex((pc) => pc.cardInstanceId === targetInstanceId);
    if (idx >= 0) {
      arr.splice(idx, 1);
      break;
    }
  }
  const allIdx = state.allPlayedCards.findIndex(
    (pc) => pc.cardInstanceId === targetInstanceId,
  );
  if (allIdx >= 0) state.allPlayedCards.splice(allIdx, 1);

  for (const slot of jury.settlementOrder(state.jury)) {
    slot.appliedBuffs = slot.appliedBuffs.filter(
      (b) => b.sourceCardInstanceId !== targetInstanceId,
    );
  }
}

// ─────────────────────────────────────────────────────────────
// 回合结算
// ─────────────────────────────────────────────────────────────

/**
 * 回合结算：清除 contagious buff（保留 self-applies 与 card-sourced）。
 * 不递增 currentRound——回合推进由 nextPhase('回合结算' → 下回合'原告回合') 完成。
 */
export function settleRound(state: TrialState): TrialState {
  const next = cloneState(state);
  for (const slot of jury.settlementOrder(next.jury)) {
    const ownId = slot.juror!.id;
    slot.appliedBuffs = slot.appliedBuffs.filter((b) => {
      if (b.sourceCardInstanceId !== undefined) return true; // 卡牌引入：保留
      if (b.sourceJurorId === ownId) return true; // 自体 buff：保留
      return false; // contagious from neighbor：清除
    });
  }
  jury.recomputeAllLeaning(next.jury);
  return next;
}

// ─────────────────────────────────────────────────────────────
// 终审
// ─────────────────────────────────────────────────────────────

/**
 * 庭审结束时统计票数，产出判决。
 * 严格多数判 guilty；平票或无罪多数 → innocent（疑罪从无）。
 */
export function finalizeVerdict(state: TrialState): Verdict {
  let guilty = 0;
  let innocent = 0;
  let abstain = 0;
  for (const slot of jury.settlementOrder(state.jury)) {
    const vote = jury.castVote(slot);
    if (vote === 'guilty') guilty++;
    else if (vote === 'innocent') innocent++;
    else abstain++;
  }
  const result: 'guilty' | 'innocent' = guilty > innocent ? 'guilty' : 'innocent';
  return {
    result,
    guiltyVotes: guilty,
    innocentVotes: innocent,
    abstainVotes: abstain,
    judgeUsedVeto: false,
  };
}

/**
 * 法官一票否决（仅平票时有效）。消耗大量权威由调用方（reputationStore）扣减。
 */
export function exerciseVeto(state: TrialState): Verdict {
  const v = finalizeVerdict(state);
  if (v.guiltyVotes === v.innocentVotes) {
    return { ...v, result: 'guilty', judgeUsedVeto: true };
  }
  return v; // 非平票时一票否决无效
}
