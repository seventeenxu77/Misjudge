/**
 * 案件 - 类型定义（plans/02 完整版，覆盖 plans/01 的最小子集）
 *
 * 由 data-source/cases.xlsx + data-narrative/<case_id>/*.yaml 合并生成。
 */

import type { CardTarget } from './card';
import type { PillTier } from './health';
import type { NodeId } from './map';

// ─────────────────────────────────────────────────────────────
// 案件基础枚举
// ─────────────────────────────────────────────────────────────

export type CaseStatus = 'pending' | 'active' | 'completed' | 'expired';
export type CaseDifficulty = 'normal' | 'medium' | 'boss';
export type AttentionLevel = 'low' | 'medium' | 'high' | 'critical';

/** 案件当事人（原告 / 被告） */
export interface CaseParty {
  /** 中文展示名（如 "李某 (副局长)"） */
  name: string;
  /** UI 头像 emoji（图片落地前的占位） */
  avatar: string;
  /** 后续图片资源 URL（预留，落地图片时填） */
  avatarImage?: string;
}

// ─────────────────────────────────────────────────────────────
// 剧本式 AI 时序节点
// ─────────────────────────────────────────────────────────────

/**
 * 剧本式 AI 的一个时序节点。
 * round = 0       庭审开始前的旁白 / 系统台词
 * round = 1 ~ 5   对应庭审回合中原告 / 被告出牌
 * round = 6       庭审结束后的旁白
 *
 * dialogueId 是 YAML key（人类可读如 'case_001_intro'），保持 string 类型。
 */
export interface ScriptedTurn {
  round: number;
  actor: '原告' | '被告' | '系统';
  /** 数字 id；actor === '系统' 时为空（仅播对话） */
  cardId?: number;
  /** 由剧本配置好，玩家无法干预 */
  target?: CardTarget;
  /** YAML key（保持 string，是唯一的 string id 例外） */
  dialogueId?: string;
}

// ─────────────────────────────────────────────────────────────
// 庭前探案（证物卡收集）
// ─────────────────────────────────────────────────────────────

/**
 * [庭前探案] 案件的一个探案点：玩家在月度大厅走到 `node` 节点（且本案未探过）
 * → 触发 `eventId` 调查事件（事件选项的 grantCard 给证物卡）。
 * 设计见 systems/庭前探案-设计草案.md。
 */
export interface InvestigationSite {
  /** 在哪个大厅节点触发 */
  node: NodeId;
  /** 走到该节点弹哪个 encounter 事件（事件内选项 effect 含 grantCard） */
  eventId: number;
  /** [可选] 仅本案第 N 次庭审月可探（Boss 案分阶段取证）；省略 = 整个案件期间可探 */
  month?: number;
}

// ─────────────────────────────────────────────────────────────
// 案件主类型
// ─────────────────────────────────────────────────────────────

/**
 * Case 完整定义（覆盖 plans/01 中的最小子集）。
 */
export interface Case {
  // ───── 基础元信息 ─────
  /** 数字主键（Excel 自增） */
  id: number;
  /** 可选英文调试标识 */
  slug?: string;
  /** 中文 UI 显示 */
  title: string;
  /** 案件简介（来自 description.md） */
  description: string;
  difficulty: CaseDifficulty;
  durationMonths: 1 | 3 | 5;
  /** 舆论的预期判决方向 */
  expectedOpinion: 'guilty' | 'innocent';
  /** 日历 UI 上的色块颜色（如 '#ff6b6b'） */
  uiColor?: string;

  // ───── 案情 ─────
  /** 罪名（用于 UI 显示） */
  charges: string[];
  /** 派系（用于赎买判定，post-MVP） */
  defendantFaction?: string;
  /** 标签（如 ['宗教徒', '左派', '富商']） */
  defendantBackground?: string[];
  /**
   * [task32] 审查模式预设矛盾词条对：`[[词条keyA, 词条keyB], ...]`。
   * 玩家在审查模式把两份证词里互斥的词条对质，命中某一对即戳穿该证据。
   * 词条 key 定义在 witnesses.json 各 statement 的 `[显示文字|key]` 标记里。
   */
  contradictions?: [string, string][];
  /** 原告方 */
  plaintiff: CaseParty;
  /** 被告方 */
  defendant: CaseParty;

  // ───── 受理 / 舆论展示 ─────
  /**
   * 受理截止月份（绝对月份）。
   * 软提示：超过此月仍在 pendingCases 时，由 caseStore.advanceToNextMonth
   * 触发一次性"上级批评"压力惩罚，并将该案移出列表（status='expired'）。
   * 不扣权威。
   */
  deadlineMonth: number;
  /** 关注度档位（决定 UI 文字标签：一般 / 较高 / 极高 / 全网直播） */
  attentionLevel: AttentionLevel;
  /** 舆论 guilty 倾向比例 0-100（80 = 80% 认为有罪；UI 进度条直接用此值） */
  opinionStrength: number;

  // ───── 庭审配置 ─────
  /** 默认 1，Boss 案件可配 2-3 */
  prosecutionCardsPerRound?: number;
  /** 默认 1 */
  defenseCardsPerRound?: number;
  /** 剧本式 AI 完整时序 */
  opponentScript: ScriptedTurn[];
  /** 此案件玩家方默认自选陪审员 id 列表（数字）。2.0.1：作为庭前布阵的默认/建议名单，玩家可在庭前改。 */
  juryComposition: number[];
  /**
   * 2.0.1 庭前布阵：敌方陪审员点名 + 钉死座位（3×4 内，row 0-2 / col 0-3，0-based）。
   * 敌方用其自带 baseLeaning（不按密约翻符号）；玩家不可移动，只能往其余空席填自己人。
   */
  enemyJury?: { jurorId: number; row: number; col: number }[];
  /** 2.0.1：本场陪审团总席数（≤12，3×4 封顶；缺省按难度档 小 6 / 中 9 / Boss 12）。M1 暂渲染满 12，强制留后续。 */
  jurySeats?: number;
  /** 法官开局手牌 id 列表（数字） */
  initialHand: number[];
  /** [庭前探案] 本案探案点列表：走到 node 触发 eventId 取证物卡。省略 = 本案无探案。 */
  investigationSites?: InvestigationSite[];
  /** 此案件用什么档位药片 */
  pillTier: PillTier;

  // ───── 经济配置 ─────
  /** 接案件基础工资（整数） */
  baseSalary: number;
  /** 顺应舆论判决的奖金 */
  performanceBonusOnWin: number;

  // ───── 后续阶段补 ─────
  // riotZealotryTrigger?: { faction: string; threshold: number };
  // blackMarketBetActivation?: { minOpinion: number };
  // ransomOption?: { faction: string; amount: number };
}

// ─────────────────────────────────────────────────────────────
// 运行时状态
// ─────────────────────────────────────────────────────────────

/**
 * 玩家当前接手中的案件 = 静态 Case + 运行时状态。
 */
export interface ActiveCase {
  case: Case;
  status: CaseStatus;
  /** 已过去几个月（0 ~ durationMonths） */
  monthsElapsed: number;
  /** 哪几个月开庭（按 durationMonths 派生） */
  scheduledTrialMonths: number[];
  completedTrials: TrialRecord[];
}

export interface TrialRecord {
  trialMonth: number;
  verdict: 'guilty' | 'innocent';
  guiltyVotes: number;
  innocentVotes: number;
}

/**
 * 案件结束时的最终结算——输出给下游系统消费。
 */
export interface CaseResolution {
  /** 数字 id */
  caseId: number;
  finalResult: 'guilty' | 'innocent';
  obeyedOpinion: boolean;
  earnings: number;
  performanceBonus: number;
  /** orchestrator 模式下，心脏病触发的判负 */
  forcedLossDueToHeartAttack: boolean;

  // ───── 副作用记录（供下游系统消费，post-MVP）─────
  // prisonerToAdd?: Prisoner;              → plans/05
  // reputationDelta?: ReputationDelta;     → plans/07
  // exposureDelta?: ExposureDelta;         → plans/08
}
