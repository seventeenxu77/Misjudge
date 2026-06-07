/**
 * [V2-TEMP] 庭审 2.0 四阶段 — 类型（与 1.0 trial.ts 并存）
 *
 * ⚠️ 临时并存层：1.0 回合制（trial.ts / trialStore / CourtPage）保持不动、主循环照常可玩。
 * V2 跑通四阶段后，再迁移 paper-noir 视觉并退役 1.0。
 * 清除指南 + 文件清单见 dev/庭审2.0-V2并存说明.md。
 */

import type { JuryBoard } from './juror';
import type { Card } from './card';
import type { PlayedCard } from './trial';
import type { DimensionAxis } from './dimension';

/** 四阶段 + 结束 */
export type TrialPhaseV2 =
  | '证人引出'
  | '交叉问询'
  | '庭审辩驳'
  | '总结陈词'
  | '庭审结束';

/** [task6/36] 庭前密约立场（去顺应民意，腐败二选一；不接密约用 covenant: null 表示） */
export type CovenantSide = '支持原告' | '支持被告';

/** [task3] 庭审运行时证人状态（双维度之 HP 维度；属性/维度命中留后续 task5） */
export interface WitnessRuntimeV2 {
  witnessId: number;
  name: string;
  side: '原告' | '被告';
  /** 证词方向：+ 推有罪 / - 推无罪（终局固定施加给维度命中群体；原 HP 打折机制已移除） */
  testimonyDelta: number;
  /** [task13] 已激活的维度轴 —— 终局证词命中这些轴上有立场的陪审员群体（空=全体） */
  dimensions?: DimensionAxis[];
  /** [task13] 潜在维度槽 —— 阶段一「引导证人」可指认激活，移入 dimensions */
  latentDimensions?: DimensionAxis[];
  /** [task32] 审查模式被戳穿矛盾后作废：终局证词不再计入（applyWitnessTestimonyV2 跳过） */
  discredited?: boolean;
  /** [task33] 是否已被传唤登场（false/未定义 = 待传唤，不进卷宗袋 / 证人席不显证词） */
  summoned?: boolean;
}

/** [task11] 辩驳/陈词出牌事件：一方律师打出一张牌（辩驳牌推陪审团 / 陈词牌高威力） */
export interface PlayEventV2 {
  id: number;
  /** 出牌的律师方 */
  attacker: '原告' | '被告';
  /** 打出的牌（辩驳牌 / 陈词牌）；呈堂证供 → 落证物桌，对陪审团施加 leaning */
  card: Card;
  resolved: boolean;
}

/** [task8] 交叉问询事件：一方律师**打出一张质询牌**质询对方某证人 */
export interface CrossExamEvent {
  id: number;
  /** 发起质询的律师方 */
  attacker: '原告' | '被告';
  /** [出牌] 该律师打出的质询牌（呈堂证供 → 落证物桌；纯演出展示证人 crossExam 文本，无 HP 后果） */
  card: Card;
  targetWitnessId: number;
  targetWitnessName: string;
  resolved: boolean;
}

export interface TrialStateV2 {
  caseId: number;
  currentPhase: TrialPhaseV2;
  /** 辩驳阶段当前小轮 1..DEBATE_SUB_ROUNDS；非辩驳阶段为 0 */
  debateRound: number;
  jury: JuryBoard;
  judgeHand: Card[];
  /** [V2 抽牌制] 判官抽牌堆：开局 = 洗好的法官牌池（移动+辩驳+联动+证物剧情牌）扣除起始手牌；辩驳每次律师发言抽 2 进 judgeHand */
  judgeDrawPile: Card[];
  /** [V2 抽牌制] 判官弃牌堆：出过的牌 + 超上限弃掉的牌；抽牌堆抽空时洗回抽牌堆 */
  judgeDiscardPile: Card[];
  /** 全场已出牌（V2 骨架不分回合，统一记录） */
  allPlayedCards: PlayedCard[];
  /** [出牌] 证物桌：已裁决落桌的牌（交叉问询质询牌 / 后续辩驳牌），compact 散开渲染 */
  deskCards: PlayedCard[];
  /** [task3] 双方传唤的证人（运行时 HP） */
  witnesses: WitnessRuntimeV2[];
  /** [task5] 敌对陪审员 id（逆密约、随机占位）；其余为玩家自选 */
  hostileJurorIds: number[];
  /** [task6/36] 本场密约立场；null = 不接密约（清白审理，无有利方向/无敌对/无奖励/无暴露） */
  covenant: CovenantSide | null;
  /** [task6] 有利方向：+1 = 推有罪有利 / -1 = 推无罪有利（敌对逆此方向） */
  favorableSign: number;
  /** [task8] 交叉问询事件序列（双方律师 AI 互询） */
  crossExamEvents: CrossExamEvent[];
  /** [task8] 当前处理到第几个质询事件 */
  crossExamIndex: number;
  /** [task11] 辩驳阶段·对方出牌事件序列（按维度命中结算 leaning） */
  debateEvents: PlayEventV2[];
  /** [task11] 当前处理到第几个辩驳事件 */
  debateIndex: number;
  /** [task11] 总结陈词·对方出牌事件序列（高威力 leaning，不可被敲锤反制） */
  closingEvents: PlayEventV2[];
  /** [task11] 当前处理到第几个陈词事件 */
  closingIndex: number;
  /** [task13] 阶段一「引导证人」剩余次数（激活证人潜在维度 → 放大终局命中） */
  guideLeft: number;
  /** [task14] 法官是否已打出本场终审陈词牌（援引判例/法庭训诫，限 1 次） */
  judgeClosingPlayed: boolean;
  /** [task15] 落桌卡牌的单调自增实例 id（每张牌的 leaning buff 用它标记，便于敲锤禁言精确撤销） */
  cardSeq: number;
  /** [task15] 敲锤禁言剩余次数（移除对方一张落桌牌 + 撤销其倾向影响） */
  silenceLeft: number;
  /** [task29 联动牌·立威] 被标记的陪审员 id（下一张命中他的辩驳/陈词牌对他翻倍）；null = 无标记 */
  markedJurorId: number | null;
  /** [task29 联动牌·立威] 翻倍系数（来自立威牌 effect.multiplier）；1 = 无标记 */
  markMultiplier: number;
  /** [task32] 审查模式质疑配额（错猜白扣一次） */
  reviewLeft: number;
  /** [task32] 本案预设矛盾词条对（来自 case.contradictions；对质命中即戳穿证据） */
  contradictions: [string, string][];
}
