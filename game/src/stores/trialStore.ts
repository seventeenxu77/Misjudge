/**
 * 庭审 Pinia store
 *
 * 包装 systems/trial.ts 为响应式状态层。不直接调其他 store——跨 store 协调
 * 走 stores/orchestrator.ts（startTrial / endJudgeTurn / handleHeartAttack）。
 *
 * scale 是 computed 派生值（jury.computeScale）；TrialState 中不存 scale 字段。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  Card,
  CardTarget,
  Case,
  Juror,
  TrialState,
  Verdict,
} from '@/types';
import * as trial from '@/systems/trial';
import * as jurySys from '@/systems/jury';
import { JUDGE_CARDS_PER_ROUND_MAX } from '@/data/balance';

export const useTrialStore = defineStore('trial', () => {
  // ───── State ─────
  const state = ref<TrialState | null>(null);
  const verdict = ref<Verdict | null>(null);
  /** 标记本次 verdict 是否来自心脏病强制判负（UI 用以隐藏 veto 按钮 / 显示专门提示） */
  const wasForcedByHeartAttack = ref<boolean>(false);
  /** 当前庭审的案件是否被赎买过（舆论卡牌效果 ×0.5） */
  const isRansomed = ref<boolean>(false);

  // ───── Getters ─────
  const isJudgeTurn = computed(
    () => state.value?.currentPhase === '法官回合',
  );

  const canPlayMoreCards = computed(() => {
    if (!state.value) return false;
    return (
      state.value.judgeCardsPlayedThisRound.length < JUDGE_CARDS_PER_ROUND_MAX
    );
  });

  const isFinished = computed(() => verdict.value !== null);

  /** 天平倾向（纯视觉，最终判决由 verdict.guiltyVotes vs innocentVotes 决定） */
  const scale = computed(() =>
    state.value ? jurySys.computeScale(state.value.jury) : 0,
  );

  // ───── Actions ─────

  /**
   * 启动一场庭审。jurors / judgeHand 由 orchestrator 准备好后传入。
   */
  function startTrial(
    caseData: Case,
    jurors: Juror[],
    judgeHand: Card[],
  ): void {
    state.value = trial.initTrial(caseData, jurors, judgeHand);
    verdict.value = null;
    wasForcedByHeartAttack.value = false;
  }

  /** 法官回合开始时由 orchestrator 调，递增 pillsUsed（仅供 UI / 日志） */
  function bumpPillsUsed(): void {
    if (!state.value) return;
    state.value = { ...state.value, pillsUsed: state.value.pillsUsed + 1 };
  }

  function playCard(card: Card, target?: CardTarget): void {
    if (!state.value) return;
    state.value = trial.playCard(state.value, card, target);
  }

  function nextPhase(): void {
    if (!state.value) return;
    state.value = trial.nextPhase(state.value);
  }

  function settleRound(): void {
    if (!state.value) return;
    state.value = trial.settleRound(state.value);
  }

  function finalizeVerdict(): Verdict | null {
    if (!state.value) return null;
    verdict.value = trial.finalizeVerdict(state.value);
    return verdict.value;
  }

  /** 一票否决：只在严格平票时翻为 guilty，其余情况无效 */
  function exerciseVeto(): Verdict | null {
    if (!state.value) return null;
    verdict.value = trial.exerciseVeto(state.value);
    return verdict.value;
  }

  /**
   * 心脏病强制判负（由 orchestrator.handleHeartAttack 调用）。
   * 把当前 trial 标记为结束，发出一个"被告获胜"的 verdict（最差结局）。
   * 同时置 wasForcedByHeartAttack=true，UI 据此隐藏 veto 按钮。
   */
  function forceCurrentTrialLoss(): void {
    if (!state.value) return;
    state.value = { ...state.value, currentPhase: '庭审结束' };
    verdict.value = {
      result: 'innocent', // 强制判负 = 顺应被告（与法官诉求反向）
      guiltyVotes: 0,
      innocentVotes: 0,
      abstainVotes: 0,
      judgeUsedVeto: false,
    };
    wasForcedByHeartAttack.value = true;
  }

  function resetTrial(): void {
    state.value = null;
    verdict.value = null;
    wasForcedByHeartAttack.value = false;
    isRansomed.value = false;
  }

  function setRansomed(v: boolean): void {
    isRansomed.value = v;
  }

  return {
    state,
    verdict,
    wasForcedByHeartAttack,
    isRansomed,
    isJudgeTurn,
    canPlayMoreCards,
    isFinished,
    scale,
    startTrial,
    bumpPillsUsed,
    playCard,
    nextPhase,
    settleRound,
    finalizeVerdict,
    exerciseVeto,
    forceCurrentTrialLoss,
    setRansomed,
    resetTrial,
  };
});
