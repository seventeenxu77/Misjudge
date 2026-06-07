/**
 * 监狱 Pinia store（05）
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { PrisonState, RiotResult } from '@/types';
import * as prisonSys from '@/systems/prison';

export const usePrisonStore = defineStore('prison', () => {
  // ───── State ─────
  const state = ref<PrisonState>(prisonSys.createInitialPrison());

  // ───── Getters ─────
  const prisonerCount = computed(() => state.value.prisoners.length);
  const laborIncome = computed(
    () => prisonSys.collectLabor(state.value).totalIncome,
  );
  const canUpgradeAntiRiot = computed(
    () => state.value.antiRiotLevel < prisonSys.MAX_ANTI_RIOT,
  );
  const maintenanceFee = computed(() =>
    prisonSys.calcMaintenanceFee(state.value),
  );

  // ───── Actions ─────

  function reset(): void {
    state.value = prisonSys.createInitialPrison();
  }

  /** 庭审结束后有罪判决 → 入狱 */
  function imprisonFromCase(
    caseId: number,
    caseTitle: string,
    month: number,
  ): void {
    // 占位参数：劳动力 = 50 + 随机 50，危险度 = 2-8
    const laborValue = 50 + Math.floor(Math.random() * 50);
    const dangerLevel = 2 + Math.floor(Math.random() * 7);
    state.value = prisonSys.imprison(
      state.value,
      caseId,
      caseTitle,
      laborValue,
      dangerLevel,
      month,
    );
  }

  /** 收取每月劳力收入 */
  function collectLabor(): { totalIncome: number } {
    return prisonSys.collectLabor(state.value);
  }

  /** 献祭一个犯人 */
  function sacrifice(prisonerId: number): {
    medicalProgress: number;
    rarePillDropped: boolean;
  } {
    const { medicalProgress, rarePillDropped, state: next } =
      prisonSys.sacrificePrisoner(state.value, prisonerId);
    state.value = next;
    return { medicalProgress, rarePillDropped };
  }

  /** 升级防暴等级 */
  function upgradeAntiRiot(): boolean {
    if (
      state.value.antiRiotLevel >= prisonSys.MAX_ANTI_RIOT
    )
      return false;
    state.value = prisonSys.upgradeAntiRiot(state.value);
    return true;
  }

  /** 切换 / 设置劳力流水线开关 */
  function setLaborLine(active: boolean): void {
    state.value = prisonSys.setLaborLine(state.value, active);
  }

  /** 每月暴动判定（由 orchestrator.advanceMonth 调用） */
  function checkMonthlyRiot(): RiotResult {
    const { occurred, goldLost, stressDelta, state: next } =
      prisonSys.checkRiot(state.value);
    state.value = next;
    return { occurred, goldLost, stressDelta };
  }

  return {
    state,
    prisonerCount,
    laborIncome,
    canUpgradeAntiRiot,
    maintenanceFee,
    reset,
    imprisonFromCase,
    collectLabor,
    sacrifice,
    upgradeAntiRiot,
    setLaborLine,
    checkMonthlyRiot,
  };
});
