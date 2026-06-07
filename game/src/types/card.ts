/**
 * 卡牌 - 类型定义
 *
 * 包含两部分：
 * 1. 卡牌模板（来自 plans/01）：CardSide / CardType / CardCost / CardTarget /
 *    CardEffect / Card
 * 2. 运行时管理（来自 plans/04）：CardSourceKind / CardInstance / DeckState /
 *    CardModifier / CardLibrary
 */

import type { JurorTrait, BuffSpec } from './juror';
import type { DimensionAxis, DimensionStance } from './dimension';

// ─────────────────────────────────────────────────────────────
// 卡牌模板（plans/01）
// ─────────────────────────────────────────────────────────────

export type CardSide = '原告' | '被告' | '法官';

/**
 * CardType 共 6 种：
 * - 指认型 : 加减陪审员对某属性的权重
 * - 效果型 : 合并：原效果 + 修饰下一张牌（精神亢奋）+ 诡辩 + 歪曲
 * - 功能牌 : 敲锤禁言（消耗手牌）
 * - 特权   : 权威抹除（消耗权威）
 * - 证人牌 : 引用 Witness 实体的证词牌，不限 boss 战
 * - 剧情牌 : 事件触发解锁的独立牌种
 *
 * 字段主要用于 UI 分类 / 卡牌图鉴 tab 分组；运行时逻辑只看 effect.kind。
 */
export type CardType =
  | '指认型'
  | '效果型'
  | '功能牌'
  | '特权'
  | '证人牌'
  | '剧情牌';

export interface CardCost {
  type: '药片' | '权威' | '手牌' | '免费';
  amount: number;
}

/**
 * 卡牌目标的统一表示（discriminated union）。
 * 卡牌静态数据只声明 effect 中的 targetKind；实际 target 在打出时由
 * UI（玩家选）或剧本 AI（预定义）填入。
 */
export type CardTarget =
  /** 单个陪审员 */
  | { kind: 'juror'; jurorId: number }
  /** 对方某张已出的牌（敲锤 / 抹除用） */
  | { kind: 'card'; cardInstanceId: number }
  /** 所有具有该特性的陪审员（群体技） */
  | { kind: 'trait'; trait: JurorTrait }
  /** 对方阵营整体 */
  | { kind: 'side'; side: '原告' | '被告' };

/**
 * 卡牌效果（discriminated union by kind）。
 * - leaning        : 影响目标倾向（delta 必须整数，建议 ±2 ~ ±3）
 * - remove         : 敲锤 / 抹除（运行时由玩家选具体一张对方牌）
 * - buff           : 施加 buff
 * - push_modifier  : 精神亢奋——向 modifier 队列 push 一个 token
 * - witness        : 证人牌——引用 Witness 实体提供证词，加减目标倾向
 * - interrogate    : [2.0] 质询牌——交叉问询阶段打证人 HP（负扣血 / 正回血）
 */
export type CardEffect =
  | {
      kind: 'leaning';
      targetKind: 'juror' | 'trait' | 'side';
      delta: number;
    }
  | {
      kind: 'remove';
      targetKind: 'card';
    }
  | {
      kind: 'buff';
      targetKind: 'juror' | 'trait';
      buff: BuffSpec;
    }
  | {
      kind: 'push_modifier';
      targetKind: 'none';
      multiplierToken: number;
    }
  | {
      kind: 'witness';
      targetKind: 'juror' | 'trait' | 'side';
      witnessId: number;
      delta: number;
    }
  | {
      /** [2.0] 质询牌：交叉问询阶段对证人 HP 操作 */
      kind: 'interrogate';
      targetKind: 'witness';
      /** 证人 HP 变化：负 = 扣血（质询对方证人）/ 正 = 回血（加固己方证人） */
      hpDelta: number;
    }
  | {
      /** [2.0 task20] 移动牌：选一名陪审员逐格上下左右与邻座交换位置；移动者若是【游说者】，沿途被挤开的邻座按其倾向方向受影响 */
      kind: 'move';
      targetKind: 'juror';
      /** 步数上限（最多走几格 = 交换几次） */
      maxSteps: number;
    }
  | {
      /** [2.0 task21] 程序牌：交叉问询阶段法官裁决当前质询（objected 驳回不掉血 / supported 加重翻倍掉血） */
      kind: 'procedure';
      targetKind: 'witness';
      ruling: 'objected' | 'supported';
    }
  | {
      /** [2.0 task29 联动牌·立威] 标记一名陪审员 → 你下一张命中他的法官辩驳/陈词牌对他翻倍 */
      kind: 'mark';
      targetKind: 'juror';
      /** 翻倍系数：下一张命中他的牌对他的 delta ×multiplier（数据在 JSON，可调） */
      multiplier: number;
    }
  | {
      /** [2.0 task29 联动牌·杀鸡儆猴] 选一名陪审员中心施加 centerDelta，其正交相邻邻座各受 neighborDelta（均按有利方向 favorableSign） */
      kind: 'spread';
      targetKind: 'juror';
      centerDelta: number;
      neighborDelta: number;
    };

export interface Card {
  /** 数字主键（Excel 自增） */
  id: number;
  /** 可选英文调试标识（如 'card_gavel_silence'） */
  slug?: string;
  /** 中文 UI 显示名 */
  name: string;
  side: CardSide;
  type: CardType;
  cost: CardCost;
  description: string;
  effect: CardEffect;
  /** 2.0 涉及的维度轴 —— 辩驳/陈词牌按维度命中陪审员群体用 */
  dimensions?: DimensionAxis[];
  /**
   * [2.0] 维度命中目标：命中所有在 `axis` 轴站 `stance` 端的陪审员（leaning 只施加给这些人）。
   * stance 省略 = 该轴上所有有立场者；整个字段省略 = 全体（一刀切牌）。方向写死在 effect.delta（路线乙）。
   */
  dimensionTarget?: { axis: DimensionAxis; stance?: DimensionStance };
  /** [task30] 法官打出此牌时的气泡台词（文本进 JSON；缺省 = 不弹气泡） */
  quip?: string;
  /** [task34] 庭审辩驳·律师庭辩说辞（情绪化 / 煽动化）+ 法官揣测真实意图；辩驳质询卡展示 */
  pleading?: {
    /** 卡面：一句煽动性的庭辩钩子 */
    surface: string;
    /** 点开：律师对陪审团的完整说辞 */
    argument: string;
    /** 点开：法官的思考，揣测律师的真实意图 */
    judgeThought: string;
  };
  /** [多案分离] V2 辩驳/陈词牌专属案件 id（省略 = 通用/案①）；initTrialV2 按案 filter */
  caseId?: number;
}

// ─────────────────────────────────────────────────────────────
// 卡牌运行时管理（plans/04）
// ─────────────────────────────────────────────────────────────

/**
 * 卡牌来源 - 用于追溯每张实例从哪里获得。
 */
export type CardSourceKind =
  | 'base_deck'        // 基础牌库（每局都有）
  | 'pill_injection'   // 高级药片在抽牌时塞进来
  | 'event_unlock'     // 事件触发解锁（剧情牌）
  | 'blackmarket'      // 黑市购入
  | 'witness_pool';    // 证人池（如 boss 战的被杀陪审员转化）

/**
 * 单张牌的运行时实例。
 * Card.id 是模板 id（数字）；CardInstance.instanceId 是运行时唯一 id
 * （全局自增计数器，庭审开始时重置）。
 * 保留此分层是为了日后回放 / 日志系统能追踪具体每张牌的轨迹。
 */
export interface CardInstance {
  instanceId: number;
  card: Card;
  source: CardSourceKind;
  acquiredAtMonth: number;
}

/**
 * 一场庭审内的牌堆状态。
 */
export interface DeckState {
  drawPile: CardInstance[];
  hand: CardInstance[];
  discardPile: CardInstance[];
  /** 放逐（精神亢奋打出后进 exile） */
  exiledPile: CardInstance[];
}

/**
 * 卡牌 modifier 队列——支持精神亢奋等"修饰下一张牌"的 token 叠加。
 * 队列按 FIFO 弹出：先打的精神亢奋先生效。
 * 2 张精神亢奋 = 下面 2 张普通牌各 ×2（不是同一张 ×4）。
 */
export interface CardModifier {
  /** 队列，如 [2, 2, 2] = 3 张精神亢奋待生效 */
  multiplierTokens: number[];
  // 未来可扩展：silenceTokens / extraDrawTokens / ...
}

/**
 * 跨局持久化的卡牌资产——玩家解锁过的所有牌。
 */
export interface CardLibrary {
  /** 数字 id 集合 */
  unlockedCardIds: Set<number>;
  /** 每场庭审默认提供的（数字 id） */
  baseDeckIds: number[];
}
