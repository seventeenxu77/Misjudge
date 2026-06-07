/**
 * 第三幕终局威胁收口（task49）—— 纯逻辑层。
 *
 * 前两幕积累的 flag → 终局庭审的控方证人名单 + 庇护名单 + 敌对陪审员净增减。
 * 你越树敌（招供的女仆 / 入狱的记者 / 倒戈的军方…），控方证人越多、铁票越多；
 * 你越布局庇护（做局陪审团 / 军方施压 / 黑帮相助…），压力越小。
 * 映射表 / 数值均为数据驱动（开放数值，打表可调）。
 */
import { FINAL_HOSTILE_DELTA_MIN, FINAL_HOSTILE_DELTA_MAX } from '../data/balance';

interface ThreatEntry {
  flag: string;
  witness: string; // 出庭指证你的证人（叙事展示）
}
interface ShieldEntry {
  flag: string;
  desc: string; // 庇护描述（叙事展示）
}

/** 坏 flag → 控方证人（每个 +1 敌对铁票） */
const THREAT_TABLE: ThreatEntry[] = [
  { flag: 'flora_confession', witness: '芙洛拉——招供的女仆，握有你的病情与罪证' },
  { flag: 'flora_imprisoned', witness: '芙洛拉——狱中翻供的女仆' },
  { flag: 'maria_jailed', witness: '玛丽亚——被你构陷入狱的记者' },
  { flag: 'maria_smeared', witness: '玛丽亚——被你抹黑的记者' },
  { flag: 'howard_dead', witness: '霍华德·格兰特命案的目击证人' },
  { flag: 'mafia_hostile', witness: '恩佐·里奇——莫雷蒂家族的账房，留着你的收条' },
  { flag: 'vanderbilt_grudge', witness: '亚瑟·凡德比尔特——怀恨的制药总裁' },
  { flag: 'threatened_sofia', witness: '索菲亚——被你拿软肋威胁的陪审员' },
  { flag: 'military_hostile', witness: '汉默上校——倒戈的军方' },
  { flag: 'diego_grudge', witness: '迪亚哥——握有你病情清单的难民头目' },
];

/** 好 flag → 庇护（每个 -1 敌对） */
const SHIELD_TABLE: ShieldEntry[] = [
  { flag: 'jury_rigged', desc: '陪审团已被你做局' },
  { flag: 'military_shield', desc: '军方为你向法庭施压' },
  { flag: 'mafia_tie', desc: '莫雷蒂家族暗中相助' },
  { flag: 'maria_bought', desc: '玛丽亚已被赎买噤声' },
];

export interface FinalThreats {
  witnesses: string[]; // 控方证人名单（展示）
  shields: string[]; // 庇护名单（展示）
  hostileDelta: number; // 敌对陪审员净增减（clamp 后）
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** flag → 终局威胁收口（控方证人 / 庇护 / 敌对净增减） */
export function resolveFinalThreats(flags: Record<string, number>): FinalThreats {
  const has = (f: string): boolean => (flags[f] ?? 0) !== 0;
  const witnesses: string[] = [];
  const shields: string[] = [];
  let delta = 0;
  for (const t of THREAT_TABLE) {
    if (has(t.flag)) {
      witnesses.push(t.witness);
      delta += 1;
    }
  }
  for (const s of SHIELD_TABLE) {
    if (has(s.flag)) {
      shields.push(s.desc);
      delta -= 1;
    }
  }
  return {
    witnesses,
    shields,
    hostileDelta: clamp(delta, FINAL_HOSTILE_DELTA_MIN, FINAL_HOSTILE_DELTA_MAX),
  };
}
