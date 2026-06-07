/**
 * 全局类型 - re-export 入口
 *
 * 其他模块统一从 '@/types' 导入：
 *   import type { Card, Juror, TrialState } from '@/types';
 */

export type {
  PillTier,
  DeathReason,
  JudgeHealth,
  HeartAttackResult,
  MedicalTechTier,
  MedicalTech,
  ImplantSlot,
  ImplantEffect,
  ImplantState,
  HospitalInvestment,
  PillMarket,
  PillConsumeResult,
  SurgeryResult,
} from './health';

export type {
  TransactionCategory,
  Transaction,
  Wallet,
} from './economy';

export type { Witness, WitnessIdentity } from './witness';

export type {
  JurorTrait,
  BuffKind,
  BuffSpec,
  BuffInstance,
  Juror,
  JurorSlot,
  JuryBoard,
  JuryPool,
  RecruitOption,
  RemoveMethod,
  SwapAction,
  JuryAdjustmentSession,
} from './juror';

export type {
  CardSide,
  CardType,
  CardCost,
  CardTarget,
  CardEffect,
  Card,
  CardSourceKind,
  CardInstance,
  DeckState,
  CardModifier,
  CardLibrary,
} from './card';

export type {
  TrialPhase,
  PlayedCard,
  TrialState,
  Verdict,
} from './trial';

export type {
  CaseStatus,
  CaseDifficulty,
  AttentionLevel,
  ScriptedTurn,
  Case,
  ActiveCase,
  TrialRecord,
  CaseResolution,
} from './case';

export type {
  OpinionDimension,
  OpinionMatrix,
  ReputationState,
  AuthorityConsumption,
  AuthorityCostMap,
  ReputationDelta,
  OpinionTrigger,
} from './reputation';

export type {
  ExposureOrg,
  ExposureState,
  GreyOpKind,
  AssassinateResult,
  BribeResult,
  RansomOffer,
  InvestigationEvent,
  CrimeEvidenceTier,
} from './exposure';
export {
  EXPOSURE_ORG_LABELS,
  getCrimeEvidenceTier,
} from './exposure';

export type {
  BetDirection,
  BetResult,
  BlackMarketBet,
  BettingState,
} from './betting';

export type {
  Prisoner,
  PrisonState,
  LaborResult,
  SacrificeResult,
  RiotResult,
} from './prison';

export type {
  DimensionAxis,
  DimensionStance,
  JurorDimensions,
} from './dimension';
export { DIMENSION_AXES, DIMENSION_STANCES } from './dimension';

export type {
  CommissionRewardKind,
  CommissionReward,
  Commission,
} from './commission';

export type {
  EventChapter,
  EventEffect,
  EventEffectKind,
  EventTrigger,
  EventOption,
  EventNode,
  GameEvent,
  TrialModifierSpec,
  JudgeStatusKey,
  JudgeStatusInstance,
  EventState,
} from './event';
export { EVENT_CHAPTER_LABELS } from './event';

export type { DefenseStrategy, EndingKind } from './ending';
export { DEFENSE_STRATEGY_LABELS, isDeathEnding } from './ending';

export type { NewsCategory, NewsItem, NewsTemplates } from './news';
export { NEWS_CATEGORY_LABELS } from './news';

export type { NodeId } from './map';

export type { BriefingLevel, BriefingItem } from './briefing';
