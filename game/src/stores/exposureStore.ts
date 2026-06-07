/**
 * 暴露值 / 罪证 Pinia store（08）
 *
 * 跨 store 联动（刺杀失败 + 暴露 / 调查触发压力）走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  AssassinateResult,
  BribeResult,
  CrimeEvidenceTier,
  ExposureOrg,
  ExposureState,
  GreyOpKind,
  InvestigationEvent,
} from '@/types';
import * as exp from '@/systems/exposure';
import { GRUDGE_HARD_CAP, SECURITY_MAX_LEVEL } from '@/data/balance';

export const useExposureStore = defineStore('exposure', () => {
  // ───── State ─────
  const state = ref<ExposureState>(exp.createInitialExposure());

  // ───── Getters ─────
  const evidenceTier = computed<CrimeEvidenceTier>(
    () => exp.getEvidenceTier(state.value),
  );
  const evidenceWarning = computed(() =>
    exp.evidenceWarningText(evidenceTier.value),
  );

  // ───── Actions ─────

  function reset(): void {
    state.value = exp.createInitialExposure();
  }

  /** 注册一次灰色操作（+ 对应组织暴露值）。 */
  function registerGreyOp(op: GreyOpKind, primaryOrg?: ExposureOrg): void {
    state.value = exp.addExposure(state.value, op, primaryOrg);
  }

  /** 执行贿赂 */
  function bribe(org: ExposureOrg): BribeResult {
    const res = exp.applyBribe(state.value, org);
    state.value = {
      ...state.value,
      orgs: { ...state.value.orgs, [org]: res.newExposure },
    };
    return res;
  }

  /** 执行刺杀（成功/失败均由内部随机决定） */
  function assassinate(
    org: ExposureOrg,
    month: number,
  ): AssassinateResult & { state: ExposureState } {
    const res = exp.attemptAssassinate(state.value, org);
    res.state.lastClearedMonth = {
      ...res.state.lastClearedMonth,
      [org]: month,
    };
    state.value = res.state;
    return res;
  }

  /** 检查是否需要触发调查（在 orchestrator 月度推进时调用） */
  function checkInvestigations(): InvestigationEvent[] {
    return exp.checkInvestigations(state.value);
  }

  /** 解决一次调查（标记 + 暴露回落） */
  function resolveInvestigation(org: ExposureOrg, month: number): void {
    state.value = exp.resolveInvestigation(state.value, org, month);
  }

  /** [12 事件] 直接增减某组织暴露值（clamp 0-100，不触发调查链） */
  function adjustExposure(org: ExposureOrg, delta: number): void {
    const cur = state.value.orgs[org] ?? 0;
    state.value = {
      ...state.value,
      orgs: { ...state.value.orgs, [org]: Math.max(0, Math.min(100, cur + delta)) },
    };
  }

  /** [12 事件] 增减隐性罪证（clamp 0-MAX，终局清算量；玩家不可见精确值） */
  function addCrimeEvidence(delta: number): void {
    state.value = exp.addCrimeEvidence(state.value, delta);
  }

  /** [刺杀法官] 民愤增减（clamp 0-GRUDGE_HARD_CAP；致死线由安保等级决定，见 securityKillThreshold） */
  function applyGrudgeDelta(delta: number): void {
    state.value = {
      ...state.value,
      grudge: Math.max(0, Math.min(GRUDGE_HARD_CAP, state.value.grudge + delta)),
    };
  }

  /** [刺杀法官 M4'] 设置私人安保等级（clamp 0-SECURITY_MAX_LEVEL；影响月费 + 刺杀致死线） */
  function setSecurityLevel(level: number): void {
    state.value = {
      ...state.value,
      securityLevel: Math.max(0, Math.min(SECURITY_MAX_LEVEL, Math.round(level))),
    };
  }

  return {
    state,
    evidenceTier,
    evidenceWarning,
    reset,
    registerGreyOp,
    bribe,
    assassinate,
    checkInvestigations,
    resolveInvestigation,
    adjustExposure,
    addCrimeEvidence,
    applyGrudgeDelta,
    setSecurityLevel,
  };
});
