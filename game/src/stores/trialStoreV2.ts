/**
 * [V2-TEMP] 庭审 2.0 四阶段 Pinia store（与 1.0 trialStore 并存）
 *
 * ⚠️ 临时并存层。清除指南见 dev/庭审2.0-V2并存说明.md。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { Card, CardTarget, Case, Verdict } from '@/types';
import type { TrialStateV2, CovenantSide } from '@/types/trial-v2';
import type { MoveDirection } from '@/systems/trial-v2';
import * as trialV2 from '@/systems/trial-v2';
import * as jurySys from '@/systems/jury';

export const useTrialStoreV2 = defineStore('trial-v2', () => {
  const state = ref<TrialStateV2 | null>(null);
  const verdict = ref<Verdict | null>(null);
  /** [08 刺杀法官] 本场判决对民愤的影响（verdict modal 显示；null = 未结算） */
  const grudgeResult = ref<{
    delta: number;
    newGrudge: number;
    tier: string;
    tierLabel: string;
    killThreshold: number;
    willKill: boolean;
  } | null>(null);

  const phase = computed(() => state.value?.currentPhase ?? null);
  const isFinished = computed(() => verdict.value !== null);
  const isDebate = computed(() => state.value?.currentPhase === '庭审辩驳');
  /** 天平倾向（纯视觉） */
  const scale = computed(() =>
    state.value ? jurySys.computeScale(state.value.jury) : 0,
  );

  /** [task5] 敌对陪审员 id（UI 标记用） */
  const hostileJurorIds = computed(() => state.value?.hostileJurorIds ?? []);

  /** [task6] 本场密约立场 */
  const covenant = computed(() => state.value?.covenant ?? null);
  /** [task6] 密约是否达成（庭审结束后置）；null = 未结算 */
  const covenantMet = ref<boolean | null>(null);

  function startTrial(
    caseData: Case,
    seated: trialV2.SeatedJurorV2[],
    judgeHand: Card[],
    covenantSide: CovenantSide | null,
    /** [庭前探案] 本案已收集的证物剧情牌，透传给 initTrialV2 追加进判官手牌；默认空 */
    collectedStoryCards: Card[] = [],
  ): void {
    state.value = trialV2.initTrialV2(caseData, seated, judgeHand, covenantSide, collectedStoryCards);
    verdict.value = null;
    covenantMet.value = null;
  }

  /** 带 target 出牌（完整路径，后续 task 用） */
  function playCard(card: Card, target?: CardTarget): void {
    if (!state.value) return;
    state.value = trialV2.playCardV2(state.value, card, target);
  }

  /** [骨架简化] 对全体出牌 */
  function playCardOnAll(card: Card): void {
    if (!state.value) return;
    state.value = trialV2.playCardOnAllV2(state.value, card);
  }

  /** 推进阶段；进入庭审结束时自动结算判决 */
  function nextPhase(): void {
    if (!state.value) return;
    const before = state.value.currentPhase;
    let s = trialV2.nextPhaseV2(state.value);
    if (before !== '庭审结束' && s.currentPhase === '庭审结束') {
      s = trialV2.applyWitnessTestimonyV2(s); // [task3] 证人终局影响陪审团
      const v = trialV2.finalizeVerdictV2(s);
      verdict.value = v;
      covenantMet.value = trialV2.checkCovenantV2(s, v); // [task6] 密约达成判定
    }
    state.value = s;
  }

  const witnesses = computed(() => state.value?.witnesses ?? []);

  // [task13] 引导证人（阶段一激活潜在维度）
  const guideLeft = computed(() => state.value?.guideLeft ?? 0);
  function guideWitness(witnessId: number): void {
    if (!state.value) return;
    state.value = trialV2.guideWitnessV2(state.value, witnessId);
  }
  // [task33] 传唤证人：登场 + 证词进卷宗袋
  function summonWitness(witnessId: number): void {
    if (!state.value) return;
    state.value = trialV2.summonWitnessV2(state.value, witnessId);
  }

  /** [出牌] 证物桌：已裁决落桌的质询牌（交叉问询）；后续辩驳牌共用 */
  const deskCards = computed(() => state.value?.deskCards ?? []);

  /** [task4] 对全体陪审员施加 delta（对方辩驳出牌结算） */
  function applyLeaningToAll(delta: number): void {
    if (!state.value) return;
    state.value = trialV2.applyLeaningToAllV2(state.value, delta);
  }

  // [task8] 交叉问询
  /** 当前待裁决的质询事件（null = 全部处理完） */
  const currentCrossExam = computed(
    () => state.value?.crossExamEvents[state.value.crossExamIndex] ?? null,
  );
  const crossExamDone = computed(
    () =>
      !!state.value &&
      state.value.crossExamIndex >= state.value.crossExamEvents.length,
  );
  /** 推进交叉问询：看完当前质询 → 质询牌落桌 → 下一个（不再裁决控血） */
  function advanceCrossExam(): void {
    if (!state.value) return;
    state.value = trialV2.advanceCrossExamV2(state.value);
  }

  // [task11] 辩驳出牌
  /** 当前对方辩驳出牌（null = 全部处理完） */
  const currentDebatePlay = computed(
    () => state.value?.debateEvents[state.value.debateIndex] ?? null,
  );
  const debateDone = computed(
    () =>
      !!state.value && state.value.debateIndex >= state.value.debateEvents.length,
  );
  /** 结算当前辩驳出牌（对方辩驳牌按维度命中落地） */
  function resolveDebatePlay(): void {
    if (!state.value) return;
    state.value = trialV2.resolveDebatePlayV2(state.value);
  }

  // [task11] 陈词出牌
  /** 当前对方陈词出牌（null = 全部处理完） */
  const currentClosingPlay = computed(
    () => state.value?.closingEvents[state.value.closingIndex] ?? null,
  );
  const closingDone = computed(
    () =>
      !!state.value && state.value.closingIndex >= state.value.closingEvents.length,
  );
  /** 结算当前陈词出牌 */
  function resolveClosingPlay(): void {
    if (!state.value) return;
    state.value = trialV2.resolveClosingPlayV2(state.value);
  }

  // [task12] 维度命中：返回某牌命中的陪审员 id（动画扫描用）
  function matchedFor(card: Card): number[] {
    return state.value ? trialV2.matchedJurorIdsV2(state.value.jury, card) : [];
  }

  // [task14] 法官终审陈词牌
  const judgeClosingPlayed = computed(() => state.value?.judgeClosingPlayed ?? false);
  function playJudgeClosing(card: Card, magnitude: number): void {
    if (!state.value) return;
    state.value = trialV2.playJudgeClosingV2(state.value, card, magnitude);
  }
  // [task27] 法官辩驳牌（维度命中群体，有利方向施加）
  function playJudgeDebateCard(card: Card, magnitude: number): void {
    if (!state.value) return;
    state.value = trialV2.playJudgeDebateCardV2(state.value, card, magnitude);
  }

  // [task15] 敲锤禁言（移除对方一张落桌牌 + 撤销其影响）
  const silenceLeft = computed(() => state.value?.silenceLeft ?? 0);
  function silenceCard(cardInstanceId: number): void {
    if (!state.value) return;
    state.value = trialV2.silenceCardV2(state.value, cardInstanceId);
  }

  // [task20] 移动牌「调度席位」交互模式（UI 态，不进 TrialStateV2）：先划路线 → 执行 + 动画
  const movingCard = ref<Card | null>(null);
  const movingJurorId = ref<number | null>(null);
  /** 牌的步数上限（1..maxMoveSteps） */
  const maxMoveSteps = ref(0);
  /** 已规划的路线（方向序列，长度 ≤ maxMoveSteps）；执行前都是预览，不改棋盘 */
  const plannedPath = ref<MoveDirection[]>([]);
  /** beginMove 时的状态快照，供「取消」整体回退（move 每步返回新 state，快照引用不变） */
  const moveSnapshot = ref<TrialStateV2 | null>(null);
  const isMoving = computed(() => movingCard.value !== null);

  /** 打出移动牌：进入移动模式，待玩家选陪审员 + 划路线 */
  function beginMove(card: Card): void {
    if (!state.value || card.effect.kind !== 'move') return;
    moveSnapshot.value = state.value;
    movingCard.value = card;
    movingJurorId.value = null;
    maxMoveSteps.value = card.effect.maxSteps;
    plannedPath.value = [];
  }
  /** 选定要移动的陪审员（重选会清空已划路线） */
  function pickMover(jurorId: number): void {
    if (movingCard.value) {
      movingJurorId.value = jurorId;
      plannedPath.value = [];
    }
  }
  /** 规划：往路线追加一步（方向合法性由 UI 的 canAddDir 把关） */
  function addPlanStep(direction: MoveDirection): void {
    if (movingJurorId.value !== null && plannedPath.value.length < maxMoveSteps.value)
      plannedPath.value = [...plannedPath.value, direction];
  }
  /** 撤销路线最后一步 */
  function undoPlanStep(): void {
    plannedPath.value = plannedPath.value.slice(0, -1);
  }
  /** 清空已划路线 */
  function clearPlan(): void {
    plannedPath.value = [];
  }
  /** 执行单步（UI 的 executePath 逐步调用、配动画）；与该方向邻座交换、游说者沿途感染 */
  function moveStep(direction: MoveDirection): void {
    if (!state.value || movingJurorId.value === null) return;
    state.value = trialV2.moveJurorStepV2(state.value, movingJurorId.value, direction);
  }
  /** [task23] 结算相邻羁绊（移动每步演出后调用，使触发可见；移动结束兜底） */
  function settleBonds(): void {
    if (!state.value) return;
    state.value = trialV2.settleBondsV2(state.value);
  }
  /** [task24] 宿敌躲避查询：mover 相邻、可躲的宿敌 id */
  function nemesisNeighbors(moverId: number): number[] {
    return state.value ? trialV2.nemesisNeighborsV2(state.value.jury, moverId) : [];
  }
  /** [task24] 执行宿敌躲避：dodger 远离 mover 一格 */
  function dodgeNemesis(dodgerId: number, moverId: number): void {
    if (!state.value) return;
    state.value = trialV2.dodgeNemesisV2(state.value, dodgerId, moverId);
  }
  /** 结束移动：移动牌落证物桌（消耗该牌），移动生效 */
  function endMove(): void {
    if (state.value && movingCard.value) {
      state.value = trialV2.commitMoveCardV2(state.value, movingCard.value);
    }
    clearMoveMode();
  }
  /** 取消移动：回退到打牌前快照，移动牌留手不消耗 */
  function cancelMove(): void {
    if (moveSnapshot.value) state.value = moveSnapshot.value;
    clearMoveMode();
  }
  function clearMoveMode(): void {
    movingCard.value = null;
    movingJurorId.value = null;
    maxMoveSteps.value = 0;
    plannedPath.value = [];
    moveSnapshot.value = null;
  }

  // [task29] 联动牌「立威 / 杀鸡儆猴」目标选择模式（UI 态，不进 TrialStateV2）：出牌 → 点棋盘选一名陪审员 → 落地
  const targetingCard = ref<Card | null>(null);
  const isTargeting = computed(() => targetingCard.value !== null);
  /** [task29] 立威当前标记的陪审员 id（UI 持久标记用；翻倍消费后回 null） */
  const markedJurorId = computed(() => state.value?.markedJurorId ?? null);

  /** 打出联动牌：进入目标选择模式，待玩家点棋盘选陪审员 */
  function beginTarget(card: Card): void {
    if (!state.value) return;
    if (card.effect.kind !== 'mark' && card.effect.kind !== 'spread') return;
    targetingCard.value = card;
  }
  /** 确认目标：按牌类型落地（立威=标记 / 杀鸡儆猴=中心+邻座扩散），退出选择模式 */
  function confirmTarget(jurorId: number): void {
    if (!state.value || !targetingCard.value) return;
    const card = targetingCard.value;
    if (card.effect.kind === 'spread') {
      state.value = trialV2.playSpreadCardV2(state.value, card, jurorId);
    } else if (card.effect.kind === 'mark') {
      state.value = trialV2.playMarkCardV2(state.value, card, jurorId);
    }
    targetingCard.value = null;
  }
  /** 取消目标选择：牌留手不消耗 */
  function cancelTarget(): void {
    targetingCard.value = null;
  }

  // [task32] 审查模式：质疑配额 + 对质（命中预设矛盾对 → 证人证词作废）
  const reviewLeft = computed(() => state.value?.reviewLeft ?? 0);
  /** 对质两个词条 key；返回命中与否 + 被动摇的陪审员 id（UI 据此演出成功/失败 + 减倾向震动） */
  function citeContradiction(
    keyA: string,
    keyB: string,
  ): { matched: boolean; shakenJurorIds: number[] } {
    if (!state.value) return { matched: false, shakenJurorIds: [] };
    const r = trialV2.citeContradictionV2(state.value, keyA, keyB);
    state.value = r.state;
    return { matched: r.matched, shakenJurorIds: r.shakenJurorIds };
  }

  function setGrudgeResult(r: {
    delta: number;
    newGrudge: number;
    tier: string;
    tierLabel: string;
    killThreshold: number;
    willKill: boolean;
  }): void {
    grudgeResult.value = r;
  }

  function reset(): void {
    state.value = null;
    verdict.value = null;
    covenantMet.value = null;
    grudgeResult.value = null;
  }

  return {
    state,
    verdict,
    grudgeResult,
    setGrudgeResult,
    phase,
    isFinished,
    isDebate,
    scale,
    witnesses,
    guideLeft,
    guideWitness,
    summonWitness,
    deskCards,
    hostileJurorIds,
    covenant,
    covenantMet,
    startTrial,
    playCard,
    playCardOnAll,
    applyLeaningToAll,
    currentCrossExam,
    crossExamDone,
    advanceCrossExam,
    currentDebatePlay,
    debateDone,
    resolveDebatePlay,
    currentClosingPlay,
    closingDone,
    resolveClosingPlay,
    matchedFor,
    judgeClosingPlayed,
    playJudgeClosing,
    playJudgeDebateCard,
    silenceLeft,
    silenceCard,
    // [task20] 移动牌交互（路线规划 + 逐步执行）
    movingCard,
    movingJurorId,
    maxMoveSteps,
    plannedPath,
    isMoving,
    beginMove,
    pickMover,
    addPlanStep,
    undoPlanStep,
    clearPlan,
    moveStep,
    settleBonds,
    nemesisNeighbors,
    dodgeNemesis,
    endMove,
    cancelMove,
    // [task29] 联动牌目标选择（立威 / 杀鸡儆猴）
    targetingCard,
    isTargeting,
    markedJurorId,
    beginTarget,
    confirmTarget,
    cancelTarget,
    // [task32] 审查模式
    reviewLeft,
    citeContradiction,
    nextPhase,
    reset,
  };
});
