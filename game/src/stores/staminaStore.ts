/**
 * 体力 Pinia store（10 体力与行动点）。
 *
 * 大厅「行动半径」：体力只由地图节点间移动消耗，节点内业务不消耗。
 * 仅持有自身状态（current / max / currentNode），**不直接 import 其他 store**——
 * 休假（-压力 + 回满）、月末传送 + 恢复等跨 store 联动全部走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type { NodeId } from '@/types/map';
import {
  MOVE_COST_MATRIX,
  STAMINA_MAX,
  STAMINA_MONTHLY_RECOVER,
  STAMINA_TAXI_PRICE_PER_POINT,
} from '@/data/balance';

export const useStaminaStore = defineStore('stamina', () => {
  // ───── State ─────
  const current = ref(STAMINA_MAX);
  const max = ref(STAMINA_MAX);
  /** 玩家当前所在节点（月初默认宅邸） */
  const currentNode = ref<NodeId>('residence');

  // ───── Getters ─────
  /** 体力进度条百分比（0-100，本地派生） */
  const percent = computed(() =>
    max.value > 0 ? Math.round((current.value / max.value) * 100) : 0,
  );

  // ───── Actions ─────

  /** [15 🦿四肢改造] 按减免系数折算走路消耗并取整（1=无改造；0.5=钛合金骨骼 −50%）。最小 base 10×0.5=5，不到 0。 */
  function applyWalkCost(base: number, discountFactor: number): number {
    return Math.round(base * discountFactor);
  }

  /**
   * 查询从当前节点到目标节点是否走得起 + 消耗（纯查询，不改状态）。
   * 同节点 = 0 消耗、永远可达（自由重进）。
   */
  function canReach(to: NodeId, discountFactor = 1): { reachable: boolean; cost: number } {
    if (to === currentNode.value) return { reachable: true, cost: 0 };
    const cost = applyWalkCost(MOVE_COST_MATRIX[currentNode.value][to], discountFactor);
    return { reachable: current.value >= cost, cost };
  }

  /**
   * 移动到目标节点：扣体力 + 更新 currentNode。
   * 体力不足则不移动（success:false）。
   */
  function move(to: NodeId, discountFactor = 1): { success: boolean; cost: number; remaining: number } {
    const { reachable, cost } = canReach(to, discountFactor);
    if (!reachable) return { success: false, cost, remaining: current.value };
    current.value -= cost;
    currentNode.value = to;
    return { success: true, cost, remaining: current.value };
  }

  /** 体力回满（休假复用）。 */
  function resetToMax(): void {
    current.value = max.value;
  }

  /** 月度恢复 +STAMINA_MONTHLY_RECOVER（封顶 max，余值累加不清零）。 */
  function monthlyRecover(): void {
    current.value = Math.min(max.value, current.value + STAMINA_MONTHLY_RECOVER);
  }

  /** 静默传送回宅邸（月末复用，不扣体力）。 */
  function forceReturnHome(): void {
    currentNode.value = 'residence';
  }

  /** 打车到目标节点的车费（移动消耗 × 单价）；同节点 = 0。纯查询，不扣钱。 */
  function taxiFare(to: NodeId): number {
    if (to === currentNode.value) return 0;
    return MOVE_COST_MATRIX[currentNode.value][to] * STAMINA_TAXI_PRICE_PER_POINT;
  }

  /** 打车移动：只切换所在节点、不扣体力（车费由 orchestrator 扣钱）。 */
  function teleport(to: NodeId): void {
    currentNode.value = to;
  }

  /** 重置（重开 / bootstrap）。 */
  function reset(): void {
    current.value = STAMINA_MAX;
    max.value = STAMINA_MAX;
    currentNode.value = 'residence';
  }

  return {
    current,
    max,
    currentNode,
    percent,
    canReach,
    move,
    taxiFare,
    teleport,
    resetToMax,
    monthlyRecover,
    forceReturnHome,
    reset,
  };
});
