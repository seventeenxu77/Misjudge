<script setup lang="ts">
/**
 * Modifier 队列显示 — paper-noir M5 重写
 *
 * 显示精神亢奋等效果叠加的 multiplier token 队列（FIFO 消耗）。
 * 紧凑形式适配 action-area 200px 宽度，无 token 时显示占位减低视觉权重。
 */
defineProps<{
  tokens: number[]
}>()
</script>

<template>
  <div class="modifier-queue" :class="{ active: tokens.length > 0 }">
    <span class="label">效果队列</span>
    <div class="tokens">
      <span v-if="tokens.length === 0" class="empty">—</span>
      <span v-for="(t, i) in tokens" :key="i" class="token">×{{ t }}</span>
    </div>
  </div>
</template>

<style scoped>
.modifier-queue {
  width: 100%;
  padding: 4px 8px;
  border: var(--border-thin);
  background: var(--paper-bg);
  font-family: var(--font-mono);
  color: var(--ink-black);
  font-size: var(--font-size-xs);
  display: flex;
  align-items: center;
  gap: 6px;
}
.modifier-queue.active {
  border-color: var(--accent-amber);
  background: var(--paper-white);
}
.label {
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
  font-size: 10px;
  letter-spacing: 0.05em;
  flex-shrink: 0;
}
.tokens {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
  flex: 1;
  justify-content: flex-end;
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
}
.token {
  background: var(--accent-amber);
  color: var(--paper-white);
  padding: 1px 5px;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-xs);
  line-height: 1.2;
}
</style>
