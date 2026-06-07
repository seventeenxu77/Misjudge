<script setup lang="ts">
/**
 * 庭前布阵控制台（庭审前一步）。
 * 敌方由 cases.json `enemyJury` 钉死在固定座位；玩家从名册把自己人填进左侧有效区的空席。
 * 由 CourtHubPage「前往法庭」触发 → 布好阵 → 「确认开庭」才真正开庭。
 * 事务所只负责买/招人，不在此布阵。
 */
import { computed, onMounted, ref } from 'vue'
import { useJuryStore, type ArrangedSeat } from '@/stores/juryStore'
import type { BuffSpec, Case, Juror } from '@/types'

const props = defineProps<{ caseData: Case }>()
const emit = defineEmits<{ confirm: []; close: [] }>()

const juryStore = useJuryStore()

onMounted(() => {
  // 进来先给个默认布阵（玩家从没布过 → 默认 juryComposition 填满有效空席），玩家可再调
  juryStore.autoFillIfUntouched(props.caseData)
})

const armedSeat = ref<number | null>(null)
const arrangement = computed<ArrangedSeat[]>(() => juryStore.getArrangement(props.caseData))
const bench = computed<Juror[]>(() => juryStore.getBench(props.caseData))
const enemyCount = computed(() => arrangement.value.filter((s) => s.side === 'enemy').length)
const playerCount = computed(() => arrangement.value.filter((s) => s.side === 'player').length)
const emptyCount = computed(() => arrangement.value.filter((s) => s.side === null && s.active).length)
const activeSeatCount = computed(() => arrangement.value.filter((s) => s.active).length)
const fillableCount = computed(() => Math.min(emptyCount.value, bench.value.length))

function onSeatClick(seat: ArrangedSeat): void {
  if (!seat.active) return
  if (seat.juror) {
    openDetail(seat.juror, { mode: seat.side === 'enemy' ? 'enemy' : 'unseat', seatIndex: seat.seatIndex })
    return
  }
  armedSeat.value = armedSeat.value === seat.seatIndex ? null : seat.seatIndex
}
function onBenchClick(jurorId: number): void {
  if (armedSeat.value == null) return
  juryStore.placePlayerJuror(props.caseData.id, armedSeat.value, jurorId)
  armedSeat.value = null
}
function autoFillSeats(): void {
  const empties = arrangement.value.filter((s) => s.side === null && s.active).map((s) => s.seatIndex)
  for (let i = 0; i < empties.length && i < bench.value.length; i++) {
    juryStore.placePlayerJuror(props.caseData.id, empties[i], bench.value[i].id)
  }
  armedSeat.value = null
}

// ─── 相邻羁绊高亮（同阵营、邻座有人、有羁绊） ───
function seatAt(row: number, col: number): ArrangedSeat | undefined {
  return arrangement.value.find((s) => s.row === row && s.col === col)
}
function seatActiveBonds(seat: ArrangedSeat): { type: string; name: string }[] {
  if (!seat.juror?.bonds || seat.juror.bonds.length === 0) return []
  const neighbors = [
    seatAt(seat.row - 1, seat.col),
    seatAt(seat.row + 1, seat.col),
    seatAt(seat.row, seat.col - 1),
    seatAt(seat.row, seat.col + 1),
  ]
  const out: { type: string; name: string }[] = []
  for (const n of neighbors) {
    if (!n || !n.juror || n.side !== seat.side) continue
    const bond = seat.juror.bonds.find((b) => b.withId === n.juror!.id)
    if (bond) out.push({ type: bond.type, name: n.juror.name })
  }
  return out
}
function bondIcon(t: string): string {
  return t === 'lover' ? '💕' : t === 'enemy' ? '⚔️' : t === 'nemesis' ? '🗡️' : '•'
}
function bondLabel(t: string): string {
  return t === 'lover' ? '情侣' : t === 'enemy' ? '仇人' : t === 'nemesis' ? '宿敌' : t
}

// ─── 详情浮层（己方可撤下 / 敌方只读） ───
type DetailMode = 'unseat' | 'enemy'
const detailJuror = ref<Juror | null>(null)
const detailCtx = ref<{ seatIndex: number; mode: DetailMode } | null>(null)
function openDetail(juror: Juror, ctx: { seatIndex: number; mode: DetailMode }): void {
  detailJuror.value = juror
  detailCtx.value = ctx
}
function closeDetail(): void {
  detailJuror.value = null
  detailCtx.value = null
}
function unseatFromDetail(): void {
  if (detailCtx.value) juryStore.clearPlayerSeat(props.caseData.id, detailCtx.value.seatIndex)
  closeDetail()
}
function buffKindLabel(k: string): string {
  return k === 'leaning' ? '倾向' : k === 'amplify' ? '放大' : k === 'silence' ? '沉默' : k === 'random_swing' ? '随机摇摆' : k
}
function buffSpecText(b: BuffSpec): string {
  if (b.kind === 'leaning' && b.delta !== undefined) return b.delta > 0 ? `+${b.delta}` : `${b.delta}`
  if (b.kind === 'amplify' && b.magnitude !== undefined) return `×${b.magnitude}`
  if (b.kind === 'silence') return '强制弃权'
  if (b.kind === 'random_swing' && b.range !== undefined) return `±0~${b.range}`
  return ''
}
</script>

<template>
  <div class="arrange-overlay">
    <div class="arrange-console">
      <div class="console-head">
        <span class="console-title">🪑 庭前布阵 · #{{ caseData.id }} {{ caseData.title }}</span>
        <button class="console-close" @click="emit('close')">✕ 取消</button>
      </div>

      <!-- 状态条 -->
      <div class="arrange-banner">
        <span>本场 <strong>{{ activeSeatCount }}</strong> 席 · 敌方 <strong>{{ enemyCount }}</strong> · 己方 <strong>{{ playerCount }}</strong> · 空席 <strong>{{ emptyCount }}</strong></span>
        <span class="arrange-hint">
          {{ armedSeat == null ? '点虚线空席选位，再点候补席的人入座；点已有席位看详情' : `已选 ${armedSeat + 1} 号空席 —— 点候补席的人坐进去` }}
        </span>
      </div>

      <div class="arrange-actions">
        <button class="btn-autofill" :disabled="fillableCount === 0" @click="autoFillSeats">
          🪄 自动填补空席（{{ fillableCount }} 人）
        </button>
      </div>

      <!-- 3×4 布阵盘 -->
      <div class="seat-grid">
        <button
          v-for="seat in arrangement"
          :key="seat.seatIndex"
          class="seat"
          :class="{
            enemy: seat.side === 'enemy',
            player: seat.side === 'player',
            'empty-seat': seat.side === null && seat.active,
            wall: !seat.active,
            armed: armedSeat === seat.seatIndex,
          }"
          @click="onSeatClick(seat)"
        >
          <span v-if="seat.active" class="seat-no">{{ seat.seatIndex + 1 }}</span>
          <template v-if="seat.juror">
            <span class="seat-name">{{ seat.juror.name }}</span>
            <span class="seat-side-tag">{{ seat.side === 'enemy' ? '敌方·钉死' : '己方' }}</span>
            <span v-if="seatActiveBonds(seat).length" class="seat-bonds">
              <span
                v-for="(bd, bi) in seatActiveBonds(seat)"
                :key="bi"
                :title="bondLabel(bd.type) + '·与 ' + bd.name + '（相邻生效）'"
              >{{ bondIcon(bd.type) }}</span>
            </span>
            <span class="seat-traits">
              <span v-for="t in seat.juror.traits" :key="t" class="j-trait mini">{{ t }}</span>
              <span
                class="seat-lean"
                :class="seat.juror.baseLeaning > 0 ? 'guilty' : seat.juror.baseLeaning < 0 ? 'innocent' : ''"
              >
                {{ seat.juror.baseLeaning > 0 ? '+' : '' }}{{ seat.juror.baseLeaning }}
              </span>
            </span>
          </template>
          <span v-else class="seat-name muted">{{ !seat.active ? '—' : (armedSeat === seat.seatIndex ? '◎ 已选' : '空席') }}</span>
        </button>
      </div>

      <!-- 候补席 -->
      <div class="bench-zone">
        <div class="bench-label">
          候补席（在册名册未上场）· {{ armedSeat == null ? '先选空席' : '点击入座' }}
        </div>
        <div class="bench-row">
          <button
            v-for="j in bench"
            :key="j.id"
            class="bench-chip"
            :class="{ armed: armedSeat != null }"
            @click="onBenchClick(j.id)"
          >
            <span class="j-name">{{ j.name }}</span>
            <span
              class="seat-lean mini"
              :class="j.baseLeaning > 0 ? 'guilty' : j.baseLeaning < 0 ? 'innocent' : ''"
            >{{ j.baseLeaning > 0 ? '+' : '' }}{{ j.baseLeaning }}</span>
            <span v-for="t in j.traits" :key="t" class="j-trait mini">{{ t }}</span>
          </button>
          <span v-if="bench.length === 0" class="bench-empty">候补席空空如也（去陪审团事务所招募）。</span>
        </div>
      </div>

      <!-- 确认开庭 -->
      <div class="confirm-row">
        <button class="btn-confirm" @click="emit('confirm')">确认布阵，开庭 ➔</button>
      </div>
    </div>

    <!-- 陪审员详情 -->
    <div v-if="detailJuror" class="detail-overlay" @click.self="closeDetail">
      <div class="detail-panel">
        <div class="d-header">
          <div class="d-avatar">{{ detailJuror.name.slice(0, 1) }}</div>
          <div class="d-title">
            <div class="d-name">{{ detailJuror.name }}</div>
            <div class="d-id">#{{ detailJuror.id }} · {{ detailCtx?.mode === 'enemy' ? '敌方' : '己方' }}</div>
          </div>
          <button class="d-close" @click="closeDetail">✕</button>
        </div>

        <div class="d-section">
          <div class="d-label">特性</div>
          <div class="d-traits">
            <span v-for="t in detailJuror.traits" :key="t" class="j-trait-big">{{ t }}</span>
            <span v-if="detailJuror.traits.length === 0" class="none">无特殊</span>
          </div>
        </div>

        <div class="d-section">
          <div class="d-label">基础倾向</div>
          <div
            class="d-value"
            :class="detailJuror.baseLeaning > 0 ? 'guilty' : detailJuror.baseLeaning < 0 ? 'innocent' : ''"
          >
            {{ detailJuror.baseLeaning > 0 ? '+' : '' }}{{ detailJuror.baseLeaning }}
            <span class="hint">（正=有罪倾向 / 负=无罪倾向）</span>
          </div>
        </div>

        <div v-if="detailJuror.buffsSelfApplies && detailJuror.buffsSelfApplies.length > 0" class="d-section">
          <div class="d-label">自我能力</div>
          <div v-for="(b, i) in detailJuror.buffsSelfApplies" :key="i" class="d-buff">
            <span class="buff-kind">{{ buffKindLabel(b.kind) }}</span>
            <span class="buff-detail">{{ buffSpecText(b) }}</span>
          </div>
        </div>

        <div v-if="detailJuror.buffsContagious && detailJuror.buffsContagious.length > 0" class="d-section">
          <div class="d-label">传染能力（每回合传给邻座）</div>
          <div v-for="(b, i) in detailJuror.buffsContagious" :key="i" class="d-buff">
            <span class="buff-kind">{{ buffKindLabel(b.kind) }}</span>
            <span class="buff-detail">{{ buffSpecText(b) }}</span>
          </div>
        </div>

        <div v-if="detailJuror.bonds && detailJuror.bonds.length > 0" class="d-section">
          <div class="d-label">羁绊（相邻触发，仅同阵营生效）</div>
          <div v-for="(b, i) in detailJuror.bonds" :key="i" class="d-buff">
            <span class="buff-kind">{{ bondLabel(b.type) }}</span>
            <span class="buff-detail">与 {{ arrangement.find((s) => s.juror?.id === b.withId)?.juror?.name ?? '#' + b.withId }}</span>
          </div>
        </div>

        <div class="d-actions">
          <button v-if="detailCtx?.mode === 'unseat'" class="btn-unseat" @click="unseatFromDetail()">
            ↩ 撤下席位（回候补席）
          </button>
          <div v-if="detailCtx?.mode === 'enemy'" class="enemy-note">
            敌方陪审员 · 庭前钉死，不可调整。只能靠庭审中的卡牌对抗。
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.arrange-overlay {
  position: fixed;
  inset: 0;
  background: rgba(5, 5, 5, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1400;
  padding: 24px;
  font-family: var(--font-mono);
}
.arrange-console {
  width: 100%;
  max-width: 1000px;
  max-height: 92vh;
  overflow-y: auto;
  background: var(--paper-bg);
  border: var(--border-thick);
  box-shadow: 12px 12px 0 rgba(0, 0, 0, 0.5);
  padding: 22px 26px;
  background-image:
    linear-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.05) 1px, transparent 1px);
  background-size: 30px 30px;
}
.console-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-bottom: 12px;
  margin-bottom: 16px;
  border-bottom: 2px solid var(--ink-black);
}
.console-title {
  font-size: var(--font-size-xl);
  font-weight: 900;
}
.console-close {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 6px 14px;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  cursor: pointer;
}
.console-close:hover {
  background: var(--accent-red);
}

.arrange-banner {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  background: var(--paper-bg-deep);
  border: var(--border-thin);
  padding: 8px 14px;
  margin-bottom: 12px;
  font-size: var(--font-size-base);
}
.arrange-banner strong {
  color: var(--accent-red);
  font-weight: 900;
}
.arrange-hint {
  color: var(--ink-graphite);
  font-size: var(--font-size-sm);
}
.arrange-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
}
.btn-autofill {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 8px 16px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-base);
  cursor: pointer;
  box-shadow: var(--shadow-red);
  transition: all var(--transition-fast);
}
.btn-autofill:hover:not(:disabled) {
  background: var(--accent-red);
}
.btn-autofill:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}

.seat-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin-bottom: 20px;
}
.seat {
  min-height: 78px;
  background: var(--paper-white);
  border: var(--border-medium);
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  position: relative;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.seat:hover:not(.wall) {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.seat.empty-seat {
  border-style: dashed;
  border-color: var(--ink-faint);
  background: transparent;
  box-shadow: none;
}
.seat.enemy {
  background: var(--accent-red-light);
  border-color: var(--accent-red);
  cursor: pointer;
}
.seat.player {
  background: var(--accent-green-light);
  border-color: var(--accent-green-dark);
}
.seat.armed {
  border-color: var(--accent-gold-dark);
  box-shadow: 0 0 0 3px var(--accent-gold);
}
.seat.wall {
  border: 2px dashed var(--ink-faint);
  background: repeating-linear-gradient(
    45deg,
    transparent,
    transparent 4px,
    rgba(0, 0, 0, 0.05) 4px,
    rgba(0, 0, 0, 0.05) 8px
  );
  cursor: not-allowed;
  box-shadow: none;
  opacity: 0.55;
  align-items: center;
  justify-content: center;
}
.seat-no {
  position: absolute;
  top: 3px;
  right: 5px;
  font-size: 9px;
  color: var(--ink-faint);
  font-weight: var(--font-weight-bold);
}
.seat-name {
  font-size: var(--font-size-base);
  font-weight: 900;
}
.seat-name.muted {
  color: var(--ink-faint);
  font-weight: var(--font-weight-normal);
}
.seat-side-tag {
  font-size: 9px;
  font-weight: 900;
  letter-spacing: 0.05em;
}
.seat.enemy .seat-side-tag {
  color: var(--accent-red);
}
.seat.player .seat-side-tag {
  color: var(--accent-green-dark);
}
.seat-bonds {
  position: absolute;
  top: 2px;
  left: 4px;
  display: flex;
  gap: 1px;
  font-size: 11px;
  line-height: 1;
}
.seat-traits {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
  align-items: center;
}
.j-trait.mini {
  font-size: 9px;
  background: var(--paper-bg-deep);
  border: 1px solid var(--ink-faint);
  padding: 0 3px;
}
.seat-lean {
  font-size: var(--font-size-sm);
  font-weight: 900;
  margin-left: auto;
}
.seat-lean.mini {
  margin-left: 0;
  font-size: 10px;
}
.seat-lean.guilty {
  color: var(--accent-red);
}
.seat-lean.innocent {
  color: var(--accent-green-dark);
}

.bench-zone {
  border-top: var(--border-thin);
  padding-top: 12px;
  margin-bottom: 16px;
}
.bench-label {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin-bottom: 8px;
  font-weight: var(--font-weight-bold);
}
.bench-row {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.bench-chip {
  display: flex;
  align-items: center;
  gap: 5px;
  background: var(--paper-white);
  border: var(--border-thin);
  padding: 5px 10px;
  font-family: inherit;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-fast);
}
.bench-chip:hover {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.bench-chip.armed {
  border-color: var(--accent-gold-dark);
  background: var(--accent-gold-light);
}
.bench-chip .j-name {
  font-weight: 900;
  font-size: var(--font-size-base);
}
.bench-empty {
  color: var(--ink-graphite);
  font-style: italic;
  font-size: var(--font-size-sm);
}

.confirm-row {
  display: flex;
  justify-content: flex-end;
  border-top: 2px solid var(--ink-black);
  padding-top: 16px;
}
.btn-confirm {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 14px 36px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-lg);
  letter-spacing: 0.1em;
  cursor: pointer;
  box-shadow: 6px 6px 0 var(--accent-red);
  transition: all var(--transition-fast);
}
.btn-confirm:hover {
  background: var(--accent-red);
  box-shadow: 6px 6px 0 var(--ink-black);
}
.btn-confirm:active {
  transform: translate(3px, 3px);
  box-shadow: 3px 3px 0 var(--accent-red);
}

/* 详情浮层 */
.detail-overlay {
  position: fixed;
  inset: 0;
  background: rgba(5, 5, 5, 0.7);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1450;
}
.detail-panel {
  width: 90%;
  max-width: 420px;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 8px 8px 0 var(--ink-black);
  padding: 20px 24px;
}
.d-header {
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 2px solid var(--ink-black);
  padding-bottom: 12px;
  margin-bottom: 14px;
}
.d-avatar {
  width: 42px;
  height: 42px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ink-black);
  color: var(--paper-white);
  font-weight: 900;
  font-size: var(--font-size-lg);
}
.d-name {
  font-weight: 900;
  font-size: var(--font-size-lg);
}
.d-id {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
}
.d-close {
  margin-left: auto;
  background: none;
  border: none;
  font-size: var(--font-size-lg);
  cursor: pointer;
}
.d-section {
  margin-bottom: 12px;
}
.d-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-weight: 900;
  letter-spacing: 0.05em;
  margin-bottom: 4px;
}
.d-traits {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.j-trait-big {
  background: var(--paper-bg-deep);
  border: var(--border-thin);
  padding: 2px 8px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
}
.none {
  color: var(--ink-faint);
  font-size: var(--font-size-sm);
}
.d-value {
  font-size: var(--font-size-lg);
  font-weight: 900;
}
.d-value.guilty {
  color: var(--accent-red);
}
.d-value.innocent {
  color: var(--accent-green-dark);
}
.d-value .hint {
  font-size: var(--font-size-xs);
  font-weight: normal;
  color: var(--ink-graphite);
  margin-left: 6px;
}
.d-buff {
  display: flex;
  gap: 8px;
  font-size: var(--font-size-sm);
  margin-bottom: 2px;
}
.buff-kind {
  font-weight: 900;
}
.d-actions {
  margin-top: 16px;
}
.btn-unseat {
  width: 100%;
  background: var(--paper-white);
  color: var(--ink-black);
  border: var(--border-medium);
  padding: 10px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-base);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: all var(--transition-fast);
}
.btn-unseat:hover {
  background: var(--accent-gold-light);
  border-color: var(--accent-gold-dark);
}
.enemy-note {
  background: var(--accent-red-light);
  border-left: 3px solid var(--accent-red);
  padding: 10px 12px;
  font-size: var(--font-size-sm);
  color: var(--ink-black);
  line-height: 1.5;
}
</style>
