/**
 * 舆论权威 - 纯逻辑层
 *
 * 三层资源计算 + 应用 + 权威消耗 check。
 * 所有函数纯函数——入 ReputationState，出新的 ReputationState（或 delta）。
 */

import type {
  AuthorityConsumption,
  OpinionDimension,
  OpinionMatrix,
  OpinionTrigger,
  ReputationDelta,
  ReputationState,
} from '../types';
import {
  AUTHORITY_COSTS,
  DISOBEY_AUTHORITY_LOSS,
  DISOBEY_OPINION_DELTA,
  DISOBEY_SUPPORT_LOSS,
  INITIAL_AUTHORITY,
  INITIAL_SUPPORT,
  MAX_AUTHORITY,
  MAX_SUPPORT,
  OBEY_AUTHORITY_GAIN,
  OBEY_OPINION_DELTA,
  OBEY_SUPPORT_GAIN,
  OPINION_MAX,
  OPINION_MIN,
} from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 工厂
// ─────────────────────────────────────────────────────────────

const ALL_DIMENSIONS: OpinionDimension[] = ['暴力', '财产', '政治', '道德'];

export function createInitialReputation(): ReputationState {
  const publicOpinion: OpinionMatrix = {} as OpinionMatrix;
  for (const d of ALL_DIMENSIONS) {
    // 初始全部中性 0
    (publicOpinion as Record<string, number>)[d] = 0;
  }
  return {
    publicOpinion,
    personalSupport: INITIAL_SUPPORT,
    authorityValue: INITIAL_AUTHORITY,
  };
}

// ─────────────────────────────────────────────────────────────
// 庭审结果 → delta
// ─────────────────────────────────────────────────────────────

/**
 * 根据庭审结果计算三层资源变更。
 * 顺民意 = 舆论 + 权威 + 支持全涨；逆民意 = 全跌。
 */
export function calculateReputationDelta(
  trigger: OpinionTrigger,
): ReputationDelta {
  const obeyed = trigger.result === trigger.expectedOpinion;
  const opinionDelta: Partial<OpinionMatrix> = {};
  (opinionDelta as Record<string, number>)[trigger.dimension] =
    obeyed ? OBEY_OPINION_DELTA : DISOBEY_OPINION_DELTA;

  return {
    opinionDelta,
    supportDelta: obeyed ? OBEY_SUPPORT_GAIN : -DISOBEY_SUPPORT_LOSS,
    authorityDelta: obeyed ? OBEY_AUTHORITY_GAIN : -DISOBEY_AUTHORITY_LOSS,
  };
}

// ─────────────────────────────────────────────────────────────
// 应用 delta
// ─────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function applyReputationDelta(
  state: ReputationState,
  delta: ReputationDelta,
): ReputationState {
  const publicOpinion: OpinionMatrix = { ...state.publicOpinion };
  if (delta.opinionDelta) {
    for (const [dim, val] of Object.entries(delta.opinionDelta)) {
      const k = dim as OpinionDimension;
      if (publicOpinion[k] !== undefined) {
        publicOpinion[k] = clamp(
          (publicOpinion[k] ?? 0) + (val ?? 0),
          OPINION_MIN,
          OPINION_MAX,
        );
      }
    }
  }
  return {
    publicOpinion,
    personalSupport: clamp(
      0,
      MAX_SUPPORT,
      state.personalSupport + (delta.supportDelta ?? 0),
    ),
    authorityValue: clamp(
      0,
      MAX_AUTHORITY,
      state.authorityValue + (delta.authorityDelta ?? 0),
    ),
  };
}

// ─────────────────────────────────────────────────────────────
// 权威消耗
// ─────────────────────────────────────────────────────────────

/** 某消耗操作是否有足够权威 */
export function canConsumeAuthority(
  state: ReputationState,
  consumption: AuthorityConsumption,
): boolean {
  const cost = AUTHORITY_COSTS[consumption.kind];
  return state.authorityValue >= cost;
}

/**
 * 消耗权威执行某操作。success=false 时返回原 state（不做任何变更）。
 */
export function consumeAuthority(
  state: ReputationState,
  consumption: AuthorityConsumption,
): { newState: ReputationState; success: boolean } {
  const cost = AUTHORITY_COSTS[consumption.kind];
  if (state.authorityValue < cost) {
    return { newState: state, success: false };
  }
  return {
    newState: {
      ...state,
      authorityValue: clamp(0, MAX_AUTHORITY, state.authorityValue - cost),
      publicOpinion: { ...state.publicOpinion },
    },
    success: true,
  };
}

// ─────────────────────────────────────────────────────────────
// 主动舆论操作（post-MVP 后半；先 stub）
// ─────────────────────────────────────────────────────────────

/**
 * 法官主动花钱引导舆论。
 * 本轮（C 段）暂未接入 UI——函数留作后续加。
 */
export function manipulateOpinion(
  state: ReputationState,
  dimension: OpinionDimension,
  delta: number,
): ReputationState {
  const prev = state.publicOpinion[dimension] ?? 0;
  return {
    ...state,
    publicOpinion: {
      ...state.publicOpinion,
      [dimension]: clamp(prev + delta, OPINION_MIN, OPINION_MAX),
    },
    personalSupport: state.personalSupport,
    authorityValue: state.authorityValue,
  };
}

/** 把案件的 expectedOpinion + charges 映射到 OpinionDimension */
export function mapCaseToDimension(
  _caseId: number,
  charges: string[],
  _expectedOpinion: 'guilty' | 'innocent',
): OpinionDimension {
  // 简单启发式：挑 charges 中的关键词
  const raw = charges.join('');
  if (raw.includes('暴力') || raw.includes('伤害') || raw.includes('斗殴'))
    return '暴力';
  if (raw.includes('合同') || raw.includes('挪用') || raw.includes('诈骗') || raw.includes('受贿') || raw.includes('盗窃'))
    return '财产';
  if (raw.includes('渎职') || raw.includes('政治'))
    return '政治';
  // default = 道德
  return '道德';
}
