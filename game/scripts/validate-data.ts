/**
 * 数据一致性校验脚本
 *
 * 用法：pnpm --dir game exec tsx scripts/validate-data.ts
 *
 * 检查：
 *   - 无重复 id
 *   - 案件引用的 cardId / jurorId 存在于对应 JSON
 *   - 陪审员的 trait 属于已知 JurorTrait
 *   - 卡牌的 targetKind / effect.kind 合法
 */

import { cards, cases, jurors, witnesses, commissions } from '../src/data/loader';

let errors = 0;
let warnings = 0;

function err(msg: string): void {
  console.error(`  ❌ ${msg}`);
  errors++;
}
function warn(msg: string): void {
  console.warn(`  ⚠️ ${msg}`);
  warnings++;
}

// ─── IDs unique ───
for (const [label, arr] of [
  ['cards', cards],
  ['cases', cases],
  ['jurors', jurors],
  ['witnesses', witnesses],
  ['commissions', commissions],
] as const) {
  const ids = new Set<number>();
  for (const item of arr) {
    if (ids.has(item.id)) err(`${label}: 重复 id=${item.id}`);
    ids.add(item.id);
  }
}

// ─── Case refs exist ───
for (const c of cases) {
  for (const t of c.opponentScript) {
    if (t.cardId !== undefined && !cards.find((cc) => cc.id === t.cardId))
      err(`案件 #${c.id}: opponentScript 引用 cardId=${t.cardId} 不存在`);
    if (t.target?.kind === 'juror' && !jurors.find((j) => j.id === t.target.jurorId))
      err(`案件 #${c.id}: opponentScript 引用 jurorId=${(t.target as { jurorId: number }).jurorId} 不存在`);
  }
  for (const jid of c.juryComposition) {
    if (!jurors.find((j) => j.id === jid))
      err(`案件 #${c.id}: juryComposition 引用 jurorId=${jid} 不存在`);
  }
  for (const cid of c.initialHand) {
    if (!cards.find((cc) => cc.id === cid))
      err(`案件 #${c.id}: initialHand 引用 cardId=${cid} 不存在`);
  }
}

// ─── [task32] 审查模式矛盾对：词条 key 必须存在于某证人陈述 ───
const TERM_KEY_RE = /\[[^\]|]+\|([^\]]+)\]/g;
const allTermKeys = new Set<string>();
for (const w of witnesses)
  for (const m of (w.colloquial ?? '').matchAll(TERM_KEY_RE)) allTermKeys.add(m[1]!);
for (const c of cases)
  for (const pair of c.contradictions ?? [])
    for (const key of pair)
      if (!allTermKeys.has(key))
        err(`案件 #${c.id}: contradictions 词条 key "${key}" 在任何证词里都找不到`);

// ─── Card effect validity ───
const VALID_EFFECT_KINDS = ['leaning', 'witness', 'buff', 'remove', 'push_modifier'];
const VALID_TARGET_KINDS = ['juror', 'trait', 'side', 'card', 'none'];
const VALID_TRAITS = ['狂躁症', '社恐', '煽动家', '暴力狂', '游说者'];
for (const card of cards) {
  if (!VALID_EFFECT_KINDS.includes(card.effect.kind))
    err(`卡牌 #${card.id} "${card.name}": effect.kind="${card.effect.kind}" 不合法`);
  if (!VALID_TARGET_KINDS.includes(card.effect.targetKind))
    err(`卡牌 #${card.id} "${card.name}": targetKind="${card.effect.targetKind}" 不合法`);
  if (card.effect.kind === 'witness' && card.effect.witnessId && !witnesses.find((w) => w.id === card.effect.witnessId))
    warn(`卡牌 #${card.id} "${card.name}": witnessId=${card.effect.witnessId} 不存在`);
}

// ─── Juror trait validity ───
for (const j of jurors) {
  for (const t of j.traits) {
    if (!VALID_TRAITS.includes(t))
      err(`陪审员 #${j.id} "${j.name}": trait="${t}" 不合法`);
  }
}

// ─── [11] 委托引用校验 ───
const VALID_REWARD_KINDS = ['money', 'card', 'authority', 'stress', 'affinity'];
const VALID_LOCATIONS = ['court-hub', 'prison', 'hospital', 'blackmarket', 'jury', 'news', 'residence'];
for (const cm of commissions) {
  if (!cases.find((c) => c.id === cm.caseId))
    err(`委托 #${cm.id}: caseId=${cm.caseId} 不存在`);
  if (!VALID_REWARD_KINDS.includes(cm.reward.kind))
    err(`委托 #${cm.id}: reward.kind="${cm.reward.kind}" 不合法`);
  if (cm.side !== '原告' && cm.side !== '被告')
    err(`委托 #${cm.id}: side="${cm.side}" 必须是 原告/被告`);
  if (!VALID_LOCATIONS.includes(cm.location))
    warn(`委托 #${cm.id}: location="${cm.location}" 不是已知节点`);
  if (cm.reward.kind === 'card' && !cards.find((cc) => cc.id === cm.reward.value))
    err(`委托 #${cm.id}: card 报酬引用 cardId=${cm.reward.value} 不存在`);
}

// ─── Summary ───
console.log('');
if (errors > 0) {
  console.log(`❌ 校验失败：${errors} 错误，${warnings} 警告`);
  process.exit(1);
} else {
  console.log(
    `✅ 数据一致性校验通过 (${cards.length} 卡 / ${cases.length} 案 / ${jurors.length} 人 / ${witnesses.length} 证人 / ${commissions.length} 委托)${warnings > 0 ? `，${warnings} 警告` : ''}`,
  );
}
