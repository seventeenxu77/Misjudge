/**
 * 监狱与犯人 - 类型定义（05）
 */

// ─────────────────────────────────────────────────────────────
// 犯人
// ─────────────────────────────────────────────────────────────

export interface Prisoner {
  /** 数字自增 id（犯人编号） */
  id: number;
  /** 来源案件 id */
  sourceCaseId: number;
  /** 来源案件标题 */
  caseTitle: string;
  /** 每月劳动产出（¥） */
  laborValue: number;
  /** 基础暴动贡献值（0-10，越高越危险） */
  dangerLevel: number;
  /** 派系（暴乱狂热判定用） */
  faction?: string;
  /** 入狱月份 */
  imprisonedMonth: number;
}

// ─────────────────────────────────────────────────────────────
// 监狱状态
// ─────────────────────────────────────────────────────────────

export interface PrisonState {
  prisoners: Prisoner[];
  /** 玩家投资的防暴等级（0-15） */
  antiRiotLevel: number;
  /** 当前暴动系数 = sum(prisoner.dangerLevel) + zealotryDelta */
  riotCoefficient: number;
  /** 本月是否触发了暴动 */
  riotThisMonth: boolean;
  /** 献祭进度条（累积给医院，0-100%） */
  sacrificeProgress: number;
  /** 劳力流水线开关：true = 月末收取劳力收入；false = 暂停（避调查，无收入） */
  laborLineActive: boolean;
  /** 自增 id 计数器 */
  nextPrisonerId: number;
}

// ─────────────────────────────────────────────────────────────
// 劳动与献祭的结果输出
// ─────────────────────────────────────────────────────────────

export interface LaborResult {
  totalIncome: number;
  prisonerCount: number;
}

export interface SacrificeResult {
  prisoner: Prisoner;
  /** 献祭产出的医院进度增量 */
  medicalProgress: number;
  /** 是否产出了高阶药物（概率） */
  rarePillDropped: boolean;
}

export interface RiotResult {
  occurred: boolean;
  /** 暴动导致的金钱损失 */
  goldLost: number;
  /** 暴动导致的额外压力 */
  stressDelta: number;
}
