<script setup lang="ts">
/**
 * 陪审团管理面板 —— A 段。
 *
 * 交互：
 *   - 点陪审员头像 → 弹出详情浮层（trait / leaning / buff 完整）
 *   - 队伍成员详情 → 解雇 / 杀死按钮
 *   - 招募区 → 三选一，付费刷新换人，点人头看详情后点"雇佣"确认
 */
import { computed, onMounted, ref, watch } from 'vue'
import type { ActiveCase, BuffSpec, Juror, JuryPool } from '@/types'
import {
  JURY_FIRE_COST,
  JURY_KILL_COST,
  JURY_RECRUIT_COST,
} from '@/data/balance'
import { jurors as allJurorsData } from '@/data/loader'

const REFRESH_COST = 50

const props = defineProps<{
  activeCases: ActiveCase[]
  pool: JuryPool
  caseOverrides: Map<number, number[]>
  walletBalance: number
}>()

const emit = defineEmits<{
  fire: [jurorId: number, caseId: number]
  kill: [jurorId: number, caseId: number]
  recruit: [jurorId: number]
  swap: [caseId: number, removeJurorId: number, addJurorId: number]
  refreshRecruits: []
}>()

// ───── 详情浮层状态 ─────
const detailJuror = ref<Juror | null>(null)
const detailContext = ref<{
  caseId: number
  isTeamMember: boolean
} | null>(null)

function openDetail(juror: Juror, ctx?: { caseId: number; isTeamMember: boolean }) {
  detailJuror.value = juror
  detailContext.value = ctx ?? null
}
function closeDetail() {
  detailJuror.value = null
  detailContext.value = null
}

// ───── 招募候选（三选一） ─────
const recruitCandidates = ref<Juror[]>([])

function jurorIdsForCase(ac: ActiveCase): number[] {
  return props.caseOverrides.get(ac.case.id) ?? ac.case.juryComposition
}

function jurorById(id: number): Juror | undefined {
  return (
    props.pool.available.find((j) => j.id === id) ??
    props.pool.blacklisted.find((j) => j.id === id) ??
    props.pool.killedJurors.find((j) => j.id === id) ??
    allJurorsData.find((j) => j.id === id)
  )
}

function isKilled(id: number): boolean {
  return props.pool.killedJurors.some((j) => j.id === id)
}

function generateCandidates(): Juror[] {
  // 从全部 jurorsData 里选不在任何队伍 + 不在 killed 中的
  const exclude = new Set<number>()
  for (const ac of props.activeCases) {
    for (const id of jurorIdsForCase(ac)) exclude.add(id)
  }
  for (const j of props.pool.killedJurors) exclude.add(j.id)
  // 也排除已经是候选的（避免 duplicate）
  for (const j of recruitCandidates.value) exclude.add(j.id)

  const available = allJurorsData.filter((j) => !exclude.has(j.id))
  if (available.length < 3) {
    // 不够 3 人时允许重复
    const shuffled = [...allJurorsData.filter((j) => !props.pool.killedJurors.some((k) => k.id === j.id))]
      .sort(() => Math.random() - 0.5)
    return shuffled.slice(0, Math.min(3, shuffled.length))
  }
  const shuffled = [...available].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, 3)
}

function refreshCandidates() {
  if (props.walletBalance < REFRESH_COST) return
  emit('refreshRecruits')
  recruitCandidates.value = generateCandidates()
}

onMounted(() => {
  recruitCandidates.value = generateCandidates()
})

watch(
  () => props.activeCases,
  () => {
    recruitCandidates.value = generateCandidates()
  },
  { deep: true },
)

// ───── 操作 ─────
function onFire(jurorId: number) {
  if (props.walletBalance < JURY_FIRE_COST || !detailContext.value) return
  emit('fire', jurorId, detailContext.value.caseId)
  // 自动替换
  const ac = props.activeCases.find((a) => a.case.id === detailContext.value!.caseId)
  const currentIds = ac ? (props.caseOverrides.get(ac.case.id) ?? ac.case.juryComposition) : []
  const replacement = recruitCandidates.value.find((j) => !currentIds.includes(j.id))
  if (replacement) {
    emit('swap', detailContext.value.caseId, jurorId, replacement.id)
    recruitCandidates.value = generateCandidates()
  }
  closeDetail()
}

function onKill(jurorId: number) {
  if (props.walletBalance < JURY_KILL_COST || !detailContext.value) return
  emit('kill', jurorId, detailContext.value.caseId)
  const ac = props.activeCases.find((a) => a.case.id === detailContext.value!.caseId)
  const currentIds = ac ? (props.caseOverrides.get(ac.case.id) ?? ac.case.juryComposition) : []
  const replacement = recruitCandidates.value.find((j) => !currentIds.includes(j.id))
  if (replacement) {
    emit('swap', detailContext.value.caseId, jurorId, replacement.id)
    recruitCandidates.value = generateCandidates()
  }
  closeDetail()
}

function onRecruit(jurorId: number) {
  if (props.walletBalance < JURY_RECRUIT_COST) return
  emit('recruit', jurorId)
  recruitCandidates.value = generateCandidates()
  closeDetail()
}

// ───── 展示辅助 ─────
function traitLabel(t: string): string {
  return t
}

function buffKindLabel(k: string): string {
  switch (k) {
    case 'leaning':
      return '倾向'
    case 'amplify':
      return '放大'
    case 'silence':
      return '沉默'
    case 'random_swing':
      return '随机摇摆'
    default:
      return k
  }
}

function buffSpecText(b: BuffSpec): string {
  const parts: string[] = []
  if (b.kind === 'leaning' && b.delta !== undefined)
    parts.push(b.delta > 0 ? `+${b.delta}` : `${b.delta}`)
  if (b.kind === 'amplify' && b.magnitude !== undefined)
    parts.push(`×${b.magnitude}`)
  if (b.kind === 'silence') parts.push('强制弃权')
  if (b.kind === 'random_swing' && b.range !== undefined)
    parts.push(`±0~${b.range}`)
  return parts.join(' ')
}

const canRefresh = computed(() => props.walletBalance >= REFRESH_COST)
const canFire = computed(() => props.walletBalance >= JURY_FIRE_COST)
const canKill = computed(() => props.walletBalance >= JURY_KILL_COST)
const canRecruit = computed(() => props.walletBalance >= JURY_RECRUIT_COST)
</script>

<template>
  <div class="jury-mgmt">
    <!-- ═══ 在编案件 ═══ -->
    <h2>陪审团</h2>

    <div v-if="activeCases.length === 0" class="empty">
      没有受理中的案件——受理案件后才能调整该案件的陪审团。
    </div>

    <div v-for="ac in activeCases" :key="ac.case.id" class="case-block">
      <div class="case-head">
        #{{ ac.case.id }} {{ ac.case.title }}
        <span class="case-diff" :data-diff="ac.case.difficulty">
          {{
            ac.case.difficulty === 'normal'
              ? '普通'
              : ac.case.difficulty === 'medium'
                ? '中等'
                : 'BOSS'
          }}
        </span>
      </div>

      <!-- 陪审员头像网格 -->
      <div class="juror-grid">
        <div
          v-for="jid in jurorIdsForCase(ac)"
          :key="jid"
          class="juror-chip"
          :class="{
            killed: isKilled(jid),
          }"
          @click="
            jurorById(jid) &&
              openDetail(jurorById(jid)!, { caseId: ac.case.id, isTeamMember: true })
          "
        >
          <template v-if="jurorById(jid)">
            <span class="j-name">{{ jurorById(jid)!.name }}</span>
            <span
              v-for="t in jurorById(jid)!.traits"
              :key="t"
              class="j-trait"
            >
              {{ traitLabel(t) }}
            </span>
            <span v-if="isKilled(jid)" class="dead-badge">💀</span>
          </template>
          <template v-else>
            <span class="null-juror">空缺</span>
          </template>
        </div>
      </div>
    </div>

    <!-- ═══ 招募区：三选一 ═══ -->
    <div class="recruit-section">
      <div class="recruit-head">
        <span>招募新人</span>
        <span class="recruit-cost">雇佣 ¥{{ JURY_RECRUIT_COST }} / 人</span>
        <button
          class="btn-refresh"
          :disabled="!canRefresh"
          :title="canRefresh ? '刷新候选人 (-¥' + REFRESH_COST + ')' : '余额不足'"
          @click="refreshCandidates"
        >
          🔄 刷新 (-¥{{ REFRESH_COST }})
        </button>
      </div>

      <div class="candidate-row">
        <div
          v-for="c in recruitCandidates"
          :key="c.id"
          class="candidate-card"
          @click="openDetail(c, undefined)"
        >
          <div class="c-avatar">{{ c.name.slice(-4).slice(0, 2) }}</div>
          <div class="c-name">{{ c.name }}</div>
          <div class="c-traits">
            <span
              v-for="t in c.traits"
              :key="t"
              class="j-trait"
            >
              {{ traitLabel(t) }}
            </span>
            <span v-if="c.traits.length === 0" class="no-trait">无</span>
          </div>
          <div class="c-leaning" :class="c.baseLeaning > 0 ? 'guilty' : c.baseLeaning < 0 ? 'innocent' : ''">
            倾向 {{ c.baseLeaning > 0 ? '+' : '' }}{{ c.baseLeaning }}
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 详情浮层 ═══ -->
    <Teleport to="body">
      <div v-if="detailJuror" class="overlay" @click.self="closeDetail">
        <div class="detail-panel">
          <!-- 头像区 -->
          <div class="d-header">
            <div class="d-avatar">
              {{ detailJuror.name.slice(-2) }}
            </div>
            <div class="d-title">
              <div class="d-name">{{ detailJuror.name }}</div>
              <div class="d-id">#{{ detailJuror.id }}</div>
            </div>
            <button class="d-close" @click="closeDetail">✕</button>
          </div>

          <!-- traits -->
          <div class="d-section">
            <div class="d-label">特性</div>
            <div class="d-traits">
              <span
                v-for="t in detailJuror.traits"
                :key="t"
                class="j-trait-big"
              >
                {{ traitLabel(t) }}
              </span>
              <span v-if="detailJuror.traits.length === 0" class="none">无特殊</span>
            </div>
          </div>

          <!-- baseLeaning -->
          <div class="d-section">
            <div class="d-label">基础倾向</div>
            <div
              class="d-value"
              :class="
                detailJuror.baseLeaning > 0
                  ? 'guilty'
                  : detailJuror.baseLeaning < 0
                    ? 'innocent'
                    : ''
              "
            >
              {{ detailJuror.baseLeaning > 0 ? '+' : '' }}{{ detailJuror.baseLeaning }}
              <span class="hint">
                （正=有罪倾向 / 负=无罪倾向）
              </span>
            </div>
          </div>

          <!-- self buffs -->
          <div v-if="detailJuror.buffsSelfApplies && detailJuror.buffsSelfApplies.length > 0" class="d-section">
            <div class="d-label">自我能力</div>
            <div
              v-for="(b, i) in detailJuror.buffsSelfApplies"
              :key="i"
              class="d-buff"
            >
              <span class="buff-kind">{{ buffKindLabel(b.kind) }}</span>
              <span class="buff-detail">{{ buffSpecText(b) }}</span>
              <span v-if="b.duration" class="buff-dur">({{ b.duration }} 回合)</span>
            </div>
          </div>

          <!-- contagion buffs -->
          <div v-if="detailJuror.buffsContagious && detailJuror.buffsContagious.length > 0" class="d-section">
            <div class="d-label">传染能力（每回合传给邻座）</div>
            <div
              v-for="(b, i) in detailJuror.buffsContagious"
              :key="i"
              class="d-buff"
            >
              <span class="buff-kind">{{ buffKindLabel(b.kind) }}</span>
              <span class="buff-detail">{{ buffSpecText(b) }}</span>
            </div>
          </div>

          <!-- 操作按钮 -->
          <div v-if="detailContext?.isTeamMember" class="d-actions">
            <button
              class="btn-fire"
              :disabled="!canFire"
              :title="canFire ? '花费 ¥' + JURY_FIRE_COST : '余额不足'"
              @click="onFire(detailJuror.id)"
            >
              🔥 解雇 (-¥{{ JURY_FIRE_COST }})
              <span class="btn-hint">进黑名单，可重新招募</span>
            </button>
            <button
              class="btn-kill"
              :disabled="!canKill"
              :title="canKill ? '花费 ¥' + JURY_KILL_COST : '余额不足'"
              @click="onKill(detailJuror.id)"
            >
              ☠️ 杀死 (-¥{{ JURY_KILL_COST }})
              <span class="btn-hint">永久消失，Boss 变证人</span>
            </button>
          </div>

          <div v-else class="d-actions">
            <button
              class="btn-hire"
              :disabled="!canRecruit"
              :title="canRecruit ? '花费 ¥' + JURY_RECRUIT_COST : '余额不足'"
              @click="onRecruit(detailJuror.id)"
            >
              💰 雇佣 (-¥{{ JURY_RECRUIT_COST }})
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* ═══ 容器 ═══ */
.jury-mgmt {
  font-family: var(--font-mono);
}
.jury-mgmt h2 {
  display: none; /* 父 section-head 已有 */
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  padding: 14px 0;
  text-align: center;
}

/* ═══ 案件块 ═══ */
.case-block {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 10px 14px;
  margin-bottom: 10px;
}
.case-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
  margin-bottom: 8px;
  font-size: var(--font-size-md);
  padding-bottom: 6px;
  border-bottom: var(--border-thin);
}
.case-diff {
  font-size: var(--font-size-xs);
  padding: 1px 6px;
  border: var(--border-thin);
  background: var(--paper-white);
  color: var(--ink-graphite);
}
.case-diff[data-diff='medium'] {
  color: var(--accent-amber);
  border-color: var(--accent-amber);
}
.case-diff[data-diff='boss'] {
  color: var(--paper-white);
  background: var(--accent-red);
  border-color: var(--accent-red);
}

/* ═══ 陪审员网格 ═══ */
.juror-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.juror-chip {
  background: var(--paper-white);
  border: var(--border-thin);
  padding: 5px 10px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--font-size-base);
  cursor: pointer;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.juror-chip:hover {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.juror-chip.killed {
  border-color: var(--accent-red);
  opacity: 0.5;
  text-decoration: line-through;
}
.j-name {
  color: var(--ink-black);
  font-weight: var(--font-weight-bold);
}
.j-trait {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 1px 6px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
}
.dead-badge {
  font-size: var(--font-size-sm);
}
.null-juror {
  color: var(--ink-mute);
  font-style: italic;
}

/* ═══ 招募候选区 ═══ */
.recruit-section {
  margin-top: 12px;
  border-top: var(--border-thin);
  padding-top: 10px;
}
.recruit-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 8px;
  color: var(--ink-black);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
}
.recruit-cost {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-normal);
}
.btn-refresh {
  margin-left: auto;
  background: var(--paper-white);
  color: var(--ink-black);
  border: var(--border-thin);
  padding: 4px 12px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-fast);
}
.btn-refresh:hover:not(:disabled) {
  background: var(--paper-bg-deep);
}
.btn-refresh:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.btn-refresh:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.candidate-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.candidate-card {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.candidate-card:hover {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.c-avatar {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  background: var(--paper-white);
  border: var(--border-medium);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
  color: var(--ink-black);
}
.c-name {
  font-size: var(--font-size-base);
  color: var(--ink-black);
  text-align: center;
  font-weight: var(--font-weight-bold);
}
.c-traits {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
  justify-content: center;
}
.no-trait {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
}
.c-leaning {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.c-leaning.guilty {
  color: var(--accent-red);
}
.c-leaning.innocent {
  color: var(--accent-green);
}

/* ═══ 详情浮层 ═══ */
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(17, 17, 17, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1500;
}
.detail-panel {
  background: var(--paper-white);
  border: var(--border-thick);
  padding: 18px 22px 22px;
  max-width: 480px;
  width: 90%;
  color: var(--ink-black);
  box-shadow: var(--shadow-card);
  font-family: var(--font-mono);
}

.d-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: var(--border-thin);
}
.d-avatar {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: var(--paper-bg);
  border: var(--border-thick);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-lg);
  color: var(--ink-black);
  flex-shrink: 0;
}
.d-title {
  flex: 1;
}
.d-name {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
  letter-spacing: 0.05em;
}
.d-id {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
}
.d-close {
  background: var(--paper-white);
  border: var(--border-thin);
  color: var(--ink-black);
  padding: 4px 10px;
  cursor: pointer;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  align-self: flex-start;
}
.d-close:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  border-color: var(--accent-red);
}

.d-section {
  margin-bottom: 10px;
}
.d-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  letter-spacing: 0.05em;
  margin-bottom: 4px;
  font-weight: var(--font-weight-bold);
}
.d-traits {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.j-trait-big {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 3px 10px;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
}
.none {
  font-size: var(--font-size-base);
  color: var(--ink-mute);
  font-style: italic;
}
.d-value {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
}
.d-value.guilty {
  color: var(--accent-red);
}
.d-value.innocent {
  color: var(--accent-green);
}
.hint {
  font-size: var(--font-size-xs);
  color: var(--ink-mute);
  font-weight: var(--font-weight-normal);
  margin-left: 6px;
}
.d-buff {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 5px 10px;
  margin-bottom: 4px;
  display: flex;
  align-items: baseline;
  gap: 8px;
  font-size: var(--font-size-sm);
}
.buff-kind {
  color: var(--paper-white);
  background: var(--ink-black);
  padding: 1px 6px;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-xs);
}
.buff-detail {
  color: var(--ink-black);
}
.buff-dur {
  color: var(--ink-mute);
  font-size: var(--font-size-xs);
  margin-left: auto;
}

/* ═══ 操作按钮 ═══ */
.d-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 14px;
  padding-top: 10px;
  border-top: var(--border-thin);
}
.btn-fire,
.btn-kill,
.btn-hire {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 10px 14px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  border: var(--border-medium);
  font-size: var(--font-size-md);
  text-align: left;
  transition: all var(--transition-fast);
}
.btn-fire {
  background: var(--paper-white);
  color: var(--accent-amber);
  border-color: var(--accent-amber);
}
.btn-fire:hover:not(:disabled) {
  background: var(--accent-amber);
  color: var(--paper-white);
}
.btn-kill {
  background: var(--paper-white);
  color: var(--accent-red);
  border-color: var(--accent-red);
}
.btn-kill:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
}
.btn-hire {
  background: var(--paper-white);
  color: var(--accent-green-dark);
  border-color: var(--accent-green);
}
.btn-hire:hover:not(:disabled) {
  background: var(--accent-green);
  color: var(--paper-white);
}
.btn-fire:disabled,
.btn-kill:disabled,
.btn-hire:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.btn-hint {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-normal);
  opacity: 0.85;
  margin-top: 2px;
}
</style>
