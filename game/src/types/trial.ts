/**
 * 庭审 - 类型定义（plans/01）
 *
 * 注：TrialState 中**不存** scale 字段——天平倾向由 trialStore.scale 这一
 * computed 派生（基于 jury 实时计算），且仅作视觉辅助。
 * 真正决定胜负的是 finalizeVerdict() 内的投票统计（过半数判有罪）。
 */

import type { Card, CardTarget } from './card';
import type { JuryBoard } from './juror';

export type TrialPhase =
  | '原告回合'
  | '被告回合'
  | '法官回合'
  | '回合结算'
  | '庭审结束';

export interface PlayedCard {
  card: Card;
  byRound: number;
  /** 目标（卡牌打出时确定） */
  target?: CardTarget;
  /**
   * 运行时实例 id（trial.ts 在 playCard 中生成，本场庭审内唯一）。
   * 用于敲锤禁言 / 权威抹除时通过 CardTarget.cardInstanceId 定位本回合具体某张牌。
   */
  cardInstanceId: number;
}

export interface TrialState {
  caseId: number;
  /** 1 ~ 5 */
  currentRound: number;
  currentPhase: TrialPhase;
  jury: JuryBoard;
  judgeHand: Card[];
  judgeCardsPlayedThisRound: PlayedCard[];
  prosecutorCardsPlayedThisRound: PlayedCard[];
  defendantCardsPlayedThisRound: PlayedCard[];
  /** 全场历史（敲锤 / 抹除时检查"本回合"用） */
  allPlayedCards: PlayedCard[];
  pillsUsed: number;
}

export interface Verdict {
  result: 'guilty' | 'innocent';
  guiltyVotes: number;
  innocentVotes: number;
  abstainVotes: number;
  judgeUsedVeto: boolean;
}
