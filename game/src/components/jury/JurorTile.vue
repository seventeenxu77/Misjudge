<script setup lang="ts">
/**
 * 陪审员格子 — paper-noir dd.html 迭代版（D5）
 *
 * 视觉（参考 dd.html .juror-slot）：
 *   - aspect-ratio 3/4 + 白底 + 2px 黑边 + 4×4 灰阴影
 *   - 顶部红色图钉 ::before（10×10 圆，黑边，绝对定位 -5px top center）
 *   - nth-child 微旋转（2n: +3°, 3n: -2°, 5n: +1.5°）模仿"档案钉墙"
 *   - hover scale(1.15) rotate(0deg) 弹回正放大 + 红边 + 大阴影
 *   - empty 状态：透明 + 虚线 + 不参与旋转
 *
 * 角标：
 *   - 右上 leaning-badge：当前倾向（base + buff 累加）
 *   - 左下 buff-count：若有 active buff
 *   - 右下 vote 符号：庭审结束后显示陪审员投票
 */
import { computed } from 'vue'
import type { JurorSlot } from '@/types'

const props = defineProps<{
  slot: JurorSlot
  selectable?: boolean
  selected?: boolean
}>()

defineEmits<{
  (e: 'click', jurorId: number): void
}>()

const isEmpty = computed(() => props.slot.juror === null)

const leaningBadgeClass = computed(() => {
  const v = props.slot.currentLeaning
  if (v > 0) return 'danger'
  if (v < 0) return 'safe'
  return ''
})

const leaningBadgeText = computed(() => {
  const v = props.slot.currentLeaning
  return v > 0 ? `+${v}` : `${v}`
})

const buffCount = computed(() => props.slot.appliedBuffs.length)

const voteSymbol = computed(() => {
  switch (props.slot.vote) {
    case 'guilty':
      return '⚖'
    case 'innocent':
      return '○'
    case 'abstain':
      return '·'
    default:
      return ''
  }
})

const shortName = computed(() => {
  if (!props.slot.juror) return ''
  const m = props.slot.juror.name.match(/^陪审员(.)（.+）$/)
  return m ? m[1] : props.slot.juror.name.slice(0, 3)
})

const shortTrait = computed(() => {
  const j = props.slot.juror
  if (!j?.traits || j.traits.length === 0) return '中立'
  return j.traits[0]
})
</script>

<template>
  <div
    class="juror-slot"
    :class="{
      empty: isEmpty,
      active: selectable && !isEmpty,
      selected,
    }"
    :title="
      slot.juror
        ? `${slot.juror.name} · 倾向 ${slot.currentLeaning}${
            buffCount > 0 ? ' · ' + buffCount + ' buff' : ''
          }`
        : '空位'
    "
    @click="!isEmpty && selectable && slot.juror && $emit('click', slot.juror.id)"
  >
    <template v-if="!isEmpty && slot.juror">
      <!-- 右上 leaning badge -->
      <div class="leaning-badge" :class="leaningBadgeClass">
        {{ leaningBadgeText }}
      </div>
      <!-- 左上 buff 标记（仅有 buff 时显示） -->
      <div v-if="buffCount > 0" class="buff-badge">●{{ buffCount }}</div>
      <!-- 头像占位 -->
      <div class="juror-photo" />
      <!-- 主体 -->
      <div class="juror-info">
        <strong class="juror-name">{{ shortName }}</strong>
        <small class="juror-trait">{{ shortTrait }}</small>
      </div>
      <!-- 右下 vote（庭审结束后） -->
      <div v-if="voteSymbol" class="vote-symbol" :class="leaningBadgeClass">
        {{ voteSymbol }}
      </div>
    </template>
    <template v-else>
      <span class="empty-text">[空位]</span>
    </template>
  </div>
</template>

<style scoped>
.juror-slot {
  position: relative;
  aspect-ratio: 3 / 4;
  background: var(--paper-white);
  border: 2px solid var(--ink-black);
  padding: 5px 5px 12px 5px;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  text-align: center;
  font-size: var(--font-size-sm);
  box-shadow: 4px 4px 0px rgba(0, 0, 0, 0.15);
  transition: all var(--transition-bouncy);
  cursor: default;
  font-family: var(--font-mono);
}

/* 红色图钉 */
.juror-slot::before {
  content: '';
  position: absolute;
  top: -5px;
  left: 50%;
  transform: translateX(-50%);
  width: 10px;
  height: 10px;
  background: var(--accent-red);
  border-radius: 50%;
  border: 2px solid var(--ink-black);
  z-index: 1;
}

/* nth-child 微旋转（假随机模仿"档案钉墙"） */
.juror-slot:nth-child(2n) {
  transform: rotate(3deg);
}
.juror-slot:nth-child(3n) {
  transform: rotate(-2deg);
}
.juror-slot:nth-child(5n) {
  transform: rotate(1.5deg);
}
.juror-slot:nth-child(7n) {
  transform: rotate(-1deg);
}

/* hover 弹正放大 */
.juror-slot:hover {
  transform: scale(1.15) rotate(0deg) !important;
  z-index: 10;
  box-shadow: 8px 8px 15px rgba(0, 0, 0, 0.3);
  border-color: var(--accent-red);
}

/* empty 状态 */
.juror-slot.empty {
  background: transparent;
  border: 2px dashed rgba(0, 0, 0, 0.2);
  box-shadow: none;
  align-items: center;
  justify-content: center;
  color: rgba(0, 0, 0, 0.4);
  transform: none !important;
  cursor: default;
}
.juror-slot.empty::before {
  display: none;
}
.juror-slot.empty:hover {
  background: rgba(255, 255, 255, 0.4);
  border-color: rgba(0, 0, 0, 0.4);
  transform: scale(1.05) !important;
}

/* active：可点击选目标 */
.juror-slot.active {
  border-color: var(--accent-red);
  cursor: pointer;
}

/* selected：已选中 */
.juror-slot.selected {
  border-color: var(--accent-amber);
  box-shadow: 6px 6px 0px rgba(184, 134, 11, 0.6);
}

/* 头像占位 */
.juror-photo {
  flex: 1;
  background: #f0f0f0;
  border: 1px solid #ddd;
  margin-bottom: 6px;
}

/* 主体信息 */
.juror-info {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
}
.juror-name {
  font-size: var(--font-size-md);
  font-weight: 900;
  line-height: 1;
}
.juror-trait {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  line-height: 1;
}

.empty-text {
  color: var(--ink-mute);
  font-size: var(--font-size-xs);
  font-style: italic;
}

/* 右上 leaning badge */
.leaning-badge {
  position: absolute;
  top: -5px;
  right: -8px;
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 2px 6px;
  font-size: var(--font-size-sm);
  font-weight: 900;
  border: 2px solid var(--ink-black);
  z-index: 2;
  line-height: 1.1;
}
.leaning-badge.danger {
  background: var(--accent-red);
  border-color: var(--accent-red);
}
.leaning-badge.safe {
  background: var(--accent-green);
  border-color: var(--accent-green);
}

/* 左上 buff 标记 */
.buff-badge {
  position: absolute;
  top: -5px;
  left: -5px;
  background: var(--accent-amber);
  color: var(--paper-white);
  padding: 1px 4px;
  font-size: 9px;
  font-weight: var(--font-weight-bold);
  border: 1px solid var(--paper-white);
  z-index: 2;
  line-height: 1.1;
}

/* 右下 vote */
.vote-symbol {
  position: absolute;
  bottom: 2px;
  right: 3px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
  line-height: 1;
  z-index: 2;
}
.vote-symbol.danger {
  color: var(--accent-red);
}
.vote-symbol.safe {
  color: var(--accent-green);
}
</style>
