/**
 * [V2-TEMP] 庭审 2.0 四阶段 — 纯逻辑层（与 1.0 trial.ts 并存）
 *
 * ⚠️ 临时并存层。复用 jury.ts 的陪审团/投票纯函数；四阶段状态机自带。
 * 本阶段（task2）只做骨架：四阶段推进 + 辩驳出牌（leaning/witness/buff）+ 终局投票。
 * 证人 HP(task3) / 6+6(task5) / 密约(task6) 后续填充。
 * 清除指南见 dev/庭审2.0-V2并存说明.md。
 */

import type {
  Card,
  CardTarget,
  Case,
  Juror,
  JuryBoard,
  JurorSlot,
  PlayedCard,
  Verdict,
} from '../types';
import type {
  TrialStateV2,
  WitnessRuntimeV2,
  CovenantSide,
  CrossExamEvent,
  PlayEventV2,
} from '../types/trial-v2';
import {
  DEBATE_SUB_ROUNDS,
  JURY_BOARD_ROWS_V2,
  JURY_BOARD_COLS_V2,
  REVIEW_QUOTA,
  LOBBYIST_PASS_DELTA,
  V2_JUDGE_DRAW_PER_SPEECH,
  V2_JUDGE_START_HAND,
  JUDGE_HAND_LIMIT,
} from '../data/balance';
import { witnesses as allWitnesses, cardsV2 } from '../data/loader';
import type { DimensionAxis } from '../types/dimension';
import * as jury from './jury';
import { shuffle } from './card';

/** [2.0.1] 庭前布阵传入的一个就座项（敌方 cases.json 钉死 / 玩家庭前落子）。 */
export interface SeatedJurorV2 {
  juror: Juror;
  row: number;
  col: number;
  side: 'player' | 'enemy';
}

/** 深拷贝：与 trial.ts 同理，JSON 穿透 Vue Proxy（state 须全 JSON-safe） */
function cloneState(state: TrialStateV2): TrialStateV2 {
  return JSON.parse(JSON.stringify(state)) as TrialStateV2;
}

/**
 * [V2 抽牌制] 抽 n 张进判官手牌：抽牌堆空则把弃牌堆洗回抽牌堆；两堆皆空则停。
 * 抽完手牌超上限 → 把多余（队尾）移入弃牌堆。就地修改（已 clone 的）state。
 */
function drawJudgeHand(state: TrialStateV2, n: number, limit: number): void {
  for (let i = 0; i < n; i++) {
    if (state.judgeDrawPile.length === 0) {
      if (state.judgeDiscardPile.length === 0) break; // 两堆皆空 → 没得抽
      state.judgeDrawPile = shuffle(state.judgeDiscardPile);
      state.judgeDiscardPile = [];
    }
    const card = state.judgeDrawPile.shift();
    if (card) state.judgeHand.push(card);
  }
  while (state.judgeHand.length > limit) {
    const excess = state.judgeHand.pop();
    if (excess) state.judgeDiscardPile.push(excess);
  }
}

/** [V2 抽牌制] 出牌后把该牌（按 id）从手牌移到弃牌堆。就地修改（已 clone 的）state。 */
function discardFromHandMut(state: TrialStateV2, cardId: number): void {
  const idx = state.judgeHand.findIndex((c) => c.id === cardId);
  if (idx < 0) return;
  const [played] = state.judgeHand.splice(idx, 1);
  state.judgeDiscardPile.push(played);
}

// [task28] 牌池数据已挪进 cards-v2.json（loader.cardsV2）；此处仅取别名，下方引用点不变。
//          加牌 / 调数值改 cards-v2.json，不动这里。
const CROSS_EXAM_CARDS = cardsV2.crossExam;
const DEBATE_CARDS = cardsV2.debate;
const CLOSING_CARDS = cardsV2.closing;
const JUDGE_V2_MOVE_CARDS = cardsV2.judgeMove;
const JUDGE_V2_DEBATE_CARDS = cardsV2.judgeDebate;
const JUDGE_V2_SYNERGY_CARDS = cardsV2.judgeSynergy;

// ─────────────────────────────────────────────────────────────
// 初始化
// ─────────────────────────────────────────────────────────────

export function initTrialV2(
  caseData: Case,
  seated: SeatedJurorV2[],
  _judgeHand: Card[], // [task27] 案件初始手牌弃用（V2 自带辩驳牌池），保留签名兼容调用方
  covenant: CovenantSide | null,
  /** [庭前探案] 收集的证物剧情牌，追加进判官手牌；默认空（orchestrator 串线前都传 []） */
  collectedStoryCards: Card[] = [],
): TrialStateV2 {
  // [task36] 有利方向：支持原告→+1（求有罪）/ 支持被告→-1（求无罪）/ 不接密约(null)→0（无有利方向、清白审理）
  const favorableSign = covenant === '支持原告' ? 1 : covenant === '支持被告' ? -1 : 0;

  // [2.0.1] 庭前布阵就座：敌方 cases.json 钉死（用自带 baseLeaning，不翻符号）+ 玩家庭前填的空席。
  const board = createBoardV2();
  const hostileIds: number[] = [];
  for (const s of seated) {
    const slot = board[s.row]?.[s.col];
    if (!slot) continue;
    slot.juror = s.juror;
    slot.side = s.side;
    slot.currentLeaning = s.juror.baseLeaning;
    if (s.side === 'enemy') hostileIds.push(s.juror.id);
  }

  jury.applySelfBuffs(board);
  jury.recomputeAllLeaning(board);
  jury.propagateBuffs(board);
  jury.recomputeAllLeaning(board);
  jury.propagateBonds(board); // [task22] 相邻羁绊结算（情侣强化 / 仇人内耗；内部已 recompute）

  // [task3] 双方各传唤 1 名测试证人（满血登场）
  const witnesses: WitnessRuntimeV2[] = [];
  // [多案分离] 按案选证人：原告方证人 → w0（证词推有罪）/ 被告方 → w1（推无罪）
  const caseWits = allWitnesses.filter((w) => w.caseId === caseData.id);
  const w0 = caseWits.find((w) => w.side === '原告');
  const w1 = caseWits.find((w) => w.side === '被告');
  if (w0) {
    witnesses.push({ witnessId: w0.id, name: w0.name, side: '原告', testimonyDelta: 2, dimensions: [...(w0.dimensions ?? [])], latentDimensions: [...(w0.latentDimensions ?? [])], summoned: false });
  }
  if (w1) {
    witnesses.push({ witnessId: w1.id, name: w1.name, side: '被告', testimonyDelta: -2, dimensions: [...(w1.dimensions ?? [])], latentDimensions: [...(w1.latentDimensions ?? [])], summoned: false });
  }

  // [task8] 交叉问询事件：对方律师**打出质询牌**质询每个证人 2 次（原告律师→被告证人，反之）
  const crossExamEvents: CrossExamEvent[] = [];
  let evId = 1;
  for (const w of witnesses) {
    const attacker: '原告' | '被告' = w.side === '原告' ? '被告' : '原告';
    const pool = CROSS_EXAM_CARDS[attacker];
    for (let k = 0; k < 2; k++) {
      const card = pool[k % pool.length]!;
      crossExamEvents.push({
        id: evId++,
        attacker,
        card,
        targetWitnessId: w.witnessId,
        targetWitnessName: w.name,
        resolved: false,
      });
    }
  }

  // [task11] 辩驳事件：2 子轮 × 双方各出 1 张辩驳牌（原告先、被告后）
  const debateEvents: PlayEventV2[] = [];
  for (let round = 0; round < DEBATE_SUB_ROUNDS; round++) {
    for (const side of ['原告', '被告'] as const) {
      const all = DEBATE_CARDS[side];
      const own = all.filter((c) => (c.caseId ?? 1) === caseData.id);
      const pool = own.length ? own : all.filter((c) => (c.caseId ?? 1) === 1);
      debateEvents.push({
        id: evId++,
        attacker: side,
        card: pool[round % pool.length]!,
        resolved: false,
      });
    }
  }

  // [task11] 陈词事件：双方各出 1 张陈词牌（原告先、被告后）
  const closingEvents: PlayEventV2[] = [];
  for (const side of ['原告', '被告'] as const) {
    const all = CLOSING_CARDS[side];
    const own = all.filter((c) => (c.caseId ?? 1) === caseData.id);
    const pool = own.length ? own : all.filter((c) => (c.caseId ?? 1) === 1);
    closingEvents.push({
      id: evId++,
      attacker: side,
      card: pool[0]!,
      resolved: false,
    });
  }

  // [V2 抽牌制] 法官牌池（移动+辩驳+联动+证物剧情牌）洗好：起始发 V2_JUDGE_START_HAND 张进手牌，其余进抽牌堆
  const judgePool = shuffle([...JUDGE_V2_MOVE_CARDS, ...JUDGE_V2_DEBATE_CARDS, ...JUDGE_V2_SYNERGY_CARDS, ...collectedStoryCards]);
  const startHand = judgePool.slice(0, V2_JUDGE_START_HAND);
  const startDrawPile = judgePool.slice(V2_JUDGE_START_HAND);

  return {
    caseId: caseData.id,
    currentPhase: '证人引出',
    debateRound: 0,
    jury: board,
    // [V2] 精神亢奋（push_modifier / token 队列）已在 2.0 删除 —— 过滤出局，不进 V2 手牌。
    // B 方案并存期 cards.json 仍保留该卡给 1.0 用；1.0 退役时连同 modifierQueue 一并删除。
    // [task27/29] 辩驳手牌 = 移动牌 + 维度命中法官牌 + 联动牌（立威/杀鸡儆猴）
    // [V2 抽牌制] 起始发牌见上方 judgePool/startHand；出牌移除→弃牌堆，抽牌堆空洗回
    judgeHand: startHand,
    judgeDrawPile: startDrawPile,
    judgeDiscardPile: [],
    allPlayedCards: [],
    deskCards: [],
    witnesses,
    hostileJurorIds: hostileIds,
    covenant,
    favorableSign,
    crossExamEvents,
    crossExamIndex: 0,
    debateEvents,
    debateIndex: 0,
    closingEvents,
    closingIndex: 0,
    guideLeft: 1, // [task13] 引导配额（占位 1，打表可调）
    judgeClosingPlayed: false, // [task14] 法官终审陈词牌（限 1 次）
    cardSeq: 0, // [task15] 落桌牌实例 id 计数
    silenceLeft: 1, // [task15] 敲锤禁言配额（占位 1，打表可调）
    markedJurorId: null, // [task29] 立威标记（下一张命中他的牌翻倍）
    markMultiplier: 1, // [task29] 立威翻倍系数（1=无标记）
    reviewLeft: REVIEW_QUOTA, // [task32] 审查模式质疑配额
    contradictions: caseData.contradictions ?? [], // [task32] 本案预设矛盾词条对
  };
}

/**
 * [task15] 敲锤禁言：移除证物桌上一张牌，并**撤销它对陪审团的 leaning 影响**
 *（过滤掉以该牌 cardInstanceId 为来源的 buff 后重算）。消耗 1 次配额。
 */
export function silenceCardV2(state: TrialStateV2, cardInstanceId: number): TrialStateV2 {
  const next = cloneState(state);
  if (next.silenceLeft <= 0) return next;
  const idx = next.deskCards.findIndex((p) => p.cardInstanceId === cardInstanceId);
  if (idx < 0) return next;
  for (const slot of jury.settlementOrder(next.jury)) {
    slot.appliedBuffs = slot.appliedBuffs.filter(
      (b) => b.sourceCardInstanceId !== cardInstanceId,
    );
  }
  jury.recomputeAllLeaning(next.jury);
  next.deskCards.splice(idx, 1);
  next.silenceLeft -= 1;
  return next;
}

/**
 * [task14] 法官打出终审陈词牌：按**有利方向 × magnitude** 施加给该牌命中的陪审员群体
 * （`dimensionTarget` 决定群体：援引判例=某维度群体 / 法庭训诫=全体）。本场限 1 次，落证物桌。
 */
export function playJudgeClosingV2(
  state: TrialStateV2,
  card: Card,
  magnitude: number,
): TrialStateV2 {
  const next = cloneState(state);
  if (next.judgeClosingPlayed) return next;
  const ids = matchedJurorIdsV2(next.jury, card);
  const cid = ++next.cardSeq;
  const delta = next.favorableSign * magnitude;
  applyLeaningToIdsMut(next, ids, delta, cid);
  consumeMarkMut(next, ids, delta, cid); // [task29] 命中立威标记者 → 对他额外补足翻倍
  pushDeskMut(next, card, cid);
  next.judgeClosingPlayed = true;
  return next;
}

/**
 * [task27] 法官辩驳牌：按 dimensionTarget 命中群体（无=全体），有利方向 × magnitude 施加，落证物桌。不限次。
 */
export function playJudgeDebateCardV2(
  state: TrialStateV2,
  card: Card,
  magnitude: number,
): TrialStateV2 {
  const next = cloneState(state);
  const ids = matchedJurorIdsV2(next.jury, card);
  const cid = ++next.cardSeq;
  const delta = next.favorableSign * magnitude;
  applyLeaningToIdsMut(next, ids, delta, cid);
  consumeMarkMut(next, ids, delta, cid); // [task29] 命中立威标记者 → 对他额外补足翻倍
  pushDeskMut(next, card, cid);
  discardFromHandMut(next, card.id); // [抽牌制] 出牌 → 手牌移入弃牌堆
  return next;
}

/**
 * [task13] 引导证人：把该证人的第一个潜在维度激活（移入 dimensions），消耗 1 次引导配额。
 * 终局证词将额外命中新维度轴上有立场的陪审员群体。
 */
export function guideWitnessV2(state: TrialStateV2, witnessId: number): TrialStateV2 {
  const next = cloneState(state);
  if (next.guideLeft <= 0) return next;
  const w = next.witnesses.find((x) => x.witnessId === witnessId);
  if (!w || !w.latentDimensions || w.latentDimensions.length === 0) return next;
  const axis = w.latentDimensions.shift()!;
  w.dimensions = [...(w.dimensions ?? []), axis];
  next.guideLeft -= 1;
  return next;
}

/** [task33] 传唤证人：标记登场（其证词此时进卷宗袋、证人席开始显示证词） */
export function summonWitnessV2(state: TrialStateV2, witnessId: number): TrialStateV2 {
  const next = cloneState(state);
  const w = next.witnesses.find((x) => x.witnessId === witnessId);
  if (w) w.summoned = true;
  return next;
}

/** [task5] 3×4 空盘（V2 专用，1.0 的 jury.createEmptyBoard 仍是 3×6） */
function createBoardV2(): JuryBoard {
  const board: JuryBoard = [];
  for (let row = 0; row < JURY_BOARD_ROWS_V2; row++) {
    const r: JurorSlot[] = [];
    for (let col = 0; col < JURY_BOARD_COLS_V2; col++) {
      r.push({
        position: { row, col },
        juror: null,
        appliedBuffs: [],
        currentLeaning: 0,
        vote: null,
      });
    }
    board.push(r);
  }
  return board;
}

// ─────────────────────────────────────────────────────────────
// 四阶段推进
// ─────────────────────────────────────────────────────────────

/**
 * 推进阶段：证人引出 → 交叉问询 → 庭审辩驳(DEBATE_SUB_ROUNDS 小轮) → 总结陈词 → 庭审结束。
 * 辩驳小轮之间传播 contagious buff（类比 1.0 回合结算）。
 */
export function nextPhaseV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  switch (next.currentPhase) {
    case '证人引出':
      next.currentPhase = '交叉问询';
      break;
    case '交叉问询':
      next.currentPhase = '庭审辩驳';
      next.debateRound = 1;
      break;
    case '庭审辩驳':
      if (next.debateRound < DEBATE_SUB_ROUNDS) {
        next.debateRound += 1;
        jury.propagateBuffs(next.jury);
        jury.recomputeAllLeaning(next.jury);
      } else {
        next.currentPhase = '总结陈词';
        next.debateRound = 0;
      }
      break;
    case '总结陈词':
      next.currentPhase = '庭审结束';
      break;
    case '庭审结束':
      break;
  }
  return next;
}

// ─────────────────────────────────────────────────────────────
// 打牌（V2 骨架：leaning / witness / buff；remove / push_modifier 暂不处理）
// ─────────────────────────────────────────────────────────────

export function playCardV2(
  state: TrialStateV2,
  card: Card,
  target?: CardTarget,
): TrialStateV2 {
  const next = cloneState(state);
  const cardInstanceId = next.allPlayedCards.length + 1;
  applyCardEffectV2(next, card, target, cardInstanceId);
  const played: PlayedCard = {
    card,
    byRound: next.debateRound,
    target,
    cardInstanceId,
  };
  next.allPlayedCards.push(played);
  return next;
}

/**
 * [V2 骨架简化] 不分 target，对全体陪审员施加该牌 delta（leaning / witness）。
 * 精确 target（juror / trait / dimension）留后续 task。
 */
export function playCardOnAllV2(state: TrialStateV2, card: Card): TrialStateV2 {
  const eff = card.effect;
  if (eff.kind !== 'leaning' && eff.kind !== 'witness') return state;
  const next = cloneState(state);
  const cardInstanceId = next.allPlayedCards.length + 1;
  for (const slot of jury.settlementOrder(next.jury)) {
    slot.appliedBuffs.push({
      kind: 'leaning',
      delta: eff.delta,
      sourceCardInstanceId: cardInstanceId,
    });
  }
  jury.recomputeAllLeaning(next.jury);
  next.allPlayedCards.push({
    card,
    byRound: next.debateRound,
    target: { kind: 'side', side: '被告' },
    cardInstanceId,
  });
  return next;
}

function applyCardEffectV2(
  state: TrialStateV2,
  card: Card,
  target: CardTarget | undefined,
  cardInstanceId: number,
): void {
  const eff = card.effect;
  switch (eff.kind) {
    case 'leaning':
    case 'witness': {
      const slots = resolveTargetSlotsV2(state.jury, eff.targetKind, target);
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
      const slots = resolveTargetSlotsV2(state.jury, eff.targetKind, target);
      for (const slot of slots) {
        slot.appliedBuffs.push({
          ...eff.buff,
          sourceCardInstanceId: cardInstanceId,
        });
      }
      jury.recomputeAllLeaning(state.jury);
      break;
    }
    default:
      // remove（敲锤，task3+）/ push_modifier（精神亢奋，2.0 已废）→ V2 骨架不处理
      break;
  }
}

function resolveTargetSlotsV2(
  board: JuryBoard,
  targetKind: 'juror' | 'trait' | 'side' | 'card' | 'none',
  target: CardTarget | undefined,
): JurorSlot[] {
  const slots: JurorSlot[] = [];
  if (targetKind === 'card' || targetKind === 'none') return slots;
  for (const slot of jury.settlementOrder(board)) {
    if (targetKind === 'side') {
      slots.push(slot);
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

// ─────────────────────────────────────────────────────────────
// 终审（复用 jury.castVote 统计；疑罪从无）
// ─────────────────────────────────────────────────────────────

export function finalizeVerdictV2(state: TrialStateV2): Verdict {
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

// ─────────────────────────────────────────────────────────────
// [task3] 证人终局证词结算（HP 攻防 / 裁决控血机制已移除）
// ─────────────────────────────────────────────────────────────

/**
 * [task8] 推进交叉问询：当前质询事件「看完」→ 质询牌落证物桌（纯演出）→ 推进到下一个。
 * HP 攻防 / 裁决控血机制已移除；证人攻防改由审查模式戳穿矛盾（discredited）。
 */
export function advanceCrossExamV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  const ev = next.crossExamEvents[next.crossExamIndex];
  if (!ev || ev.resolved) return next;

  ev.resolved = true;

  // [出牌] 这张质询牌落到证物桌（纯演出展示，无 leaning / 无 HP，给个 cid 即可）
  next.deskCards.push({
    card: ev.card,
    byRound: 0,
    target: { kind: 'side', side: ev.attacker === '原告' ? '被告' : '原告' },
    cardInstanceId: ++next.cardSeq,
  });

  next.crossExamIndex += 1;
  return next;
}

// ─────────────────────────────────────────────────────────────
// [task11] 辩驳 / 陈词 出牌结算
// ─────────────────────────────────────────────────────────────

/**
 * [task12] 维度命中：返回该牌命中的在席陪审员 id（阅读顺序）。
 * 无 `dimensionTarget` = 全体；有 axis+stance = 该轴站该端者；有 axis 无 stance = 该轴所有有立场者。
 */
export function matchedJurorIdsV2(board: JuryBoard, card: Card): number[] {
  const dt = card.dimensionTarget;
  const ids: number[] = [];
  for (const slot of jury.settlementOrder(board)) {
    const j = slot.juror;
    if (!j) continue;
    if (!dt) {
      ids.push(j.id);
      continue;
    }
    const st = j.dimensions?.[dt.axis];
    if (st && (dt.stance === undefined || st === dt.stance)) ids.push(j.id);
  }
  return ids;
}

/** 内部：把 leaning 只施加给指定 id 集合的陪审员 */
function applyLeaningToIdsMut(
  state: TrialStateV2,
  ids: number[],
  delta: number,
  source: number,
): void {
  if (delta === 0 || !ids.length) return;
  const idset = new Set(ids);
  for (const slot of jury.settlementOrder(state.jury)) {
    if (slot.juror && idset.has(slot.juror.id)) {
      slot.appliedBuffs.push({ kind: 'leaning', delta, sourceCardInstanceId: source });
    }
  }
  jury.recomputeAllLeaning(state.jury);
}

/** 内部：把一张牌压入证物桌（cid = 与其 leaning buff 共享的唯一实例 id，供敲锤禁言精确撤销） */
function pushDeskMut(state: TrialStateV2, card: Card, cid: number, side?: '原告' | '被告'): void {
  state.deskCards.push({
    card,
    byRound: state.debateRound,
    target: side ? { kind: 'side', side: side === '原告' ? '被告' : '原告' } : undefined,
    cardInstanceId: cid,
  });
}

/**
 * [task29 立威] 标记结算：若本次命中的 ids 含被标记者，对他**额外**补 (multiplier-1)×delta，
 * 令他这张牌的影响达到 multiplier×，随后清除标记。delta 已含 favorableSign（与 buff 同向叠加）。
 * 只在玩家的法官辩驳/陈词牌里调用 —— 不在 applyLeaningToIdsMut，避免对方出牌误消耗标记。
 */
function consumeMarkMut(
  state: TrialStateV2,
  ids: number[],
  delta: number,
  source: number,
): void {
  const marked = state.markedJurorId;
  if (marked === null || state.markMultiplier <= 1) return;
  if (delta === 0 || !ids.includes(marked)) return;
  const extra = delta * (state.markMultiplier - 1);
  for (const slot of jury.settlementOrder(state.jury)) {
    if (slot.juror?.id === marked) {
      slot.appliedBuffs.push({ kind: 'leaning', delta: extra, sourceCardInstanceId: source });
    }
  }
  state.markedJurorId = null;
  state.markMultiplier = 1;
  jury.recomputeAllLeaning(state.jury);
}

/**
 * [task29 联动牌·立威] 标记一名陪审员：记下 id + 翻倍系数（来自牌 effect.multiplier），落证物桌。
 * 之后玩家**下一张命中他的辩驳/陈词牌**对他的影响翻倍（见 consumeMarkMut）。
 */
export function playMarkCardV2(state: TrialStateV2, card: Card, jurorId: number): TrialStateV2 {
  const next = cloneState(state);
  if (card.effect.kind !== 'mark') return next;
  next.markedJurorId = jurorId;
  next.markMultiplier = card.effect.multiplier;
  pushDeskMut(next, card, ++next.cardSeq);
  discardFromHandMut(next, card.id); // [抽牌制] 出牌 → 手牌移入弃牌堆
  return next;
}

/**
 * [task29 联动牌·杀鸡儆猴] 中心陪审员施加 centerDelta，其正交相邻邻座各施加 neighborDelta，
 * 均按有利方向 favorableSign，落证物桌。中心格无人则只落桌。
 */
export function playSpreadCardV2(state: TrialStateV2, card: Card, jurorId: number): TrialStateV2 {
  const next = cloneState(state);
  if (card.effect.kind !== 'spread') return next;
  const cid = ++next.cardSeq;
  const pos = findJurorPos(next.jury, jurorId);
  if (pos) {
    applyLeaningToIdsMut(next, [jurorId], next.favorableSign * card.effect.centerDelta, cid);
    const neighborIds: number[] = [];
    for (const s of jury.getNeighbors(next.jury, pos.row, pos.col)) {
      if (s && s.juror) neighborIds.push(s.juror.id);
    }
    applyLeaningToIdsMut(next, neighborIds, next.favorableSign * card.effect.neighborDelta, cid);
  }
  pushDeskMut(next, card, cid);
  discardFromHandMut(next, card.id); // [抽牌制] 出牌 → 手牌移入弃牌堆
  return next;
}

/**
 * [task11] 结算当前辩驳出牌：对方辩驳牌按维度命中群体施加 leaning，落证物桌。
 * （[task16] 法官子弹时间反打已删除——冗余设计。）
 */
export function resolveDebatePlayV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  const ev = next.debateEvents[next.debateIndex];
  if (!ev || ev.resolved) return next;
  const eff = ev.card.effect;
  const cid = ++next.cardSeq;
  // [task12] 维度命中：辩驳牌只打命中的陪审员群体（全体牌 = 命中所有人）
  if (eff.kind === 'leaning') {
    applyLeaningToIdsMut(next, matchedJurorIdsV2(next.jury, ev.card), eff.delta, cid);
  }
  pushDeskMut(next, ev.card, cid, ev.attacker);
  ev.resolved = true;
  next.debateIndex += 1;
  drawJudgeHand(next, V2_JUDGE_DRAW_PER_SPEECH, JUDGE_HAND_LIMIT); // [抽牌制] 对方律师每次辩驳发言 → 判官抽 1
  return next;
}

/** [task11] 结算当前陈词出牌：陈词牌高威力 leaning 落地（不可被反制）。 */
export function resolveClosingPlayV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  const ev = next.closingEvents[next.closingIndex];
  if (!ev || ev.resolved) return next;
  const eff = ev.card.effect;
  const cid = ++next.cardSeq;
  // [task12] 陈词牌同样按维度命中（全体牌 = 所有人）
  if (eff.kind === 'leaning') {
    applyLeaningToIdsMut(next, matchedJurorIdsV2(next.jury, ev.card), eff.delta, cid);
  }
  pushDeskMut(next, ev.card, cid, ev.attacker);
  ev.resolved = true;
  next.closingIndex += 1;
  return next;
}

/** [task13] 命中在某些维度轴上「有立场」的在席陪审员 id（空 axes = 全体）。 */
export function jurorIdsWithAnyAxisV2(board: JuryBoard, axes: DimensionAxis[]): number[] {
  const ids: number[] = [];
  for (const slot of jury.settlementOrder(board)) {
    const j = slot.juror;
    if (!j) continue;
    if (!axes.length) {
      ids.push(j.id);
      continue;
    }
    const dims = j.dimensions;
    if (dims && axes.some((a) => dims[a] !== undefined)) ids.push(j.id);
  }
  return ids;
}

/**
 * 终局证词结算：每个已传唤且未被戳穿的证人，按固定 testimonyDelta（原告 +2 / 被告 −2）施加倾向。
 * [task13] 按证人**已激活维度**命中对应陪审员群体（在该轴有立场者）；无维度 = 全体。
 * 证人攻防为 binary：被审查模式戳穿矛盾（discredited）→ 证词作废，否则全额生效。
 */
export function applyWitnessTestimonyV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  for (const w of next.witnesses) {
    if (w.discredited) continue; // [task32] 被戳穿矛盾的证人，终局证词作废
    if (!w.summoned) continue; // [task33] 未被传唤的证人不作终局证词（可选择性不传唤对己不利者）
    const strength = w.testimonyDelta;
    if (strength === 0) continue;
    const ids = jurorIdsWithAnyAxisV2(next.jury, w.dimensions ?? []);
    applyLeaningToIdsMut(next, ids, strength, -1);
  }
  return next;
}

/** [task32] 扫描静态证人词库，返回拥有指定词条 key 的证人 id 集合（自相矛盾→同一人；跨证人→多人） */
function witnessIdsOwningTerms(keys: string[]): Set<number> {
  const re = /\[[^\]|]+\|([^\]]+)\]/g;
  const out = new Set<number>();
  for (const w of allWitnesses) {
    for (const m of (w.colloquial ?? '').matchAll(re)) {
      if (keys.includes(m[1]!)) out.add(w.id);
    }
  }
  return out;
}

/**
 * [task32] 审查模式·对质：把两个词条 key 对撞。消耗 1 次质疑配额（错猜也扣）。
 * 命中预设矛盾对（顺序无关）→ 拥有这两个词条的证人证词作废（discredited），matched=true。
 */
export function citeContradictionV2(
  state: TrialStateV2,
  keyA: string,
  keyB: string,
): { state: TrialStateV2; matched: boolean; shakenJurorIds: number[] } {
  const next = cloneState(state);
  if (next.reviewLeft <= 0 || keyA === keyB)
    return { state: next, matched: false, shakenJurorIds: [] };
  next.reviewLeft -= 1;
  const matched = next.contradictions.some(
    ([a, b]) => (a === keyA && b === keyB) || (a === keyB && b === keyA),
  );
  const shaken = new Set<number>();
  if (matched) {
    const owners = witnessIdsOwningTerms([keyA, keyB]);
    for (const w of next.witnesses) {
      if (!owners.has(w.witnessId)) continue;
      w.discredited = true;
      // [task32 slice3] 戳穿当场：该证人拉拢的陪审员减其证词倾向（动摇，非倒戈）
      const ids = jurorIdsWithAnyAxisV2(next.jury, w.dimensions ?? []);
      applyLeaningToIdsMut(next, ids, -w.testimonyDelta, ++next.cardSeq);
      for (const id of ids) shaken.add(id);
    }
  }
  return { state: next, matched, shakenJurorIds: [...shaken] };
}

/**
 * [task4] 对全体陪审员施加 delta —— 供「对方辩驳出牌」结算用。
 * 精确 target / 维度命中留后续。数值待平衡。
 */
export function applyLeaningToAllV2(state: TrialStateV2, delta: number): TrialStateV2 {
  if (delta === 0) return state;
  const next = cloneState(state);
  for (const slot of jury.settlementOrder(next.jury)) {
    slot.appliedBuffs.push({
      kind: 'leaning',
      delta,
      sourceCardInstanceId: -2, // 对方辩驳来源标记
    });
  }
  jury.recomputeAllLeaning(next.jury);
  return next;
}

/**
 * [task6] 判定密约是否达成：玩家想要的方向 = 有利方向；判决 == 该方向 → 达成。
 */
export function checkCovenantV2(state: TrialStateV2, verdict: Verdict): boolean {
  // [task36] 不接密约（无有利方向）→ 无达成判定（不给奖励 / 不加暴露）
  if (state.covenant === null || state.favorableSign === 0) return false;
  const wanted: 'guilty' | 'innocent' = state.favorableSign > 0 ? 'guilty' : 'innocent';
  return verdict.result === wanted;
}

// ─────────────────────────────────────────────────────────────
// [task20] 移动牌「调度席位」：逐格上下左右交换 + 游说者沿途感染
// ─────────────────────────────────────────────────────────────

/** 移动方向（棋盘四向） */
export type MoveDirection = 'up' | 'down' | 'left' | 'right';

const DIR_DELTA: Record<MoveDirection, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

/** 找某陪审员在棋盘的坐标（null = 不在席） */
function findJurorPos(
  board: JuryBoard,
  jurorId: number,
): { row: number; col: number } | null {
  for (let r = 0; r < board.length; r++) {
    const rowArr = board[r]!;
    for (let c = 0; c < rowArr.length; c++) {
      if (rowArr[c]!.juror?.id === jurorId) return { row: r, col: c };
    }
  }
  return null;
}

/** 交换两格「人随身带」的字段（position 是格子固定属性，不交换） */
function swapSlotOccupant(a: JurorSlot, b: JurorSlot): void {
  const j = a.juror;
  a.juror = b.juror;
  b.juror = j;
  const buffs = a.appliedBuffs;
  a.appliedBuffs = b.appliedBuffs;
  b.appliedBuffs = buffs;
  const lean = a.currentLeaning;
  a.currentLeaning = b.currentLeaning;
  b.currentLeaning = lean;
  const v = a.vote;
  a.vote = b.vote;
  b.vote = v;
}

/**
 * [task20] 移动单步：把 jurorId 朝 direction 与相邻格陪审员**交换位置**。
 * - 越界 / 邻格空位 → 原地不动（返回克隆，无副作用）。
 * - 移动者是【游说者】→ 被挤开的邻座（换到移动者原位）按移动者倾向方向 ±LOBBYIST_PASS_DELTA
 *   加 leaning buff（cardSeq 标记，可被敲锤禁言撤销）；移动者倾向中立(0) 则不感染。
 * - 普通陪审员移动 → 仅换位（为传染/羁绊布局服务），不加成。
 */
export function moveJurorStepV2(
  state: TrialStateV2,
  jurorId: number,
  direction: MoveDirection,
): TrialStateV2 {
  const next = cloneState(state);
  const from = findJurorPos(next.jury, jurorId);
  if (!from) return next;
  const d = DIR_DELTA[direction];
  const tr = from.row + d.dr;
  const tc = from.col + d.dc;
  if (tr < 0 || tr >= next.jury.length || tc < 0 || tc >= next.jury[0]!.length)
    return next;
  const fromSlot = next.jury[from.row]![from.col]!;
  const toSlot = next.jury[tr]![tc]!;
  if (!fromSlot.juror || !toSlot.juror) return next; // 本里程碑只支持与在席陪审员交换

  const isLobbyist = fromSlot.juror.traits.includes('游说者');
  swapSlotOccupant(fromSlot, toSlot); // 交换后：mover 在 toSlot，被挤开者在 fromSlot

  if (isLobbyist) {
    const moverLeanSign = Math.sign(toSlot.currentLeaning); // 交换后移动者在 toSlot
    if (moverLeanSign !== 0) {
      fromSlot.appliedBuffs.push({
        kind: 'leaning',
        delta: moverLeanSign * LOBBYIST_PASS_DELTA,
        sourceCardInstanceId: ++next.cardSeq,
      });
    }
  }
  jury.recomputeAllLeaning(next.jury);
  // [task23] 羁绊结算移出移动：由 UI 逐步演出后调 settleBondsV2（停顿+高亮再触发），不在此即时结算
  return next;
}

/**
 * [task23] 结算相邻羁绊（情侣强化 / 仇人内耗）。移动每步演出后由 UI 调用，
 * 使羁绊触发可见（先停顿高亮再触发数值）；也用于移动结束兜底。
 */
export function settleBondsV2(state: TrialStateV2): TrialStateV2 {
  const next = cloneState(state);
  jury.propagateBonds(next.jury);
  return next;
}

/**
 * [task24] 宿敌躲避·查询：mover 移动后，与其互为 nemesis 且相邻、且能往「远离方向」躲一格的陪审员 id。
 * 躲不掉（边界 / 远离格无人）的不返回（不演出失败的躲避）。
 */
export function nemesisNeighborsV2(board: JuryBoard, moverId: number): number[] {
  const pos = findJurorPos(board, moverId);
  if (!pos) return [];
  const mover = board[pos.row]![pos.col]!.juror;
  if (!mover) return [];
  const out: number[] = [];
  const deltas = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const;
  for (const [dr, dc] of deltas) {
    const nr = pos.row + dr;
    const nc = pos.col + dc;
    if (nr < 0 || nr >= board.length || nc < 0 || nc >= board[0]!.length) continue;
    const nbSlot = board[nr]![nc]!;
    const nb = nbSlot.juror;
    if (!nb) continue;
    if (nbSlot.side !== board[pos.row]![pos.col]!.side) continue; // 2.0.1：宿敌躲避只在同阵营之间
    const isNemesis =
      (mover.bonds?.some((b) => b.type === 'nemesis' && b.withId === nb.id) ?? false) ||
      (nb.bonds?.some((b) => b.type === 'nemesis' && b.withId === moverId) ?? false);
    if (!isNemesis) continue;
    // 远离方向（邻居相对 mover 的方向）再走一格，须在界内且有人可对调
    const tr = nr + dr;
    const tc = nc + dc;
    if (tr < 0 || tr >= board.length || tc < 0 || tc >= board[0]!.length) continue;
    if (!board[tr]![tc]!.juror) continue;
    out.push(nb.id);
  }
  return out;
}

/**
 * [task24] 宿敌躲避·执行：dodger 朝「远离 mover」的方向交换一格（与该格邻座对调）。
 */
export function dodgeNemesisV2(
  state: TrialStateV2,
  dodgerId: number,
  moverId: number,
): TrialStateV2 {
  const next = cloneState(state);
  const dPos = findJurorPos(next.jury, dodgerId);
  const mPos = findJurorPos(next.jury, moverId);
  if (!dPos || !mPos) return next;
  const awayDr = Math.sign(dPos.row - mPos.row);
  const awayDc = Math.sign(dPos.col - mPos.col);
  if (awayDr === 0 && awayDc === 0) return next;
  const tr = dPos.row + awayDr;
  const tc = dPos.col + awayDc;
  if (tr < 0 || tr >= next.jury.length || tc < 0 || tc >= next.jury[0]!.length) return next;
  const dSlot = next.jury[dPos.row]![dPos.col]!;
  const tSlot = next.jury[tr]![tc]!;
  if (!tSlot.juror) return next;
  swapSlotOccupant(dSlot, tSlot);
  jury.recomputeAllLeaning(next.jury);
  return next;
}

/**
 * [task20] 移动结束：移动牌落证物桌（每步效果已在 moveJurorStepV2 落地）+ [抽牌制] 从手牌移入弃牌堆。
 */
export function commitMoveCardV2(state: TrialStateV2, card: Card): TrialStateV2 {
  const next = cloneState(state);
  pushDeskMut(next, card, ++next.cardSeq);
  discardFromHandMut(next, card.id); // [抽牌制] 出牌 → 手牌移入弃牌堆
  return next;
}
