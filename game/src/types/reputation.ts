/**
 * 舆论权威 - 类型定义
 *
 * 三层资源：舆论（按案件维度独立累积）/ 支持率（法官个人形象）/ 权威值（法院机构）
 * 庭审结果与 player 主动操作（权威抹除、一票否决、赎买）驱动三层变更。
 */

// ─────────────────────────────────────────────────────────────
// 舆论维度
// ─────────────────────────────────────────────────────────────

export type OpinionDimension = '暴力' | '财产' | '政治' | '道德';

export type OpinionMatrix = Record<OpinionDimension, number>;

// ─────────────────────────────────────────────────────────────
// 三层资源状态
// ─────────────────────────────────────────────────────────────

export interface ReputationState {
  /** 舆论：按案件维度独立累积，整数 -100 ~ +100 */
  publicOpinion: OpinionMatrix;

  /** 支持率：法官个人形象，整数 0-100 */
  personalSupport: number;

  /** 权威值：法院机构，整数 0-100 */
  authorityValue: number;
}

// ─────────────────────────────────────────────────────────────
// 权威消耗操作
// ─────────────────────────────────────────────────────────────

export type AuthorityConsumption =
  | { kind: 'veto' }          // 一票否决（极大量，整局 2-3 次）
  | { kind: 'ransom_penalty' }; // 赎买惩罚（中等，被动）

/** 每种权威消耗所需的点数 */
export interface AuthorityCostMap {
  veto: number;
  ransom_penalty: number;
}

// ─────────────────────────────────────────────────────────────
// 变更量
// ─────────────────────────────────────────────────────────────

/** 三层资源在一次事件后的变更 */
export interface ReputationDelta {
  opinionDelta?: Partial<OpinionMatrix>;
  supportDelta?: number;
  authorityDelta?: number;
}

/** 传给 calculateReputationDelta 的庭审触发输入 */
export interface OpinionTrigger {
  caseId: number;
  result: 'guilty' | 'innocent';
  expectedOpinion: 'guilty' | 'innocent';
  /** 案件对应哪个舆论维度（从 Case 映射） */
  dimension: OpinionDimension;
}
