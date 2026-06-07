/**
 * [第三幕49] 终局威胁收口测试：flag → 控方证人 / 庇护 / 敌对净增减。
 * 跑：pnpm --dir game exec tsx scripts/test-finalTrial.ts
 */
import { resolveFinalThreats } from '../src/systems/finalTrial';

let ok = true;
function check(label: string, cond: boolean): void {
  console.log(`  ${cond ? '✅' : '❌'} ${label}`);
  if (!cond) ok = false;
}

// ── 无 flag：无证人无庇护、0 增减 ──
const empty = resolveFinalThreats({});
check('无 flag → 无证人', empty.witnesses.length === 0);
check('无 flag → 无庇护', empty.shields.length === 0);
check('无 flag → delta 0', empty.hostileDelta === 0);

// ── 单坏 flag → 1 证人 +1 ──
const flora = resolveFinalThreats({ flora_confession: 1 });
check('flora_confession → 1 证人', flora.witnesses.length === 1);
check('flora_confession → delta +1', flora.hostileDelta === 1);

// ── 单好 flag → 1 庇护 -1 ──
const rig = resolveFinalThreats({ jury_rigged: 1 });
check('jury_rigged → 1 庇护', rig.shields.length === 1);
check('jury_rigged → delta -1', rig.hostileDelta === -1);

// ── 混合 3 坏 2 好 → +1 ──
const mix = resolveFinalThreats({
  flora_confession: 1, maria_jailed: 1, mafia_hostile: 1, // +3
  jury_rigged: 1, military_shield: 1, // -2
});
check('混合 3坏2好 → 3 证人', mix.witnesses.length === 3);
check('混合 3坏2好 → 2 庇护', mix.shields.length === 2);
check('混合 3坏2好 → delta +1', mix.hostileDelta === 1);

// ── clamp 上界：8 坏 flag → +3 封顶 ──
const allBad = resolveFinalThreats({
  flora_confession: 1, maria_jailed: 1, howard_dead: 1, mafia_hostile: 1,
  vanderbilt_grudge: 1, threatened_sofia: 1, military_hostile: 1, diego_grudge: 1,
});
check('8 坏 flag → 8 证人', allBad.witnesses.length === 8);
check('8 坏 flag → delta clamp +3', allBad.hostileDelta === 3);

// ── clamp 下界：4 好 flag → -2 封底 ──
const allShield = resolveFinalThreats({
  jury_rigged: 1, military_shield: 1, mafia_tie: 1, maria_bought: 1,
});
check('4 好 flag → 4 庇护', allShield.shields.length === 4);
check('4 好 flag → delta clamp -2', allShield.hostileDelta === -2);

// ── flag value 0 不算 ──
check('flag=0 不触发', resolveFinalThreats({ flora_confession: 0 }).witnesses.length === 0);

console.log(`\n${ok ? '✅ 终局威胁收口测试全通过' : '❌ 有失败项'}`);
