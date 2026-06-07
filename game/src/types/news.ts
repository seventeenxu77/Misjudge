/**
 * 每月新闻系统 - 类型定义
 *
 * 月末根据本月发生的事（判决/暴露/局势）+ 花边，模板填充生成「本月头条」，
 * 展示在 MonthSummary 月度结算。模板数据在 data/news-templates.json（禁硬编码）。
 */

export type NewsCategory = 'verdict' | 'exposure' | 'chapter' | 'flavor';

export const NEWS_CATEGORY_LABELS: Record<NewsCategory, string> = {
  verdict: '司法',
  exposure: '调查',
  chapter: '时局',
  flavor: '花边',
};

/** 一条生成好的新闻（headline 已填充变量） */
export interface NewsItem {
  category: NewsCategory;
  headline: string;
}

/** 新闻模板库（news-templates.json 结构；含变量占位 {defendant}/{charge}/{month}） */
export interface NewsTemplates {
  verdict: { guilty: string[]; innocent: string[] };
  exposure: string[];
  chapter: Record<string, string[]>;
  flavor: string[];
}
