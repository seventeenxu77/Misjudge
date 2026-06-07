/**
 * 第三幕终局结局 store —— 运行时结局状态。
 *
 * current: 当前结局（A-E 死亡由 healthStore 触发后镜像 / F-H 非死亡庭审分流）。
 *   App.vue 的结局画面显示条件 = healthStore.isDead || endingStore.current。
 * pendingStrategy: 终局庭审庭前选定的辩护路线，verdict 出炉后用于 resolveEnding。
 *
 * 不直接 import 业务 store（守跨 store 铁律）：concludeWithVerdict 由组件把
 * 庭审胜负（acquitted）传入，内部只调 systems/ending 纯函数。
 */
import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { EndingKind, DefenseStrategy } from '@/types';
import { resolveEnding } from '@/systems/ending';

export const useEndingStore = defineStore('ending', () => {
  /** 当前结局；null = 游戏进行中 */
  const current = ref<EndingKind | null>(null);
  /** 终局庭审庭前选定的辩护路线；null = 未进入终局 / 未选 */
  const pendingStrategy = ref<DefenseStrategy | null>(null);

  /** 庭前选辩护路线（暂存，待 verdict 出炉结算） */
  function chooseStrategy(strategy: DefenseStrategy): void {
    pendingStrategy.value = strategy;
  }

  /** 终局庭审出 verdict 后：辩护路线 × 是否脱罪 → 结局（E/F/G/H） */
  function concludeWithVerdict(acquitted: boolean): void {
    if (!pendingStrategy.value) return;
    current.value = resolveEnding(pendingStrategy.value, acquitted);
  }

  /** 直接落一个结局（A-E 死亡镜像 / 非庭审触发的结局留口） */
  function setEnding(kind: EndingKind): void {
    current.value = kind;
  }

  function reset(): void {
    current.value = null;
    pendingStrategy.value = null;
  }

  return {
    current,
    pendingStrategy,
    chooseStrategy,
    concludeWithVerdict,
    setEnding,
    reset,
  };
});
