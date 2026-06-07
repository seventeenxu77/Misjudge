/**
 * 暴露值 / 罪证 / 灰色操作 - 纯逻辑层（08）
 *
 * 所有函数纯函数——入 ExposureState，出新的 ExposureState + 副作用描述。
 * 跨 store 调度（orchestrator 接调查/刺杀）见 stores/exposureStore.ts。
 */

import type {
  AssassinateResult,
  BribeResult,
  CrimeEvidenceTier,
  ExposureOrg,
  ExposureState,
  GreyOpKind,
  InvestigationEvent,
} from '../types';
import { getCrimeEvidenceTier } from '../types';
import {
  ASSASSINATE_COST,
  ASSASSINATE_CRIME_EVIDENCE_ADD,
  BRIBE_COST_BASE,
  BRIBE_EXPOSURE_REDUCTION,
  EXPOSURE_INVESTIGATION_THRESHOLD,
  EXPOSURE_PER_BET,
  EXPOSURE_PER_COVENANT,
  EXPOSURE_PER_JURY_KILL,
  EXPOSURE_PER_OPINION_MANIPULATE,
  EXPOSURE_RANDOM_SPREAD,
  GRUDGE_DECAY_PER_OBEY,
  GRUDGE_GAIN_BASE,
  GRUDGE_MAX,
  GRUDGE_PUNTER_SCALE,
  GRUDGE_TIER_THRESHOLDS,
  MAX_CRIME_EVIDENCE,
  MAX_EXPOSURE,
  SECURITY_MAX_LEVEL,
  SECURITY_TIER_KILL_BONUS,
  STRESS_PER_INVESTIGATION,
} from '../data/balance';

const ALL_ORGS: ExposureOrg[] = ['human_rights', 'anticorruption', 'media'];

// ─────────────────────────────────────────────────────────────
// Factory
// ─────────────────────────────────────────────────────────────

export function createInitialExposure(): ExposureState {
  return {
    orgs: { human_rights: 0, anticorruption: 0, media: 0 },
    crimeEvidence: 0,
    activeInvestigations: {},
    lastClearedMonth: {},
    securityLevel: 0,
    grudge: 0,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

// ─────────────────────────────────────────────────────────────
// [刺杀法官] 民愤累积（纯函数；累加 + clamp + 满档刺杀判定在 orchestrator）
// ─────────────────────────────────────────────────────────────

export type GrudgeTier = 'calm' | 'undercurrent' | 'outrage' | 'bloodlust';

/** 民愤值 → 社会气氛档位 */
export function getGrudgeTier(grudge: number): GrudgeTier {
  if (grudge >= GRUDGE_TIER_THRESHOLDS[2]) return 'bloodlust';
  if (grudge >= GRUDGE_TIER_THRESHOLDS[1]) return 'outrage';
  if (grudge >= GRUDGE_TIER_THRESHOLDS[0]) return 'undercurrent';
  return 'calm';
}

/** 社会气氛文案 */
export function grudgeTierLabel(tier: GrudgeTier): string {
  switch (tier) {
    case 'calm':
      return '风平浪静';
    case 'undercurrent':
      return '暗流涌动';
    case 'outrage':
      return '群情激愤';
    case 'bloodlust':
      return '杀机四伏';
  }
}

/**
 * [刺杀法官 M4'] 当前私人安保等级下的刺杀致死线 = 基础阈值 GRUDGE_MAX + 安保 bonus。
 * 民愤 ≥ 此值 → 遭刺杀。安保越高，能扛的民愤越多。
 */
export function securityKillThreshold(securityLevel: number): number {
  const lv = Math.max(0, Math.min(SECURITY_MAX_LEVEL, securityLevel));
  return GRUDGE_MAX + SECURITY_TIER_KILL_BONUS[lv];
}

/**
 * 一场庭审对民愤的影响（delta）：
 *   开盘案件 + 逆多数舆论判决 → 民愤上涨（∝ 舆论偏离 × 盘口规模）；
 *   开盘案件 + 顺民意判决 → 民愤下降（安抚民众）；
 *   未开盘 / 平局舆论 → 0。
 * 累加 / clamp / 满档刺杀判定在 orchestrator。
 */
export function calcGrudgeDelta(params: {
  opinionStrength: number;
  verdict: 'guilty' | 'innocent';
  punters: number; // 盘口参与人数（betting.estimateBetBuzz）
  isOpened: boolean; // 案件是否已开盘（未开盘不累民愤）
}): number {
  const { opinionStrength, verdict, punters, isOpened } = params;
  if (!isOpened) return 0;
  const majority =
    opinionStrength > 50 ? 'guilty' : opinionStrength < 50 ? 'innocent' : null;
  if (majority == null) return 0;
  if (verdict === majority) return -GRUDGE_DECAY_PER_OBEY; // 顺民意 → 降
  const extremity = Math.abs(opinionStrength - 50) / 50;
  const scale = clamp(punters / GRUDGE_PUNTER_SCALE, 0, 1);
  return Math.round(GRUDGE_GAIN_BASE * extremity * scale); // 逆民意 → 涨
}

// ─────────────────────────────────────────────────────────────
// 暴露值增加
// ─────────────────────────────────────────────────────────────

/**
 * 执行一个灰色操作后，各组织暴露值上涨。
 * 主目标涨一个固定值，另外随机一个组织涨较小的随机值（分散效应）。
 */
export function addExposure(
  state: ExposureState,
  op: GreyOpKind,
  primaryOrg?: ExposureOrg,
): ExposureState {
  const next = cloneState(state);
  const delta =
    op === 'jury_kill'
      ? EXPOSURE_PER_JURY_KILL
      : op === 'covenant_fulfill'
        ? EXPOSURE_PER_COVENANT
        : op === 'bet'
          ? EXPOSURE_PER_BET
          : EXPOSURE_PER_OPINION_MANIPULATE;

  if (primaryOrg) {
    next.orgs[primaryOrg] = clamp(next.orgs[primaryOrg] + delta, 0, MAX_EXPOSURE);
  }
  // 随机分散到另一个组织
  const others = ALL_ORGS.filter((o) => o !== primaryOrg);
  const victim = others[Math.floor(Math.random() * others.length)];
  next.orgs[victim] = clamp(
    next.orgs[victim] + Math.floor(Math.random() * EXPOSURE_RANDOM_SPREAD),
    0,
    MAX_EXPOSURE,
  );

  return next;
}

// ─────────────────────────────────────────────────────────────
// 调查检测
// ─────────────────────────────────────────────────────────────

/** 检查是否有组织需要触发调查（暴露值 >= 阈值） */
export function checkInvestigations(
  state: ExposureState,
): InvestigationEvent[] {
  const events: InvestigationEvent[] = [];
  for (const org of ALL_ORGS) {
    if (state.orgs[org] >= EXPOSURE_INVESTIGATION_THRESHOLD && !state.activeInvestigations[org]) {
      events.push({
        org,
        stressDelta: STRESS_PER_INVESTIGATION,
        severity: state.orgs[org] >= 85 ? 'formal' : 'warning',
        narrative:
          state.orgs[org] >= 85
            ? `${org === 'human_rights' ? '人权组织' : org === 'anticorruption' ? '反腐部门' : '调查媒体'}已对你展开正式调查。你的灰色操作记录正在被翻查。`
            : `一名调查记者在法院走廊徘徊，似乎在打听你的私事。`,
      });
    }
  }
  return events;
}

/** 标记调查已触发并重置该组织的暴露值（调查后暴露值下降） */
export function resolveInvestigation(
  state: ExposureState,
  org: ExposureOrg,
  _month: number,
): ExposureState {
  const next = cloneState(state);
  next.activeInvestigations[org] = true;
  next.orgs[org] = clamp(next.orgs[org] - 20, 0, MAX_EXPOSURE);
  return next;
}

// ─────────────────────────────────────────────────────────────
// 贿赂
// ─────────────────────────────────────────────────────────────

export function canBribe(balance: number): boolean {
  return balance >= BRIBE_COST_BASE;
}

export function applyBribe(
  state: ExposureState,
  org: ExposureOrg,
): BribeResult {
  const reduction = BRIBE_EXPOSURE_REDUCTION;
  return {
    reduction,
    newExposure: clamp(state.orgs[org] - reduction, 0, MAX_EXPOSURE),
    org,
  };
}

// ─────────────────────────────────────────────────────────────
// 刺杀
// ─────────────────────────────────────────────────────────────

export function canAssassinate(balance: number): boolean {
  return balance >= ASSASSINATE_COST;
}

/**
 * 刺杀：清空目标组织的暴露值，但罪证上涨（隐性，玩家不可见精确值）。
 * 成功率 85%（有风险），失败时不加罪证但也不清暴露 → 暴露反而 +10。
 */
export function attemptAssassinate(
  state: ExposureState,
  org: ExposureOrg,
): AssassinateResult & { state: ExposureState } {
  const success = Math.random() < 0.85;
  const next = cloneState(state);

  if (success) {
    next.orgs[org] = 0;
    next.crimeEvidence = clamp(
      next.crimeEvidence + ASSASSINATE_CRIME_EVIDENCE_ADD,
      0,
      MAX_CRIME_EVIDENCE,
    );
    next.lastClearedMonth = { ...next.lastClearedMonth, [org]: Date.now() }; // placeholder—real month by caller
    return {
      success: true,
      crimeEvidenceAdded: ASSASSINATE_CRIME_EVIDENCE_ADD,
      org,
      state: next,
    };
  } else {
    // 失败：暴露不降反升
    next.orgs[org] = clamp(next.orgs[org] + 10, 0, MAX_EXPOSURE);
    return {
      success: false,
      crimeEvidenceAdded: 0,
      org,
      state: next,
    };
  }
}

// ─────────────────────────────────────────────────────────────
// 罪证（隐性，终局清算量）
// ─────────────────────────────────────────────────────────────

/** [12 事件] 增减罪证（clamp 0..MAX）。隐性，玩家不可见精确值，UI 只按 tier 暗示。 */
export function addCrimeEvidence(state: ExposureState, delta: number): ExposureState {
  const next = cloneState(state);
  next.crimeEvidence = clamp(next.crimeEvidence + delta, 0, MAX_CRIME_EVIDENCE);
  return next;
}

// ─────────────────────────────────────────────────────────────
// 罪证阶段暗示
// ─────────────────────────────────────────────────────────────

export function getEvidenceTier(state: ExposureState): CrimeEvidenceTier {
  return getCrimeEvidenceTier(state.crimeEvidence, MAX_CRIME_EVIDENCE);
}

/** 罪证阶段的剧情预警文案 */
export function evidenceWarningText(tier: CrimeEvidenceTier): string {
  switch (tier) {
    case 'clean':
      return '目前一切安全。';
    case 'suspicious':
      return '有匿名恐吓信寄到了你的住所。';
    case 'watched':
      return '一名调查记者在你家门口蹲点，深夜无声电话频发。';
    case 'hunted':
      return '最高法院已立案审理——你的罪证正在逐条公开。';
    case 'doomed':
      return '所有罪证已经整合，最终审判在即——你将被送上被告席。';
  }
}

// ─────────────────────────────────────────────────────────────

function cloneState(state: ExposureState): ExposureState {
  return JSON.parse(JSON.stringify(state)) as ExposureState;
}
