/**
 * 数据加载器 - 把 JSON 数据导入并暴露为 typed array
 *
 * 垂直切片：使用 `as unknown as T[]` 断言（TS 编译器会保证导入路径正确；
 * 数值范围/必填字段校验留到 Phase 3+ 加 Zod）。
 *
 * 路径策略：暂用相对路径导入 ../types；`@/` 别名留到 Phase 4 写 stores 时配。
 */

import type { Card, Juror, Case, Witness, MedicalTech, Commission, GameEvent, NewsTemplates } from '../types';

import cardsData from './cards.json';
import cardsV2Data from './cards-v2.json';
import jurorLinesData from './juror-lines.json';
import jurorsData from './jurors.json';
import casesData from './cases.json';
import witnessesData from './witnesses.json';
import medicalTechsData from './medical-techs.json';
import commissionsData from './commissions.json';
import newsNpcsData from './news-npcs.json';
import eventsData from './events.json';
import newsTemplatesData from './news-templates.json';

// ─────────────────────────────────────────────────────────────
// Typed arrays
// ─────────────────────────────────────────────────────────────

export const cards: Card[] = cardsData as unknown as Card[];

/** [task28] V2 卡牌池（按用途分组，来自 cards-v2.json；负 id 临时牌，退役 1.0 时连同 cards-v2.json 一并删） */
export interface CardsV2 {
  crossExam: { 原告: Card[]; 被告: Card[] };
  debate: { 原告: Card[]; 被告: Card[] };
  closing: { 原告: Card[]; 被告: Card[] };
  judgeMove: Card[];
  judgeDebate: Card[];
  judgeSynergy: Card[];
  judgeProcedure: Card[];
  judgeClosing: Card[];
  /** [庭前探案] 证物剧情牌池：探案 grantCard 给的卡，注入 V2 判官手牌（getV2CardById 解析） */
  judgeEvidence: Card[];
}
export const cardsV2 = cardsV2Data as unknown as CardsV2;

/** [庭前探案] V2 全卡扁平表（getV2CardById 用）；现 getCardById 只查 cards.json 正 id，V2 负 id 走这里 */
const allV2Cards: Card[] = [
  ...cardsV2.crossExam.原告,
  ...cardsV2.crossExam.被告,
  ...cardsV2.debate.原告,
  ...cardsV2.debate.被告,
  ...cardsV2.closing.原告,
  ...cardsV2.closing.被告,
  ...cardsV2.judgeMove,
  ...cardsV2.judgeDebate,
  ...cardsV2.judgeSynergy,
  ...cardsV2.judgeProcedure,
  ...cardsV2.judgeClosing,
  ...cardsV2.judgeEvidence,
];

/** 按 id 查 V2 卡（负 id 分组池的扁平查找）；剧情/证物卡解析用 */
export function getV2CardById(id: number): Card | undefined {
  return allV2Cards.find((c) => c.id === id);
}

/** [task31] 陪审员气泡台词池（按 特性×倾向方向 + 羁绊类型，来自 juror-lines.json） */
export interface JurorLines {
  byTrait: Record<string, { guilty: string[]; innocent: string[] }>;
  generic: { guilty: string[]; innocent: string[] };
  bond: Record<string, string[]>;
}
export const jurorLines = jurorLinesData as unknown as JurorLines;

export const jurors: Juror[] = jurorsData as unknown as Juror[];
export const cases: Case[] = casesData as unknown as Case[];
export const witnesses: Witness[] = witnessesData as unknown as Witness[];
export const medicalTechs: MedicalTech[] = medicalTechsData as unknown as MedicalTech[];
export const commissions: Commission[] = commissionsData as unknown as Commission[];

/**
 * [新闻中心] 新闻媒体中心 NPC 对话数据（媒体主编 / 调查记者 / 水军头子）。
 * photo 暂用 emoji 占位，将来接立绘改成 key；
 * options.action：commission=接委托 / opinion=引导舆论 / flavor=纯演出占位。
 * 这是 09 NPC / 12 事件「对话框架」的最小雏形——数据进 JSON，不硬编码进 .vue。
 */
export interface NewsNpcOption {
  prefix: string;
  keyword: string;
  suffix: string;
  special?: boolean;
  action: 'flavor' | 'commission' | 'opinion';
  reply?: string;
}
export interface NewsNpc {
  id: number;
  name: string;
  role: string;
  photo: string;
  /** 立绘 key（→ NewsPage PORTRAIT_MAP）；缺省时回退 photo emoji */
  portrait?: string;
  accentRed?: boolean;
  dialogue: string;
  options: NewsNpcOption[];
}
export const newsNpcs: NewsNpc[] = newsNpcsData as unknown as NewsNpc[];

// ─────────────────────────────────────────────────────────────
// 按 id 查找辅助函数
// ─────────────────────────────────────────────────────────────

export function getCardById(id: number): Card | undefined {
  return cards.find((c) => c.id === id);
}

export function getJurorById(id: number): Juror | undefined {
  return jurors.find((j) => j.id === id);
}

export function getCaseById(id: number): Case | undefined {
  return cases.find((c) => c.id === id);
}

export function getWitnessById(id: number): Witness | undefined {
  return witnesses.find((w) => w.id === id);
}

/** [11 任务系统] 取某案件的全部委托（固定人物） */
export function getCommissionsByCaseId(caseId: number): Commission[] {
  return commissions.filter((c) => c.caseId === caseId);
}

export function getCommissionById(id: number): Commission | undefined {
  return commissions.find((c) => c.id === id);
}

// ─────────────────────────────────────────────────────────────
// [12 事件系统] 事件加载（第一步 JSON；YAML 后续，结构同 GameEvent）
// ─────────────────────────────────────────────────────────────

export const events: GameEvent[] = eventsData as unknown as GameEvent[];

/** [每月新闻] 头条模板库（分类模板 + 花边池） */
export const newsTemplates: NewsTemplates = newsTemplatesData as unknown as NewsTemplates;

export function getEventById(id: number): GameEvent | undefined {
  return events.find((e) => e.id === id);
}
