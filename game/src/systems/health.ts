/**
 * 健康 - 纯逻辑层
 *
 * 寿命 / 压力 / 心脏病 / 死亡 的核心算子，全部纯函数。
 * 跨 store 调度由 stores/orchestrator.ts 负责（handleHeartAttack）。
 */

import type { JudgeHealth, HeartAttackResult, DeathReason } from '../types';
import {
  HEART_ATTACK_LIFE_PENALTY,
  HEART_ATTACK_LIMIT,
  HEART_ATTACK_STRESS_REDUCTION,
  HEART_ATTACK_THRESHOLD,
  INITIAL_LIFESPAN_MONTHS,
  MAX_LIFESPAN_MONTHS,
} from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 工厂
// ─────────────────────────────────────────────────────────────

/** 新建一位法官的初始健康状态 */
export function createInitialHealth(): JudgeHealth {
  return {
    totalMonthsLived: 0,
    monthsRemaining: INITIAL_LIFESPAN_MONTHS,
    stressLevel: 0,
    heartAttacksUsed: 0,
    isDead: false,
    unlockedTechs: [],
  };
}

// ─────────────────────────────────────────────────────────────
// 压力 / 心脏病
// ─────────────────────────────────────────────────────────────

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/**
 * 累积压力 — delta 可正可负。clamp 到 0-100。
 * 返回是否触发了心脏病阈值（>= 100）。
 */
export function accumulateStress(
  health: JudgeHealth,
  delta: number,
): { newHealth: JudgeHealth; heartAttackTriggered: boolean } {
  if (health.isDead) {
    return { newHealth: health, heartAttackTriggered: false };
  }
  const next = clamp(health.stressLevel + Math.trunc(delta), 0, 100);
  return {
    newHealth: { ...health, stressLevel: next },
    heartAttackTriggered: next >= HEART_ATTACK_THRESHOLD,
  };
}

/**
 * 触发心脏病。
 * - 第 1-3 次：扣 stress 30 / 寿命 2
 * - 第 4 次（或更多）：当场猝死，stress / 寿命 不再变化
 */
export function triggerHeartAttack(health: JudgeHealth): HeartAttackResult {
  const newCount = health.heartAttacksUsed + 1;
  const isDeath = newCount > HEART_ATTACK_LIMIT;

  if (isDeath) {
    return {
      newHealth: {
        ...health,
        heartAttacksUsed: newCount,
        isDead: true,
        deathReason: 'heart_attack',
      },
      isDeath: true,
      trialForcedLoss: true,
      stressReduction: 0,
      lifeMonthsPenalty: 0,
      heartAttacksUsedAfter: newCount,
    };
  }

  return {
    newHealth: {
      ...health,
      heartAttacksUsed: newCount,
      stressLevel: clamp(
        health.stressLevel - HEART_ATTACK_STRESS_REDUCTION,
        0,
        100,
      ),
      monthsRemaining: Math.max(
        0,
        health.monthsRemaining - HEART_ATTACK_LIFE_PENALTY,
      ),
    },
    isDeath: false,
    trialForcedLoss: true,
    stressReduction: HEART_ATTACK_STRESS_REDUCTION,
    lifeMonthsPenalty: HEART_ATTACK_LIFE_PENALTY,
    heartAttacksUsedAfter: newCount,
  };
}

// ─────────────────────────────────────────────────────────────
// 寿命
// ─────────────────────────────────────────────────────────────

/**
 * 寿命延长（医疗科技手术，post-MVP）。
 * 在函数内 clamp 到 MAX_LIFESPAN_MONTHS - totalMonthsLived，
 * 避免玩家以为"做了手术却没收益"。
 */
export function extendLife(
  health: JudgeHealth,
  extensionMonths: number,
): JudgeHealth {
  const headroom = MAX_LIFESPAN_MONTHS - health.totalMonthsLived;
  const cap = Math.max(0, headroom - health.monthsRemaining);
  const granted = Math.min(Math.max(0, Math.trunc(extensionMonths)), cap);
  return {
    ...health,
    monthsRemaining: health.monthsRemaining + granted,
  };
}

/**
 * 月度推进：totalMonthsLived +1，monthsRemaining -1。
 * monthsRemaining <= 0 → 寿命归零死亡。
 */
export function advanceMonth(
  health: JudgeHealth,
): { newHealth: JudgeHealth; isDeath: boolean } {
  if (health.isDead) {
    return { newHealth: health, isDeath: true };
  }
  const totalNext = health.totalMonthsLived + 1;
  const remNext = Math.max(0, health.monthsRemaining - 1);
  const isDeath = remNext <= 0;
  return {
    newHealth: {
      ...health,
      totalMonthsLived: totalNext,
      monthsRemaining: remNext,
      isDead: isDeath || health.isDead,
      deathReason: isDeath ? 'lifespan' : health.deathReason,
    },
    isDeath,
  };
}

/**
 * 标记法官死亡（外部死因，如刺杀）。已死则不重复设置 reason。
 */
export function markDead(
  health: JudgeHealth,
  reason: DeathReason,
): JudgeHealth {
  if (health.isDead) return health;
  return {
    ...health,
    isDead: true,
    deathReason: reason,
  };
}

// ─────────────────────────────────────────────────────────────
// 药片
// ─────────────────────────────────────────────────────────────

/**
 * 消耗一颗药片。
 * 返回是否吃到了假药（含额外压力 penalty）。
 * pillEmpty 在本轮仍为 false——库存系统留给更后期。
 */
export function consumePill(
  health: JudgeHealth,
  _tier: PillTier,
  fakeProb: number,
): { newHealth: JudgeHealth; pillEmpty: boolean; fake: boolean; fakeStressDelta: number } {
  const fake = Math.random() < fakeProb;
  if (fake) {
    const delta = FAKE_PILL_STRESS;
    return {
      newHealth: {
        ...health,
        stressLevel: clamp(health.stressLevel + delta, 0, HEART_ATTACK_THRESHOLD),
      },
      pillEmpty: false,
      fake: true,
      fakeStressDelta: delta,
    };
  }
  return { newHealth: health, pillEmpty: false, fake: false, fakeStressDelta: 0 };
}

// ─────────────────────────────────────────────────────────────
// 医院投资（J 段新增）
// ─────────────────────────────────────────────────────────────

import type { HospitalInvestment, MedicalTech, PillTier } from '../types';
import {
  DISCOUNT_PER_PURCHASE,
  FAKE_PILL_STRESS,
  MAX_PILL_DISCOUNT,
  MAX_SHARES,
  SHARES_PER_PURCHASE,
} from '../data/balance';

/** 投资某家医院（买一股 10% shares = +5% discount），返回是否成功 */
export function investInHospital(
  hospital: HospitalInvestment,
): { hospital: HospitalInvestment; reachedLimit: boolean } {
  if (hospital.sharesHeld >= MAX_SHARES) return { hospital, reachedLimit: true };
  const nextShares = Math.min(MAX_SHARES, hospital.sharesHeld + SHARES_PER_PURCHASE);
  return {
    hospital: {
      ...hospital,
      sharesHeld: nextShares,
      pillDiscountRate: DISCOUNT_PER_PURCHASE * (nextShares / SHARES_PER_PURCHASE),
    },
    reachedLimit: nextShares >= MAX_SHARES,
  };
}

/** 向医院注入献祭进度并检查新科技解锁 */
export function advanceMedicalProgress(
  hospital: HospitalInvestment,
  progressGain: number,
  allTechs: MedicalTech[],
  alreadyUnlocked: number[],
): {
  hospital: HospitalInvestment;
  newlyUnlocked: MedicalTech[];
} {
  const nextProgress = Math.min(100, hospital.medicalProgress + progressGain);
  const nextHospital: HospitalInvestment = { ...hospital, medicalProgress: nextProgress };

  const newlyUnlocked: MedicalTech[] = [];
  for (const tech of allTechs) {
    if (
      tech.hospitalId === hospital.hospitalId &&
      nextProgress >= tech.requiredProgress &&
      !alreadyUnlocked.includes(tech.id)
    ) {
      newlyUnlocked.push(tech);
    }
  }
  return { hospital: nextHospital, newlyUnlocked };
}

/** 进行一次寿命延长手术 */
export function performSurgery(
  health: JudgeHealth,
  tech: MedicalTech,
): {
  newHealth: JudgeHealth;
  actualExtension: number;
  reachedCap: boolean;
} {
  const extended = extendLife(health, tech.lifeExtensionMonths ?? 0);
  const actualExtension = extended.monthsRemaining - health.monthsRemaining;
  return {
    newHealth: {
      ...extended,
      unlockedTechs: [...extended.unlockedTechs, tech.id],
    },
    actualExtension,
    reachedCap: actualExtension < (tech.lifeExtensionMonths ?? 0),
  };
}

/** 获取经过医院折扣后的各档位药片价格 */
export function getPillPrices(
  basePrices: Record<PillTier, number>,
  hospitals: HospitalInvestment[],
): Record<PillTier, number> {
  const discount = Math.min(MAX_PILL_DISCOUNT, hospitals.reduce((sum, h) => sum + h.pillDiscountRate, 0));
  const result: Record<PillTier, number> = {} as Record<PillTier, number>;
  for (const tier of ['free', 'basic', 'advanced', 'premium'] as PillTier[]) {
    result[tier] = Math.round(basePrices[tier] * (1 - discount));
  }
  return result;
}

/** 获取当前使用的最高 tier（用于月度开支计算） */
export function getCurrentPillTier(trialCases: { case: { pillTier: PillTier } }[]): PillTier {
  const tiers = ['free', 'basic', 'advanced', 'premium'] as PillTier[];
  let maxIdx = 0;
  for (const ac of trialCases) {
    const idx = tiers.indexOf(ac.case.pillTier);
    if (idx > maxIdx) maxIdx = idx;
  }
  return tiers[maxIdx];
}
