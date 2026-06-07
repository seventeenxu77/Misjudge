<script setup lang="ts">
/**
 * 黑市 / 暴露值 / 罪证 / 刺杀 面板 —— G 段（08）。
 *
 * 三组织暴露值 + 销毁证据(贿赂) + 罪证阶段预警。
 */
import { computed } from 'vue'
import type { CrimeEvidenceTier, ExposureOrg, ExposureState } from '@/types'
import { EXPOSURE_ORG_LABELS } from '@/types'
import {
  BRIBE_COST_BASE,
  BRIBE_EXPOSURE_REDUCTION,
  EXPOSURE_INVESTIGATION_THRESHOLD,
  MAX_EXPOSURE,
} from '@/data/balance'

const ORGS: { key: ExposureOrg; emoji: string }[] = [
  { key: 'human_rights', emoji: '🕊️' },
  { key: 'anticorruption', emoji: '🏛️' },
  { key: 'media', emoji: '📰' },
]

const props = defineProps<{
  exposure: ExposureState
  walletBalance: number
}>()

const emit = defineEmits<{
  bribe: [org: ExposureOrg]
}>()

function orgExposure(org: ExposureOrg): number {
  return props.exposure.orgs[org] ?? 0
}

function exposurePct(org: ExposureOrg): number {
  return Math.max(0, Math.min(100, (orgExposure(org) / MAX_EXPOSURE) * 100))
}

function exposureZone(val: number): 'calm' | 'warn' | 'danger' {
  if (val >= EXPOSURE_INVESTIGATION_THRESHOLD) return 'danger'
  if (val >= EXPOSURE_INVESTIGATION_THRESHOLD * 0.6) return 'warn'
  return 'calm'
}

function tierLabel(t: CrimeEvidenceTier): string {
  switch (t) {
    case 'clean':
      return '清白'
    case 'suspicious':
      return '可疑'
    case 'watched':
      return '被盯上'
    case 'hunted':
      return '追猎中'
    case 'doomed':
      return '死局'
  }
}

// Get evidence tier from exposure state via the import at runtime
import { getEvidenceTier } from '@/systems/exposure'
const evidenceTier = computed(() => getEvidenceTier(props.exposure))
const evidenceText = computed(() => {
  const tier = evidenceTier.value
  switch (tier) {
    case 'clean':
      return '目前一切安全。'
    case 'suspicious':
      return '有匿名恐吓信寄到了你的住所。'
    case 'watched':
      return `一名调查记者在你家门口蹲点。`
    case 'hunted':
      return '最高法院已收到你的罪证线索。'
    case 'doomed':
      return `⚖️ 罪证已积重难返——最高法院已立案，你将被送上被告席。`
  }
})

import { FINAL_TRIAL_UNLOCK_EVIDENCE, FINAL_TRIAL_FORCE_EVIDENCE } from '@/data/balance'
const showFinalWarning = computed(
  () => props.exposure.crimeEvidence >= FINAL_TRIAL_UNLOCK_EVIDENCE,
)
const isForced = computed(
  () => props.exposure.crimeEvidence >= FINAL_TRIAL_FORCE_EVIDENCE,
)
</script>

<template>
  <div class="bm-panel">
    <div class="head">
      <span>🕵️ 暴露与罪证 · 风险状态</span>
    </div>

    <!-- 罪证预警 -->
    <div class="evidence-bar" :data-tier="evidenceTier">
      <span class="ev-label">罪证：{{ tierLabel(evidenceTier) }}</span>
      <span class="ev-text">{{ evidenceText }}</span>
    </div>
    <div v-if="showFinalWarning" class="final-warning" :class="{ forced: isForced }">
      <template v-if="isForced">
        ⚖️ 最终审判已触发！最高法院强制受理你的渎职案——无法接其他案件，必须面对审判。
      </template>
      <template v-else>
        ⚠️ 罪证已达危险级别——最高法院正在筹备对你的审判。
      </template>
    </div>

    <!-- 三组织暴露条 -->
    <div class="orgs">
      <div v-for="o in ORGS" :key="o.key" class="org-row">
        <div class="org-info">
          <span class="org-label">{{ o.emoji }} {{ EXPOSURE_ORG_LABELS[o.key] }}</span>
          <span class="org-val" :data-zone="exposureZone(orgExposure(o.key))">
            {{ orgExposure(o.key) }} / {{ MAX_EXPOSURE }}
          </span>
        </div>
        <div class="org-bar">
          <div
            class="org-fill"
            :data-zone="exposureZone(orgExposure(o.key))"
            :style="{ width: exposurePct(o.key) + '%' }"
          />
        </div>
        <div class="org-actions">
          <button
            class="btn-bribe"
            :disabled="walletBalance < BRIBE_COST_BASE"
            :title="
              walletBalance >= BRIBE_COST_BASE
                ? '销毁证据 -¥' + BRIBE_COST_BASE + '（暴露 −' + BRIBE_EXPOSURE_REDUCTION + '）'
                : '资金不足（需 ¥' + BRIBE_COST_BASE + '）'
            "
            @click="emit('bribe', o.key)"
          >
            🗑️ 销毁证据 (-¥{{ BRIBE_COST_BASE }})
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<style scoped>
.bm-panel {
  font-family: var(--font-mono);
}
.head {
  display: none; /* 笔记本子面板已提供标题 */
}

/* ── 罪证预警 ── */
.evidence-bar {
  padding: 8px 12px;
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--font-size-sm);
  border: var(--border-thin);
}
.evidence-bar[data-tier='clean'] {
  background: var(--accent-green-light);
  border-color: var(--accent-green);
}
.evidence-bar[data-tier='suspicious'] {
  background: var(--paper-bg-deep);
  border-color: var(--ink-graphite);
}
.evidence-bar[data-tier='watched'] {
  background: #fef3da;
  border: var(--border-medium);
  border-color: var(--accent-amber);
}
.evidence-bar[data-tier='hunted'] {
  background: var(--accent-red-light);
  border: var(--border-medium);
  border-color: var(--accent-red);
}
.evidence-bar[data-tier='doomed'] {
  background: var(--ink-black);
  border: var(--border-thick);
  border-color: var(--accent-red);
}
.ev-label {
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
  font-size: var(--font-size-base);
}
.evidence-bar[data-tier='doomed'] .ev-label,
.evidence-bar[data-tier='doomed'] .ev-text {
  color: var(--paper-white);
}
.ev-text {
  color: var(--ink-graphite);
  font-size: var(--font-size-xs);
}

.final-warning {
  padding: 10px 14px;
  margin-bottom: 10px;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  background: #fef3da;
  border: var(--border-medium);
  border-color: var(--accent-amber);
  color: var(--accent-red-dark);
  letter-spacing: 0.03em;
}
.final-warning.forced {
  background: var(--accent-red);
  border: var(--border-thick);
  border-color: var(--ink-black);
  color: var(--paper-white);
  box-shadow: var(--shadow-card);
  animation: pulse-border 1.2s ease-in-out infinite alternate;
}
@keyframes pulse-border {
  from { box-shadow: 4px 4px 0 var(--ink-black); }
  to { box-shadow: 6px 6px 0 var(--ink-black); }
}

/* ── 三组织暴露条 ── */
.orgs {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 10px;
}
.org-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 6px 10px;
}
.org-info {
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}
.org-label {
  font-size: var(--font-size-base);
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.org-val {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.org-val[data-zone='warn'] {
  color: var(--accent-amber);
}
.org-val[data-zone='danger'] {
  color: var(--accent-red);
}
.org-bar {
  width: 100%;
  height: 8px;
  background: var(--paper-white);
  border: var(--border-thin);
  overflow: hidden;
  margin-bottom: 6px;
}
.org-fill {
  height: 100%;
  background: var(--accent-green);
  transition: width var(--transition-base);
}
.org-fill[data-zone='warn'] {
  background: var(--accent-amber);
}
.org-fill[data-zone='danger'] {
  background: var(--accent-red);
  animation: pulse-fill 1s ease-in-out infinite alternate;
}
/* ── 销毁证据（=贿赂，接回；仅此一项，无刺杀）── */
.org-actions {
  display: flex;
  gap: 6px;
}
.btn-bribe {
  padding: 4px 10px;
  border: var(--border-thin);
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  transition: all var(--transition-fast);
  background: var(--paper-white);
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.btn-bribe:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
}
.btn-bribe:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

@keyframes pulse-fill {
  from { opacity: 0.6; }
  to { opacity: 1; }
}
</style>
