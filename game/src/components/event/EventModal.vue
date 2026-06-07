<script setup lang="ts">
/**
 * [12 事件系统] 事件对话弹窗（E4）—— 暗牌解密交互（视觉参考 input/事件UI.html）
 *
 * 范式：选项默认只给定性「倾向提示」(opt.hint)，不剧透精确数值；
 *   点击某项 → 锁定 + 全部翻面「解密」后果(effectChips)，选中项高亮、其余灰显；
 *   点「继续」→ orchestrator.resolveEventOption(i) 才真正结算 effects + 推进对话树。
 * 正文保留打字机渐显（点击正文可跳过）。
 *
 * 注：直接读 eventStore.xxx，不用 computed 包 store getter（CLAUDE 铁律；本地派生值如
 *   isTyping/locked/docId 才用 computed）。
 */
import { computed, ref, watch, onUnmounted } from 'vue'
import { useEventStore } from '@/stores/eventStore'
import * as orchestrator from '@/stores/orchestrator'
import { startLoop, stopLoop } from '@/audio/sfx'
import type { EventEffect } from '@/types'
import { EXPOSURE_ORG_LABELS } from '@/types'

const eventStore = useEventStore()

// ── 选择状态：null=未选（暗牌）；number=已选（解密锁定） ──
const selectedIdx = ref<number | null>(null)
const locked = computed(() => selectedIdx.value !== null)

// ── 打字机渐显 ──
const typed = ref('')
let timer: number | undefined
function clear() {
  if (timer !== undefined) {
    clearInterval(timer)
    timer = undefined
  }
  stopLoop('type') // [音效] 停止打字机循环
}
watch(
  () => eventStore.activeNode?.text,
  (text) => {
    clear()
    typed.value = ''
    selectedIdx.value = null // 进新节点 → 重置选择（回到暗牌态）
    if (!text) return
    startLoop('type') // [音效] 打字机循环
    let i = 0
    timer = window.setInterval(() => {
      i += 1
      typed.value = text.slice(0, i)
      if (i >= text.length) clear()
    }, 24)
  },
  { immediate: true },
)
onUnmounted(clear)

const isTyping = computed(() => {
  const n = eventStore.activeNode
  return n != null && typed.value.length < n.text.length
})
function skip() {
  clear()
  const n = eventStore.activeNode
  if (n) typed.value = n.text
}

// 装饰性卷宗编号（右下角 DOC.ID）
const docId = computed(() => {
  const e = eventStore.activeEvent
  if (!e) return ''
  const k = eventStore.state.activeNodeKey ?? 'start'
  return `${String(e.id).padStart(3, '0')}-${k.slice(0, 3).toUpperCase()}`
})

function select(i: number) {
  if (locked.value) return
  selectedIdx.value = i // 仅解密，不结算
}
function confirm() {
  if (selectedIdx.value === null) return
  const i = selectedIdx.value
  selectedIdx.value = null
  orchestrator.resolveEventOption(i) // 真正结算 + 推进（同步内完成，Vue 批量渲染不闪）
}

// ── effect 预览：选项后果 → 可读小标签（解密时显示）──
// 资源类显数值并按好坏着色；status/chance 示意；罪证(crime)隐性只示意不泄露精确值；
// flag / unlock* / schedule* / grant* 等内部标记不显示（剧情后果靠文案体现）。
type Chip = { label: string; tone: 'good' | 'bad' | 'neutral' }
const STATUS_LABELS: Record<string, string> = {
  mafia_protection: '黑帮保护',
  wartime_control: '战时管制',
  scandal_rumor: '流言缠身',
}
function fmt(n: number): string {
  return n > 0 ? `+${n}` : `${n}`
}
function effectChips(effects?: EventEffect[]): Chip[] {
  if (!effects) return []
  const chips: Chip[] = []
  for (const e of effects) {
    switch (e.kind) {
      case 'money':
        chips.push({ label: `$${fmt(e.delta)}`, tone: e.delta >= 0 ? 'good' : 'bad' })
        break
      case 'support':
        chips.push({ label: `支持 ${fmt(e.delta)}`, tone: e.delta >= 0 ? 'good' : 'bad' })
        break
      case 'authority':
        chips.push({ label: `权威 ${fmt(e.delta)}`, tone: e.delta >= 0 ? 'good' : 'bad' })
        break
      case 'stress':
        chips.push({ label: `压力 ${fmt(e.delta)}`, tone: e.delta > 0 ? 'bad' : 'good' })
        break
      case 'opinion':
        chips.push({ label: `民意 ${fmt(e.delta)}`, tone: e.delta >= 0 ? 'good' : 'bad' })
        break
      case 'exposure':
        chips.push({ label: `${EXPOSURE_ORG_LABELS[e.org]} ${fmt(e.delta)}`, tone: e.delta > 0 ? 'bad' : 'good' })
        break
      case 'lifespan':
        chips.push({ label: `寿命 ${fmt(e.delta)}月`, tone: e.delta >= 0 ? 'good' : 'bad' })
        break
      case 'crime':
        chips.push({ label: '罪证 ↑', tone: 'bad' })
        break
      case 'status':
        chips.push({ label: `${STATUS_LABELS[e.status] ?? e.status} ${e.months}月`, tone: 'neutral' })
        break
      case 'chance':
        chips.push({ label: `🎲 ${e.p}%`, tone: 'neutral' })
        break
    }
  }
  return chips
}
</script>

<template>
  <div v-if="eventStore.activeEvent && eventStore.activeNode" class="evt-overlay">
    <div class="evt-card">
      <div class="evt-header">
        <span class="evt-tag">{{ eventStore.chapterLabel }}</span>
        <h2 class="evt-title">{{ eventStore.activeEvent.title }}</h2>
      </div>

      <div class="evt-divider" />

      <p class="evt-desc" @click="skip">
        {{ typed }}<span v-if="isTyping" class="evt-caret">▌</span>
      </p>

      <!-- 选项区（正文打完才出）：暗牌态显示文案+倾向提示；locked 后翻面显后果 -->
      <div v-if="!isTyping" class="evt-choices" :class="{ locked }">
        <button
          v-for="(opt, i) in eventStore.activeNode.options"
          :key="i"
          class="evt-choice"
          :class="{ selected: selectedIdx === i }"
          :disabled="locked"
          @click="select(i)"
        >
          <span class="evt-choice-content">
            <span class="evt-choice-text">{{ opt.text }}</span>
            <span
              v-if="opt.hint"
              class="evt-choice-hint"
              :class="{ danger: opt.hintDanger }"
              >{{ opt.hint }}</span
            >
          </span>
          <span class="evt-consequence">
            <template v-if="effectChips(opt.effects).length">
              <span
                v-for="(c, j) in effectChips(opt.effects)"
                :key="j"
                class="evt-stat"
                :class="`evt-stat--${c.tone}`"
                >{{ c.label }}</span
              >
            </template>
            <span v-else class="evt-stat evt-stat--neutral">—</span>
          </span>
        </button>
      </div>

      <div v-if="locked" class="evt-continue-row">
        <button class="evt-continue" @click="confirm">继续 ▸</button>
      </div>
      <p v-if="isTyping" class="evt-skiphint">（点击正文跳过）</p>

      <div class="evt-docid">DOC.ID {{ docId }}</div>
    </div>
  </div>
</template>

<style scoped>
/* 局部色板 / 字体：源自 input/事件UI.html（tokens 没有的暖白纸、深暗红、金 hover 在此还原；
   纯黑沿用 token --ink-black #111111，与参考稿 pure-black 一致）。
   VT323 已由 styles/fonts.css self-host → REF/DOC.ID 直接用真像素字；consequence 含中文走 Courier。 */
.evt-overlay {
  --evt-paper: #fdfcf8;
  --evt-red: #8b2121;
  --evt-red-bg: #f9eaea;
  --evt-red-border: #e2c0c0;
  --evt-gold-bg: #fcf6e5;
  --evt-gold-shadow: rgba(139, 111, 33, 0.12);
  --evt-line: #c8c8c8;
  --evt-desc: #4a4a4a;
  --evt-hint: #888888;
  --evt-hint-danger: #a85a5a;
  --evt-serif: 'Songti SC', 'SimSun', 'Noto Serif CJK SC', 'Noto Serif SC', serif;
  --evt-mono: 'Courier New', Courier, monospace;
  --evt-pixel: 'VT323', 'Courier New', monospace; /* 像素等宽，仅 REF/DOC.ID 等纯英数小标签 */
  --evt-sans: -apple-system, 'PingFang SC', 'Microsoft YaHei', 'Segoe UI', system-ui, sans-serif;

  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(0, 0, 0, 0.75);
  backdrop-filter: blur(3px);
}

.evt-card {
  position: relative;
  width: 100%;
  max-width: 640px;
  background: var(--evt-paper);
  border: 3px solid var(--ink-black);
  box-shadow: 12px 12px 0 var(--ink-black);
  padding: 40px 50px;
  font-family: var(--evt-sans);
}

/* ── header ── */
.evt-header {
  margin-bottom: 20px;
}
.evt-tag {
  display: inline-block;
  background: var(--ink-black);
  color: #ffffff;
  font-size: 12px;
  font-weight: bold;
  letter-spacing: 2px;
  padding: 4px 10px;
  margin-bottom: 15px;
}
.evt-tag::before {
  content: 'REF: ';
  opacity: 0.7;
  font-family: var(--evt-pixel);
  font-size: 13px;
  margin-right: 4px;
}
.evt-title {
  margin: 0;
  font-family: var(--evt-serif);
  font-size: 28px;
  font-weight: 900;
  line-height: 1.3;
  color: var(--ink-black);
}

/* ── 双线分隔 ── */
.evt-divider {
  position: relative;
  width: 100%;
  height: 2px;
  margin: 20px 0 25px;
  background: var(--ink-black);
}
.evt-divider::after {
  content: '';
  position: absolute;
  top: 6px;
  left: 0;
  width: 100%;
  height: 1px;
  background: var(--ink-black);
}

/* ── 正文 ── */
.evt-desc {
  min-height: 84px;
  margin: 0 0 35px;
  font-size: 15px;
  line-height: 1.8;
  color: var(--evt-desc);
  text-align: justify;
  white-space: pre-wrap;
  cursor: text;
}
.evt-caret {
  animation: evt-blink 0.8s steps(1) infinite;
}
@keyframes evt-blink {
  50% {
    opacity: 0;
  }
}

/* ── 选项 ── */
.evt-choices {
  display: flex;
  flex-direction: column;
  gap: 15px;
}
.evt-choice {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 80px;
  padding: 18px 20px;
  text-align: left;
  background: transparent;
  border: 1px solid var(--evt-line);
  cursor: pointer;
  overflow: hidden;
  transition: all 0.2s ease;
}
.evt-choice-content {
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: opacity 0.2s ease;
}
.evt-choice-text {
  font-size: 15px;
  font-weight: bold;
  line-height: 1.4;
  color: var(--ink-black);
}
.evt-choice-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  font-family: var(--evt-serif);
  font-size: 12px;
  font-style: italic;
  color: var(--evt-hint);
}
.evt-choice-hint::before {
  content: '';
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: var(--evt-hint);
}
.evt-choice-hint.danger {
  color: var(--evt-hint-danger);
}
.evt-choice-hint.danger::before {
  background: var(--evt-hint-danger);
}

/* 金色 hover（仅未锁定时）：抬起 + 淡金高光 + 纯黑锁边 */
.evt-choices:not(.locked) .evt-choice:hover {
  background: var(--evt-gold-bg);
  border-color: var(--ink-black);
  transform: translateY(-3px);
  box-shadow: 0 6px 16px var(--evt-gold-shadow);
}

/* ── 解密后果（翻面）── */
.evt-consequence {
  position: absolute;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.3s ease 0.2s;
}
.evt-stat {
  font-family: var(--evt-mono);
  font-size: 16px;
  font-weight: bold;
  letter-spacing: 2px;
}
.evt-stat--good {
  color: var(--ink-black);
}
.evt-stat--bad {
  color: var(--evt-red);
  background: var(--evt-red-bg);
  padding: 4px 12px;
  border: 1px solid var(--evt-red-border);
}
.evt-stat--neutral {
  color: var(--evt-desc);
}

/* locked：全部翻面（content 淡出、consequence 淡入），选中高亮、其余灰显锁定 */
.evt-choices.locked .evt-choice-content {
  opacity: 0;
  position: absolute;
}
.evt-choices.locked .evt-consequence {
  opacity: 1;
  position: relative;
}
.evt-choices.locked .evt-choice {
  align-items: center;
  pointer-events: none;
}
.evt-choices.locked .evt-choice.selected {
  background: #f5f5f5;
  border: 1px dashed var(--ink-black);
  transform: none;
  box-shadow: none;
}
.evt-choices.locked .evt-choice:not(.selected) {
  opacity: 0.3;
  filter: grayscale(100%);
  background: transparent;
  border-color: #e0e0e0;
}

/* ── 继续 ── */
.evt-continue-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 24px;
}
.evt-continue {
  font-family: var(--evt-sans);
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 2px;
  color: var(--evt-paper);
  background: var(--ink-black);
  border: 2px solid var(--ink-black);
  padding: 10px 28px;
  cursor: pointer;
  box-shadow: 4px 4px 0 var(--evt-red);
  transition: transform 0.12s, box-shadow 0.12s;
}
.evt-continue:hover {
  transform: translate(-2px, -2px);
  box-shadow: 6px 6px 0 var(--evt-red);
}
.evt-continue:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--evt-red);
}

.evt-skiphint {
  margin: 0;
  text-align: center;
  font-size: 12px;
  font-style: italic;
  color: var(--evt-hint);
}

.evt-docid {
  position: absolute;
  bottom: 4px;
  right: 4px;
  font-family: var(--evt-pixel);
  font-size: 14px;
  color: #cccccc;
  pointer-events: none;
}
</style>
