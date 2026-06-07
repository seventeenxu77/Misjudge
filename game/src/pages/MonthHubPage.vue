<script setup lang="ts">
/**
 * 月度大厅 — 地图驱动模型（H2+H3+H5 重写）。
 *
 * 布局（按 `大厅修饰参考.html` 复刻）：
 *   ┌─ HUD 60px ──────────────────────────────────────────────────────────┐
 *   │ [MisJudge][📅 第X月]    [⚡体力(占位)][权威][金钱][寿命★][压力★]  │
 *   ├─ middle-layer (flex:1) ─────────────────────────────────────────────┤
 *   │  ┌─ sidebar 320px ─┐  ┌─ map-viewport (pan/zoom) ─────────────────┐ │
 *   │  │ 每日内参 占位   │  │  map-canvas 2000×1500 网格背景 + 7 节点    │ │
 *   │  │ 待办任务 占位   │  │                                            │ │
 *   │  │ 势力声望(数据)  │  │  🏛️ 最高法院  ⛓️ 监狱  🏥 医院             │ │
 *   │  │ 个人羁绊 占位   │  │  ⚖️ 黑市  👥 陪审团  📺 新闻  🏠 宅邸    │ │
 *   │  └─────────────────┘  └────────────────────────────────────────────┘ │
 *   ├─ footer 180px ─────────────────────────────────────────────────────┤
 *   │  ┌─ macro-calendar (flex:1) ────────────────────────┐  ┌─ advance ─┐│
 *   │  │ 📌 年度排期概览                                 │  │ ▶下个月  ││
 *   │  │ 1月(今) 2月 3月 ... 12月  + 案件色块            │  │         ││
 *   │  └──────────────────────────────────────────────────┘  └──────────┘│
 *   └─────────────────────────────────────────────────────────────────────┘
 *
 * 浮层：MonthSummary（月度结算，推进后弹出）
 */
import { computed, onMounted, ref } from 'vue'
import * as orchestrator from '@/stores/orchestrator'
import { useCaseStore } from '@/stores/caseStore'
import { useHealthStore } from '@/stores/healthStore'
import { useWalletStore } from '@/stores/walletStore'
import { useReputationStore } from '@/stores/reputationStore'
import { useExposureStore } from '@/stores/exposureStore'
import { useStaminaStore } from '@/stores/staminaStore'
import { useEventStore } from '@/stores/eventStore'
import { playSfx } from '@/audio/sfx'
import MonthSummary from '@/components/case/MonthSummary.vue'
import { useNewsStore } from '@/stores/newsStore'
import { usePrisonStore } from '@/stores/prisonStore'
import { generateBriefings } from '@/systems/briefing'
import courtBg from '@art/backgrounds/Supreme Court.png'
import prisonBg from '@art/backgrounds/Affiliated Prison.png'
import hospitalBg from '@art/backgrounds/City Hospital.png'
import blackmarketBg from '@art/backgrounds/Underground Syndicate.png'
import juryBg from '@art/backgrounds/Jury Office.png'
import newsBg from '@art/backgrounds/News Media Center.png'
import residenceBg from "@art/backgrounds/Judge's Residence.png"

type SubView =
  | 'court-hub'
  | 'prison'
  | 'hospital'
  | 'blackmarket'
  | 'jury'
  | 'news'
  | 'residence'

const emit = defineEmits<{
  navigate: [target: SubView]
}>()

const caseStore = useCaseStore()
const healthStore = useHealthStore()
const walletStore = useWalletStore()
const repStore = useReputationStore()
const expStore = useExposureStore()
const staminaStore = useStaminaStore()
const newsStore = useNewsStore()
const prisonStore = usePrisonStore()
const eventStore = useEventStore()

function getCaseTitle(id: number): string | undefined {
  return caseStore.getCase(id)?.title
}

function onAdvanceMonth() {
  if (!caseStore.canAdvanceMonth) {
    playSfx('no') // [音效] 推进被拒（仍有未开庭案件）
    return
  }
  orchestrator.advanceMonth()
}

function onDismissResolutions() {
  caseStore.dismissLastResolutions()
}

const lifespanDanger = computed(() => healthStore.state.monthsRemaining < 12)
const stressDanger = computed(() => healthStore.state.stressLevel >= 80)

// ─────────────────────────────────────────────────────────────
// 地图节点定义（top% / left% 在 2000×1500 canvas 内）
// ─────────────────────────────────────────────────────────────

interface MapNode {
  view: SubView
  icon: string
  label: string
  desc: string
  top: string
  left: string
  dim?: boolean
}

const mapNodes: MapNode[] = [
  { view: 'court-hub',   icon: '🏛️', label: '最高法院',     desc: '受理案件 · 开庭审理 · 行使审判权', top: '50%', left: '50%' },
  { view: 'prison',      icon: '⛓️', label: '附属监狱',     desc: '关押犯人 · 监狱劳力 · 会客赎买',   top: '20%', left: '78%' },
  { view: 'hospital',    icon: '🏥', label: '市立医院',     desc: '投资持股 · 医疗科技 · 购置药片',   top: '78%', left: '22%' },
  { view: 'blackmarket', icon: '⚖️', label: '地下盘口',     desc: '灰色交易 · 暗箱操作（未解锁）',     top: '28%', left: '22%', dim: true },
  { view: 'jury',        icon: '👥', label: '陪审团事务所', desc: '招募 · 解雇 · 调整陪审团构成',     top: '70%', left: '70%' },
  { view: 'news',        icon: '📺', label: '新闻媒体中心', desc: '引导舆论 · 查看时局头条',         top: '24%', left: '54%' },
  { view: 'residence',   icon: '🏠', label: '法官宅邸',     desc: '休假减压 · 体力回满 · 私人事务',   top: '64%', left: '38%' },
]

/** 节点 → 目标地点背景图（前往过场用「对应的图」） */
const nodeBg: Record<SubView, string> = {
  'court-hub': courtBg,
  prison: prisonBg,
  hospital: hospitalBg,
  blackmarket: blackmarketBg,
  jury: juryBg,
  news: newsBg,
  residence: residenceBg,
}

/** 每个节点相对当前所在位置的状态（高亮 / 可达 / 消耗），驱动地图视觉。 */
const nodeStates = computed(() =>
  mapNodes.map((node) => {
    const isCurrent = node.view === staminaStore.currentNode
    const { reachable, cost } = staminaStore.canReach(node.view, healthStore.walkDiscountFactor)
    return { node, isCurrent, reachable, cost }
  }),
)

/**
 * [庭前探案] 哪些节点挂「📍本案可取证」角标：active case 的 investigationSites 里
 * 该节点未探过（inv_<caseId>_<node> flag 未置）。月度 month 锁的精确门由 orchestrator
 * 的 encounter 派发把关，角标只做"有未探的点"提示。
 */
const investigableNodes = computed<Set<string>>(() => {
  const set = new Set<string>()
  for (const ac of caseStore.activeCases) {
    for (const s of ac.case.investigationSites ?? []) {
      if (!eventStore.hasFlag(`inv_${ac.case.id}_${s.node}`)) set.add(s.node)
    }
  }
  return set
})

/** 待确认前往的节点：点击节点先打开确认面板，确认后才真正移动扣体力。 */
const pendingNode = ref<MapNode | null>(null)

/** 前往过场：移动结算后弹小窗，图标从起点走到终点（~1.2s），再进子页。 */
const traveling = ref<{ node: MapNode; mode: 'walk' | 'taxi'; fromIcon: string } | null>(null)
let travelTimer: ReturnType<typeof setTimeout> | null = null

/** 待确认节点的移动信息（走路消耗/体力够否 + 打车车费/钱够否）。 */
const pendingInfo = computed(() => {
  const node = pendingNode.value
  if (!node) return null
  const isCurrent = node.view === staminaStore.currentNode
  const { reachable, cost } = staminaStore.canReach(node.view, healthStore.walkDiscountFactor)
  const fare = staminaStore.taxiFare(node.view)
  return {
    isCurrent,
    cost,                                 // 走路体力消耗
    canWalk: reachable,                   // 体力够走路
    after: staminaStore.current - cost,   // 走路后体力
    fare,                                 // 打车车费
    canTaxi: walletStore.balance >= fare, // 钱够打车
  }
})

function onNodeClick(node: MapNode, e: MouseEvent) {
  // 只有点击距离 < panThreshold 才算"点击"（防止拖拽误触发）
  if (didPan.value) return
  e.stopPropagation()
  pendingNode.value = node // 打开确认面板，确认后才前往
}

/** 走路前往：扣体力（当前所在地 cost 0，直接进入不播过场）。 */
function confirmWalk() {
  const node = pendingNode.value
  if (!node) return
  const target = node.view
  if (target === staminaStore.currentNode) {
    pendingNode.value = null
    emit('navigate', target)
    return
  }
  if (!staminaStore.canReach(target).reachable) return // 体力不足：按钮本已禁用，此处保险
  const from = staminaStore.currentNode // 记录起点（移动前）
  orchestrator.navigateToNode(target) // 走路：扣体力 + 更新 currentNode
  playSfx('walk') // [音效] 走路前往
  startTravel(node, 'walk', from)
}

/** 打车前往：扣钱、不耗体力（钱不足时按钮已禁用，此处保险）。 */
function confirmTaxi() {
  const node = pendingNode.value
  if (!node) return
  const from = staminaStore.currentNode // 记录起点（移动前）
  const { success } = orchestrator.takeTaxi(node.view, node.label)
  if (!success) return
  playSfx('car') // [音效] 打车前往
  startTravel(node, 'taxi', from)
}

/** 启动前往过场：地图之上弹小窗，图标从起点走到终点，1.2s 后进子页。 */
function startTravel(node: MapNode, mode: 'walk' | 'taxi', from: SubView) {
  pendingNode.value = null
  const fromIcon = mapNodes.find((n) => n.view === from)?.icon ?? '🏠'
  traveling.value = { node, mode, fromIcon }
  if (travelTimer) clearTimeout(travelTimer)
  travelTimer = setTimeout(() => {
    traveling.value = null
    emit('navigate', node.view)
  }, 1200)
}

/** 取消前往：关闭面板，留在大厅（不消耗）。 */
function cancelMove() {
  pendingNode.value = null
}

// ─────────────────────────────────────────────────────────────
// [12 每日内参] 侧栏自动告警（读各 store 状态实时派生，不持久化）
// ─────────────────────────────────────────────────────────────

/** 当前内参告警卡（危机→警告→情报；空数组 = 风平浪静）。 */
const briefings = computed(() => {
  const orgs = expStore.state.orgs
  const investigating = Object.values(expStore.state.activeInvestigations).filter(Boolean).length
  return generateBriefings({
    stressLevel: healthStore.state.stressLevel,
    monthsRemaining: healthStore.state.monthsRemaining,
    heartAttacksRemaining: healthStore.heartAttacksRemaining,
    newSurgeries: healthStore.availableSurgeries.length,
    balance: walletStore.balance,
    evidenceTier: expStore.evidenceTier,
    orgs: {
      human_rights: orgs.human_rights,
      anticorruption: orgs.anticorruption,
      media: orgs.media,
    },
    investigating,
    riotRisk: prisonStore.state.riotCoefficient - prisonStore.state.antiRiotLevel,
    prisonerCount: prisonStore.prisonerCount,
    expiringCases: caseStore.pendingCases
      .filter((c) => c.deadlineMonth <= caseStore.currentMonth)
      .map((c) => c.title),
    staminaCurrent: staminaStore.current,
    newsCount: newsStore.lastMonthNews.length,
  })
})

/** 点内参卡 → 复用前往确认面板（走体力/打车，不白嫖移动）。 */
function onBriefingClick(target: SubView) {
  const node = mapNodes.find((n) => n.view === target)
  if (node) pendingNode.value = node
}

// ─────────────────────────────────────────────────────────────
// 地图 pan / zoom
// ─────────────────────────────────────────────────────────────

const CANVAS_W = 2000
const CANVAS_H = 1500

const translateX = ref(0)
const translateY = ref(0)
const scaleFactor = ref(0.5)

const viewportRef = ref<HTMLElement | null>(null)
const isPanning = ref(false)
const didPan = ref(false)
let startX = 0
let startY = 0
let originTX = 0
let originTY = 0
const PAN_THRESHOLD = 5

function centerCanvas() {
  if (!viewportRef.value) return
  const w = viewportRef.value.clientWidth
  const h = viewportRef.value.clientHeight
  translateX.value = (w - CANVAS_W * scaleFactor.value) / 2
  translateY.value = (h - CANVAS_H * scaleFactor.value) / 2
}

onMounted(() => {
  centerCanvas()
})

function onMouseDown(e: MouseEvent) {
  isPanning.value = true
  didPan.value = false
  startX = e.clientX
  startY = e.clientY
  originTX = translateX.value
  originTY = translateY.value
}
function onMouseMove(e: MouseEvent) {
  if (!isPanning.value) return
  const dx = e.clientX - startX
  const dy = e.clientY - startY
  if (Math.abs(dx) + Math.abs(dy) > PAN_THRESHOLD) {
    didPan.value = true
  }
  translateX.value = originTX + dx
  translateY.value = originTY + dy
}
function onMouseUp() {
  isPanning.value = false
}
function onMouseLeave() {
  isPanning.value = false
}
function onWheel(e: WheelEvent) {
  if (!viewportRef.value) return
  e.preventDefault()
  const rect = viewportRef.value.getBoundingClientRect()
  const cx = e.clientX - rect.left
  const cy = e.clientY - rect.top
  const oldScale = scaleFactor.value
  const factor = e.deltaY > 0 ? 1 / 1.1 : 1.1
  const newScale = Math.max(0.3, Math.min(2, oldScale * factor))
  // 让缩放以鼠标位置为锚点
  const ratio = newScale / oldScale
  translateX.value = cx - (cx - translateX.value) * ratio
  translateY.value = cy - (cy - translateY.value) * ratio
  scaleFactor.value = newScale
}

function onZoomIn() {
  const factor = 1.2
  const newScale = Math.min(2, scaleFactor.value * factor)
  const ratio = newScale / scaleFactor.value
  // 以中心为锚点
  if (viewportRef.value) {
    const cx = viewportRef.value.clientWidth / 2
    const cy = viewportRef.value.clientHeight / 2
    translateX.value = cx - (cx - translateX.value) * ratio
    translateY.value = cy - (cy - translateY.value) * ratio
  }
  scaleFactor.value = newScale
}
function onZoomOut() {
  const factor = 1 / 1.2
  const newScale = Math.max(0.3, scaleFactor.value * factor)
  const ratio = newScale / scaleFactor.value
  if (viewportRef.value) {
    const cx = viewportRef.value.clientWidth / 2
    const cy = viewportRef.value.clientHeight / 2
    translateX.value = cx - (cx - translateX.value) * ratio
    translateY.value = cy - (cy - translateY.value) * ratio
  }
  scaleFactor.value = newScale
}
function onResetView() {
  scaleFactor.value = 0.5
  centerCanvas()
}

// ─────────────────────────────────────────────────────────────
// 侧栏多列跳转 tab（每日内参固定 + 势力声望/待办任务/个人羁绊切换）
// ─────────────────────────────────────────────────────────────

type SidebarTab = 'faction' | 'task' | 'affinity'
const activeTab = ref<SidebarTab>('faction')

// 势力声望（接 exposureStore 数据）
interface FactionView {
  key: 'human_rights' | 'anticorruption' | 'media'
  label: string
  value: number
  state: 'normal' | 'watching' | 'investigating' | 'alert'
  stateText: string
  investigatorActive: boolean
}

function exposureToState(value: number, investigating: boolean): FactionView['state'] {
  if (investigating || value >= 85) return 'alert'
  if (value >= 60) return 'investigating'
  if (value >= 30) return 'watching'
  return 'normal'
}
function stateText(s: FactionView['state']): string {
  switch (s) {
    case 'normal':       return '正常监控'
    case 'watching':     return '已被关注'
    case 'investigating': return '调查中'
    case 'alert':        return '红色预警'
  }
}

const factions = computed<FactionView[]>(() => {
  const investigations = expStore.state.activeInvestigations
  const base: FactionView[] = [
    { key: 'human_rights',   label: '人权组织',   value: expStore.state.orgs.human_rights,
      state: exposureToState(expStore.state.orgs.human_rights, !!investigations.human_rights),
      stateText: '', investigatorActive: !!investigations.human_rights },
    { key: 'anticorruption', label: '反腐部门',   value: expStore.state.orgs.anticorruption,
      state: exposureToState(expStore.state.orgs.anticorruption, !!investigations.anticorruption),
      stateText: '', investigatorActive: !!investigations.anticorruption },
    { key: 'media',          label: '调查媒体',   value: expStore.state.orgs.media,
      state: exposureToState(expStore.state.orgs.media, !!investigations.media),
      stateText: '', investigatorActive: !!investigations.media },
  ]
  return base.map((f) => ({ ...f, stateText: stateText(f.state) }))
})

// ─────────────────────────────────────────────────────────────
// 底部 12 月色块日历（精简版）
// ─────────────────────────────────────────────────────────────

const calendarMonths = computed(() => {
  const start = Math.max(1, caseStore.currentMonth - (caseStore.currentMonth - 1) % 12)
  return Array.from({ length: 12 }, (_, i) => start + i)
})

// 把 activeCases 映射成「占 grid 哪些月」的视图块
interface CalBlock {
  caseId: number
  title: string
  difficulty: 'normal' | 'medium' | 'boss'
  startMonth: number
  durationMonths: number
}
const calBlocks = computed<CalBlock[]>(() =>
  caseStore.activeCases.map((ac) => ({
    caseId: ac.case.id,
    title: ac.case.title,
    difficulty: ac.case.difficulty,
    startMonth: ac.scheduledTrialMonths[0],
    durationMonths: ac.case.durationMonths,
  })),
)

function blockGridColumn(b: CalBlock): string {
  // grid-column: <startCol> / span <duration>
  const range = calendarMonths.value
  const startCol = range.indexOf(b.startMonth) + 1
  if (startCol <= 0) return ''
  const maxSpan = Math.min(b.durationMonths, 12 - startCol + 1)
  return `${startCol} / span ${maxSpan}`
}
</script>

<template>
  <div class="hub-page">
    <!-- ═══════════════ 顶部 HUD 60px ═══════════════ -->
    <header id="hud-layer">
      <div class="hud-group">
        <div class="hud-tag dark">MisJudge</div>
        <div class="hud-tag">📅 第 {{ caseStore.currentMonth }} 月</div>
      </div>
      <div class="hud-group">
        <div
          class="hud-tag"
          :class="{ danger: staminaStore.current <= 0 }"
          title="体力：地图移动消耗，月推进 +30，宅邸休假回满"
        >
          ⚡ 体力:
          <div class="stamina-container">
            <div class="stamina-bar-bg">
              <div class="stamina-bar-fill" :style="{ width: staminaStore.percent + '%' }" />
            </div>
            <span>{{ staminaStore.current }}/{{ staminaStore.max }}</span>
          </div>
        </div>
        <div class="hud-tag">权威: {{ repStore.authority }}/100</div>
        <div class="hud-tag">金钱: ¥{{ walletStore.balance }}</div>
        <div class="hud-tag" :class="{ danger: lifespanDanger }">
          寿命: {{ healthStore.state.monthsRemaining }}月
        </div>
        <div class="hud-tag" :class="{ danger: stressDanger }">
          压力: {{ healthStore.state.stressLevel }}/100
        </div>
      </div>
    </header>

    <!-- ═══════════════ 中间层：侧栏 + 地图 ═══════════════ -->
    <div id="middle-layer">
      <!-- 左侧栏（界面.html V4 风格：每日内参固定 + 多列跳转 tab） -->
      <aside id="sidebar-zone">
        <!-- 每日内参：固定告警模块 -->
        <div class="alert-module">
          <div class="module-title">📌 每日内参</div>
          <div v-if="briefings.length === 0" class="alert-empty">
            <span class="a-icon">🕊️</span>
            <p>风平浪静，暂无要务。</p>
          </div>
          <button
            v-for="(b, i) in briefings"
            :key="i"
            class="brief-card"
            :class="b.level"
            :disabled="!b.target"
            @click="b.target && onBriefingClick(b.target)"
          >
            <span class="brief-icon">{{ b.icon }}</span>
            <span class="brief-body">
              <span class="brief-title">{{ b.title }}</span>
              <span class="brief-desc">{{ b.desc }}</span>
            </span>
          </button>
        </div>

        <!-- 多列跳转 tab：势力声望 / 待办任务 / 个人羁绊 -->
        <div class="tabs-module">
          <div class="tabs-header">
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'faction' }"
              @click="activeTab = 'faction'"
            >
              🤝 势力声望
            </button>
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'task' }"
              @click="activeTab = 'task'"
            >
              🎯 待办任务
            </button>
            <button
              class="tab-btn"
              :class="{ active: activeTab === 'affinity' }"
              @click="activeTab = 'affinity'"
            >
              👤 个人羁绊
            </button>
          </div>

          <div class="tab-content">
            <!-- 势力声望（接 exposureStore） -->
            <template v-if="activeTab === 'faction'">
              <div
                v-for="f in factions"
                :key="f.key"
                class="faction-card"
                :class="{ alert: f.state === 'alert' }"
              >
                <div class="faction-header">
                  <span>{{ f.label }}</span>
                  <span class="status-badge" :class="f.state">
                    {{ f.investigatorActive ? '⚠ ' + f.stateText : f.stateText }}
                  </span>
                </div>
                <div class="progress-label">
                  <span>暴露值</span>
                  <span>{{ f.value }}/100</span>
                </div>
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    :class="f.state"
                    :style="{ width: f.value + '%' }"
                  />
                </div>
              </div>
            </template>

            <!-- 待办任务（占位） -->
            <template v-else-if="activeTab === 'task'">
              <div class="placeholder-block">
                <div class="placeholder-title">系统未上线</div>
                <div class="placeholder-desc">
                  主线/支线/羁绊触发的任务清单。需要写策划案 <b>11_任务系统.md</b>。
                </div>
              </div>
            </template>

            <!-- 个人羁绊（占位） -->
            <template v-else>
              <div class="placeholder-block">
                <div class="placeholder-title">galgame 系统未上线</div>
                <div class="placeholder-desc">
                  NPC 好感度 + 私下会面对话事件树 + 解锁能力奖励。需要写策划案 <b>09_NPC与个人羁绊.md</b>。
                </div>
              </div>
            </template>
          </div>
        </div>
      </aside>

      <!-- 右侧地图视口 -->
      <main
        id="map-viewport"
        ref="viewportRef"
        :class="{ panning: isPanning }"
        @mousedown="onMouseDown"
        @mousemove="onMouseMove"
        @mouseup="onMouseUp"
        @mouseleave="onMouseLeave"
        @wheel="onWheel"
      >
        <!-- 缩放控制 -->
        <div class="zoom-controls">
          <button class="zoom-btn" title="放大" @click.stop="onZoomIn">+</button>
          <button class="zoom-btn" title="缩小" @click.stop="onZoomOut">−</button>
          <button class="zoom-btn reset" title="复位" @click.stop="onResetView">⊙</button>
        </div>

        <div
          id="map-canvas"
          :style="{
            transform: `translate(${translateX}px, ${translateY}px) scale(${scaleFactor})`,
          }"
        >
          <div
            v-for="ns in nodeStates"
            :key="ns.node.view"
            class="map-node"
            :class="{
              dim: ns.node.dim,
              current: ns.isCurrent,
              unreachable: !ns.node.dim && !ns.isCurrent && !ns.reachable,
            }"
            :style="{ top: ns.node.top, left: ns.node.left }"
            @mousedown.stop
            @click="onNodeClick(ns.node, $event)"
          >
            <div
              v-if="investigableNodes.has(ns.node.view)"
              class="inv-badge"
              title="本案可在此取证（庭前探案）"
            >
              📍 可取证
            </div>
            <div class="node-label">
              <span class="node-icon">{{ ns.node.icon }}</span>
              <span class="node-name">{{ ns.node.label }}</span>
            </div>
            <div class="node-anchor" />
            <div class="node-cost" :class="{ insufficient: !ns.isCurrent && !ns.reachable }">
              {{ ns.isCurrent ? '◉ 所在' : `⚡ ${ns.cost}` }}
            </div>
          </div>
        </div>
      </main>
    </div>

    <!-- ═══════════════ 底部 footer 180px ═══════════════ -->
    <footer id="agenda-footer">
      <div id="macro-calendar">
        <div class="cal-title">
          <span>📌 年度排期概览</span>
          <span class="cal-hint">进入「最高法院」处理具体卷宗</span>
        </div>
        <div class="grid-container">
          <div
            v-for="m in calendarMonths"
            :key="`h-${m}`"
            class="month-header"
            :class="{ current: m === caseStore.currentMonth }"
            :style="{ gridColumn: `${calendarMonths.indexOf(m) + 1}`, gridRow: 1 }"
          >
            {{ m }}月{{ m === caseStore.currentMonth ? ' (今)' : '' }}
          </div>
          <div
            v-for="(b, i) in calBlocks"
            :key="b.caseId"
            class="case-block"
            :class="`diff-${b.difficulty}`"
            :style="{
              gridColumn: blockGridColumn(b),
              gridRow: (i % 4) + 2,
            }"
            :title="`#${b.caseId} ${b.title}（${b.durationMonths} 月）`"
          >
            #{{ b.caseId }}
          </div>
        </div>
      </div>
      <div id="advance-zone">
        <button
          class="next-btn"
          :disabled="!caseStore.canAdvanceMonth"
          :title="
            caseStore.canAdvanceMonth
              ? '推进到下一个月（寿命 −1）'
              : '本月仍有未开庭案件，无法推进'
          "
          @click="onAdvanceMonth"
        >
          ▶ 下个月
        </button>
      </div>
    </footer>

    <!-- ═══════════════ 浮层：月度结算（推进后弹出） ═══════════════ -->
    <MonthSummary
      :resolutions="caseStore.lastResolutions"
      :news="newsStore.lastMonthNews"
      :wallet-entries="walletStore.lastMonthEntries"
      :wallet-delta="walletStore.lastMonthDelta"
      :get-case-title="getCaseTitle"
      @dismiss="onDismissResolutions"
    />

    <!-- [10 体力] 前往确认面板：点击节点后弹出，预览地点 + 消耗，确认才移动 -->
    <div v-if="pendingNode" class="travel-mask" @click="cancelMove">
      <div class="travel-card" @click.stop>
        <div class="tc-head">
          <span class="tc-icon">{{ pendingNode.icon }}</span>
          <span class="tc-name">{{ pendingNode.label }}</span>
          <span v-if="pendingInfo?.isCurrent" class="tc-here">◉ 所在</span>
        </div>
        <p class="tc-desc">{{ pendingNode.desc }}</p>
        <div class="tc-body">
          <template v-if="pendingInfo?.isCurrent">
            <div class="tc-row"><span>当前所在地</span><span class="tc-ok">进入不消耗体力</span></div>
          </template>
          <template v-else>
            <div class="tc-row">
              <span>🚶 走路</span>
              <span :class="{ bad: !pendingInfo?.canWalk }">
                体力 {{ staminaStore.current }} → {{ pendingInfo?.canWalk ? pendingInfo?.after : '不足' }}
              </span>
            </div>
            <div class="tc-row">
              <span>🚗 打车</span>
              <span :class="{ bad: !pendingInfo?.canTaxi }">¥{{ pendingInfo?.fare }} · 不耗体力</span>
            </div>
            <p v-if="!pendingInfo?.canWalk && !pendingInfo?.canTaxi" class="tc-warn">⚠ 体力不足且现金不够，本月去不了这里。</p>
          </template>
        </div>
        <div class="tc-actions">
          <template v-if="pendingInfo?.isCurrent">
            <button class="tc-btn walk" @click="confirmWalk">进入 ▶</button>
          </template>
          <template v-else>
            <button class="tc-btn walk" data-sfx-skip :disabled="!pendingInfo?.canWalk" @click="confirmWalk">🚶 走路</button>
            <button class="tc-btn go" data-sfx-skip :disabled="!pendingInfo?.canTaxi" @click="confirmTaxi">🚗 打车</button>
          </template>
          <button class="tc-btn cancel" @click="cancelMove">取消</button>
        </div>
      </div>
    </div>

    <!-- [10 体力] 前往过场：地图之上弹小窗，图标从起点走到终点，到达进子页 -->
    <div v-if="traveling" class="travel-mask">
      <div class="travel-window">
        <div
          class="tw-photo"
          :style="{ backgroundImage: `url('${nodeBg[traveling.node.view]}')` }"
        />
        <div class="tw-title">
          {{ traveling.mode === 'taxi' ? '🚗 打车前往' : '🚶 步行前往' }} ·
          <strong>{{ traveling.node.label }}</strong>
        </div>
        <div class="tw-track">
          <span class="tw-end">{{ traveling.fromIcon }}</span>
          <span class="tw-road" />
          <span class="tw-end">{{ traveling.node.icon }}</span>
          <span class="tw-mover">{{ traveling.mode === 'taxi' ? '🚗' : '🚶' }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.hub-page {
  width: 100%;
  height: 100vh;
  background: var(--paper-bg);
  color: var(--ink-black);
  font-family: var(--font-mono);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* ═══════════════ HUD ═══════════════ */
#hud-layer {
  height: 60px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  border-bottom: 4px solid var(--ink-black);
  background: var(--paper-white);
  z-index: 100;
  flex-shrink: 0;
}
.hud-group {
  display: flex;
  gap: 15px;
  align-items: center;
}
.hud-tag {
  font-weight: 900;
  font-size: var(--font-size-md);
  border-right: 2px solid var(--ink-black);
  padding-right: 15px;
  display: flex;
  gap: 10px;
  align-items: center;
  white-space: nowrap;
}
.hud-tag:last-child {
  border-right: none;
  padding-right: 0;
}
.hud-tag.dark {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 5px 15px;
  border-right: none;
  letter-spacing: 0.1em;
}
.hud-tag.danger {
  color: var(--accent-red);
}
.stamina-container {
  display: flex;
  align-items: center;
  gap: 8px;
}
.stamina-bar-bg {
  width: 80px;
  height: 16px;
  border: 2px solid var(--ink-black);
  background: var(--paper-bg);
  position: relative;
}
.stamina-bar-fill {
  height: 100%;
  background: var(--ink-black);
  transition: width var(--transition-base);
}

/* ═══════════════ 中间层 ═══════════════ */
#middle-layer {
  flex: 1;
  display: flex;
  overflow: hidden;
  position: relative;
  min-height: 0;
}

/* ── 左侧栏（界面.html V4 风格） ── */
#sidebar-zone {
  /* 界面.html 侧栏配色：scoped 在侧栏内，不污染全局 paper-noir */
  --sb-bg-panel: #fdfdfd;
  --sb-bg-sidebar: #f2f2ef;
  --sb-text-main: #2a2a2a;
  --sb-text-muted: #737373;
  --sb-border-color: #d1d1cd;
  --sb-border-dark: #8c8c8c;
  --sb-accent-red: #8b2121;
  --sb-accent-red-light: #fbecec;

  width: 320px;
  flex-shrink: 0;
  border-right: 1px solid var(--sb-border-color);
  background: var(--sb-bg-sidebar);
  display: flex;
  flex-direction: column;
  z-index: 50;
  box-shadow: 2px 0 10px rgba(0, 0, 0, 0.02);
  padding: 16px;
  gap: 20px;
  overflow: hidden;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
  color: var(--sb-text-main);
}

/* 每日内参：固定告警模块 */
.alert-module {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.module-title {
  font-size: 13px;
  font-weight: bold;
  color: var(--sb-text-muted);
  display: flex;
  align-items: center;
  gap: 6px;
}
.alert-empty {
  text-align: center;
  color: var(--sb-text-muted);
  padding: 10px;
  font-size: 12px;
}
.alert-empty .a-icon {
  font-size: 22px;
  display: block;
  margin-bottom: 4px;
}
.brief-card {
  display: flex;
  gap: 8px;
  width: 100%;
  text-align: left;
  align-items: flex-start;
  padding: 9px 11px;
  border: none;
  border-left: 4px solid var(--sb-accent-red);
  border-radius: 0 6px 6px 0;
  background-color: var(--sb-accent-red-light);
  cursor: pointer;
  font-family: inherit;
  transition: transform 0.12s ease;
}
.brief-card + .brief-card {
  margin-top: 8px;
}
.brief-card:hover:not(:disabled) {
  transform: translateX(3px);
}
.brief-card:disabled {
  cursor: default;
}
.brief-card.crisis {
  border-left-color: var(--sb-accent-red);
  background-color: var(--sb-accent-red-light);
}
.brief-card.warning {
  border-left-color: #c8961e;
  background-color: #f7efda;
}
.brief-card.info {
  border-left-color: #3a6ea5;
  background-color: #e6eef6;
}
.brief-icon {
  font-size: 18px;
  flex-shrink: 0;
  line-height: 1.3;
}
.brief-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.brief-title {
  font-size: 13px;
  font-weight: bold;
  color: var(--ink-black);
}
.brief-card.crisis .brief-title {
  color: var(--sb-accent-red);
}
.brief-desc {
  font-size: 11px;
  color: #555;
  line-height: 1.4;
}

/* 多列跳转 tab */
.tabs-module {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
.tabs-header {
  display: flex;
  background-color: #e4e4e0;
  padding: 4px;
  border-radius: 6px;
  margin-bottom: 12px;
}
.tab-btn {
  flex: 1;
  background: transparent;
  border: none;
  padding: 6px 0;
  font-size: 12px;
  font-weight: bold;
  color: var(--sb-text-muted);
  cursor: pointer;
  border-radius: 4px;
  transition: all 0.2s;
  font-family: inherit;
}
.tab-btn:hover {
  color: var(--sb-text-main);
}
.tab-btn.active {
  background-color: #fff;
  color: var(--sb-text-main);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.08);
}
.tab-content {
  flex: 1;
  overflow-y: auto;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.tab-content::-webkit-scrollbar {
  width: 4px;
}
.tab-content::-webkit-scrollbar-thumb {
  background-color: #d1d1cd;
  border-radius: 4px;
}

/* 势力声望卡片（界面.html 风格 + 数据态着色） */
.faction-card {
  border: 1px solid var(--sb-border-color);
  padding: 12px;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.02);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.faction-card:hover {
  border-color: #b5b5b5;
  box-shadow: 0 4px 8px rgba(0, 0, 0, 0.04);
}
.faction-card.alert {
  border-color: var(--sb-accent-red);
}
.faction-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  font-weight: bold;
  margin-bottom: 12px;
}
.status-badge {
  font-size: 11px;
  background: #f4f4f4;
  padding: 3px 8px;
  border-radius: 12px;
  color: var(--sb-text-muted);
  font-weight: normal;
  white-space: nowrap;
}
.status-badge.watching {
  color: #8a5a00;
  background: #f7eccf;
}
.status-badge.investigating,
.status-badge.alert {
  color: #fff;
  background: var(--sb-accent-red);
}
.status-badge.alert {
  animation: sb-alert-pulse 1.4s infinite alternate;
}
@keyframes sb-alert-pulse {
  from { opacity: 1; }
  to { opacity: 0.55; }
}
.progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--sb-text-muted);
  margin-bottom: 6px;
}
.progress-bar {
  height: 6px;
  background-color: #ececec;
  border-radius: 3px;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background-color: #5a5a5a;
  width: 0%;
  transition: width 0.3s;
}
.progress-fill.watching {
  background-color: #c79200;
}
.progress-fill.investigating,
.progress-fill.alert {
  background-color: var(--sb-accent-red);
}

/* 占位（待办任务 / 个人羁绊 tab） */
.placeholder-block {
  border: 1px dashed var(--sb-border-dark);
  background: var(--sb-bg-panel);
  border-radius: 6px;
  padding: 16px;
  color: var(--sb-text-muted);
}
.placeholder-title {
  font-weight: bold;
  font-size: 13px;
  color: var(--sb-text-main);
  margin-bottom: 6px;
}
.placeholder-desc {
  font-size: 12px;
  line-height: 1.5;
}
.placeholder-desc b {
  color: var(--sb-accent-red);
}

/* ── 地图视口 ── */
#map-viewport {
  flex: 1;
  position: relative;
  background-color: var(--paper-bg);
  overflow: hidden;
  cursor: grab;
  user-select: none;
}
#map-viewport.panning {
  cursor: grabbing;
}
/* 边缘渐隐遮罩 */
#map-viewport::after {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle, transparent 40%, rgba(244, 241, 234, 0.9) 100%);
  pointer-events: none;
  z-index: 50;
}

/* 缩放控制 */
.zoom-controls {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 60;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.zoom-btn {
  width: 36px;
  height: 36px;
  background: var(--paper-white);
  border: 3px solid var(--ink-black);
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-lg);
  cursor: pointer;
  box-shadow: 3px 3px 0 var(--ink-black);
  transition: all var(--transition-fast);
}
.zoom-btn:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  border-color: var(--accent-red);
}
.zoom-btn:active {
  transform: translate(2px, 2px);
  box-shadow: none;
}

#map-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 2000px;
  height: 1500px;
  transform-origin: 0 0;
  background-image:
    linear-gradient(rgba(17, 17, 17, 0.15) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.15) 1px, transparent 1px),
    linear-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.05) 1px, transparent 1px);
  background-size: 100px 100px, 100px 100px, 20px 20px, 20px 20px;
}

/* 节点 */
.map-node {
  position: absolute;
  z-index: 20;
  display: flex;
  flex-direction: column;
  align-items: center;
  transform: translate(-50%, -50%);
  cursor: pointer;
}
.node-label {
  background: var(--paper-white);
  border: 4px solid var(--ink-black);
  padding: 10px 20px;
  font-weight: 900;
  font-size: var(--font-size-lg);
  display: flex;
  align-items: center;
  gap: 10px;
  box-shadow: 6px 6px 0 var(--ink-black);
  transition: all var(--transition-bouncy);
  white-space: nowrap;
  position: relative;
  letter-spacing: 0.05em;
}
.node-label::after {
  content: '';
  position: absolute;
  bottom: -15px;
  left: 50%;
  transform: translateX(-50%);
  width: 4px;
  height: 15px;
  background: var(--ink-black);
}
.node-icon {
  font-size: 22px;
}
.node-anchor {
  width: 20px;
  height: 20px;
  background: var(--ink-black);
  transform: rotate(45deg);
  border: 4px solid var(--paper-white);
  box-shadow: 0 0 0 2px var(--ink-black);
  margin-top: 10px;
  transition: all var(--transition-bouncy);
}
.map-node:hover .node-label {
  transform: translateY(-5px);
  box-shadow: 8px 8px 0 var(--accent-red);
  border-color: var(--accent-red);
  color: var(--accent-red);
}
.map-node:hover .node-anchor {
  background: var(--accent-red);
  transform: rotate(45deg) scale(1.3);
}
.map-node.dim .node-label {
  color: var(--ink-graphite);
  border-color: var(--ink-graphite);
  box-shadow: 6px 6px 0 var(--ink-graphite);
}
.map-node.dim .node-anchor {
  background: var(--ink-graphite);
  border-color: var(--paper-white);
  box-shadow: 0 0 0 2px var(--ink-graphite);
}

/* [10 体力] 当前所在节点高亮（"你在这里"） */
.map-node.current .node-label {
  border-color: var(--accent-red);
  box-shadow: 8px 8px 0 var(--accent-red);
  color: var(--accent-red);
}
.map-node.current .node-anchor {
  background: var(--accent-red);
  box-shadow: 0 0 0 3px var(--accent-red), 0 0 0 6px var(--paper-white);
}
/* [10 体力] 体力不足无法前往：变灰 + 禁用感（覆盖默认 hover 的红） */
.map-node.unreachable {
  cursor: not-allowed;
  opacity: 0.6;
}
.map-node.unreachable .node-label,
.map-node.unreachable:hover .node-label {
  color: var(--ink-graphite);
  border-color: var(--ink-graphite);
  box-shadow: 4px 4px 0 var(--ink-graphite);
  transform: none;
}
.map-node.unreachable:hover .node-anchor {
  background: var(--ink-graphite);
  transform: rotate(45deg);
}
/* [10 体力] 节点移动消耗标签 */
.node-cost {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 800;
  color: var(--ink-black);
  background: var(--paper-white);
  border: 3px solid var(--ink-black);
  padding: 1px 8px;
  white-space: nowrap;
  letter-spacing: 0.04em;
  box-shadow: 3px 3px 0 var(--ink-black);
}
.node-cost.insufficient {
  color: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 3px 3px 0 var(--accent-red);
}
.map-node.current .node-cost {
  color: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 3px 3px 0 var(--accent-red);
}
/* [庭前探案] 本案可取证角标（悬在节点上方，轻微浮动吸引注意） */
.inv-badge {
  position: absolute;
  top: -26px;
  left: 50%;
  z-index: 26;
  background: var(--accent-amber);
  color: var(--ink-black);
  border: 3px solid var(--ink-black);
  padding: 1px 8px;
  font-size: 12px;
  font-weight: 900;
  letter-spacing: 0.04em;
  white-space: nowrap;
  box-shadow: 2px 2px 0 var(--ink-black);
  pointer-events: none;
  animation: inv-bob 1.5s ease-in-out infinite alternate;
}
@keyframes inv-bob {
  from { transform: translateX(-50%) translateY(0); }
  to { transform: translateX(-50%) translateY(-4px); }
}
/* [10 体力] 前往确认面板 */
.travel-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(5, 5, 5, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
}
.travel-card {
  background: var(--paper-white);
  border: 4px solid var(--ink-black);
  box-shadow: 10px 10px 0 var(--accent-red);
  padding: 22px 26px;
  width: 360px;
  max-width: 86vw;
  font-family: var(--font-mono);
  color: var(--ink-black);
}
.tc-head {
  display: flex;
  align-items: center;
  gap: 10px;
  border-bottom: 3px solid var(--ink-black);
  padding-bottom: 12px;
}
.tc-icon {
  font-size: 30px;
}
.tc-name {
  font-size: var(--font-size-lg);
  font-weight: 900;
  letter-spacing: 0.05em;
}
.tc-here {
  margin-left: auto;
  color: var(--accent-red);
  font-weight: 900;
  font-size: 13px;
}
.tc-desc {
  margin: 12px 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-graphite);
}
.tc-body {
  border-top: 1px dashed var(--ink-graphite);
  border-bottom: 1px dashed var(--ink-graphite);
  padding: 12px 0;
  margin-bottom: 16px;
}
.tc-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  font-weight: 700;
  padding: 3px 0;
}
.tc-cost {
  font-weight: 900;
}
.tc-ok {
  color: var(--accent-red);
  font-weight: 900;
}
.tc-row .bad {
  color: var(--accent-red);
}
.tc-warn {
  margin-top: 8px;
  color: var(--accent-red);
  font-size: 13px;
  font-weight: 700;
  text-align: center;
}
.tc-actions {
  display: flex;
  gap: 12px;
}
.tc-btn {
  flex: 1;
  padding: 10px 0;
  font-family: var(--font-mono);
  font-weight: 900;
  font-size: 15px;
  border: 3px solid var(--ink-black);
  cursor: pointer;
  transition: all var(--transition-bouncy);
}
.tc-btn.cancel,
.tc-btn.walk,
.tc-btn.go {
  background: var(--paper-white);
  color: var(--ink-black);
}
.tc-btn.cancel:hover:not(:disabled),
.tc-btn.walk:hover:not(:disabled),
.tc-btn.go:hover:not(:disabled) {
  background: var(--ink-black);
  color: var(--paper-white);
}
.tc-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
}

/* [10 体力] 前往过场：地图之上的小窗 + 图标从左走到右（地图仍在背后透出） */
.travel-mask {
  position: fixed;
  inset: 0;
  z-index: 300;
  background: rgba(5, 5, 5, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  animation: tl-in 0.2s ease-out;
}
@keyframes tl-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
.travel-window {
  width: 440px;
  max-width: 88vw;
  background: var(--paper-white);
  border: 4px solid var(--ink-black);
  box-shadow: 10px 10px 0 var(--accent-red);
  overflow: hidden;
  font-family: var(--font-mono);
  color: var(--ink-black);
}
.tw-photo {
  height: 130px;
  background-size: cover;
  background-position: center;
  border-bottom: 4px solid var(--ink-black);
  filter: grayscale(0.3) contrast(1.05);
}
.tw-title {
  font-size: var(--font-size-md);
  font-weight: 900;
  letter-spacing: 0.05em;
  padding: 14px 18px 0;
}
.tw-track {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 60px;
  margin: 8px 22px 20px;
}
.tw-end {
  font-size: 28px;
  z-index: 1;
}
.tw-road {
  flex: 1;
  height: 4px;
  background: repeating-linear-gradient(
    90deg,
    var(--ink-black) 0 8px,
    transparent 8px 16px
  );
}
.tw-mover {
  position: absolute;
  top: 50%;
  left: 6%;
  transform: translateY(-50%);
  font-size: 30px;
  animation: tw-move 1.2s linear forwards;
}
@keyframes tw-move {
  from { left: 6%; }
  to { left: 84%; }
}

/* ═══════════════ 底部 footer ═══════════════ */
#agenda-footer {
  height: 180px;
  border-top: 4px solid var(--ink-black);
  background: var(--paper-white);
  z-index: 30;
  display: flex;
  flex-shrink: 0;
}
#macro-calendar {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: var(--paper-bg);
  padding: 12px 24px;
  overflow-y: auto;
  min-width: 0;
}
.cal-title {
  font-weight: 900;
  font-size: var(--font-size-md);
  margin-bottom: 10px;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  letter-spacing: 0.05em;
}
.cal-hint {
  font-size: var(--font-size-sm);
  font-weight: normal;
  color: var(--ink-graphite);
  font-style: italic;
}
.grid-container {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-auto-rows: 22px;
  gap: 4px 8px;
  width: 100%;
  position: relative;
}
.month-header {
  font-size: var(--font-size-sm);
  font-weight: 900;
  text-align: center;
  border-bottom: 2px solid var(--ink-black);
  padding-bottom: 4px;
  color: var(--ink-graphite);
  letter-spacing: 0.05em;
}
.month-header.current {
  color: var(--ink-black);
  border-bottom: 4px solid var(--accent-red);
}
.case-block {
  border: 2px solid var(--ink-black);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-sm);
  font-weight: 900;
  color: var(--paper-white);
  background: var(--ink-black);
  letter-spacing: 0.05em;
}
.case-block.diff-normal {
  background: var(--ink-graphite);
  border-color: var(--ink-graphite);
}
.case-block.diff-medium {
  background: var(--accent-amber);
  border-color: var(--accent-amber);
}
.case-block.diff-boss {
  background: var(--accent-red);
  border-color: var(--accent-red);
}

/* 推进区 */
#advance-zone {
  width: 200px;
  flex-shrink: 0;
  border-left: 4px solid var(--ink-black);
  background: var(--paper-white);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 20px;
}
.next-btn {
  width: 100%;
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 20px 0;
  font-family: inherit;
  font-size: var(--font-size-lg);
  font-weight: 900;
  cursor: pointer;
  box-shadow: 6px 6px 0 var(--accent-red);
  transition: all var(--transition-fast);
  letter-spacing: 0.15em;
}
.next-btn:hover:not(:disabled) {
  background: var(--accent-red);
  box-shadow: 6px 6px 0 var(--ink-black);
}
.next-btn:active:not(:disabled) {
  transform: translate(3px, 3px);
  box-shadow: 3px 3px 0 var(--accent-red);
}
.next-btn:disabled {
  background: var(--ink-mute);
  cursor: not-allowed;
  box-shadow: 3px 3px 0 var(--ink-mute);
  opacity: 0.7;
}
</style>
