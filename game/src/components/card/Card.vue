<script setup lang="ts">
/**
 * 卡牌 — paper-noir dd.html 迭代版（D4）
 *
 * 两种模式：
 *   ▸ 普通（手牌）：130×190 + hover translateY(-25px) + 红阴影 + 弹性缓动
 *   ▸ compact（证物桌）：100×140 + 接受父级注入的 `--base-tf` CSS 变量（rotate+translate）
 *     hover 时叠加 `var(--base-tf) translateY(-15px) scale(1.05)`，仍然保留旋转散开姿态
 *
 * 三段结构：header(name + 可选 side+type badge) / desc(效果简述) / cost(底部黑/红条)
 *
 * 状态：
 * - playable（false 半透明禁用，true 可点击）
 * - selected（被选中后边框变 amber）
 * - showSideBadge（证物桌出现的牌显示「原告/被告/法官」标签）
 * - compact（证物桌模式，100×140 + --base-tf）
 */
import { computed } from 'vue'
import type { Card } from '@/types'

const props = defineProps<{
  card: Card
  playable?: boolean
  selected?: boolean
  showSideBadge?: boolean
  compact?: boolean
}>()

defineEmits<{
  (e: 'click'): void
}>()

const sideClass = computed(() => {
  switch (props.card.side) {
    case '原告':
      return 'side-prosecutor'
    case '被告':
      return 'side-defense'
    case '法官':
      return 'side-judge'
  }
})

const effectSummary = computed(() => {
  const e = props.card.effect
  switch (e.kind) {
    case 'leaning':
      return `${e.targetKind} ${e.delta > 0 ? '+' : ''}${e.delta} 倾向`
    case 'witness':
      return `证词 ${e.delta > 0 ? '+' : ''}${e.delta}`
    case 'buff':
      return `施加 [${e.buff.kind}] buff`
    case 'remove':
      return `移除目标牌`
    case 'push_modifier':
      return `下 ${e.multiplierToken} 张 ×2`
    case 'interrogate':
      return `证人 ${e.hpDelta > 0 ? '+' : ''}${e.hpDelta} HP`
    case 'move':
      return `移动 ${e.maxSteps} 格`
    case 'procedure':
      return e.ruling === 'objected' ? '驳回质询' : '准予加重'
  }
})

const costText = computed(() => {
  const c = props.card.cost
  if (c.type === '免费') return '免费'
  return `${c.amount} ${c.type}`
})

const costIsAuthority = computed(() => props.card.cost.type === '权威')
</script>

<template>
  <div
    class="card"
    :class="[
      sideClass,
      { playable, selected, disabled: playable === false, compact },
    ]"
    @click="playable !== false && $emit('click')"
  >
    <!-- 顶部：名称 + 角标 -->
    <div class="card-header">
      <span v-if="showSideBadge" class="side-badge" :class="sideClass">
        {{ card.side }}
      </span>
      <span class="card-name">{{ card.name }}</span>
      <span v-if="!compact" class="type-badge">{{ card.type }}</span>
    </div>

    <!-- 中部：效果简述 + 完整描述 -->
    <div class="card-body">
      <div class="card-effect">{{ effectSummary }}</div>
      <div v-if="!compact" class="card-desc">{{ card.description }}</div>
    </div>

    <!-- 底部：cost 标签 -->
    <div class="card-cost" :class="{ 'cost-authority': costIsAuthority }">
      {{ costText }}
    </div>
  </div>
</template>

<style scoped>
/* ── 卡牌外壳 ── */
.card {
  width: var(--card-width);
  height: var(--card-height);
  border: 4px solid var(--ink-black);
  background: var(--paper-white);
  color: var(--ink-black);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
  font-family: var(--font-mono);
  font-size: var(--font-size-xs);
  cursor: default;
  user-select: none;
  transition: all var(--transition-bouncy);
  transform-origin: 50% 100%;
  flex-shrink: 0;
  position: relative;
}

/* ── compact 模式（证物桌） ── */
.card.compact {
  width: var(--card-played-width);
  height: var(--card-played-height);
  padding: 8px;
  background: var(--paper-white);
  box-shadow: 4px 4px 0px rgba(0, 0, 0, 0.2);
  /* --base-tf 由父级 inline style 注入 (rotate + translate) */
  transform: var(--base-tf, none);
}

/* ── 三种 side 的左边框色调 ── */
.card.side-prosecutor {
  border-left-color: var(--accent-red);
}
.card.side-defense {
  border-left-color: var(--accent-green);
}
.card.side-judge {
  /* 法官牌：保持纯黑边 */
}

/* ── 普通模式 hover（手牌） ── */
.card.playable {
  cursor: pointer;
}
.card.playable:hover {
  transform: translateY(-25px);
  box-shadow: 8px 8px 0px rgba(193, 41, 46, 0.8);
  border-color: var(--accent-red);
  z-index: 10;
}
/* 选中：scale(2) 放大让玩家看清；用 transform-origin 50% 100% 让卡牌沿底端向上展开，
   不影响 hover 的 transform-origin。transition 由 .card 基类的 var(--transition-bouncy) 提供，
   取消选中时自动平滑回到原态。 */
.card.selected {
  border-color: var(--accent-amber);
  outline: 2px solid var(--accent-amber);
  outline-offset: -6px;
  transform: translateY(-30px) scale(2);
  box-shadow: 4px 4px 0px rgba(184, 134, 11, 0.75);
  z-index: 100;
  animation: card-selected-pulse 1.4s ease-in-out infinite alternate;
}
@keyframes card-selected-pulse {
  from {
    box-shadow: 4px 4px 0px rgba(184, 134, 11, 0.75);
  }
  to {
    box-shadow: 5px 5px 0px rgba(193, 41, 46, 0.65);
  }
}
/* 选中状态下 hover 不再叠加（避免抖动） */
.card.selected:hover {
  transform: translateY(-30px) scale(2);
}
.card.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* ── compact 模式 hover（证物桌） ── */
.card.compact.playable {
  cursor: pointer;
}
.card.compact.playable:hover {
  transform: var(--base-tf, none) translateY(-15px) scale(1.05);
  box-shadow: 8px 8px 0px rgba(193, 41, 46, 0.8);
  border-color: var(--accent-red);
  z-index: 10;
}

/* ── 顶部 header ── */
.card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 2px solid var(--ink-black);
  padding-bottom: 5px;
  gap: 4px;
  flex-wrap: nowrap;
}
.card.compact .card-header {
  padding-bottom: 3px;
  margin-bottom: 4px;
}
.card-name {
  font-size: var(--font-size-md);
  font-weight: 900;
  text-align: center;
  flex: 1;
  letter-spacing: 0.02em;
  line-height: 1.1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.card.compact .card-name {
  font-size: var(--font-size-base);
}
.side-badge {
  font-size: 9px;
  padding: 1px 4px;
  background: var(--ink-black);
  color: var(--paper-white);
  font-weight: var(--font-weight-bold);
}
.side-badge.side-prosecutor {
  background: var(--accent-red);
}
.side-badge.side-defense {
  background: var(--accent-green);
}
.type-badge {
  font-size: 9px;
  color: var(--ink-graphite);
  border: 1px solid var(--ink-black);
  padding: 0 3px;
  background: var(--paper-white);
  white-space: nowrap;
}

/* ── 中部 body ── */
.card-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow: hidden;
  padding: 4px 0;
}
.card.compact .card-body {
  padding: 0;
  gap: 0;
}
.card-effect {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--accent-red-dark);
  text-align: center;
  line-height: 1.3;
}
.card.compact .card-effect {
  font-size: var(--font-size-sm);
  color: var(--accent-red-dark);
  line-height: 1.4;
  font-weight: 900;
}
.card-desc {
  font-size: 11px;
  color: var(--ink-graphite);
  line-height: 1.4;
  text-align: center;
  overflow: hidden;
}

/* ── 底部 cost 标签（dd.html 风格：黑底白字小条） ── */
.card-cost {
  text-align: center;
  font-weight: 900;
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 5px 0;
  font-size: var(--font-size-base);
  border: 2px solid var(--ink-black);
  margin-top: auto;
}
.card.compact .card-cost {
  padding: 3px 0;
  font-size: var(--font-size-sm);
  border-width: 1px;
}
.card-cost.cost-authority {
  background: var(--accent-red);
  border-color: var(--accent-red);
}
</style>
