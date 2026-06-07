<script setup lang="ts">
/**
 * [V2-TEMP][task32] 审查模式 —— 卷宗袋桌面（Papers-Please 式）
 * 证词以卡牌进卷宗袋 → 点开是从屏幕下方滑出的半屏桌子 → 左侧可拖动的口语证词卡（词条从口语取）、
 * 右侧「法官的思考」= 同一证词的司法扩充版 → 点亮两处对不上的词条 → 对质 → 命中预设矛盾对则戳穿证词。
 * 失败无惩罚，仅消耗 1 次质疑配额。清除指南见 dev/庭审2.0-V2并存说明.md。
 */
import { computed, onMounted, ref } from 'vue'
import { useTrialStoreV2 } from '@/stores/trialStoreV2'
import { witnesses as allWitnesses } from '@/data/loader'

const emit = defineEmits<{ close: []; discredit: [number[]] }>()
const trialV2 = useTrialStoreV2()

// 桌子从屏幕下方滑出 / 关闭时滑回
const visible = ref(false)
onMounted(() => {
  requestAnimationFrame(() => {
    visible.value = true
  })
})
function close(): void {
  visible.value = false
  setTimeout(() => emit('close'), 300)
}

type Seg = { t: 'text'; s: string } | { t: 'term'; label: string; key: string }
/** 把口语里的 `[显示文字|词条key]` 标记解析成「纯文本 / 可点词条」段落序列 */
function parseColloquial(text: string): Seg[] {
  const re = /\[([^\]|]+)\|([^\]]+)\]/g
  const segs: Seg[] = []
  let last = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) segs.push({ t: 'text', s: text.slice(last, m.index) })
    segs.push({ t: 'term', label: m[1]!, key: m[2]! })
    last = m.index + m[0].length
  }
  if (last < text.length) segs.push({ t: 'text', s: text.slice(last) })
  return segs
}

/** 卷宗袋里的证词卡（运行时证人 join 静态 口语/司法） */
const docs = computed(() =>
  trialV2.witnesses.filter((rw) => rw.summoned).map((rw) => {
    const stat = allWitnesses.find((w) => w.id === rw.witnessId)
    return {
      id: rw.witnessId,
      name: rw.name,
      side: rw.side,
      discredited: rw.discredited ?? false,
      summary: stat?.summary ?? stat?.description ?? '',
      colloquial: stat?.colloquial ?? '（无口语证词）',
      judicial: stat?.judicial ?? [],
    }
  }),
)

// ── 桌面布局：每张卡的位置 / 层级（按 witnessId）；focusedId = 右侧司法面板当前显示谁 ──
type Layout = { x: number; y: number; z: number }
const layout = ref<Record<number, Layout>>({})
let topZ = 10
const focusedId = ref<number | null>(null)
docs.value.forEach((d, i) => {
  layout.value[d.id] = { x: 18 + i * 240, y: 14 + (i % 2) * 66, z: ++topZ }
})
focusedId.value = docs.value[0]?.id ?? null
const focusedDoc = computed(() => docs.value.find((d) => d.id === focusedId.value) ?? null)
function cardStyle(id: number) {
  const l = layout.value[id]
  return l ? { left: l.x + 'px', top: l.y + 'px', zIndex: l.z } : {}
}
/** 聚焦某卡：置顶 + 右侧司法面板切到它 */
function focus(id: number): void {
  const l = layout.value[id]
  if (l) l.z = ++topZ
  focusedId.value = id
}

// ── 拖动 ──
const dragId = ref<number | null>(null)
let dragDX = 0
let dragDY = 0
function onCardDown(e: MouseEvent, id: number): void {
  const l = layout.value[id]
  if (!l) return
  focus(id)
  dragId.value = id
  dragDX = e.clientX - l.x
  dragDY = e.clientY - l.y
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}
function onMove(e: MouseEvent): void {
  const id = dragId.value
  if (id === null) return
  const l = layout.value[id]
  if (!l) return
  l.x = e.clientX - dragDX
  l.y = e.clientY - dragDY
}
function onUp(): void {
  dragId.value = null
  window.removeEventListener('mousemove', onMove)
  window.removeEventListener('mouseup', onUp)
}

// ── 选词条 + 对质 ──
const selected = ref<{ key: string; label: string; witnessId: number }[]>([])
function isSelected(witnessId: number, key: string): boolean {
  return selected.value.some((s) => s.witnessId === witnessId && s.key === key)
}
function toggleTerm(witnessId: number, key: string, label: string): void {
  focus(witnessId)
  const i = selected.value.findIndex((s) => s.witnessId === witnessId && s.key === key)
  if (i >= 0) {
    selected.value = selected.value.filter((_, idx) => idx !== i)
    return
  }
  selected.value = [...selected.value, { key, label, witnessId }].slice(-2) // 只保留最近 2 个
}

const result = ref<'success' | 'fail' | null>(null)
let resultTimer: ReturnType<typeof setTimeout> | null = null
const canCite = computed(() => selected.value.length === 2 && trialV2.reviewLeft > 0)
const sel0 = computed(() => selected.value[0] ?? null)
const sel1 = computed(() => selected.value[1] ?? null)
function onCite(): void {
  if (!canCite.value) return
  const a = selected.value[0]!
  const b = selected.value[1]!
  const r = trialV2.citeContradiction(a.key, b.key)
  result.value = r.matched ? 'success' : 'fail'
  if (r.matched) emit('discredit', r.shakenJurorIds) // [task32 slice3] 通知主页演出：动摇的陪审员
  selected.value = []
  if (resultTimer !== null) clearTimeout(resultTimer)
  resultTimer = setTimeout(() => {
    result.value = null
    resultTimer = null
  }, 2800)
}
</script>

<template>
  <div class="rv2-desk" :class="{ shown: visible }">
    <header class="rv2-head">
      <span class="rv2-title">🗂️ 卷宗袋 · 审查</span>
      <span class="rv2-quota">质疑次数剩 <b>{{ trialV2.reviewLeft }}</b></span>
      <span class="rv2-tip">拖动证词卡 · 右侧为本席司法研判 · 点亮两处矛盾词条对质</span>
      <button class="rv2-close" @click="close">✕ 退出审查</button>
    </header>

    <div class="rv2-surface">
      <!-- 左：口语证词卡（可拖动） -->
      <div class="rv2-cards">
        <div
          v-for="d in docs"
          :key="d.id"
          class="rv2-card"
          :class="{ discredited: d.discredited, dragging: dragId === d.id, focused: focusedId === d.id }"
          :style="cardStyle(d.id)"
        >
          <div class="rv2-card-head" @mousedown="onCardDown($event, d.id)">
            <span class="rv2-card-name">{{ d.name }}</span>
            <span class="rv2-card-side" :class="d.side === '原告' ? 'p' : 'def'">{{ d.side }}方</span>
          </div>
          <p class="rv2-card-summary">{{ d.summary }}</p>
          <p class="rv2-card-colloquial">
            <template v-for="(seg, si) in parseColloquial(d.colloquial)" :key="si">
              <span v-if="seg.t === 'text'">{{ seg.s }}</span>
              <button
                v-else
                class="rv2-term"
                :class="{ on: isSelected(d.id, seg.key) }"
                :disabled="d.discredited"
                @mousedown.stop
                @click="toggleTerm(d.id, seg.key, seg.label)"
              >{{ seg.label }}</button>
            </template>
          </p>
          <div v-if="d.discredited" class="rv2-stamp">证 词 作 废</div>
        </div>
      </div>

      <!-- 右：法官的思考 = 司法扩充版 -->
      <aside class="rv2-judicial">
        <div class="rv2-jud-head">⚖ 法官的思考 · 司法研判</div>
        <div v-if="focusedDoc" class="rv2-jud-body">
          <div class="rv2-jud-name">
            {{ focusedDoc.name }}
            <span v-if="focusedDoc.discredited" class="rv2-jud-void">· 已作废</span>
          </div>
          <div class="rv2-jud-legend">
            <span class="rv2-lg time">时间线</span>
            <span class="rv2-lg evidence">物证</span>
            <span class="rv2-lg key">要害</span>
          </div>
          <template v-if="focusedDoc.judicial.length">
            <p
              v-for="(blk, i) in focusedDoc.judicial"
              :key="i"
              class="rv2-jud-p"
              :class="'rv2-jud-' + blk.tone"
            >{{ blk.text }}</p>
          </template>
          <p v-else class="rv2-jud-none">（该证词暂无司法扩充版）</p>
        </div>
        <div v-else class="rv2-jud-empty">点选任一证词卡，本席将其拟成法言法语……</div>
      </aside>
    </div>

    <footer class="rv2-foot">
      <div class="rv2-sel">
        <span class="rv2-sel-label">对质：</span>
        <span v-if="sel0" class="rv2-sel-chip">{{ sel0.label }}</span>
        <span v-else class="rv2-sel-ph">点第 1 处词条</span>
        <span class="rv2-sel-vs">⚔</span>
        <span v-if="sel1" class="rv2-sel-chip">{{ sel1.label }}</span>
        <span v-else class="rv2-sel-ph">点第 2 处词条</span>
      </div>
      <button class="rv2-cite" :disabled="!canCite" @click="onCite">⚖ 对质</button>
      <transition name="rv2-res">
        <span v-if="result" class="rv2-res" :class="result === 'success' ? 'ok' : 'no'">
          {{ result === 'success' ? '✓ 戳穿成功！证词作废' : '✗ 对不上，白费一次质疑' }}
        </span>
      </transition>
    </footer>
  </div>
</template>

<style scoped>
.rv2-desk {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  width: min(940px, 90vw);
  margin: 0 auto;
  height: 58vh;
  z-index: 200;
  display: flex;
  flex-direction: column;
  border: 3px solid var(--ink-black);
  border-bottom: none;
  /* 灰木桌纹：横向板缝 + 细木纹 + 纵深底色 */
  background:
    repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.26) 0 2px, transparent 2px 70px),
    repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.022) 0 1px, transparent 1px 5px),
    linear-gradient(180deg, #424143 0%, #343436 100%);
  box-shadow: inset 0 0 70px rgba(0, 0, 0, 0.45), 0 -8px 34px rgba(0, 0, 0, 0.55);
  transform: translateY(100%);
  transition: transform 0.26s cubic-bezier(0.4, 0, 1, 1);
}
.rv2-desk.shown {
  transform: translateY(0);
  animation: rv2-drawer-in 0.62s both;
}
@keyframes rv2-drawer-in {
  0% {
    transform: translateY(100%);
    animation-timing-function: cubic-bezier(0.18, 0.7, 0.3, 1);
  }
  46% {
    transform: translateY(0);
  }
  60% {
    transform: translateY(-4.5%);
  }
  74% {
    transform: translateY(2.2%);
  }
  86% {
    transform: translateY(-1%);
  }
  94% {
    transform: translateY(0.4%);
  }
  100% {
    transform: translateY(0);
  }
}

.rv2-head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px 16px;
  background: var(--ink-black);
  color: var(--paper-white);
  border-bottom: 3px solid var(--accent-gold, #c79a3b);
  z-index: 5;
}
.rv2-title {
  font-size: var(--font-size-md);
  font-weight: 900;
  letter-spacing: 2px;
}
.rv2-quota b {
  color: var(--accent-gold, #c79a3b);
  font-size: var(--font-size-md);
}
.rv2-tip {
  font-size: var(--font-size-xs);
  opacity: 0.66;
}
.rv2-close {
  margin-left: auto;
  border: 2px solid var(--paper-white);
  background: transparent;
  color: var(--paper-white);
  font-family: inherit;
  font-weight: 900;
  padding: 5px 11px;
  cursor: pointer;
}
.rv2-close:hover {
  background: var(--accent-red);
  border-color: var(--accent-red);
}

.rv2-surface {
  flex: 1;
  display: flex;
  min-height: 0;
}
.rv2-cards {
  position: relative;
  flex: 1;
  overflow: hidden;
}

.rv2-card {
  position: absolute;
  width: 240px;
  background: #f3eede;
  border: 3px solid var(--ink-black);
  box-shadow: 5px 6px 0 rgba(0, 0, 0, 0.4);
  display: flex;
  flex-direction: column;
}
.rv2-card.focused {
  box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 6px 7px 0 rgba(0, 0, 0, 0.4);
}
.rv2-card.dragging {
  box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 10px 12px 0 rgba(0, 0, 0, 0.45);
}
.rv2-card.discredited {
  opacity: 0.6;
  filter: grayscale(0.55);
}
.rv2-card-head {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  background: var(--ink-black);
  color: var(--paper-white);
  cursor: grab;
  user-select: none;
}
.rv2-card.dragging .rv2-card-head {
  cursor: grabbing;
}
.rv2-card-name {
  font-weight: 900;
  font-size: var(--font-size-xs);
}
.rv2-card-side {
  margin-left: auto;
  font-size: 10px;
  font-weight: 900;
  padding: 1px 6px;
  border: 1.5px solid var(--paper-white);
}
.rv2-card-side.p {
  background: var(--accent-red);
}
.rv2-card-side.def {
  background: var(--ink-graphite, #55534e);
}
.rv2-card-summary {
  margin: 0;
  padding: 7px 10px 0;
  font-weight: 700;
  font-style: italic;
  font-size: 11px;
  color: var(--ink-graphite, #4a4a4a);
}
.rv2-card-colloquial {
  margin: 0;
  padding: 7px 10px 11px;
  line-height: 1.7;
  font-size: var(--font-size-sm);
}
.rv2-term {
  font: inherit;
  font-weight: 900;
  color: var(--ink-black);
  background: rgba(199, 154, 59, 0.18);
  border: none;
  border-bottom: 2px solid var(--accent-gold, #c79a3b);
  padding: 0 2px;
  margin: 0 1px;
  cursor: pointer;
  transition: background 0.12s;
}
.rv2-term:hover:not(:disabled) {
  background: rgba(199, 154, 59, 0.45);
}
.rv2-term.on {
  background: var(--accent-red);
  color: var(--paper-white);
  border-bottom-color: var(--ink-black);
}
.rv2-term:disabled {
  cursor: default;
  border-bottom-style: dotted;
}
.rv2-stamp {
  position: absolute;
  top: 52%;
  left: 50%;
  transform: translate(-50%, -50%) rotate(-13deg);
  font-size: 22px;
  font-weight: 900;
  letter-spacing: 3px;
  color: var(--accent-red);
  border: 4px solid var(--accent-red);
  padding: 3px 11px;
  border-radius: 5px;
  opacity: 0.85;
  pointer-events: none;
  white-space: nowrap;
}

.rv2-judicial {
  width: 330px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: #e7e2d3;
  border-left: 3px solid var(--ink-black);
}
.rv2-jud-head {
  padding: 9px 13px;
  font-weight: 900;
  letter-spacing: 1px;
  background: var(--ink-black);
  color: var(--accent-gold, #c79a3b);
  border-bottom: 2px solid var(--accent-gold, #c79a3b);
}
.rv2-jud-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 14px;
}
.rv2-jud-name {
  font-weight: 900;
  font-size: var(--font-size-sm);
  border-bottom: 2px solid var(--ink-black);
  padding-bottom: 6px;
  margin-bottom: 9px;
}
.rv2-jud-void {
  color: var(--accent-red);
  font-size: var(--font-size-xs);
}
.rv2-jud-legend {
  display: flex;
  gap: 12px;
  margin-bottom: 11px;
  padding-bottom: 8px;
  border-bottom: 1px dashed rgba(26, 26, 26, 0.25);
  font-size: 10px;
  font-weight: 800;
  color: var(--ink-graphite, #4a4a4a);
}
.rv2-lg {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.rv2-lg::before {
  content: '';
  width: 9px;
  height: 9px;
  border: 1px solid rgba(0, 0, 0, 0.45);
}
.rv2-lg.time::before {
  background: #3c5a6e;
}
.rv2-lg.evidence::before {
  background: #8a6a26;
}
.rv2-lg.key::before {
  background: #9e2b25;
}
.rv2-jud-p {
  margin: 0 0 9px;
  line-height: 1.8;
  font-size: var(--font-size-sm);
  text-align: justify;
  letter-spacing: 0.2px;
  color: #2a2722;
}
.rv2-jud-p:last-child {
  margin-bottom: 0;
}
.rv2-jud-meta {
  color: #787264;
  font-size: var(--font-size-xs);
}
.rv2-jud-header {
  font-weight: 900;
  color: var(--ink-black);
  border-left: 4px solid var(--accent-gold, #c79a3b);
  padding-left: 8px;
  margin-top: 5px;
}
.rv2-jud-time {
  color: #3c5a6e;
}
.rv2-jud-fact {
  color: #2a2722;
}
.rv2-jud-key {
  color: #9e2b25;
  font-weight: 700;
}
.rv2-jud-evidence {
  color: #8a6a26;
  font-weight: 700;
}
.rv2-jud-none {
  margin: 0;
  font-style: italic;
  color: #8c867a;
}
.rv2-jud-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
  font-style: italic;
  color: #8c867a;
}

.rv2-foot {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 10px 16px;
  background: var(--ink-black);
  color: var(--paper-white);
  border-top: 3px solid var(--accent-gold, #c79a3b);
  z-index: 5;
}
.rv2-sel {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 800;
}
.rv2-sel-chip {
  background: var(--accent-red);
  color: var(--paper-white);
  font-weight: 900;
  padding: 3px 10px;
  border: 2px solid var(--paper-white);
}
.rv2-sel-ph {
  color: #8a8478;
  font-style: italic;
}
.rv2-sel-vs {
  font-size: var(--font-size-md);
}
.rv2-cite {
  border: 3px solid var(--paper-white);
  background: var(--accent-gold, #c79a3b);
  color: var(--ink-black);
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  padding: 7px 18px;
  cursor: pointer;
  transition: transform 0.1s;
}
.rv2-cite:hover:not(:disabled) {
  transform: translateY(2px);
}
.rv2-cite:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.rv2-res {
  font-weight: 900;
  padding: 5px 12px;
  border: 2px solid var(--paper-white);
}
.rv2-res.ok {
  background: var(--accent-green, #2f7d4f);
}
.rv2-res.no {
  background: #6b665c;
}
.rv2-res-enter-active {
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s;
}
.rv2-res-leave-active {
  transition: opacity 0.3s;
}
.rv2-res-enter-from {
  opacity: 0;
  transform: scale(0.8);
}
.rv2-res-leave-to {
  opacity: 0;
}
</style>
