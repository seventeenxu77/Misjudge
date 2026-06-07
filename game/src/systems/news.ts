/**
 * 每月新闻系统 - 生成纯函数
 *
 * 月末上下文 → 「本月头条」列表（模板填充）。纯函数：模板与随机由调用方传入，便于 test。
 * orchestrator.advanceMonth 末尾调用，结果存 newsStore，MonthSummary 展示。
 */
import type { NewsItem, NewsTemplates } from '@/types';
import { NEWS_EXPOSURE_THRESHOLD } from '@/data/balance';

/** 本月一条判决摘要 */
export interface NewsVerdict {
  defendant: string;
  charge: string;
  guilty: boolean;
}

/** 生成本月新闻的上下文 */
export interface MonthlyNewsContext {
  month: number;
  chapter: number;
  /** 本月是否刚跨入新篇章（决定要不要出时局新闻） */
  chapterAdvanced: boolean;
  /** 罪证值 0-100（越高越易出调查新闻） */
  crimeEvidence: number;
  verdicts: NewsVerdict[];
}

/** 用 0-1 的 r 在数组里取一条（环绕，负数安全） */
function pickAt<T>(arr: T[], r: number): T | undefined {
  if (arr.length === 0) return undefined;
  const frac = ((r % 1) + 1) % 1;
  return arr[Math.floor(frac * arr.length) % arr.length];
}

/** 模板变量填充：{key} → vars[key]（缺省保留原样便于排错） */
function fill(tpl: string, vars: Record<string, string | number>): string {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}

/** 月末上下文 → 本月头条（判决逐条 + 调查 + 时局 + 花边各至多一条） */
export function generateMonthlyNews(
  ctx: MonthlyNewsContext,
  tpl: NewsTemplates,
  rand: number,
): NewsItem[] {
  const items: NewsItem[] = [];

  // ① 案件判决（每个判决一条）
  ctx.verdicts.forEach((v, i) => {
    const pool = v.guilty ? tpl.verdict.guilty : tpl.verdict.innocent;
    const s = pickAt(pool, rand + i * 0.31);
    if (s) {
      items.push({
        category: 'verdict',
        headline: fill(s, { defendant: v.defendant, charge: v.charge, month: ctx.month }),
      });
    }
  });

  // ② 暴露调查（罪证达标才出）
  if (ctx.crimeEvidence >= NEWS_EXPOSURE_THRESHOLD) {
    const s = pickAt(tpl.exposure, rand + 0.53);
    if (s) items.push({ category: 'exposure', headline: fill(s, { month: ctx.month }) });
  }

  // ③ 时局（刚进新篇章才出）
  if (ctx.chapterAdvanced && ctx.chapter >= 1) {
    const pool = tpl.chapter[String(ctx.chapter)] ?? [];
    const s = pickAt(pool, rand + 0.71);
    if (s) items.push({ category: 'chapter', headline: fill(s, { month: ctx.month }) });
  }

  // ④ 花边（每月一条，调味）
  const f = pickAt(tpl.flavor, rand + 0.89);
  if (f) items.push({ category: 'flavor', headline: f });

  return items;
}
