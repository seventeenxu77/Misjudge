/**
 * 舆论权威 Pinia store
 *
 * 持有三层资源状态。不直接调其他业务 store——跨 store 联动走 orchestrator。
 */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  AuthorityConsumption,
  OpinionDimension,
  OpinionTrigger,
  ReputationDelta,
  ReputationState,
} from '@/types';
import * as repSys from '@/systems/reputation';

export const useReputationStore = defineStore('reputation', () => {
  // ───── State ─────
  const state = ref<ReputationState>(repSys.createInitialReputation());

  // ───── Getters ─────
  const authority = computed(() => state.value.authorityValue);
  const support = computed(() => state.value.personalSupport);
  const opinion = computed(() => state.value.publicOpinion);

  /** 还能否勉强行使一票否决（60 足够一次 veto + 一点冗余） */
  const canVeto = computed(
    () => repSys.canConsumeAuthority(state.value, { kind: 'veto' }),
  );

  // ───── Actions ─────

  function reset(): void {
    state.value = repSys.createInitialReputation();
  }

  /** 庭审结束时由 orchestrator 调用：计算并应用 delta */
  function applyCaseResult(
    trigger: OpinionTrigger,
  ): { delta: ReputationDelta; oldState: ReputationState } {
    const delta = repSys.calculateReputationDelta(trigger);
    const oldState = state.value;
    state.value = repSys.applyReputationDelta(state.value, delta);
    return { delta, oldState };
  }

  /** 尝试消耗权威；返回是否成功 */
  function consume(consumption: AuthorityConsumption): boolean {
    const { newState, success } = repSys.consumeAuthority(
      state.value,
      consumption,
    );
    if (success) state.value = newState;
    return success;
  }

  /** 主动舆论操作（post-MVP，留接口） */
  function manipulateOpinion(dimension: OpinionDimension, delta: number): void {
    state.value = repSys.manipulateOpinion(state.value, dimension, delta);
  }

  /** [task36] 直接施加 reputation delta（密约奖励等一次性入账，由 orchestrator 调） */
  function applyDelta(delta: ReputationDelta): void {
    state.value = repSys.applyReputationDelta(state.value, delta);
  }

  return {
    state,
    authority,
    support,
    opinion,
    canVeto,
    reset,
    applyCaseResult,
    consume,
    manipulateOpinion,
    applyDelta,
  };
});
