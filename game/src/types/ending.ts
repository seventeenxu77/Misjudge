/**
 * 第三幕终局结局系统 - 类型定义
 *
 * 结局 = 提前出局(A-E 死法) + 终局庭审分流(E-H)。
 * 设计见 systems/主线剧情蓝图.md §五结局分支 + 终局判定表 v1。
 */
import type { DeathReason } from './health';

/** 终局庭审的辩护路线（开庭前 4 选 1，做成密约式入口） */
export type DefenseStrategy = 'plea' | 'deny' | 'turn_witness' | 'counter_attack';

export const DEFENSE_STRATEGY_LABELS: Record<DefenseStrategy, string> = {
  plea: '认罪求情',
  deny: '全盘否认',
  turn_witness: '拖人下水',
  counter_attack: '反戈一击',
};

/**
 * 结局类型：A-E 复用死法(DeathReason)，F-H 为非死亡结局。
 * A lifespan 寿终 / B heart_attack 心衰 / C bankruptcy 破产 / D assassinated 遇刺 /
 * E final_trial 最终审判清算 / F acquitted 无罪释放 / G witness_protection 证人保护 /
 * H mutual_destruction 鱼死网破
 */
export type EndingKind =
  | DeathReason
  | 'acquitted'
  | 'witness_protection'
  | 'mutual_destruction';

/** 该结局是否为"死亡"（A-E 走死亡画面；F-H 活着但游戏结束） */
export function isDeathEnding(kind: EndingKind): boolean {
  return (
    kind === 'lifespan' ||
    kind === 'heart_attack' ||
    kind === 'bankruptcy' ||
    kind === 'assassinated' ||
    kind === 'final_trial'
  );
}
