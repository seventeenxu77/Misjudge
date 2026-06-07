<script setup lang="ts">
import type { TrialPhase } from '@/types'

defineProps<{
  phase: TrialPhase
}>()
</script>

<template>
  <div class="turn-indicator" :data-phase="phase">
    <span class="label">阶段</span>
    <span class="phase-name">{{ phase }}</span>
  </div>
</template>

<style scoped>
.turn-indicator {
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
.phase-name {
  font-size: 1.1rem;
  font-weight: bold;
}
.turn-indicator[data-phase='原告回合'] .phase-name { color: #ff6b6b; }
.turn-indicator[data-phase='被告回合'] .phase-name { color: #6bcfff; }
.turn-indicator[data-phase='法官回合'] .phase-name { color: #ffd86b; }
.turn-indicator[data-phase='回合结算'] .phase-name { color: #b0a796; }
.turn-indicator[data-phase='庭审结束'] .phase-name { color: #9aff6b; }
</style>
