/**
 * 任务系统（11）- 委托 Pinia store
 *
 * 记录玩家已接的委托（每案最多一个，单选）。接取本身不联动其他业务 store；
 * 庭审方向 / 结算由 orchestrator 读本 store 完成（跨 store 联动走 orchestrator）。
 * 完整设计见 systems/11_任务系统.md。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Commission } from '@/types';
import { commissions as allCommissions, getCommissionsByCaseId } from '@/data/loader';

export const useCommissionStore = defineStore('commission', () => {
  /** 已接委托：caseId → commissionId（每案最多一个 = 单选） */
  const acceptedByCase = ref<Record<number, number>>({});
  /** 已结算报酬的案件（防多月案件每月庭审重复发委托报酬） */
  const settledCaseIds = ref<Set<number>>(new Set());

  /** 某案的全部可接委托（固定人物） */
  function availableForCase(caseId: number): Commission[] {
    return getCommissionsByCaseId(caseId);
  }

  /** 某节点的委托（按 location 过滤；骨架阶段的"发现占位"用） */
  function atLocation(location: string): Commission[] {
    return allCommissions.filter((c) => c.location === location);
  }

  /** 某案已接的委托对象（无则 null）—— 庭审读它定方向 + 结算 */
  function acceptedForCase(caseId: number): Commission | null {
    const id = acceptedByCase.value[caseId];
    if (id === undefined) return null;
    return allCommissions.find((c) => c.id === id) ?? null;
  }

  /** 某委托是否已接 */
  function isAccepted(commissionId: number): boolean {
    return Object.values(acceptedByCase.value).includes(commissionId);
  }

  /** 接取委托（单选：同案已接则替换） */
  function accept(commissionId: number): void {
    const c = allCommissions.find((x) => x.id === commissionId);
    if (!c) return;
    acceptedByCase.value = { ...acceptedByCase.value, [c.caseId]: commissionId };
  }

  /** 放弃某案的委托 */
  function abandon(caseId: number): void {
    const next = { ...acceptedByCase.value };
    delete next[caseId];
    acceptedByCase.value = next;
  }

  /** 该案的委托报酬是否已结算（防多月案件重复发） */
  function isSettled(caseId: number): boolean {
    return settledCaseIds.value.has(caseId);
  }
  /** 标记该案委托报酬已结算 */
  function markSettled(caseId: number): void {
    settledCaseIds.value = new Set(settledCaseIds.value).add(caseId);
  }

  function reset(): void {
    acceptedByCase.value = {};
    settledCaseIds.value = new Set();
  }

  return {
    acceptedByCase,
    availableForCase,
    atLocation,
    acceptedForCase,
    isAccepted,
    accept,
    abandon,
    isSettled,
    markSettled,
    reset,
  };
});
