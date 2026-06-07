/**
 * 黑市贪腐与安全 - 类型定义（08）
 *
 * 暴露值按组织独立累计；罪证为隐性全局值；
 * 刺杀/贿赂/赎买/调查事件四大行动。
 */

// ─────────────────────────────────────────────────────────────
// 组织
// ─────────────────────────────────────────────────────────────

export type ExposureOrg = 'human_rights' | 'anticorruption' | 'media';

export const EXPOSURE_ORG_LABELS: Record<ExposureOrg, string> = {
  human_rights: '人权组织',
  anticorruption: '反腐部门',
  media: '调查媒体',
};

// ─────────────────────────────────────────────────────────────
// 暴露状态
// ─────────────────────────────────────────────────────────────

export interface ExposureState {
  /** 按组织独立的暴露值（0-100） */
  orgs: Record<ExposureOrg, number>;
  /** 全局罪证（隐性，玩家不可直接查看数值；UI 只通过剧情事件暗示阶段） */
  crimeEvidence: number;
  /** 当前是否有调查员调查中（每个组织一个 flag） */
  activeInvestigations: Partial<Record<ExposureOrg, boolean>>;
  /** 某个组织最近一次被刺杀/贿赂的月份（防止同月刷） */
  lastClearedMonth: Partial<Record<ExposureOrg, number>>;
  /** [刺杀法官] 法官私人安保等级 0-3（民愤制下：提高刺杀触发阈值 / 挡刀；宅邸升级，M4） */
  securityLevel: number;
  /** [刺杀法官] 民愤值 0-100：开盘案件逆民意判决累加、顺民意判决降；满 100 → 遭刺杀 */
  grudge: number;
}

// ─────────────────────────────────────────────────────────────
// 灰色操作种类
// ─────────────────────────────────────────────────────────────

export type GreyOpKind =
  | 'jury_kill'     // 杀死陪审员
  | 'jury_fire'     // 解雇（正常操作，不算灰色）
  | 'assassinate'   // 刺杀调查员（清空组织暴露值）
  | 'bribe'         // 贿赂（降低暴露值）
  | 'ransom_accept' // 接受赎买
  | 'opinion_manipulate' // 引导舆论（灰色）
  | 'covenant_fulfill' // [task36] 完成庭前密约（暗中操纵判决）
  | 'bet'; // [08 step3] 黑市下注（不明金钱 → 反腐暴露）

// ─────────────────────────────────────────────────────────────
// 刺杀 / 贿赂 / 赎买 的输入输出
// ─────────────────────────────────────────────────────────────

export interface AssassinateResult {
  success: boolean;
  /** 成功时上涨的罪证值 */
  crimeEvidenceAdded: number;
  /** 清空的组织 */
  org: ExposureOrg;
}

export interface BribeResult {
  /** 贿赂后该组织的暴露值下降量 */
  reduction: number;
  /** 新暴露值 */
  newExposure: number;
  org: ExposureOrg;
}

export interface RansomOffer {
  /** 赎买相关派系 */
  faction: string;
  /** 赎买金额 */
  amount: number;
  /** 赎买所扣权威 */
  authorityCost: number;
  /** 对下案舆论卡牌的效果倍率惩罚 */
  opinionMultiplier: number;
}

// ─────────────────────────────────────────────────────────────
// 调查事件
// ─────────────────────────────────────────────────────────────

export interface InvestigationEvent {
  org: ExposureOrg;
  /** 调查带来的压力增量 */
  stressDelta: number;
  /** 调查结果：什么都没发现 / 警告 / 正式调查 */
  severity: 'warning' | 'formal';
  /** 剧情文案 */
  narrative: string;
}

// ─────────────────────────────────────────────────────────────
// 罪证阶段（UI 暗示用，玩家看到的事件文案）
// ─────────────────────────────────────────────────────────────

export type CrimeEvidenceTier = 'clean' | 'suspicious' | 'watched' | 'hunted' | 'doomed';

export function getCrimeEvidenceTier(evidence: number, max: number): CrimeEvidenceTier {
  const pct = evidence / max;
  if (pct < 0.15) return 'clean';
  if (pct < 0.35) return 'suspicious';
  if (pct < 0.60) return 'watched';
  if (pct < 0.85) return 'hunted';
  return 'doomed';
}
