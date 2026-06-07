/**
 * [每月新闻] 生成测试：上下文 → 头条分类 + 模板填充。
 * 跑：pnpm --dir game exec tsx --tsconfig tsconfig.app.json scripts/test-news.ts
 */
import { generateMonthlyNews, type MonthlyNewsContext } from '../src/systems/news';
import { newsTemplates } from '../src/data/loader';

let ok = true;
function check(label: string, cond: boolean): void {
  console.log(`  ${cond ? '✅' : '❌'} ${label}`);
  if (!cond) ok = false;
}

function ctx(over: Partial<MonthlyNewsContext>): MonthlyNewsContext {
  return { month: 3, chapter: 0, chapterAdvanced: false, crimeEvidence: 0, verdicts: [], ...over };
}

// ── 判决 → verdict 新闻 + 变量填充 ──
const g = generateMonthlyNews(
  ctx({ verdicts: [{ defendant: '凡德比尔特', charge: '过失杀人', guilty: true }] }),
  newsTemplates,
  0,
);
check('1 判决 → 至少 1 条 verdict', g.some((n) => n.category === 'verdict'));
check('verdict 填充了 defendant', g.some((n) => n.headline.includes('凡德比尔特')));
check('无篇章推进 → 无 chapter 新闻', !g.some((n) => n.category === 'chapter'));
check('罪证 0 → 无 exposure 新闻', !g.some((n) => n.category === 'exposure'));
check('每月必有花边', g.some((n) => n.category === 'flavor'));

// ── 罪证达标 → exposure ──
const e = generateMonthlyNews(ctx({ crimeEvidence: 50 }), newsTemplates, 0);
check('罪证 50 → 有 exposure 新闻', e.some((n) => n.category === 'exposure'));

// ── 刚进篇章 → chapter ──
const c = generateMonthlyNews(ctx({ chapter: 2, chapterAdvanced: true }), newsTemplates, 0);
check('刚进篇章2 → 有 chapter 新闻', c.some((n) => n.category === 'chapter'));

// ── 空上下文 → 只有花边 ──
const empty = generateMonthlyNews(ctx({}), newsTemplates, 0);
check('空上下文 → 仅花边 1 条', empty.length === 1 && empty[0]?.category === 'flavor');

console.log(`\n${ok ? '✅ 每月新闻生成测试全通过' : '❌ 有失败项'}`);
