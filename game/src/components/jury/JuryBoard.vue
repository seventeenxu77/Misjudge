<script setup lang="ts">
/**
 * 陪审团网格 — paper-noir M4 重写
 *
 * 参考稿用 3 列 grid（CSS `grid-template-columns: repeat(3, 1fr)`），
 * 18 个 slot 按 row-major 顺序铺成 3×6 = 18 格。
 * 视觉与数据等价（board 是 JURY_BOARD_ROWS=3 × JURY_BOARD_COLS=6 = 18），
 * 我们直接 flat() 后用 3 列 grid 渲染（参考稿要求 3 列宽度紧凑铺右栏 380px）。
 */
import { computed } from 'vue'
import type { JuryBoard, JurorTrait } from '@/types'
import JurorTile from './JurorTile.vue'

const props = defineProps<{
  board: JuryBoard
  /** 法官选目标时高亮的 juror id 集合 */
  selectableJurorIds?: number[]
  /** trait 群体技目标时高亮匹配 trait 的所有陪审员 */
  selectableTrait?: JurorTrait
  /** 选中态（装饰用） */
  selectedJurorId?: number
}>()

defineEmits<{
  (e: 'select-juror', jurorId: number): void
}>()

const slotsFlat = computed(() => props.board.flat())

function isSelectable(jurorId: number, traits: JurorTrait[]): boolean {
  if (props.selectableJurorIds && props.selectableJurorIds.includes(jurorId)) {
    return true
  }
  if (props.selectableTrait && traits.includes(props.selectableTrait)) {
    return true
  }
  return false
}
</script>

<template>
  <div class="jury-board">
    <JurorTile
      v-for="(slot, idx) in slotsFlat"
      :key="idx"
      :slot="slot"
      :selectable="
        slot.juror !== null && isSelectable(slot.juror.id, slot.juror.traits)
      "
      :selected="slot.juror !== null && selectedJurorId === slot.juror.id"
      @click="$emit('select-juror', $event)"
    />
  </div>
</template>

<style scoped>
.jury-board {
  display: grid;
  grid-template-columns: repeat(var(--jury-grid-cols), 1fr);
  gap: 10px;
  width: 100%;
  /* 不设固定 padding，由父容器（CourtPage #right-zone）控制 */
}
</style>
