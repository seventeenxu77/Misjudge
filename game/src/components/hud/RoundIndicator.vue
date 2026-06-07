<script setup lang="ts">
defineProps<{
  current: number
  max: number
}>()
</script>

<template>
  <div class="round-indicator">
    <span class="label">回合</span>
    <span class="value">{{ current }} / {{ max }}</span>
  </div>
</template>

<style scoped>
.round-indicator {
  display: inline-flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.5rem 1rem;
  background: #2d2a26;
  color: #f0e6d6;
  border: 1px solid #5a4f42;
  border-radius: 4px;
  font-family: 'Courier New', monospace;
}
.label {
  font-size: 0.85rem;
  color: #b0a796;
}
.value {
  font-size: 1.4rem;
  font-weight: bold;
  letter-spacing: 0.05em;
}
</style>
