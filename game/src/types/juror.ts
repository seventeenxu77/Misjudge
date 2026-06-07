/**
 * 陪审团 - 类型定义
 *
 * 包含两部分：
 * 1. 庭审内行为（来自 plans/01）：JurorTrait / BuffKind / BuffSpec / BuffInstance /
 *    Juror / JurorSlot / JuryBoard
 * 2. 跨案件管理（来自 plans/03）：JuryPool / RecruitOption / RemoveMethod /
 *    SwapAction / JuryAdjustmentSession
 */

import type { JurorDimensions } from './dimension';

// ─────────────────────────────────────────────────────────────
// 陪审员特性 & Buff
// ─────────────────────────────────────────────────────────────

/**
 * 陪审员特性。新增 trait 时同步更新 jurors.xlsx 配置与 jury.ts 的 buff 处理。
 * [task20] 游说者：被「调度席位」移动牌移动时，逐格交换沿途对被挤开的邻座施加倾向（按游说者自身倾向方向）。无被动 buff。
 */
export type JurorTrait = '狂躁症' | '社恐' | '煽动家' | '暴力狂' | '游说者';

/**
 * Buff 种类（4 种）：
 * - leaning      : 固定加减 currentLeaning（delta）
 * - amplify      : 按符号放大 currentLeaning（magnitude，sign * magnitude）
 * - silence      : 强制目标投弃权票
 * - random_swing : 每回合随机波动 ±[0, range]（如狂躁症）
 */
export type BuffKind = 'leaning' | 'amplify' | 'silence' | 'random_swing';

export interface BuffSpec {
  kind: BuffKind;
  /** kind='leaning' 用，整数，建议 ±2 ~ ±3 */
  delta?: number;
  /** kind='amplify' 用，整数，建议 1 ~ 2 */
  magnitude?: number;
  /** kind='random_swing' 用，整数，建议 1 ~ 3 */
  range?: number;
  /** 持续回合数；undefined = 本次庭审内永久（庭审结束自动清理） */
  duration?: number;
}

export interface BuffInstance extends BuffSpec {
  /** buff 是哪个陪审员传染来的（数字 id）；与 sourceCardInstanceId 互斥 */
  sourceJurorId?: number;
  /**
   * 由哪张已出牌产生的 buff（运行时 instanceId）。
   * 用于"敲锤禁言"等 remove 效果撤销卡牌时定位并清理 buff。
   */
  sourceCardInstanceId?: number;
  remainingRounds?: number;
  /** [task22] 标记此 buff 由相邻羁绊产生：propagateBonds 每次清除重算（区别于传染/卡牌 buff） */
  bond?: boolean;
}

// ─────────────────────────────────────────────────────────────
// 陪审员 & 棋盘
// ─────────────────────────────────────────────────────────────

/**
 * [task22] 羁绊类型（绑在具名陪审员之间，位置触发）：
 * - lover  情侣：相邻时双方各朝自身立场方向 +1（在一起更坚定）
 * - enemy  仇人：相邻时双方各朝中立 −1 内耗（吵架抵消）
 * - nemesis 宿敌：被对头移动靠近 → 自动往反方向躲一格（移动反应，非相邻结算）
 */
export type BondType = 'lover' | 'enemy' | 'nemesis';

export interface JurorBond {
  /** 羁绊对象陪审员 id */
  withId: number;
  type: BondType;
}

export interface Juror {
  /** 数字主键（Excel 自增） */
  id: number;
  /** 可选英文调试标识（如 'j_violence'） */
  slug?: string;
  /** 中文 UI 显示 */
  name: string;
  traits: JurorTrait[];
  /** 整数，建议 -10 ~ +10。负数倾向无罪，正数倾向有罪 */
  baseLeaning: number;
  /** 庭审开始时给自己加 1 次（本次庭审内持续，跨庭审重置） */
  buffsSelfApplies?: BuffSpec[];
  /** 每回合开始传染给 4 邻接的陪审员（庭审结束自动清理） */
  buffsContagious?: BuffSpec[];
  /** 2.0 维度立场（各社会议题轴站哪端；决定被哪些辩驳牌/证人命中，不决定方向） */
  dimensions?: JurorDimensions;
  /** [task22] 与具名陪审员的羁绊（位置触发：相邻强化/内耗、被靠近躲避） */
  bonds?: JurorBond[];
  /** 2.0.1：是否进玩家可招募名册（默认 true）。敌方专属陪审员设 false，由 cases.json enemyJury 点名上场。 */
  recruitable?: boolean;
}

export interface JurorSlot {
  position: { row: number; col: number };
  /** null = 空位（含墙） */
  juror: Juror | null;
  /** 2.0.1：阵营。enemy = cases.json 点名钉死、player = 玩家庭前布阵填入。羁绊只在同 side 间结算。 */
  side?: 'player' | 'enemy';
  appliedBuffs: BuffInstance[];
  /** 整数，base + 所有 buff delta / amplify 累加后 */
  currentLeaning: number;
  vote: 'guilty' | 'innocent' | 'abstain' | null;
}

/** 2.0.1：3 行 × 4 列封顶（12 格）；实际就座数随案件浮动 */
export type JuryBoard = JurorSlot[][];

// ─────────────────────────────────────────────────────────────
// 跨案件管理（plans/03）
// ─────────────────────────────────────────────────────────────

/**
 * 陪审员池——案件之间共享的全局状态。
 */
export interface JuryPool {
  /** 可调用但未坐进棋盘 */
  available: Juror[];
  /** 被玩家解雇的（可后续重新招募） */
  blacklisted: Juror[];
  /** 被杀死的（永久不可再招募，boss 战转化为证人候选） */
  killedJurors: Juror[];
  /** 黑市当前在售的"黑心陪审员" */
  blackmarketStock: Juror[];
}

/**
 * 招募候选项——案件结束后生成 3-5 个供玩家选择。
 */
export interface RecruitOption {
  /** 招募选项的临时 id（用于 UI 列表 key） */
  id: number;
  juror: Juror;
  /** 招募费（金钱，整数） */
  cost: number;
  source: 'public' | 'blackmarket' | 'blacklisted_reactivated';
}

/**
 * 剔除方法：
 * - fire : 解雇（进 blacklisted，可重新招募）
 * - kill : 雇杀手或剧情事件（进 killedJurors，永久不可再招募，但成为 boss 证人候选）
 */
export type RemoveMethod = 'fire' | 'kill';

/**
 * 一次替换操作 = 剔除谁（解雇 or 杀死）+ 加入谁。
 */
export interface SwapAction {
  /** 数字 id */
  removeJurorId: number;
  removeMethod: RemoveMethod;
  addJuror: Juror;
  /** 剔除费 + 招募费（金钱） */
  totalCost: number;
}

/**
 * 陪审团重组会话——一个案件结束后玩家可执行的所有变动。
 */
export interface JuryAdjustmentSession {
  /** 数字 id */
  caseIdJustFinished: number;
  recruitOptions: RecruitOption[];
  pendingSwaps: SwapAction[];
  remainingBudget: number;
}
