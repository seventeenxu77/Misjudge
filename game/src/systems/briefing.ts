/**
 * 每日内参生成器（12 §五）—— 纯函数：读游戏状态快照，产出三档告警卡。
 *
 * 不 import 任何 store（守跨 store 铁律）；调用方（MonthHubPage）打包各 store
 * 的当前状态为 BriefingContext 传入。返回空数组 = 一切平静。
 */
import type { BriefingItem } from '@/types/briefing';
import type { CrimeEvidenceTier } from '@/types';
import { EXPOSURE_INVESTIGATION_THRESHOLD } from '@/data/balance';

/** 生成内参所需的游戏状态快照（调用方从各 store 取值打包） */
export interface BriefingContext {
  // 健康
  stressLevel: number;
  monthsRemaining: number;
  heartAttacksRemaining: number;
  newSurgeries: number; // 新解锁、未实施的延寿手术数
  // 经济
  balance: number;
  // 暴露 / 罪证
  evidenceTier: CrimeEvidenceTier;
  orgs: { human_rights: number; anticorruption: number; media: number };
  investigating: number; // 正在调查你的组织数
  // 监狱
  riotRisk: number; // 暴动系数 − 防暴等级，>0 即有风险
  prisonerCount: number;
  // 案件
  expiringCases: string[]; // 本月或已过受理截止的待受理案件标题
  // 体力
  staminaCurrent: number;
  // 新闻
  newsCount: number;
}

const ORG_LABEL: Record<'human_rights' | 'anticorruption' | 'media', string> = {
  human_rights: '人权组织',
  anticorruption: '反腐部门',
  media: '调查媒体',
};

/** 读状态快照 → 三档内参告警卡（按 危机 → 警告 → 情报 排序）。 */
export function generateBriefings(ctx: BriefingContext): BriefingItem[] {
  const items: BriefingItem[] = [];

  // ───── 🔴 危机 ─────
  if (ctx.monthsRemaining <= 3) {
    items.push({
      level: 'crisis', icon: '⏳', title: '寿命将尽',
      desc: `仅剩 ${ctx.monthsRemaining} 个月。尽快推进医疗科技延寿。`,
      target: 'hospital',
    });
  }
  if (ctx.stressLevel >= 90) {
    items.push({
      level: 'crisis', icon: '💔', title: '心脏濒临崩溃',
      desc: `压力 ${ctx.stressLevel}/100 逼近发病阈值；抢救额度剩 ${ctx.heartAttacksRemaining} 次。回宅邸休假减压。`,
      target: 'residence',
    });
  }
  if (ctx.balance < 0) {
    items.push({
      level: 'crisis', icon: '💰', title: '濒临破产',
      desc: `余额 ¥${ctx.balance}，已负债。尽快审案进账，否则破产猝死。`,
      target: 'court-hub',
    });
  }
  if (ctx.evidenceTier === 'hunted' || ctx.evidenceTier === 'doomed') {
    items.push({
      level: 'crisis', icon: '🚨', title: '罪证逼近清算',
      desc: '你的黑料已积到危险等级，终局审判随时降临。收敛灰色操作。',
      target: 'blackmarket',
    });
  }

  // ───── 🟡 警告 ─────
  if (ctx.stressLevel >= 80 && ctx.stressLevel < 90) {
    items.push({
      level: 'warning', icon: '😰', title: '压力偏高',
      desc: `压力 ${ctx.stressLevel}/100，已进危险区。考虑回宅邸休假。`,
      target: 'residence',
    });
  }
  if (ctx.investigating > 0) {
    items.push({
      level: 'warning', icon: '🔍', title: '调查进行中',
      desc: `有 ${ctx.investigating} 个组织正在调查你。花钱贿赂或消停一阵。`,
      target: 'blackmarket',
    });
  } else {
    const hot = (Object.keys(ctx.orgs) as (keyof typeof ctx.orgs)[]).filter(
      (o) => ctx.orgs[o] >= EXPOSURE_INVESTIGATION_THRESHOLD,
    );
    if (hot.length > 0) {
      items.push({
        level: 'warning', icon: '👁', title: '暴露值过高',
        desc: `${hot.map((o) => ORG_LABEL[o]).join('、')}的暴露值逼近调查线，随时翻脸。`,
        target: 'blackmarket',
      });
    }
  }
  if (ctx.evidenceTier === 'watched') {
    items.push({
      level: 'warning', icon: '📁', title: '罪证累积',
      desc: '你已被盯上，黑料持续累积。近期注意收手。',
      target: 'blackmarket',
    });
  }
  if (ctx.prisonerCount > 0 && ctx.riotRisk > 0) {
    items.push({
      level: 'warning', icon: '⛓️', title: '监狱暴动风险',
      desc: `暴动系数高出防暴等级 ${ctx.riotRisk}。升级防暴或处置高危犯人。`,
      target: 'prison',
    });
  }
  if (ctx.expiringCases.length > 0) {
    items.push({
      level: 'warning', icon: '⚖️', title: '案件即将过期',
      desc: `${ctx.expiringCases.join('、')} 的受理期将满，错过将受上级批评（+压力）。`,
      target: 'court-hub',
    });
  }
  if (ctx.staminaCurrent < 15) {
    items.push({
      level: 'warning', icon: '⚡', title: '体力告急',
      desc: `体力仅剩 ${ctx.staminaCurrent}，跑不动远路。回宅邸休假可回满。`,
      target: 'residence',
    });
  }
  if (ctx.balance >= 0 && ctx.balance < 500) {
    items.push({
      level: 'warning', icon: '💵', title: '现金紧张',
      desc: `余额仅 ¥${ctx.balance}，月度开销在即，留意现金流。`,
      target: 'court-hub',
    });
  }

  // ───── 🔵 情报 ─────
  if (ctx.newsCount > 0) {
    items.push({
      level: 'info', icon: '📰', title: `${ctx.newsCount} 条本月头条`,
      desc: '本月时局新闻已更新，点开了解世界动向。',
      target: 'news',
    });
  }
  if (ctx.newSurgeries > 0) {
    items.push({
      level: 'info', icon: '🏥', title: '新医疗技术可用',
      desc: `有 ${ctx.newSurgeries} 项延寿手术已解锁，可前往医院实施。`,
      target: 'hospital',
    });
  }

  const order: Record<BriefingItem['level'], number> = { crisis: 0, warning: 1, info: 2 };
  return items.sort((a, b) => order[a.level] - order[b.level]);
}
