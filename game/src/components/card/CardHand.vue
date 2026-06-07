<script setup lang="ts">
/**
 * 法官手牌区 — paper-noir dd.html 迭代版（D4）
 * 透明容器，5 张卡牌（130×190）水平居中平铺，gap 20px。
 * padding-top 30px 给 hover translateY(-25px) 留出上浮空间。
 */
import type { CardInstance } from '@/types'
import Card from './Card.vue'

defineProps<{
  hand: CardInstance[]
  playable: boolean
  selectedInstanceId?: number
}>()

defineEmits<{
  (e: 'select', instanceId: number): void
  (e: 'confirm', instanceId: number): void
}>()
</script>

<template>
  <div class="card-hand">
    <div v-if="hand.length === 0" class="empty">（手牌为空）</div>
    <div v-else class="cards">
      <Card
        v-for="inst in hand"
        :key="inst.instanceId"
        :card="inst.card"
        :playable="playable"
        :selected="selectedInstanceId === inst.instanceId"
        @click="$emit('select', inst.instanceId)"
        @dblclick="$emit('confirm', inst.instanceId)"
      />
    </div>
  </div>
</template>

<style scoped>
.card-hand {
  width: 100%;
  display: flex;
  justify-content: center;
  align-items: center;
}
.cards {
  display: flex;
  gap: 20px;
  align-items: flex-end;
  padding: 30px 4px 8px;
}
.empty {
  color: var(--ink-mute);
  font-family: var(--font-mono);
  font-style: italic;
  font-size: var(--font-size-base);
}
</style>
