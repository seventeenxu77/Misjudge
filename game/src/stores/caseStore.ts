/**
 * 案件 Pinia store
 *
 * 管理：activeCases（已受理）/ pendingCases（候选）/ completedCases（已结算）+ 当前月份。
 * 跨 store 联动（resolveCurrentCase 在心脏病触发时的强制判负）走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  ActiveCase,
  Case,
  CaseResolution,
  Verdict,
} from '@/types';
import { cases as casesData } from '@/data/loader';
import { CASE_MAX_PARALLEL } from '@/data/balance';
import * as caseSys from '@/systems/case';

export interface CalendarEntry {
  caseId: number;
  color: string;
  title: string;
  difficulty: 'normal' | 'medium' | 'boss';
}

export const useCaseStore = defineStore('case', () => {
  // ───── State ─────
  const activeCases = ref<ActiveCase[]>([]);
  const pendingCases = ref<Case[]>([]);
  const completedCases = ref<CaseResolution[]>([]);
  const currentMonth = ref<number>(1);
  /** 最近一次 advanceToNextMonth 产出的结算列表，供月度大厅展示 */
  const lastResolutions = ref<CaseResolution[]>([]);
  /** 被赎买的案件 id 集合（该案件下一轮庭审舆论卡牌 ×0.5，审完即清） */
  const ransomedCaseIds = ref<Set<number>>(new Set());
  /** [庭前探案] 各案件已收集的证物卡模板 id（caseId → [cardId]）；案件结算时清理 */
  const collectedCards = ref<Record<number, number[]>>({});

  // ───── Getters ─────

  /** 当前月份哪个 active case 该开庭？（按 scheduledTrialMonths 匹配 + 本月未审过） */
  const currentTrialCase = computed<ActiveCase | undefined>(() =>
    activeCases.value.find(
      (ac) =>
        ac.scheduledTrialMonths.includes(currentMonth.value) &&
        !ac.completedTrials.some((t) => t.trialMonth === currentMonth.value),
    ),
  );

  /** 本月所有待开庭的 active case（含多月案件、并行案件） */
  const currentMonthPendingTrials = computed<ActiveCase[]>(() =>
    activeCases.value.filter(
      (ac) =>
        ac.scheduledTrialMonths.includes(currentMonth.value) &&
        !ac.completedTrials.some((t) => t.trialMonth === currentMonth.value),
    ),
  );

  /** 本月已审过的 active case（多月案件的中间月） */
  const currentMonthDoneTrials = computed<ActiveCase[]>(() =>
    activeCases.value.filter((ac) =>
      ac.completedTrials.some((t) => t.trialMonth === currentMonth.value),
    ),
  );

  /** 月份能否推进：本月所有应开庭案件都已审完 */
  const canAdvanceMonth = computed(
    () => currentMonthPendingTrials.value.length === 0,
  );

  /**
   * 是否还能受理新案件（用于 UI 整体 disable）。
   * 规则与 caseSys.canAcceptNewCase 对齐：Boss active 阻塞 + 并行上限。
   */
  const canAcceptMore = computed(() => {
    if (caseSys.hasActiveBossCase(activeCases.value)) return false;
    return activeCases.value.length < CASE_MAX_PARALLEL;
  });

  /** 日历 UI 用：返回各月份的占用 / 颜色信息（active + completed 都计入） */
  const calendarEntries = computed<Map<number, CalendarEntry[]>>(() => {
    const map = new Map<number, CalendarEntry[]>();
    for (const ac of activeCases.value) {
      for (const m of ac.scheduledTrialMonths) {
        const entry: CalendarEntry = {
          caseId: ac.case.id,
          color: ac.case.uiColor ?? '#999',
          title: ac.case.title,
          difficulty: ac.case.difficulty,
        };
        const arr = map.get(m);
        if (arr) arr.push(entry);
        else map.set(m, [entry]);
      }
    }
    return map;
  });

  /** 日历上最大需要展示的月份（取所有 active case scheduledTrialMonths 的最大值，至少 currentMonth+1） */
  const calendarMaxMonth = computed<number>(() => {
    let max = currentMonth.value + 1;
    for (const ac of activeCases.value) {
      for (const m of ac.scheduledTrialMonths) {
        if (m > max) max = m;
      }
    }
    return max;
  });

  // ───── Actions ─────
  function loadCasesFromData(): void {
    pendingCases.value = casesData.slice();
  }

  function getCase(id: number): Case | undefined {
    const pending = pendingCases.value.find((c) => c.id === id);
    if (pending) return pending;
    const active = activeCases.value.find((ac) => ac.case.id === id);
    if (active) return active.case;
    // 已结算的案件查 casesData 兜底（completed 只存 CaseResolution）
    return casesData.find((c) => c.id === id);
  }

  function acceptPendingCase(caseId: number): void {
    const idx = pendingCases.value.findIndex((c) => c.id === caseId);
    if (idx < 0) return;
    const c = pendingCases.value[idx];
    const validation = caseSys.canAcceptNewCase(activeCases.value, c);
    if (!validation.allowed) {
      console.warn(
        `[caseStore] 无法受理案件 #${caseId}: ${validation.reason}`,
      );
      return;
    }
    const ac = caseSys.acceptCase(c, currentMonth.value);
    activeCases.value.push(ac);
    pendingCases.value.splice(idx, 1);
  }

  function recordTrialResult(v: Verdict): void {
    const current = currentTrialCase.value;
    if (!current) return;
    current.completedTrials.push({
      trialMonth: currentMonth.value,
      verdict: v.result,
      guiltyVotes: v.guiltyVotes,
      innocentVotes: v.innocentVotes,
    });
  }

  /**
   * 月份推进 +1，结算到期的案件。
   * 返回本次推进刚结算的 CaseResolution 列表（用于月度结算面板）。
   */
  function advanceToNextMonth(): CaseResolution[] {
    currentMonth.value += 1;
    const { newActiveCases, casesToResolve } = caseSys.advanceMonth(
      activeCases.value,
    );
    activeCases.value = newActiveCases;
    const justResolved: CaseResolution[] = [];
    for (const ac of casesToResolve) {
      const res = caseSys.resolveCase(ac);
      completedCases.value.push(res);
      justResolved.push(res);
      delete collectedCards.value[ac.case.id]; // [庭前探案] 案件结算 → 清本案证物收集
    }
    lastResolutions.value = justResolved;
    return justResolved;
  }

  /** 月度大厅初次进入或玩家确认看完结算后清空，避免重复弹窗 */
  function dismissLastResolutions(): void {
    lastResolutions.value = [];
  }

  /**
   * 扫描 pending 中过期的案件（deadlineMonth < currentMonth）并移除。
   * 返回被移除的案件列表，供 orchestrator 触发"上级批评"压力。
   * 注意：不存档到 expiredCases —— 简单方案下直接丢弃。
   */
  function expirePendingCases(): Case[] {
    const expired: Case[] = [];
    pendingCases.value = pendingCases.value.filter((c) => {
      if (c.deadlineMonth < currentMonth.value) {
        expired.push(c);
        return false;
      }
      return true;
    });
    return expired;
  }

  /**
   * orchestrator 心脏病触发时调用：把当前案件立刻结算（forcedLoss=true）。
   */
  function resolveCurrentCase(opts: { forcedLoss: boolean }): CaseResolution | null {
    const current = currentTrialCase.value;
    if (!current) return null;
    const res = caseSys.resolveCase(current, opts.forcedLoss);
    completedCases.value.push(res);
    const idx = activeCases.value.indexOf(current);
    if (idx >= 0) activeCases.value.splice(idx, 1);
    delete collectedCards.value[current.case.id]; // [庭前探案] 心脏病强制结算 → 清本案证物收集
    return res;
  }

  // ───── [庭前探案] 证物卡收集 ─────
  /** grantCard 结算调用：把一张证物卡 id 记到某案件的收集列表（去重） */
  function addCollectedCard(caseId: number, cardId: number): void {
    const list = collectedCards.value[caseId] ?? [];
    if (!list.includes(cardId)) {
      collectedCards.value[caseId] = [...list, cardId];
    }
  }

  /** 取某案件已收集的证物卡 id（起庭合并用）；无则空数组 */
  function getCollectedCards(caseId: number): number[] {
    return collectedCards.value[caseId] ?? [];
  }

  return {
    activeCases,
    pendingCases,
    completedCases,
    currentMonth,
    lastResolutions,
    ransomedCaseIds,
    collectedCards,
    addCollectedCard,
    getCollectedCards,
    currentTrialCase,
    currentMonthPendingTrials,
    currentMonthDoneTrials,
    canAdvanceMonth,
    canAcceptMore,
    calendarEntries,
    calendarMaxMonth,
    loadCasesFromData,
    getCase,
    acceptPendingCase,
    recordTrialResult,
    advanceToNextMonth,
    dismissLastResolutions,
    expirePendingCases,
    resolveCurrentCase,
  };
});
