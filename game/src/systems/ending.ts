/**
 * 第三幕终局结局系统 - 纯逻辑层
 *
 * resolveEnding: 辩护路线 × 庭审胜负 → 结局(E/F/G/H)。
 * availableStrategies: 前两幕 flag → 哪些辩护路线可选(前置 gate)。
 * A-D 提前出局(寿命/心脏病/破产/遇刺)走 healthStore.markDead，不经此。
 * 设计见终局判定表 v1。
 */
import type { DefenseStrategy, EndingKind } from '../types';

/** 当前可选的辩护路线（认罪/否认总可选；拖人下水需有同伙；反戈需有把柄） */
export function availableStrategies(flags: Record<string, number>): DefenseStrategy[] {
  const has = (f: string): boolean => (flags[f] ?? 0) !== 0;
  const list: DefenseStrategy[] = ['plea', 'deny'];
  if (has('owe_mafia') || has('military_favor') || has('mafia_favor')) {
    list.push('turn_witness');
  }
  if (has('feud_anticorruption')) {
    list.push('counter_attack');
  }
  return list;
}

/** 终局庭审结局判定：辩护路线 × 是否脱罪 → 结局 */
export function resolveEnding(strategy: DefenseStrategy, acquitted: boolean): EndingKind {
  switch (strategy) {
    case 'plea':
      return 'final_trial'; // E：认罪必入狱（赢只差刑期）
    case 'deny':
      return acquitted ? 'acquitted' : 'final_trial'; // F 无罪 / E 清算
    case 'turn_witness':
      return 'witness_protection'; // G：拖人下水 → 隐居（不论胜负）
    case 'counter_attack':
      return 'mutual_destruction'; // H：反戈 → 两败俱伤
  }
}
