<script setup lang="ts">
/**
 * 医院投资 & 医疗科技 & 手术 面板 —— J 段（06 后半）。
 *
 * 三块：
 *   1. 医院持股（每家一行：名称 / 持股 / 折扣 / 进度 / 买入按钮）
 *   2. 医疗科技树（按 tier 分组，显示是否已解锁/unlocked/已做过手术）
 *   3. 药片市场价格表（每 tier 原价 → 折扣价，假药概率）
 */
import { computed } from 'vue'
import type { HospitalInvestment, MedicalTech, PillTier } from '@/types'
import { HOSPITAL_SHARE_COST } from '@/data/balance'

const props = defineProps<{
  hospitals: HospitalInvestment[]
  pillPrices: Record<PillTier, number>
  basePrices: Record<PillTier, number>
  fakeProbability: Record<PillTier, number>
  availableSurgeries: MedicalTech[]
  allUnlockedTechs: MedicalTech[]
  unlockedTechIds: number[]
  walletBalance: number
  monthsRemaining: number
}>()

const emit = defineEmits<{
  invest: [hospitalId: number]
  surgery: [techId: number]
}>()

function tierLabel(t: string): string {
  switch (t) {
    case 'junior':
      return '初级'
    case 'intermediate':
      return '中级'
    case 'senior':
      return '高级'
    case 'godlike':
      return '禁忌'
    default:
      return t
  }
}

function pillTierLabel(t: PillTier): string {
  switch (t) {
    case 'free':
      return '免费药'
    case 'basic':
      return '基本药'
    case 'advanced':
      return '高级药'
    case 'premium':
      return '顶级药'
  }
}

const canInvest = computed(() => props.walletBalance >= HOSPITAL_SHARE_COST)

// deduplicate all techs from all hospitals
import { medicalTechs } from '@/data/loader'
const allTechs = medicalTechs.filter((t) => t.kind !== 'implant')

function techStatus(tech: MedicalTech): 'locked' | 'available' | 'done' {
  if (props.unlockedTechIds.includes(tech.id)) return 'done'
  if (props.availableSurgeries.some((t) => t.id === tech.id)) return 'available'
  return 'locked'
}
</script>

<template>
  <div class="hospital-panel">
    <div class="head">
      <span>🏥 医院与医疗</span>
    </div>

    <!-- 寿命摘要 -->
    <div class="life-summary">
      当前寿命：<b>{{ Math.floor(monthsRemaining / 12) }} 年 {{ monthsRemaining % 12 }} 月</b>
    </div>

    <!-- 医院持股 -->
    <div class="section-title">医院持股</div>
    <div class="hospital-list">
      <div v-for="h in hospitals" :key="h.hospitalId" class="hosp-row">
        <div class="hosp-info">
          <span class="hosp-name">{{ h.hospitalName }}</span>
          <span class="hosp-meta">
            持股 {{ h.sharesHeld }}% · 折扣 {{ Math.round(h.pillDiscountRate * 100) }}% · 献祭进度 {{ h.medicalProgress }}%
          </span>
          <div class="progress-bar">
            <div class="progress-fill" :style="{ width: h.medicalProgress + '%' }" />
          </div>
        </div>
        <button
          class="btn-invest"
          :disabled="!canInvest || h.sharesHeld >= 100"
          :title="
            h.sharesHeld >= 100
              ? '已满'
              : canInvest
                ? '买入 10% (−¥' + HOSPITAL_SHARE_COST + ')'
                : '余额不足（需 ¥' + HOSPITAL_SHARE_COST + '）'
          "
          @click="emit('invest', h.hospitalId)"
        >
          买入 (-¥{{ HOSPITAL_SHARE_COST }})
        </button>
      </div>
    </div>

    <!-- 医疗科技 -->
    <div class="section-title">医疗科技树</div>
    <div v-if="allTechs.length === 0" class="empty">没有可用科技数据。</div>
    <div class="tech-list">
      <div
        v-for="tech in allTechs"
        :key="tech.id"
        class="tech-row"
        :class="'status-' + techStatus(tech)"
      >
        <div class="tech-info">
          <span class="tech-name">
            <span class="tech-tier">[{{ tierLabel(tech.tier) }}]</span>
            {{ tech.name }}
          </span>
          <span class="tech-meta">
            {{ tech.description }}
            <br />
            延寿 {{ tech.lifeExtensionMonths }} 月 · 手术费 ¥{{ tech.cost }} · 需献祭进度 {{ tech.requiredProgress }}%
            <span v-if="techStatus(tech) === 'done'" class="done-tag">✔ 已完成</span>
            <span v-else-if="techStatus(tech) === 'locked'" class="locked-tag">🔒 进度不足</span>
            <span v-else class="avail-tag">✅ 可手术</span>
          </span>
        </div>
        <button
          v-if="techStatus(tech) === 'available'"
          class="btn-surgery"
          :disabled="walletBalance < tech.cost"
          :title="walletBalance >= tech.cost ? '手术 (−¥' + tech.cost + ')' : '余额不足（需 ¥' + tech.cost + '）'"
          @click="emit('surgery', tech.id)"
        >
          手术 (−¥{{ tech.cost }})
        </button>
      </div>
    </div>

    <!-- 药片市场 -->
    <div class="section-title">药片市场价格</div>
    <div class="pill-grid">
      <div v-for="tier in (['free', 'basic', 'advanced', 'premium'] as PillTier[])" :key="tier" class="pill-row">
        <span class="pill-label">{{ pillTierLabel(tier) }}</span>
        <span class="pill-price">
          ¥{{ pillPrices[tier] }}
          <span v-if="pillPrices[tier] !== basePrices[tier]" class="discounted">
            （原价 ¥{{ basePrices[tier] }}）
          </span>
        </span>
        <span class="pill-fake" :class="{ safe: fakeProbability[tier] === 0 }">
          假药率 {{ Math.round(fakeProbability[tier] * 100) }}%
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hospital-panel {
  font-family: var(--font-mono);
}
.head {
  display: none; /* 父 section-head 已有 */
}
.life-summary {
  padding: 6px 12px;
  background: var(--ink-black);
  color: var(--paper-white);
  margin-bottom: 10px;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.05em;
}
.section-title {
  font-size: var(--font-size-sm);
  color: var(--ink-black);
  letter-spacing: 0.08em;
  margin: 12px 0 6px;
  font-weight: var(--font-weight-bold);
  border-bottom: var(--border-thin);
  padding-bottom: 4px;
}

/* ── 医院列表 ── */
.hospital-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.hosp-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 8px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.hosp-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}
.hosp-name {
  font-size: var(--font-size-md);
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.hosp-meta {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
}
.progress-bar {
  width: 100%;
  height: 6px;
  background: var(--paper-white);
  border: var(--border-thin);
  overflow: hidden;
  margin-top: 3px;
}
.progress-fill {
  height: 100%;
  background: var(--accent-amber);
  transition: width var(--transition-base);
}
.btn-invest {
  background: var(--paper-white);
  color: var(--ink-black);
  border: var(--border-thin);
  padding: 6px 12px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  white-space: nowrap;
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-fast);
}
.btn-invest:hover:not(:disabled) {
  background: var(--ink-black);
  color: var(--paper-white);
}
.btn-invest:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.btn-invest:disabled {
  opacity: 0.3;
  cursor: not-allowed;
  box-shadow: none;
}

/* ── 医疗科技 ── */
.tech-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.tech-row {
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-graphite);
  padding: 8px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}
.tech-row.status-done {
  opacity: 0.5;
  border-left-color: var(--accent-green);
  background: var(--accent-green-light);
}
.tech-row.status-available {
  border-left-color: var(--accent-amber);
  background: #fef9e6;
}
.tech-row.status-locked {
  opacity: 0.5;
}
.tech-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
}
.tech-name {
  font-size: var(--font-size-md);
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.tech-tier {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 1px 6px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  margin-right: 4px;
}
.tech-meta {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  line-height: 1.4;
}
.done-tag {
  color: var(--accent-green-dark);
  font-weight: var(--font-weight-bold);
  margin-left: 4px;
}
.locked-tag {
  color: var(--ink-mute);
  margin-left: 4px;
}
.avail-tag {
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
  margin-left: 4px;
}
.btn-surgery {
  background: var(--accent-green);
  color: var(--paper-white);
  border: var(--border-medium);
  padding: 8px 14px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  white-space: nowrap;
  letter-spacing: 0.05em;
  transition: all var(--transition-fast);
}
.btn-surgery:hover:not(:disabled) {
  background: var(--accent-green-dark);
}
.btn-surgery:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  font-size: var(--font-size-base);
  padding: 8px 0;
}

/* ── 药片市场 ── */
.pill-grid {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.pill-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
  padding: 4px 10px;
  background: var(--paper-bg);
  border: var(--border-thin);
  font-size: var(--font-size-base);
}
.pill-label {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
  width: 70px;
  flex-shrink: 0;
}
.pill-price {
  color: var(--ink-black);
  flex: 1;
  font-weight: var(--font-weight-bold);
}
.discounted {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
  font-weight: var(--font-weight-normal);
}
.pill-fake {
  color: var(--accent-amber);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
}
.pill-fake.safe {
  color: var(--accent-green-dark);
}
</style>
