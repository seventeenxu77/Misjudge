/**
 * 事件系统（12）Pinia store
 *
 * 只管**事件自身状态 + 对话树推进**：局势篇章、flag、法官持续状态、已触发/解锁、
 * 当前 active 事件&节点、节点封锁。
 *
 * 跨 store 的资源结算（改舆论/压力/钱/暴露、给委托/卡）由 orchestrator 编排，
 * orchestrator 调本 store 的 setFlag/addStatus/unlockEvent/lockNode 等做"事件内"部分。
 * 守"跨 store 走 orchestrator"铁律——本 store 不 import 别的业务 store。
 *
 * 设计见 systems/12_事件与每日内参.md。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  EventChapter,
  EventState,
  GameEvent,
  EventNode,
  JudgeStatusKey,
} from '@/types';
import { EVENT_CHAPTER_LABELS } from '@/types';
import { getEventById } from '@/data/loader';

function createInitialEventState(): EventState {
  return {
    chapter: 0,
    chapterProgress: 0,
    firedEventIds: [],
    flags: {},
    statuses: [],
    unlockedEventIds: [],
    scheduledEvents: [],
    lockedNodes: [],
    activeEventId: null,
    activeNodeKey: null,
  };
}

export const useEventStore = defineStore('event', () => {
  const state = ref<EventState>(createInitialEventState());

  // ───── Getters ─────
  const chapter = computed<EventChapter>(() => state.value.chapter);
  const chapterLabel = computed(() => EVENT_CHAPTER_LABELS[state.value.chapter]);
  const activeEvent = computed<GameEvent | null>(() =>
    state.value.activeEventId != null
      ? getEventById(state.value.activeEventId) ?? null
      : null,
  );
  const activeNode = computed<EventNode | null>(() => {
    const ev = activeEvent.value;
    const key = state.value.activeNodeKey;
    if (!ev || !key) return null;
    return ev.nodes[key] ?? null;
  });
  const hasActiveEvent = computed(() => state.value.activeEventId != null);
  const statuses = computed(() => state.value.statuses);

  function hasFlag(flag: string, value = 1): boolean {
    return (state.value.flags[flag] ?? 0) === value;
  }
  function hasStatus(key: JudgeStatusKey): boolean {
    return state.value.statuses.some((s) => s.status === key);
  }
  function isNodeLocked(node: string): boolean {
    return state.value.lockedNodes.includes(node);
  }

  // ───── 事件内 mutation（被 orchestrator effect 结算调用）─────
  function setFlag(flag: string, value: number): void {
    state.value.flags[flag] = value;
  }
  /** 挂一个法官持续状态；months < 0 = 永久；已有同 key 取较长剩余月（刷新） */
  function addStatus(key: JudgeStatusKey, months: number): void {
    const existing = state.value.statuses.find((s) => s.status === key);
    if (existing) {
      existing.monthsLeft = months < 0 ? -1 : Math.max(existing.monthsLeft, months);
    } else {
      state.value.statuses.push({ status: key, monthsLeft: months < 0 ? -1 : months });
    }
  }
  function removeStatus(key: JudgeStatusKey): void {
    state.value.statuses = state.value.statuses.filter((s) => s.status !== key);
  }
  function unlockEvent(eventId: number): void {
    if (!state.value.unlockedEventIds.includes(eventId)) {
      state.value.unlockedEventIds.push(eventId);
    }
  }
  /** [延时因果] N 月后自动弹 eventId（防重：已排期 / 已触发则跳过） */
  function scheduleEvent(eventId: number, afterMonths: number): void {
    if (state.value.firedEventIds.includes(eventId)) return;
    if (state.value.scheduledEvents.some((s) => s.eventId === eventId)) return;
    state.value.scheduledEvents.push({ eventId, monthsLeft: Math.max(1, afterMonths) });
  }
  function lockNode(node: string): void {
    if (!state.value.lockedNodes.includes(node)) state.value.lockedNodes.push(node);
  }
  function unlockNode(node: string): void {
    state.value.lockedNodes = state.value.lockedNodes.filter((n) => n !== node);
  }

  // ───── 对话树推进 ─────
  /** 弹出一个事件：设 active + entry 节点 + 标记已触发 */
  function fireEvent(eventId: number): void {
    const ev = getEventById(eventId);
    if (!ev) return;
    state.value.activeEventId = eventId;
    state.value.activeNodeKey = ev.entry ?? 'start';
    if (!state.value.firedEventIds.includes(eventId)) {
      state.value.firedEventIds.push(eventId);
    }
  }
  /** 跳到下一节点（key）或结束事件（key=null → 清 active） */
  function gotoNode(key: string | null): void {
    if (key == null) {
      state.value.activeEventId = null;
      state.value.activeNodeKey = null;
    } else {
      state.value.activeNodeKey = key;
    }
  }

  // ───── 局势 / 月度 ─────
  /** 篇章推进（单向 +1，封顶 4；玩家不可逆） */
  function advanceChapter(): void {
    if (state.value.chapter < 4) {
      state.value.chapter = (state.value.chapter + 1) as EventChapter;
      state.value.chapterProgress = 0;
    }
  }
  /**
   * 月度 tick：status 递减到期 + 篇章进度推进。
   * @param monthsPerChapter 每多少月推进 1 篇章（balance）
   * @returns chapterAdvanced 本月是否跨入新篇章（调度层据此弹篇章过场事件）
   */
  function monthlyTick(monthsPerChapter: number): { chapterAdvanced: boolean; dueEventIds: number[] } {
    // status 递减（-1 永久不动；到 0 移除）
    for (const s of state.value.statuses) {
      if (s.monthsLeft > 0) s.monthsLeft -= 1;
    }
    state.value.statuses = state.value.statuses.filter((s) => s.monthsLeft !== 0);
    // 延时事件队列递减；monthsLeft<=0 出队 → 返回给调度层 fire
    const dueEventIds: number[] = [];
    for (const ev of state.value.scheduledEvents) ev.monthsLeft -= 1;
    state.value.scheduledEvents = state.value.scheduledEvents.filter((ev) => {
      if (ev.monthsLeft <= 0) {
        dueEventIds.push(ev.eventId);
        return false;
      }
      return true;
    });
    // 篇章进度
    let chapterAdvanced = false;
    state.value.chapterProgress += 1;
    if (state.value.chapterProgress >= monthsPerChapter && state.value.chapter < 4) {
      advanceChapter();
      chapterAdvanced = true;
    }
    return { chapterAdvanced, dueEventIds };
  }

  function reset(): void {
    state.value = createInitialEventState();
  }

  return {
    state,
    chapter,
    chapterLabel,
    activeEvent,
    activeNode,
    hasActiveEvent,
    statuses,
    hasFlag,
    hasStatus,
    isNodeLocked,
    setFlag,
    addStatus,
    removeStatus,
    unlockEvent,
    scheduleEvent,
    lockNode,
    unlockNode,
    fireEvent,
    gotoNode,
    advanceChapter,
    monthlyTick,
    reset,
  };
});
