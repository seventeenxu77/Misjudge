/**
 * 事件系统（12）- 触发选择纯函数
 *
 * 给定 eventStore 状态 + 上下文，选出该触发哪个事件。纯函数（随机数由调用方传入），
 * 便于 test 脚本验证。orchestrator 的 tickEventsMonthly 调用。
 * 设计见 systems/12_事件与每日内参.md。
 */

import type { EventState, GameEvent } from '@/types';
import { events as allEvents } from '@/data/loader';

/** 该事件当前是否可触发：未触发过 + 篇章匹配 + 前置 flag 满足 */
function isEligible(e: GameEvent, st: EventState): boolean {
  if (st.firedEventIds.includes(e.id)) return false;
  const ch = st.chapter;
  if ((e.chapterMin ?? 0) > ch || ch > (e.chapterMax ?? 4)) return false;
  if (e.requireFlags) {
    for (const [k, v] of Object.entries(e.requireFlags)) {
      if ((st.flags[k] ?? 0) !== v) return false;
    }
  }
  return true;
}

/**
 * 数值驱动：暴露达标时返回一个 numeric 事件 id（第一步：任一组织暴露 >= threshold）。
 * 无可触发 → null。
 */
export function pickNumericEvent(
  st: EventState,
  maxExposure: number,
  threshold: number,
): number | null {
  if (maxExposure < threshold) return null;
  const cand = allEvents.filter((e) => e.trigger.kind === 'numeric' && isEligible(e, st));
  return cand[0]?.id ?? null;
}

/**
 * 随机·局势加权：当前篇章可触发的 random 事件按 weight 抽一个。
 * @param rand 0-1 随机数（调用方传 Math.random()）
 */
export function pickRandomEvent(st: EventState, rand: number): number | null {
  const cand = allEvents.filter((e) => e.trigger.kind === 'random' && isEligible(e, st));
  if (cand.length === 0) return null;
  const weightOf = (e: GameEvent): number =>
    e.trigger.kind === 'random' ? e.trigger.weight : 0;
  const total = cand.reduce((s, e) => s + weightOf(e), 0);
  if (total <= 0) return null;
  let roll = rand * total;
  for (const e of cand) {
    roll -= weightOf(e);
    if (roll < 0) return e.id;
  }
  return cand[cand.length - 1]?.id ?? null;
}

/**
 * 案件绑定：某案件开庭前(pre) / 结算后(post) 触发对应事件。
 * 命中第一个可触发的（同一案件同一时点一般只配一个）；无 → null。
 */
export function pickCaseEvent(
  st: EventState,
  caseId: number,
  when: 'pre' | 'post',
): number | null {
  const cand = allEvents.filter(
    (e) =>
      e.trigger.kind === 'case' &&
      e.trigger.caseId === caseId &&
      e.trigger.when === when &&
      isEligible(e, st),
  );
  return cand[0]?.id ?? null;
}

/**
 * [刺杀法官 M3'] 民愤档位提示事件：按 tier 命中第一个 grudge 触发事件。
 * 故意**不查 firedEventIds / 篇章**——这是重复触发的提示（民愤每升一档就再提醒一次）。无 → null。
 */
export function pickGrudgeEvent(tier: 1 | 2 | 3): number | null {
  const cand = allEvents.filter(
    (e) => e.trigger.kind === 'grudge' && e.trigger.tier === tier,
  );
  return cand[0]?.id ?? null;
}
