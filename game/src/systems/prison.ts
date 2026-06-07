/**
 * 监狱 - 纯逻辑层（05）
 *
 * 犯人入狱 / 劳力产出 / 献祭 / 暴动判定。
 */

import type {
  LaborResult,
  Prisoner,
  PrisonState,
  RiotResult,
  SacrificeResult,
} from '../types';
import {
  PRISON_MAINTENANCE_BASE,
  PRISON_MAINTENANCE_PER_PRISONER,
} from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 工厂
// ─────────────────────────────────────────────────────────────

export function createInitialPrison(): PrisonState {
  return {
    prisoners: [],
    antiRiotLevel: 0,
    riotCoefficient: 0,
    riotThisMonth: false,
    sacrificeProgress: 0,
    laborLineActive: true,
    nextPrisonerId: 1,
  };
}

// ─────────────────────────────────────────────────────────────
// 维护费（人数越多越重）
// ─────────────────────────────────────────────────────────────

/** 本月监狱维护费（正数）= 基础 + 每犯人 × 在押人数 */
export function calcMaintenanceFee(state: PrisonState): number {
  return (
    PRISON_MAINTENANCE_BASE +
    PRISON_MAINTENANCE_PER_PRISONER * state.prisoners.length
  );
}

/** 切换劳力流水线开关 */
export function setLaborLine(
  state: PrisonState,
  active: boolean,
): PrisonState {
  return { ...state, laborLineActive: active, prisoners: state.prisoners.slice() };
}

// ─────────────────────────────────────────────────────────────
// 入狱
// ─────────────────────────────────────────────────────────────

export function imprison(
  state: PrisonState,
  caseId: number,
  caseTitle: string,
  laborValue: number,
  dangerLevel: number,
  month: number,
  faction?: string,
): PrisonState {
  const prisoner: Prisoner = {
    id: state.nextPrisonerId,
    sourceCaseId: caseId,
    caseTitle,
    laborValue,
    dangerLevel,
    faction,
    imprisonedMonth: month,
  };
  return {
    ...state,
    prisoners: [...state.prisoners, prisoner],
    nextPrisonerId: state.nextPrisonerId + 1,
    riotCoefficient: calcRiotCoefficient(state.prisoners, 0),
  };
}

// ─────────────────────────────────────────────────────────────
// 劳力
// ─────────────────────────────────────────────────────────────

export function collectLabor(state: PrisonState): LaborResult {
  let total = 0;
  for (const p of state.prisoners) total += p.laborValue;
  return {
    totalIncome: total,
    prisonerCount: state.prisoners.length,
  };
}

// ─────────────────────────────────────────────────────────────
// 献祭
// ─────────────────────────────────────────────────────────────

export function sacrificePrisoner(
  state: PrisonState,
  prisonerId: number,
): SacrificeResult & { state: PrisonState } {
  const idx = state.prisoners.findIndex((p) => p.id === prisonerId);
  if (idx < 0) {
    // 返回空结果
    const empty: Prisoner = {
      id: -1,
      sourceCaseId: -1,
      caseTitle: '',
      laborValue: 0,
      dangerLevel: 0,
      imprisonedMonth: 0,
    };
    return {
      prisoner: empty,
      medicalProgress: 0,
      rarePillDropped: false,
      state,
    };
  }
  const prisoner = state.prisoners[idx];
  const nextPrisoners = [...state.prisoners];
  nextPrisoners.splice(idx, 1);
  // 献祭产出：以 dangerLevel 为基础计算医疗进度（+5~+15）
  const medicalProgress = 5 + Math.floor(prisoner.dangerLevel * 1.5);
  // 10% 概率产出稀有药品
  const rarePillDropped = Math.random() < 0.1;
  return {
    prisoner,
    medicalProgress,
    rarePillDropped,
    state: {
      ...state,
      prisoners: nextPrisoners,
      sacrificeProgress: Math.min(100, state.sacrificeProgress + medicalProgress),
      riotCoefficient: calcRiotCoefficient(nextPrisoners, 0),
    },
  };
}

// ─────────────────────────────────────────────────────────────
// 防暴等级升级
// ─────────────────────────────────────────────────────────────

export const ANTI_RIOT_UPGRADE_COST = 250;
export const MAX_ANTI_RIOT = 15;

export function upgradeAntiRiot(state: PrisonState): PrisonState {
  if (state.antiRiotLevel >= MAX_ANTI_RIOT) return state;
  return { ...state, antiRiotLevel: state.antiRiotLevel + 1, prisoners: state.prisoners.slice() };
}

// ─────────────────────────────────────────────────────────────
// 暴动
// ─────────────────────────────────────────────────────────────

export function calcRiotCoefficient(
  prisoners: Prisoner[],
  zealotryDelta: number,
): number {
  let sum = zealotryDelta;
  for (const p of prisoners) sum += p.dangerLevel;
  return sum;
}

/** 每月暴动判定 */
export function checkRiot(state: PrisonState): RiotResult & { state: PrisonState } {
  const prob = Math.max(0, state.riotCoefficient - state.antiRiotLevel);
  // prob 当作 0-100 的概率（实际范围 0-30 左右）
  const rolled = Math.random() * 100;
  const occurred = rolled < prob;

  if (!occurred) {
    return {
      occurred: false,
      goldLost: 0,
      stressDelta: 0,
      state: { ...state, riotThisMonth: false },
    };
  }

  // 暴动：损失金钱（囚犯劳力总和 × 2 的赔偿）+ 压力
  const labor = state.prisoners.reduce((s, p) => s + p.laborValue, 0);
  const goldLost = labor * 2;
  const stressDelta = 5 + Math.floor(state.riotCoefficient * 0.5);

  // 暴动后暴动系数临时 -5（镇压）
  return {
    occurred: true,
    goldLost,
    stressDelta,
    state: {
      ...state,
      riotThisMonth: true,
      riotCoefficient: Math.max(0, state.riotCoefficient - 5),
      prisoners: state.prisoners.slice(),
    },
  };
}
