/**
 * [第三幕] 终局结局判定测试：辩护路线 × 胜负 → 结局 + 路线 gate。
 * 跑：pnpm --dir game exec tsx scripts/test-ending.ts
 */
import { resolveEnding, availableStrategies } from '../src/systems/ending';

let ok = true;
function check(label: string, cond: boolean): void {
  console.log(`  ${cond ? '✅' : '❌'} ${label}`);
  if (!cond) ok = false;
}

// ── 判定表：路线 × 胜负 → 结局 ──
check('认罪+赢 → E(final_trial)', resolveEnding('plea', true) === 'final_trial');
check('认罪+输 → E(final_trial)', resolveEnding('plea', false) === 'final_trial');
check('否认+赢 → F(acquitted)', resolveEnding('deny', true) === 'acquitted');
check('否认+输 → E(final_trial)', resolveEnding('deny', false) === 'final_trial');
check('拖人下水+赢 → G(witness_protection)', resolveEnding('turn_witness', true) === 'witness_protection');
check('拖人下水+输 → G(witness_protection)', resolveEnding('turn_witness', false) === 'witness_protection');
check('反戈+赢 → H(mutual_destruction)', resolveEnding('counter_attack', true) === 'mutual_destruction');
check('反戈+输 → H(mutual_destruction)', resolveEnding('counter_attack', false) === 'mutual_destruction');

// ── 路线 gate：前置 flag ──
check(
  '无 flag：只有认罪/否认',
  JSON.stringify(availableStrategies({})) === JSON.stringify(['plea', 'deny']),
);
check('欠黑帮 → 解锁拖人下水', availableStrategies({ owe_mafia: 1 }).includes('turn_witness'));
check('军方好感 → 解锁拖人下水', availableStrategies({ military_favor: 1 }).includes('turn_witness'));
check('反腐结仇 → 解锁反戈', availableStrategies({ feud_anticorruption: 1 }).includes('counter_attack'));
check('无把柄 → 无反戈', !availableStrategies({ owe_mafia: 1 }).includes('counter_attack'));

console.log(`\n${ok ? '✅ 终局结局判定测试全通过' : '❌ 有失败项'}`);
