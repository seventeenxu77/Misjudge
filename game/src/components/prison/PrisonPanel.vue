<script setup lang="ts">
/**
 * 监狱管理面板 —— D 段（05）。
 *
 * 显示犯人列表 + 劳力收入 + 防暴等级 + 献祭操作。
 */
import { computed } from 'vue'
import type { PrisonState } from '@/types'
import { ANTI_RIOT_UPGRADE_COST, MAX_ANTI_RIOT } from '@/systems/prison'

const props = defineProps<{
  prison: PrisonState
  walletBalance: number
}>()

const emit = defineEmits<{
  sacrifice: [prisonerId: number]
  upgradeAntiRiot: []
}>()

const riotProb = computed(() =>
  Math.max(0, props.prison.riotCoefficient - props.prison.antiRiotLevel),
)

const canUpgrade = computed(
  () =>
    props.walletBalance >= ANTI_RIOT_UPGRADE_COST &&
    props.prison.antiRiotLevel < MAX_ANTI_RIOT,
)
</script>

<template>
  <div class="prison-panel">
    <div class="head">
      <span>⛓️ 监狱管理</span>
    </div>

    <!-- 总览 -->
    <div class="overview">
      <div class="stat">
        <span class="stat-label">在押犯人</span>
        <span class="stat-value">{{ prison.prisoners.length }} 人</span>
      </div>
      <div class="stat">
        <span class="stat-label">防暴等级</span>
        <span class="stat-value">
          {{ prison.antiRiotLevel }} / {{ MAX_ANTI_RIOT }}
        </span>
        <button
          class="btn-upgrade"
          :disabled="!canUpgrade"
          :title="
            canUpgrade
              ? '升级防暴 (−¥' + ANTI_RIOT_UPGRADE_COST + ')'
              : prison.antiRiotLevel >= MAX_ANTI_RIOT
                ? '已达到最高等级'
                : '余额不足'
          "
          @click="emit('upgradeAntiRiot')"
        >
          + (−¥{{ ANTI_RIOT_UPGRADE_COST }})
        </button>
      </div>
      <div class="stat">
        <span class="stat-label">暴动系数</span>
        <span class="stat-value" :class="{ danger: riotProb > 8 }">
          {{ prison.riotCoefficient }}
        </span>
      </div>
      <div class="stat">
        <span class="stat-label">暴动概率</span>
        <span class="stat-value" :class="{ danger: riotProb > 8 }">
          约 {{ riotProb }}%
        </span>
      </div>
      <div class="stat">
        <span class="stat-label">献祭进度</span>
        <span class="stat-value">
          {{ prison.sacrificeProgress }}%
        </span>
      </div>
    </div>

    <!-- 犯人列表 -->
    <div v-if="prison.prisoners.length > 0" class="prisoner-list">
      <div
        v-for="p in prison.prisoners"
        :key="p.id"
        class="prisoner-row"
      >
        <div class="p-info">
          <span class="p-name">#{{ p.id }} {{ p.caseTitle }}</span>
          <span class="p-meta">
            劳力 ¥{{ p.laborValue }} / 月 · 危险度 {{ p.dangerLevel }}
            <span v-if="p.faction"> · 派系：{{ p.faction }}</span>
          </span>
        </div>
        <button class="btn-sacrifice" @click="emit('sacrifice', p.id)">
          🔥 献祭
        </button>
      </div>
    </div>
    <div v-else class="empty">
      监狱空置——所有被告均获无罪释放。
    </div>
  </div>
</template>

<style scoped>
.prison-panel {
  font-family: var(--font-mono);
}
.head {
  display: none; /* 父 section-head 已有标题 */
}
.overview {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 8px;
  margin-bottom: 10px;
}
.stat {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 6px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.stat-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  letter-spacing: 0.05em;
}
.stat-value {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
}
.stat-value.danger {
  color: var(--accent-red);
}
.btn-upgrade {
  margin-top: 4px;
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 4px 8px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-fast);
}
.btn-upgrade:hover:not(:disabled) {
  background: var(--accent-red-dark);
}
.btn-upgrade:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.btn-upgrade:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  box-shadow: none;
}
.prisoner-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.prisoner-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-black);
  padding: 8px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.p-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.p-name {
  font-size: var(--font-size-md);
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.p-meta {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
}
.btn-sacrifice {
  background: var(--paper-white);
  color: var(--accent-red);
  border: var(--border-medium);
  border-color: var(--accent-red);
  padding: 6px 12px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  flex-shrink: 0;
  letter-spacing: 0.05em;
  transition: all var(--transition-fast);
}
.btn-sacrifice:hover {
  background: var(--accent-red);
  color: var(--paper-white);
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  padding: 14px 0;
  text-align: center;
}
</style>
