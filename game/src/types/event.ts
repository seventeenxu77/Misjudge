/**
 * 事件系统（12）- 类型定义
 *
 * 事件 = 世界观叙事引擎：局势烈度（5 篇章暗线，单向不可逆）驱动，分支对话树演出，
 * effect 后果改 资源 / 暗线 flag / 解锁给予 / 法官持续状态 / 概率。
 * 设计见 systems/12_事件与每日内参.md。
 *
 * 命名：用 `GameEvent` 而非 `Event`（避开 DOM 全局 Event）。
 */

import type { ExposureOrg } from './exposure';
import type { OpinionDimension } from './reputation';

// ─────────────────────────────────────────────────────────────
// 局势烈度（暗线脊椎，5 离散篇章，单向不可逆、纯时间驱动）
// ─────────────────────────────────────────────────────────────

/** 局势篇章 0-4：和平假象 → 暗流 → 动荡 → 临战 → 开战 */
export type EventChapter = 0 | 1 | 2 | 3 | 4;

export const EVENT_CHAPTER_LABELS: Record<EventChapter, string> = {
  0: '和平假象',
  1: '暗流',
  2: '动荡',
  3: '临战',
  4: '开战',
};

// ─────────────────────────────────────────────────────────────
// effect 后果词表（v1）—— discriminated union by kind
// 全走 orchestrator 结算；delta 全整数。无 `tension`（局势玩家不可改）。
// ─────────────────────────────────────────────────────────────

/** 法官持续状态 key（status effect 挂载，月度递减；修正点接各系统） */
export type JudgeStatusKey = 'mafia_protection' | 'wartime_control' | 'scandal_rumor';

export type EventEffect =
  // ① 资源类
  | { kind: 'opinion'; dimension: OpinionDimension; delta: number } // publicOpinion 某维度（暴力/财产/政治/道德）
  | { kind: 'support'; delta: number } // 个人支持率/形象（丑闻最常落这）
  | { kind: 'authority'; delta: number }
  | { kind: 'stress'; delta: number }
  | { kind: 'money'; delta: number }
  | { kind: 'lifespan'; delta: number } // 寿命 ±N 月（续命/献祭=正，折寿=负）；clamp 0..MAX_LIFESPAN_MONTHS(60)
  | { kind: 'exposure'; org: ExposureOrg; delta: number }
  | { kind: 'crime'; delta: number } // 隐性罪证 ±N（exposureStore.crimeEvidence，终局清算量）；clamp 0..MAX_CRIME_EVIDENCE(100)
  // ② 暗线 / 标记类
  | { kind: 'flag'; flag: string; value: number }
  // ③ 解锁 / 给予类
  | { kind: 'unlockEvent'; eventId: number }
  | { kind: 'scheduleEvent'; eventId: number; afterMonths: number } // N 月后自动触发事件（剧情延时因果：阿九失踪/玛丽亚被杀）
  | { kind: 'unlockNode'; node: string }
  | { kind: 'lockNode'; node: string }
  | { kind: 'grantCommission'; commissionId: number }
  | { kind: 'grantCard'; cardId: number }
  | { kind: 'affinity'; faction: string; delta: number } // ⏳ 留接口（13 factionStore 未实装）
  // ④ 法官持续状态（限时 / 永久处境修正）
  | { kind: 'status'; status: JudgeStatusKey; months: number } // months: 持续月数；-1 = 永久
  // ⑤ 庭审干扰（⏳ 留接口，第一步定义不结算）
  | { kind: 'trialModifier'; mod: TrialModifierSpec }
  // ⑥ 概率赌博
  | {
      kind: 'chance';
      /** 0-100 百分数 */
      p: number;
      onWin: EventEffect[];
      onLose: EventEffect[];
      /** 偷改概率来源（老千），折算公式待平衡；省略 = 纯随机 */
      riggedBy?: 'authority' | 'affinity' | 'money';
    };

export type EventEffectKind = EventEffect['kind'];

/**
 * [⏳ 留接口] 庭审修正：陪审员倾向偏移（被收买 / 威胁）/ 证人证词作废 / 民意偏移 / 截止月提前。
 * 第一步只定义占位，等接 trialStoreV2 再细化结算。承载"陪审员 / 证人 / 原告被告"类事件的真实后果。
 */
export interface TrialModifierSpec {
  /** 作用案件（省略 = 下一场任意庭审） */
  caseId?: number;
  /** 修正类型占位（如 'juror_lean' / 'witness_discredit' / 'opinion_shift' / 'deadline_advance'） */
  kind: string;
  payload?: Record<string, number | string>;
}

// ─────────────────────────────────────────────────────────────
// 分支对话树
// ─────────────────────────────────────────────────────────────

/** 触发器：事件怎么被触发 */
export type EventTrigger =
  /** 随机·局势加权（按当前篇章池抽，weight 越大越易出） */
  | { kind: 'random'; weight: number }
  /** 数值驱动（暴露等阈值，具体条件在调度层判定） */
  | { kind: 'numeric'; source: 'exposure'; tier?: number }
  /** 案件绑定（庭前 pre / 庭后 post） */
  | { kind: 'case'; caseId: number; when: 'pre' | 'post' }
  /** 偶遇·游荡（⏳ 依赖体力游荡，第一步占位触发） */
  | { kind: 'encounter'; node: string }
  /** 篇章过场（篇章切到指定值时触发演出） */
  | { kind: 'chapter'; chapter: EventChapter }
  /** [刺杀法官 M3'] 民愤档位提示：民愤升入 tier 1(≥25)/2(≥50)/3(≥75) 时触发；提示性、可重复触发（不查重） */
  | { kind: 'grudge'; tier: 1 | 2 | 3 };

/** 一个对话选项 */
export interface EventOption {
  text: string;
  /**
   * [暗牌解密 UI] 倾向提示：定性方向，不剧透 effects 的精确数值（点击选项后才"解密"揭示）。
   * 缺省 = 不显示提示行。文风同 events.json（翻译腔中文第一人称）。
   */
  hint?: string;
  /** 倾向提示是否危险 / 负面语气（红点 + 暗红字）；缺省 = 普通灰点 */
  hintDanger?: boolean;
  effects?: EventEffect[];
  /** 跳转下一节点 key；与 end 二选一（都省略 = 视作 end） */
  goto?: string;
  /** 结束事件 */
  end?: boolean;
}

/** 一个对话节点 */
export interface EventNode {
  /** 旁白 / 对话文本（打字机渐显，paper-noir） */
  text: string;
  options: EventOption[];
}

/** 事件定义（一棵分支树） */
export interface GameEvent {
  /** 数字主键 */
  id: number;
  /** 可选英文调试标识 */
  slug?: string;
  title: string;
  /** 立绘 key（→ EventModal PORTRAIT_MAP；缺省 = 无立绘） */
  portrait?: string;
  /** 可出现的篇章区间（含端点；省略 = 不限） */
  chapterMin?: EventChapter;
  chapterMax?: EventChapter;
  trigger: EventTrigger;
  /** 前置 flag（全满足才可触发）：flag key → 期望值 */
  requireFlags?: Record<string, number>;
  /** 起始节点 key（缺省 = 'start'） */
  entry?: string;
  /** 节点表 */
  nodes: Record<string, EventNode>;
}

// ─────────────────────────────────────────────────────────────
// 运行时状态（eventStore）
// ─────────────────────────────────────────────────────────────

/** 法官身上的一个持续状态实例 */
export interface JudgeStatusInstance {
  status: JudgeStatusKey;
  /** 剩余月数；-1 = 永久（直到被显式移除） */
  monthsLeft: number;
}

/** 延时触发队列项：monthsLeft 月后自动弹 eventId（scheduleEvent effect） */
export interface ScheduledEvent {
  eventId: number;
  monthsLeft: number;
}

export interface EventState {
  /** 当前局势篇章（单向递增） */
  chapter: EventChapter;
  /** 篇章内细分进度（月计，用于"每 N 月 +1 篇章"） */
  chapterProgress: number;
  /** 已触发过的事件 id（防重复） */
  firedEventIds: number[];
  /** 剧情 flag 表 */
  flags: Record<string, number>;
  /** 法官持续状态 */
  statuses: JudgeStatusInstance[];
  /** unlockEvent 解锁进池的事件 id */
  unlockedEventIds: number[];
  /** 延时触发队列：N 月后自动弹（scheduleEvent effect）；月度递减 monthsLeft */
  scheduledEvents: ScheduledEvent[];
  /** 被 lockNode 封锁的地图节点 */
  lockedNodes: string[];
  /** 当前待弹出 / 正在演出的事件 id（null = 无） */
  activeEventId: number | null;
  /** 当前事件停在哪个节点 key */
  activeNodeKey: string | null;
}
