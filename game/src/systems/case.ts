/**
 * 案件 - 纯逻辑层
 *
 * 案件生命周期：accept → advanceMonth → resolve
 * + 多月案件最终判决（取多数；平局按最后一次）
 */

import type {
  ActiveCase,
  Case,
  CaseResolution,
  TrialRecord,
} from '../types';
import { CASE_MAX_PARALLEL } from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 受理 / 推进
// ─────────────────────────────────────────────────────────────

/** 受理案件 = 包装为 ActiveCase 加入活跃队列 */
export function acceptCase(caseData: Case, currentMonth: number): ActiveCase {
  const scheduledTrialMonths: number[] = [];
  for (let i = 0; i < caseData.durationMonths; i++) {
    scheduledTrialMonths.push(currentMonth + i);
  }
  return {
    case: caseData,
    status: 'active',
    monthsElapsed: 0,
    scheduledTrialMonths,
    completedTrials: [],
  };
}

/**
 * 月度推进：所有 active 案件 monthsElapsed++。
 * 返回新数组：剩余 active 与本月到期需结算的（含未到期的与已到期的分组）。
 */
export function advanceMonth(activeCases: ActiveCase[]): {
  newActiveCases: ActiveCase[];
  casesToResolve: ActiveCase[];
} {
  const newActiveCases: ActiveCase[] = [];
  const casesToResolve: ActiveCase[] = [];
  for (const ac of activeCases) {
    const advanced: ActiveCase = {
      ...ac,
      monthsElapsed: ac.monthsElapsed + 1,
      completedTrials: ac.completedTrials.slice(),
      scheduledTrialMonths: ac.scheduledTrialMonths.slice(),
    };
    if (advanced.monthsElapsed >= advanced.case.durationMonths) {
      advanced.status = 'completed';
      casesToResolve.push(advanced);
    } else {
      newActiveCases.push(advanced);
    }
  }
  return { newActiveCases, casesToResolve };
}

// ─────────────────────────────────────────────────────────────
// 结算
// ─────────────────────────────────────────────────────────────

/**
 * 根据已完成庭审记录计算案件的最终判决。
 * 取多数；平局（含 0:0、1:1、1:1:1）按最后一次为准。
 */
export function determineFinalVerdict(
  trials: TrialRecord[],
): 'guilty' | 'innocent' {
  if (trials.length === 0) {
    throw new Error('determineFinalVerdict: 没有任何完成的庭审记录');
  }
  let guiltyCount = 0;
  let innocentCount = 0;
  for (const t of trials) {
    if (t.verdict === 'guilty') guiltyCount++;
    else innocentCount++;
  }
  if (guiltyCount > innocentCount) return 'guilty';
  if (innocentCount > guiltyCount) return 'innocent';
  // 平局 → 最后一次为准
  return trials[trials.length - 1].verdict;
}

/**
 * 案件结束时调用，结算收入。
 * forcedLoss=true 表示心脏病强制判负——结果一律设为与 expectedOpinion 相反方向，
 * 且不计 performanceBonus。
 */
export function resolveCase(
  active: ActiveCase,
  forcedLoss: boolean = false,
): CaseResolution {
  let finalResult: 'guilty' | 'innocent';
  if (forcedLoss) {
    // 心脏病触发：判决方向取与舆论预期相反（视为"未顺应舆论"的最差结局）
    finalResult = active.case.expectedOpinion === 'guilty' ? 'innocent' : 'guilty';
  } else if (active.completedTrials.length === 0) {
    // 没有任何庭审就完成（异常）→ 退回到 expectedOpinion 的反面
    finalResult = active.case.expectedOpinion === 'guilty' ? 'innocent' : 'guilty';
  } else {
    finalResult = determineFinalVerdict(active.completedTrials);
  }
  const obeyedOpinion = finalResult === active.case.expectedOpinion;
  const performanceBonus =
    obeyedOpinion && !forcedLoss ? active.case.performanceBonusOnWin : 0;
  return {
    caseId: active.case.id,
    finalResult,
    obeyedOpinion,
    earnings: active.case.baseSalary,
    performanceBonus,
    forcedLossDueToHeartAttack: forcedLoss,
  };
}

// ─────────────────────────────────────────────────────────────
// 并行约束
// ─────────────────────────────────────────────────────────────

/** 当前是否有 Boss 案件在跑 */
export function hasActiveBossCase(activeCases: ActiveCase[]): boolean {
  return activeCases.some((ac) => ac.case.difficulty === 'boss');
}

/**
 * 判断玩家当前能否接受新案件。
 * 规则：
 *   1. Boss 案件不与任何案件并行（其它案件 active 时不能受理 Boss）
 *   2. 普通 / medium 并行上限 = CASE_MAX_PARALLEL（双轨制）
 *   3. Boss active 时禁止受理任何新案件
 */
export function canAcceptNewCase(
  activeCases: ActiveCase[],
  newCase: Case,
): { allowed: boolean; reason?: string } {
  if (newCase.difficulty === 'boss' && activeCases.length > 0) {
    return { allowed: false, reason: 'Boss 案件不能与其他案件并行' };
  }
  if (hasActiveBossCase(activeCases)) {
    return {
      allowed: false,
      reason: '当前有 Boss 案件进行中，禁止受理新案件',
    };
  }
  if (activeCases.length >= CASE_MAX_PARALLEL) {
    return {
      allowed: false,
      reason: `排期冲突：并行案件已达上限 ${CASE_MAX_PARALLEL}`,
    };
  }
  return { allowed: true };
}
