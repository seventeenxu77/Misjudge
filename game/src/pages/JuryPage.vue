<script setup lang="ts">
/**
 * 陪审团事务所页面 —— 双页笔记本风格（参考 input/陪审员事务所.html 重构）。
 *
 * 布局：
 *   顶部 HUD（金钱 / 在册人数 / 在编案件）
 *   ┌──────────┬───────────────────────────────┐
 *   │ 左页法官 │ 右页：花名册概览                │
 *   │ 独白     │  + NPC 对话 + 交互词条/二级面板 │
 *   │ +立绘    │  + 底部 NPC 卡切换 + 排座系统卡 │
 *   └──────────┴───────────────────────────────┘
 *
 * 2 个 NPC = 2 条交互线（保真现有功能，黑市招募按姊妹页惯例占位）：
 *   艾达（书记员）→ 候补市民名单（公开招募 三选一+刷新，真）/ 剔除碍眼陪审员（解雇，真）
 *   地下掮客（黑市猎头）→ 物理清除（暗杀，真，+暴露值）/ 暗箱雇佣极危人员（占位，黑市花名册未上线）
 *
 * 系统卡「法庭席位排布」→ 全屏 3×6 排座控制台：查看各案陪审席 + 座位置换（落实 swap）。
 *
 * 数据/动作沿用旧 JuryManagementPanel + JuryPage 的逻辑，仅重做视觉与交互编排。
 * 旧 components/jury/JuryManagementPanel.vue 自此成为孤儿组件（保留未删）。
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useWalletStore } from '@/stores/walletStore'
import { useCaseStore } from '@/stores/caseStore'
import { useJuryStore, type ArrangedSeat } from '@/stores/juryStore'
import { useExposureStore } from '@/stores/exposureStore'
import type { ActiveCase, BuffSpec, Juror } from '@/types'
import {
  JURY_FIRE_COST,
  JURY_KILL_COST,
  JURY_RECRUIT_COST,
} from '@/data/balance'
import { jurors as allJurorsData } from '@/data/loader'
import judgeImg from '@art/characters/Judge.png'
import clerkImg from '@art/characters/female court clerk.png'
import headhunterImg from '@art/characters/The Black Market Headhunter.png'
import sceneBgUrl from '@art/backgrounds/Jury Office.png'

defineEmits<{ returnToHub: [] }>()

const REFRESH_COST = 50

// 场景背景图
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.4), rgba(5, 5, 5, 0.4)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const walletStore = useWalletStore()
const caseStore = useCaseStore()
const juryStore = useJuryStore()
const expStore = useExposureStore()

// ─── NPC（艾达 / 地下掮客） ───
interface Npc {
  name: string
  role: string
  photo: string
  /** 立绘（缺图时回退到 emoji photo） */
  img?: string
  rosterName: string
  rosterRole: string
  dialogue: string
  red?: boolean
}
const npcs: Npc[] = [
  {
    name: '艾达',
    role: '法院首席书记员',
    photo: '📝',
    img: clerkImg,
    rosterName: '艾达',
    rosterRole: '书记员 (合规招募)',
    dialogue:
      '"法官大人，下一场案子的陪审员名单我已经准备好了。如果您觉得有些面孔不太‘合适’，我们还可以做一些微调。"',
  },
  {
    name: '地下掮客',
    role: '黑市猎头',
    photo: '🦇',
    img: headhunterImg,
    rosterName: '地下掮客',
    rosterRole: '黑市猎头 (暗箱)',
    dialogue:
      '"只要钱给够，这满城的亡命徒和疯子都能坐上陪审席。挡道的钉子户嘛——我也能让他永远闭嘴。"',
    red: true,
  },
]

const activeNpc = ref(0)
/** 二级面板：none = 词条；recruit = 公开招募；remove = 剔除/暗杀名单（按当前 NPC 决定动作） */
const subPanel = ref<'none' | 'recruit' | 'remove'>('none')
const resultMsg = ref('')

const current = computed(() => npcs[activeNpc.value])

function selectNpc(i: number): void {
  activeNpc.value = i
  subPanel.value = 'none'
  resultMsg.value = ''
}
function openPanel(p: 'recruit' | 'remove'): void {
  subPanel.value = p
  resultMsg.value = ''
  if (p === 'recruit' && recruitCandidates.value.length === 0) {
    recruitCandidates.value = generateCandidates()
  }
}
function backToWords(): void {
  subPanel.value = 'none'
  resultMsg.value = ''
}

// ─── 花名册概览（派生计数） ───
const countAvailable = computed(() => juryStore.pool.available.length)
const countBlacklist = computed(() => juryStore.pool.blacklisted.length)
const countKilled = computed(() => juryStore.pool.killedJurors.length)
const countCases = computed(() => caseStore.activeCases.length)

// ─── 招募候选（三选一，逻辑沿用旧面板） ───
const recruitCandidates = ref<Juror[]>([])

function jurorIdsForCase(ac: ActiveCase): number[] {
  return juryStore.caseJuryOverrides.get(ac.case.id) ?? ac.case.juryComposition
}

function jurorById(id: number): Juror | undefined {
  return (
    juryStore.pool.available.find((j) => j.id === id) ??
    juryStore.pool.blacklisted.find((j) => j.id === id) ??
    juryStore.pool.killedJurors.find((j) => j.id === id) ??
    allJurorsData.find((j) => j.id === id)
  )
}

function isKilled(id: number): boolean {
  return juryStore.pool.killedJurors.some((j) => j.id === id)
}

function generateCandidates(): Juror[] {
  const exclude = new Set<number>()
  for (const ac of caseStore.activeCases) {
    for (const id of jurorIdsForCase(ac)) exclude.add(id)
  }
  for (const j of juryStore.pool.killedJurors) exclude.add(j.id)
  for (const j of recruitCandidates.value) exclude.add(j.id)

  const available = allJurorsData.filter((j) => !exclude.has(j.id))
  if (available.length < 3) {
    const shuffled = [
      ...allJurorsData.filter((j) => !juryStore.pool.killedJurors.some((k) => k.id === j.id)),
    ].sort(() => Math.random() - 0.5)
    return shuffled.slice(0, Math.min(3, shuffled.length))
  }
  return [...available].sort(() => Math.random() - 0.5).slice(0, 3)
}

function refreshCandidates(): void {
  if (walletStore.balance < REFRESH_COST) {
    resultMsg.value = `资金不足，刷新候选需 ¥${REFRESH_COST}。`
    return
  }
  walletStore.addTransaction(caseStore.currentMonth, -REFRESH_COST, 'jury_recruit', '刷新招募候选人')
  recruitCandidates.value = generateCandidates()
  resultMsg.value = ''
}

onMounted(() => {
  recruitCandidates.value = generateCandidates()
})
watch(
  () => caseStore.activeCases,
  () => {
    recruitCandidates.value = generateCandidates()
  },
  { deep: true },
)

// ─── 详情浮层 ───
type DetailMode = 'recruit' | 'fire' | 'kill' | 'unseat' | 'enemy'
const detailJuror = ref<Juror | null>(null)
const detailCtx = ref<{ caseId?: number; seatIndex?: number; mode: DetailMode } | null>(null)

function openDetail(juror: Juror, ctx: { caseId?: number; seatIndex?: number; mode: DetailMode }): void {
  detailJuror.value = juror
  detailCtx.value = ctx
}
function closeDetail(): void {
  detailJuror.value = null
  detailCtx.value = null
}
/** 从详情浮层撤下当前布阵席位（回候补席） */
function unseatFromDetail(): void {
  const ctx = detailCtx.value
  if (ctx?.caseId != null && ctx.seatIndex != null) {
    juryStore.clearPlayerSeat(ctx.caseId, ctx.seatIndex)
  }
  closeDetail()
}
/** 羁绊类型中文 */
function bondLabel(t: string): string {
  return t === 'lover' ? '情侣' : t === 'enemy' ? '仇人' : t === 'nemesis' ? '宿敌' : t
}

// ─── 能否支付 ───
const canFire = computed(() => walletStore.balance >= JURY_FIRE_COST)
const canKill = computed(() => walletStore.balance >= JURY_KILL_COST)
const canRecruit = computed(() => walletStore.balance >= JURY_RECRUIT_COST)
const canRefresh = computed(() => walletStore.balance >= REFRESH_COST)

// ─── 动作（沿用旧 JuryPage 行为：扣费 + store action + 自动补位） ───
/**
 * 在置换前确保该案 override 已从完整名单初始化。
 * setCaseJurorComposition 从 `override ?? []` 起算——若该案受理后从未开庭（override 未初始化），
 * 直接置换会从空列表起算丢失整组陪审团。initCaseOverride 仅在已存在时 no-op，安全幂等。
 */
function ensureOverride(caseId: number): void {
  const ac = caseStore.activeCases.find((a) => a.case.id === caseId)
  if (ac) juryStore.initCaseOverride(caseId, jurorIdsForCase(ac))
}

function autoReplaceInCase(caseId: number, removedId: number): void {
  const ac = caseStore.activeCases.find((a) => a.case.id === caseId)
  if (!ac) return
  ensureOverride(caseId)
  const currentIds = juryStore.caseJuryOverrides.get(caseId) ?? ac.case.juryComposition
  const replacement = recruitCandidates.value.find((j) => !currentIds.includes(j.id))
  if (replacement) {
    juryStore.setCaseJurorComposition(caseId, removedId, replacement.id)
    recruitCandidates.value = generateCandidates()
  }
}

function onFire(jurorId: number, caseId?: number): void {
  if (!canFire.value) {
    resultMsg.value = `资金不足，解雇需 ¥${JURY_FIRE_COST}。`
    return
  }
  juryStore.fireJuror(jurorId)
  walletStore.addTransaction(caseStore.currentMonth, -JURY_FIRE_COST, 'jury_fire', `解雇陪审员 #${jurorId}`)
  if (caseId != null) autoReplaceInCase(caseId, jurorId)
  resultMsg.value = `已将 #${jurorId} 解雇并列入黑名单（可重新招募）。`
  closeDetail()
}

function onKill(jurorId: number, caseId?: number): void {
  if (!canKill.value) {
    resultMsg.value = `资金不足，物理清除需 ¥${JURY_KILL_COST}。`
    return
  }
  juryStore.killJuror(jurorId)
  walletStore.addTransaction(caseStore.currentMonth, -JURY_KILL_COST, 'jury_kill', `杀死陪审员 #${jurorId}`)
  expStore.registerGreyOp('jury_kill', 'media')
  if (caseId != null) autoReplaceInCase(caseId, jurorId)
  resultMsg.value = `#${jurorId} 已被物理清除。暴露值上升——小心调查员。`
  closeDetail()
}

function onRecruit(jurorId: number): void {
  if (!canRecruit.value) {
    resultMsg.value = `资金不足，雇佣需 ¥${JURY_RECRUIT_COST}。`
    return
  }
  if (!juryStore.pool.available.some((j) => j.id === jurorId)) {
    const fromData = allJurorsData.find((j) => j.id === jurorId)
    if (fromData) juryStore.pool.available.push(fromData)
  }
  walletStore.addTransaction(caseStore.currentMonth, -JURY_RECRUIT_COST, 'jury_recruit', `招募陪审员 #${jurorId}`)
  recruitCandidates.value = generateCandidates()
  resultMsg.value = `已雇佣 ${jurorById(jurorId)?.name ?? '#' + jurorId} 进入在册名册。`
  closeDetail()
}

/** 黑市招募：黑市花名册系统未上线 → 占位 + 指路（参照姊妹页"保真+占位"惯例） */
function blackMarketRecruitInfo(): void {
  resultMsg.value =
    '黑市陪审员花名册（杀手与狂热分子）仍在物色中——黑市招募尚未开放。目前可在艾达处走公开招募补位。'
}

// ─── 庭前布阵控制台（敌方 cases.json 钉死 + 玩家从名册填空席） ───
const seatingOpen = ref(false)
const seatingCaseId = ref<number | null>(null)
/** 已选中的空席 seatIndex（待从候补席落子）；null = 未选 */
const armedSeat = ref<number | null>(null)

function openSeating(): void {
  seatingOpen.value = true
  armedSeat.value = null
  if (seatingCaseId.value == null && caseStore.activeCases.length > 0) {
    seatingCaseId.value = caseStore.activeCases[0].case.id
  }
}
function closeSeating(): void {
  seatingOpen.value = false
  armedSeat.value = null
}
function selectSeatingCase(caseId: number): void {
  seatingCaseId.value = caseId
  armedSeat.value = null
}

const seatingCase = computed<ActiveCase | null>(
  () => caseStore.activeCases.find((a) => a.case.id === seatingCaseId.value) ?? null,
)
/** 本案 3×4 布阵（敌方钉死 + 玩家落子 + 空席），由 juryStore 组装 */
const arrangement = computed<ArrangedSeat[]>(() =>
  seatingCase.value ? juryStore.getArrangement(seatingCase.value.case) : [],
)
/** 候补席：玩家名册里本案尚未落子的人 */
const seatingBench = computed<Juror[]>(() =>
  seatingCase.value ? juryStore.getBench(seatingCase.value.case) : [],
)
const enemyCount = computed(() => arrangement.value.filter((s) => s.side === 'enemy').length)
const playerCount = computed(() => arrangement.value.filter((s) => s.side === 'player').length)
const emptyCount = computed(() => arrangement.value.filter((s) => s.side === null && s.active).length)
/** 本场启用席位总数（左侧有效列）= 敌方 + 己方 + 有效空席 */
const activeSeatCount = computed(() => arrangement.value.filter((s) => s.active).length)
/** 一键填补能放几个人 = min(有效空席, 候补席) */
const fillableCount = computed(() => Math.min(emptyCount.value, seatingBench.value.length))

/** 点座位：有人 → 开详情浮层（己方可撤下 / 敌方只读）；空席 → 选中/取消 */
function onSeatClick(seat: ArrangedSeat): void {
  if (!seatingCase.value || !seat.active) return
  if (seat.juror) {
    openDetail(seat.juror, {
      mode: seat.side === 'enemy' ? 'enemy' : 'unseat',
      caseId: seatingCase.value.case.id,
      seatIndex: seat.seatIndex,
    })
    return
  }
  armedSeat.value = armedSeat.value === seat.seatIndex ? null : seat.seatIndex
}
/** 点候补席的人：已选空席 → 落子；否则忽略（提示见候补席标签） */
function onBenchClick(jurorId: number): void {
  if (!seatingCase.value || armedSeat.value == null) return
  juryStore.placePlayerJuror(seatingCase.value.case.id, armedSeat.value, jurorId)
  armedSeat.value = null
}
/** 一键把候补席的人按顺序填进所有空席（填到空席满或候补用完） */
function autoFillSeats(): void {
  if (!seatingCase.value) return
  const caseId = seatingCase.value.case.id
  const empties = arrangement.value.filter((s) => s.side === null && s.active).map((s) => s.seatIndex)
  const bench = seatingBench.value
  for (let i = 0; i < empties.length && i < bench.length; i++) {
    juryStore.placePlayerJuror(caseId, empties[i], bench[i].id)
  }
  armedSeat.value = null
}

// ─── 相邻羁绊高亮（摆位时即时显示生效的情侣/仇人/宿敌） ───
function seatAt(row: number, col: number): ArrangedSeat | undefined {
  return arrangement.value.find((s) => s.row === row && s.col === col)
}
/** 某格当前生效的相邻羁绊：邻座有人、同阵营、且数据里有羁绊。 */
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

// ─── 展示辅助 ───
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
  if (b.kind === 'leaning' && b.delta !== undefined) parts.push(b.delta > 0 ? `+${b.delta}` : `${b.delta}`)
  if (b.kind === 'amplify' && b.magnitude !== undefined) parts.push(`×${b.magnitude}`)
  if (b.kind === 'silence') parts.push('强制弃权')
  if (b.kind === 'random_swing' && b.range !== undefined) parts.push(`±0~${b.range}`)
  return parts.join(' ')
}
</script>

<template>
  <div class="jury-scene" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')"><span>⬅</span> 返回大厅</button>
        <div class="court-title">
          👥 陪审团事务所
          <span class="sep">|</span>
          <span class="sub">人员构筑与审查</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>金钱: <strong>¥{{ walletStore.balance }}</strong></span>
        <span>在册: <strong>{{ countAvailable }} 人</strong></span>
        <span>在编案件: <strong>{{ countCases }}</strong></span>
      </div>
    </header>

    <!-- 双页笔记本 -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            "在法庭上，唯一的真相就是多数人的偏见。如果他们不站在我这边，我就换掉他们。"
          </div>
          <div class="player-card">
            <div class="p-photo"><img :src="judgeImg" alt="法官" /></div>
            <div class="p-name">法官阁下</div>
            <div class="p-role">最高法院</div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div class="book-page page-right">
          <!-- 花名册概览 -->
          <div class="jury-manifest">
            <div class="manifest-col">
              <div class="m-label">在册陪审员</div>
              <div class="m-val">{{ countAvailable }}</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">黑名单</div>
              <div class="m-val" :class="{ amber: countBlacklist > 0 }">{{ countBlacklist }}</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">已亡</div>
              <div class="m-val" :class="{ danger: countKilled > 0 }">{{ countKilled }}</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">在编案件</div>
              <div class="m-val">{{ countCases }}</div>
            </div>
          </div>

          <div class="interaction-core">
            <!-- NPC 堆叠区 -->
            <div class="npc-stack">
              <div class="npc-card">
                <div class="npc-photo" :class="{ red: current.red && !current.img }">
                  <img v-if="current.img" :src="current.img" :alt="current.name" />
                  <template v-else>{{ current.photo }}</template>
                </div>
                <div class="npc-info">
                  <div class="npc-name">{{ current.name }}</div>
                  <div class="npc-role">{{ current.role }}</div>
                </div>
              </div>
              <div class="npc-text-box" :class="{ red: current.red }">{{ current.dialogue }}</div>
            </div>

            <!-- 交互词条 / 二级面板 -->
            <div class="interactive-text-box" :class="{ red: current.red }">
              <!-- 词条层 -->
              <template v-if="subPanel === 'none'">
                <!-- 艾达：合规招募 -->
                <template v-if="activeNpc === 0">
                  <p>她将一叠名册推到了你的面前。</p>
                  <p>
                    你可以查看本月可用的
                    <button class="keyword-btn" @click="openPanel('recruit')">候补市民名单</button>
                    以填补法庭空位。
                  </p>
                  <p class="gap">
                    或者命令她将
                    <button class="keyword-btn" @click="openPanel('remove')">碍眼的陪审员剔除</button>
                    （列入黑名单，−¥{{ JURY_FIRE_COST }}）。
                  </p>
                  <p class="gap">
                    如果你需要一些强力的"特殊手段"，可以联络下方的
                    <button class="keyword-btn special" @click="selectNpc(1)">黑市猎头</button>。
                  </p>
                </template>

                <!-- 地下掮客：黑市暗箱 -->
                <template v-else>
                  <p>他递给你一份散发着霉味的黑色档案。</p>
                  <p>
                    你可以高价
                    <button class="keyword-btn special" @click="blackMarketRecruitInfo">暗箱雇佣极危人员</button>。
                  </p>
                  <p class="gap">
                    或者雇佣杀手，对那些不听话的钉子户进行
                    <button class="keyword-btn special" @click="openPanel('remove')">物理清除</button>
                    （−¥{{ JURY_KILL_COST }}，暴露值飙升）。
                  </p>
                </template>

                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 公开招募：三选一 -->
              <template v-else-if="subPanel === 'recruit'">
                <div class="sub-head">
                  <span>📋 候补市民名单 — 公开招募</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div class="recruit-meta">
                  <span>雇佣 ¥{{ JURY_RECRUIT_COST }} / 人</span>
                  <button class="mini-refresh" :disabled="!canRefresh" @click="refreshCandidates">
                    🔄 刷新 (−¥{{ REFRESH_COST }})
                  </button>
                </div>
                <div class="candidate-row">
                  <div
                    v-for="c in recruitCandidates"
                    :key="c.id"
                    class="candidate-card"
                    @click="openDetail(c, { mode: 'recruit' })"
                  >
                    <div class="c-avatar">{{ c.name.slice(0, 1) }}</div>
                    <div class="c-name">{{ c.name }}</div>
                    <div class="c-traits">
                      <span v-for="t in c.traits" :key="t" class="j-trait">{{ t }}</span>
                      <span v-if="c.traits.length === 0" class="no-trait">无特性</span>
                    </div>
                    <div
                      class="c-leaning"
                      :class="c.baseLeaning > 0 ? 'guilty' : c.baseLeaning < 0 ? 'innocent' : ''"
                    >
                      倾向 {{ c.baseLeaning > 0 ? '+' : '' }}{{ c.baseLeaning }}
                    </div>
                  </div>
                  <div v-if="recruitCandidates.length === 0" class="empty">暂无候补市民。</div>
                </div>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 剔除 / 暗杀名单：按案件列出陪审员 -->
              <template v-else>
                <div class="sub-head">
                  <span v-if="activeNpc === 0">✂ 剔除碍眼陪审员</span>
                  <span v-else>🩸 物理清除名单</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div v-if="caseStore.activeCases.length === 0" class="empty">
                  没有受理中的案件——受理案件后才能调整其陪审团。
                </div>
                <div v-for="ac in caseStore.activeCases" :key="ac.case.id" class="case-block">
                  <div class="case-head">
                    #{{ ac.case.id }} {{ ac.case.title }}
                    <span class="case-diff" :data-diff="ac.case.difficulty">
                      {{ ac.case.difficulty === 'normal' ? '普通' : ac.case.difficulty === 'medium' ? '中等' : 'BOSS' }}
                    </span>
                  </div>
                  <div class="juror-grid">
                    <button
                      v-for="jid in jurorIdsForCase(ac)"
                      :key="jid"
                      class="juror-chip"
                      :class="{ killed: isKilled(jid) }"
                      :disabled="isKilled(jid)"
                      @click="jurorById(jid) && openDetail(jurorById(jid)!, { caseId: ac.case.id, mode: activeNpc === 0 ? 'fire' : 'kill' })"
                    >
                      <template v-if="jurorById(jid)">
                        <span class="j-name">{{ jurorById(jid)!.name }}</span>
                        <span v-for="t in jurorById(jid)!.traits" :key="t" class="j-trait">{{ t }}</span>
                        <span v-if="isKilled(jid)" class="dead-badge">💀</span>
                      </template>
                      <span v-else class="null-juror">空缺</span>
                    </button>
                  </div>
                </div>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>
            </div>
          </div>

          <!-- 底部 NPC 卡 + 系统卡 -->
          <div class="roster-zone">
            <div
              v-for="(n, i) in npcs"
              :key="i"
              class="roster-card"
              :class="{ active: i === activeNpc }"
              @click="selectNpc(i)"
            >
              <div class="rc-photo" :class="{ red: n.red && !n.img }">
                <img v-if="n.img" :src="n.img" :alt="n.rosterName" />
                <template v-else>{{ n.photo }}</template>
              </div>
              <div class="rc-name">{{ n.rosterName }}</div>
              <div class="rc-role" :class="{ red: n.red }">{{ n.rosterRole }}</div>
            </div>

            <!-- 系统卡：排座控制台 -->
            <div class="roster-card system-card" @click="openSeating">
              <div class="rc-photo system">🪑</div>
              <div class="rc-name">法庭席位排布</div>
              <div class="rc-role system">[ 构筑面板 ]</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ═══ 排座控制台（全屏） ═══ -->
    <Teleport to="body">
      <div v-if="seatingOpen" class="seating-overlay" @click.self="closeSeating">
        <div class="seating-console">
          <div class="console-head">
            <span class="console-title">🪑 法庭席位排布控制台</span>
            <button class="console-close" @click="closeSeating">✕ 关闭</button>
          </div>

          <div v-if="caseStore.activeCases.length === 0" class="empty big">
            没有受理中的案件——受理案件后才能排布席位。
          </div>

          <template v-else>
            <!-- 案件标签 -->
            <div class="case-tabs">
              <button
                v-for="ac in caseStore.activeCases"
                :key="ac.case.id"
                class="case-tab"
                :class="{ active: ac.case.id === seatingCaseId }"
                @click="selectSeatingCase(ac.case.id)"
              >
                #{{ ac.case.id }} {{ ac.case.title }}
              </button>
            </div>

            <!-- 布阵状态条 -->
            <div class="arrange-banner">
              <span>本场 <strong>{{ activeSeatCount }}</strong> 席 · 敌方 <strong>{{ enemyCount }}</strong> · 己方 <strong>{{ playerCount }}</strong> · 空席 <strong>{{ emptyCount }}</strong></span>
              <span class="arrange-hint">
                {{ armedSeat == null ? '点虚线空席选位，再点候补席的人入座；点已有席位看详情' : `已选 ${armedSeat + 1} 号空席 —— 点候补席的人坐进去` }}
              </span>
            </div>

            <!-- 一键操作 -->
            <div class="arrange-actions">
              <button
                class="btn-autofill"
                :disabled="fillableCount === 0"
                @click="autoFillSeats"
              >
                🪄 自动填补空席（{{ fillableCount }} 人）
              </button>
            </div>

            <!-- 3×4 布阵盘：敌方钉死 / 己方 / 空席 -->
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

            <!-- 候补席（玩家名册未上场者） -->
            <div class="bench-zone">
              <div class="bench-label">
                候补席（在册名册未上场）· {{ armedSeat == null ? '先选空席' : '点击入座' }}
              </div>
              <div class="bench-row">
                <button
                  v-for="j in seatingBench"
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
                <span v-if="seatingBench.length === 0" class="empty">候补席空空如也（去艾达处公开招募）。</span>
              </div>
            </div>
          </template>
        </div>
      </div>
    </Teleport>

    <!-- ═══ 陪审员详情浮层 ═══ -->
    <Teleport to="body">
      <div v-if="detailJuror" class="detail-overlay" @click.self="closeDetail">
        <div class="detail-panel">
          <div class="d-header">
            <div class="d-avatar">{{ detailJuror.name.slice(0, 1) }}</div>
            <div class="d-title">
              <div class="d-name">{{ detailJuror.name }}</div>
              <div class="d-id">#{{ detailJuror.id }}</div>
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
              <span v-if="b.duration" class="buff-dur">({{ b.duration }} 回合)</span>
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
              <span class="buff-detail">与 {{ jurorById(b.withId)?.name ?? '#' + b.withId }}</span>
            </div>
          </div>

          <!-- 操作按钮（按 mode） -->
          <div class="d-actions">
            <button
              v-if="detailCtx?.mode === 'recruit'"
              class="btn-hire"
              :disabled="!canRecruit"
              @click="onRecruit(detailJuror.id)"
            >
              💰 雇佣 (−¥{{ JURY_RECRUIT_COST }})
            </button>

            <button v-if="detailCtx?.mode === 'unseat'" class="btn-unseat" @click="unseatFromDetail()">
              ↩ 撤下席位（回候补席）
            </button>

            <div v-if="detailCtx?.mode === 'enemy'" class="enemy-note">
              敌方陪审员 · 庭前钉死，不可调整。只能靠庭审中的卡牌对抗。
            </div>

            <template v-if="detailCtx?.mode === 'fire'">
              <button class="btn-fire" :disabled="!canFire" @click="onFire(detailJuror.id, detailCtx?.caseId)">
                🔥 解雇 (−¥{{ JURY_FIRE_COST }})
                <span class="btn-hint">进黑名单，可重新招募</span>
              </button>
            </template>

            <template v-if="detailCtx?.mode === 'kill'">
              <button class="btn-kill" :disabled="!canKill" @click="onKill(detailJuror.id, detailCtx?.caseId)">
                ☠️ 物理清除 (−¥{{ JURY_KILL_COST }})
                <span class="btn-hint">永久消失，+暴露值，Boss 变证人</span>
              </button>
            </template>

          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.jury-scene {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--stage-black);
  color: var(--ink-black);
  font-family: var(--font-mono);
  overflow: hidden;
}

/* ── HUD ── */
.hud-layer {
  height: var(--hud-height);
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  border-bottom: var(--border-thick);
  background: var(--paper-white);
  flex-shrink: 0;
  z-index: 100;
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
}
.hud-left {
  display: flex;
  align-items: center;
  gap: 24px;
}
.back-btn {
  background: var(--paper-white);
  border: 2px solid var(--ink-black);
  border-bottom: 5px solid var(--ink-black);
  padding: 6px 15px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  transition: var(--transition-fast);
}
.back-btn:active {
  border-bottom: 2px solid var(--ink-black);
  transform: translateY(3px);
  background: var(--paper-bg-deep);
}
.court-title {
  font-size: var(--font-size-xl);
  font-weight: 900;
  display: flex;
  align-items: center;
  gap: 10px;
}
.court-title .sep {
  color: var(--ink-faint);
}
.court-title .sub {
  font-size: var(--font-size-lg);
  color: var(--ink-graphite);
}
.hud-stats {
  display: flex;
  gap: 15px;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  background: var(--paper-bg-deep);
  padding: 8px 15px;
  border: 2px solid var(--ink-black);
  box-shadow: inset 3px 3px 5px rgba(0, 0, 0, 0.1);
}
.hud-stats span {
  border-right: 2px dashed var(--ink-faint);
  padding-right: 15px;
}
.hud-stats span:last-child {
  border-right: none;
  padding-right: 0;
}
.hud-stats strong {
  color: var(--ink-black);
  font-size: var(--font-size-lg);
  text-shadow: 1px 1px 0 var(--paper-white);
}

/* ── 笔记本舞台 ── */
.scene-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  min-height: 0;
}
.book-container {
  width: 100%;
  max-width: 1300px;
  height: 100%;
  max-height: 820px;
  background: var(--ink-black);
  border-radius: 10px;
  position: relative;
  box-shadow: 0 0 50px rgba(0, 0, 0, 0.8), inset 0 0 0 2px rgba(255, 255, 255, 0.1);
  display: flex;
  padding: 15px;
}
.book-page {
  flex: 1;
  background: var(--paper-bg);
  position: relative;
  background-image:
    linear-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.05) 1px, transparent 1px);
  background-size: 30px 30px;
  padding: 28px 36px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.page-left {
  border-radius: 5px 0 0 5px;
  border-right: 1px solid #dcdcdc;
  box-shadow: inset -25px 0 25px rgba(0, 0, 0, 0.06);
  align-items: center;
  justify-content: center;
  gap: 40px;
  flex: 1.2;
}
.page-right {
  flex: 2.2;
  border-radius: 0 5px 5px 0;
}

/* ── 左页：法官 ── */
.player-text-box {
  width: 80%;
  max-width: 300px;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 18px;
  font-size: var(--font-size-md);
  line-height: 1.6;
  font-weight: var(--font-weight-bold);
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  text-align: justify;
  position: relative;
}
.player-text-box::after {
  content: '';
  position: absolute;
  bottom: -15px;
  left: 50%;
  transform: translateX(-50%);
  border-top: 15px solid var(--accent-gold-dark);
  border-left: 10px solid transparent;
  border-right: 10px solid transparent;
}
.player-card {
  width: 200px;
  height: 280px;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: -8px 8px 0 rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px;
  flex-shrink: 0;
}
.p-photo {
  flex: 1;
  width: 100%;
  border: var(--border-thin);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  margin-bottom: 12px;
  overflow: hidden;
}
.p-photo img,
.npc-photo img,
.rc-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.p-name {
  font-size: var(--font-size-lg);
  font-weight: 900;
  text-align: center;
}
.p-role {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  background: var(--ink-black);
  color: var(--accent-gold);
  padding: 2px 8px;
  margin-top: 5px;
}

/* ── 右页：花名册概览 ── */
.jury-manifest {
  display: flex;
  gap: 10px;
  padding: 14px;
  background: var(--paper-white);
  border: 2px dashed var(--ink-faint);
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.05);
  margin-bottom: 18px;
  position: relative;
  transform: rotate(-0.5deg);
  flex-shrink: 0;
}
.jury-manifest::before {
  content: '';
  position: absolute;
  top: -10px;
  left: 20px;
  width: 10px;
  height: 30px;
  border: 2px solid var(--ink-faint);
  border-radius: 5px;
  transform: rotate(15deg);
}
.manifest-col {
  flex: 1;
  border-right: 1px dotted var(--ink-faint);
  padding: 0 10px;
  text-align: center;
}
.manifest-col:last-child {
  border-right: none;
}
.m-label {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  margin-bottom: 5px;
}
.m-val {
  font-size: var(--font-size-lg);
  font-weight: 900;
}
.m-val.amber {
  color: var(--accent-amber);
}
.m-val.danger {
  color: var(--accent-red);
}

/* ── 交互核心 ── */
.interaction-core {
  display: flex;
  gap: 32px;
  align-items: flex-start;
  flex: 1;
  min-height: 0;
  margin-bottom: 16px;
}
.npc-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-items: center;
  width: 240px;
  flex-shrink: 0;
}
.npc-card {
  width: 200px;
  height: 250px;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 8px 8px 0 rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px;
  position: relative;
}
.npc-card::before {
  content: '';
  position: absolute;
  top: -10px;
  left: 50%;
  transform: translateX(-50%) rotate(2deg);
  width: 60px;
  height: 20px;
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(0, 0, 0, 0.2);
}
.npc-photo {
  flex: 1;
  width: 100%;
  border: var(--border-thin);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 60px;
  margin-bottom: 12px;
  overflow: hidden;
}
.npc-photo.red {
  color: var(--accent-red);
}
.npc-name {
  font-size: var(--font-size-lg);
  font-weight: 900;
  text-align: center;
}
.npc-role {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--accent-gold-dark);
  text-align: center;
  border-bottom: 1px dashed var(--accent-gold-dark);
  padding-bottom: 2px;
  margin-top: 4px;
}
.npc-text-box {
  width: 100%;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 14px 18px;
  font-size: var(--font-size-base);
  font-style: italic;
  font-weight: var(--font-weight-bold);
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  text-align: center;
  line-height: 1.4;
  position: relative;
}
.npc-text-box::before {
  content: '';
  position: absolute;
  top: -15px;
  left: 50%;
  transform: translateX(-50%);
  border-bottom: 15px solid var(--accent-gold-dark);
  border-left: 10px solid transparent;
  border-right: 10px solid transparent;
}
.npc-text-box.red {
  border-color: var(--accent-red);
  box-shadow: 6px 6px 0 rgba(193, 41, 46, 0.3);
}
.npc-text-box.red::before {
  border-bottom-color: var(--accent-red);
}
.interactive-text-box {
  flex: 1;
  min-width: 0;
  max-height: 100%;
  overflow-y: auto;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 20px;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  line-height: 1.7;
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  position: relative;
}
.interactive-text-box.red {
  border-color: var(--accent-red);
  box-shadow: 6px 6px 0 rgba(193, 41, 46, 0.3);
}
.interactive-text-box > p {
  font-style: italic;
}
.interactive-text-box p.gap {
  margin-top: 14px;
}

/* ── 关键词按钮 ── */
.keyword-btn {
  font-weight: 900;
  color: var(--ink-black);
  border: 2px solid var(--ink-black);
  font-style: normal;
  padding: 2px 6px;
  cursor: pointer;
  background: transparent;
  font-family: inherit;
  font-size: var(--font-size-base);
  line-height: 1.2;
  box-shadow: 2px 2px 0 var(--ink-faint);
  transition: var(--transition-fast);
  margin: 0 2px;
}
.keyword-btn:hover {
  background: var(--ink-black);
  color: var(--paper-white);
  box-shadow: 2px 2px 0 var(--accent-gold);
  transform: translateY(-2px);
}
.keyword-btn:active {
  transform: translateY(1px);
  box-shadow: none;
}
.keyword-btn.special {
  color: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 2px 2px 0 rgba(197, 168, 128, 0.5);
}
.keyword-btn.special:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  box-shadow: 2px 2px 0 var(--ink-black);
}

.result-msg {
  margin-top: 16px;
  padding: 8px 12px;
  background: var(--paper-bg-deep);
  border-left: 4px solid var(--accent-gold-dark);
  font-style: normal !important;
  font-weight: var(--font-weight-bold);
  color: var(--ink-black);
  line-height: 1.5;
}

/* ── 二级面板头 ── */
.sub-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 900;
  font-size: var(--font-size-md);
  padding-bottom: 8px;
  margin-bottom: 12px;
  border-bottom: 2px solid var(--ink-black);
  font-style: normal;
}
.mini-back {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 4px 10px;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  cursor: pointer;
}
.mini-back:hover {
  background: var(--accent-red);
}

/* ── 招募候选 ── */
.recruit-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-style: normal;
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin-bottom: 10px;
}
.mini-refresh {
  background: var(--paper-white);
  color: var(--ink-black);
  border: var(--border-thin);
  padding: 4px 12px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-sm);
  transition: var(--transition-fast);
}
.mini-refresh:hover:not(:disabled) {
  background: var(--paper-bg-deep);
}
.mini-refresh:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.mini-refresh:disabled {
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
  font-style: normal;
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
}
.c-name {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-bold);
  text-align: center;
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

/* ── 案件 / 陪审员 chip（剔除·暗杀名单） ── */
.case-block {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 10px 14px;
  margin-bottom: 10px;
  font-style: normal;
}
.case-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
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
  font-family: inherit;
  cursor: pointer;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.juror-chip:hover:not(:disabled) {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.juror-chip.killed {
  border-color: var(--accent-red);
  opacity: 0.5;
  text-decoration: line-through;
  cursor: not-allowed;
}
.j-name {
  font-weight: var(--font-weight-bold);
}
.j-trait {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 1px 6px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
}
.j-trait.mini {
  padding: 0 4px;
  font-size: 9px;
}
.dead-badge {
  font-size: var(--font-size-sm);
}
.null-juror {
  color: var(--ink-mute);
  font-style: italic;
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  text-align: center;
  padding: 12px 0;
}

/* ── 底部 NPC 卡 + 系统卡 ── */
.roster-zone {
  display: flex;
  gap: 18px;
  padding-top: 14px;
  border-top: 2px dashed var(--ink-faint);
  justify-content: center;
  flex-shrink: 0;
}
.roster-card {
  width: 118px;
  height: 148px;
  background: var(--paper-white);
  border: 2px dashed var(--ink-faint);
  display: flex;
  flex-direction: column;
  padding: 6px;
  position: relative;
  cursor: pointer;
  transition: all var(--transition-bouncy);
  filter: grayscale(80%) opacity(0.7);
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.1);
}
.roster-card::before {
  content: '';
  position: absolute;
  top: -6px;
  left: 50%;
  transform: translateX(-50%) rotate(2deg);
  width: 40px;
  height: 12px;
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(0, 0, 0, 0.2);
}
.roster-card:hover {
  filter: grayscale(10%) opacity(1);
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.15);
}
.roster-card.active {
  border: 3px solid var(--accent-gold-dark);
  filter: grayscale(0%) opacity(1);
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 var(--accent-gold-dark);
  cursor: default;
}
.roster-card.active::before {
  border-color: var(--accent-gold-dark);
}
.rc-photo {
  flex: 1;
  border: 1px solid var(--ink-faint);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 30px;
  margin-bottom: 6px;
  overflow: hidden;
}
.rc-photo.red {
  color: var(--accent-red);
}
.rc-name {
  font-size: var(--font-size-base);
  font-weight: 900;
  text-align: center;
}
.rc-role {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  text-align: center;
  margin-top: 2px;
}
.rc-role.red {
  color: var(--accent-red);
}
/* 系统卡（排座入口）：黑底 */
.roster-card.system-card {
  background: var(--ink-black);
  border-color: var(--paper-white);
  filter: grayscale(0%) opacity(0.92);
}
.roster-card.system-card .rc-name {
  color: var(--paper-white);
}
.roster-card.system-card:hover {
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 var(--accent-gold-dark);
  border-color: var(--accent-gold-dark);
  filter: grayscale(0%) opacity(1);
}
.rc-photo.system {
  background: #222;
  border-color: #444;
  color: var(--paper-white);
}
.rc-role.system {
  color: var(--accent-gold);
}

/* ═══ 排座控制台 ═══ */
.seating-overlay {
  position: fixed;
  inset: 0;
  background: rgba(5, 5, 5, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1400;
  padding: 24px;
}
.seating-console {
  width: 100%;
  max-width: 1000px;
  max-height: 90vh;
  overflow-y: auto;
  background: var(--paper-bg);
  border: var(--border-thick);
  box-shadow: 12px 12px 0 rgba(0, 0, 0, 0.5);
  padding: 22px 26px;
  font-family: var(--font-mono);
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
.empty.big {
  padding: 40px 0;
  font-size: var(--font-size-md);
}
.case-tabs {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.case-tab {
  background: var(--paper-white);
  border: var(--border-thin);
  padding: 6px 14px;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-fast);
}
.case-tab:hover {
  background: var(--paper-bg-deep);
}
.case-tab.active {
  background: var(--ink-black);
  color: var(--paper-white);
  box-shadow: var(--shadow-red);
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
  margin-bottom: 14px;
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

/* 3×4 布阵盘 */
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
.seat:hover:not(.empty-seat):not(.killed) {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.seat.empty-seat {
  border-style: dashed;
  border-color: var(--ink-faint);
  background: transparent;
  cursor: pointer;
  box-shadow: none;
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
.seat.killed {
  border-color: var(--accent-red);
  opacity: 0.5;
  text-decoration: line-through;
  cursor: not-allowed;
}
.seat.enemy {
  background: var(--accent-red-light);
  border-color: var(--accent-red);
  cursor: not-allowed;
}
.seat.player {
  background: var(--accent-green-light);
  border-color: var(--accent-green-dark);
}
.seat.armed {
  border-color: var(--accent-gold-dark);
  box-shadow: 0 0 0 3px var(--accent-gold);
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
.seat-traits {
  display: flex;
  gap: 3px;
  flex-wrap: wrap;
  align-items: center;
}
.seat-lean {
  font-size: 10px;
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.seat-lean.guilty {
  color: var(--accent-red);
}
.seat-lean.innocent {
  color: var(--accent-green);
}

/* 候补席 */
.bench-zone {
  border-top: 2px dashed var(--ink-faint);
  padding-top: 14px;
}
.bench-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  margin-bottom: 8px;
}
.bench-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.bench-chip {
  background: var(--paper-white);
  border: var(--border-thin);
  padding: 5px 10px;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: var(--font-size-base);
  font-family: inherit;
  cursor: pointer;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.bench-chip:hover {
  transform: translate(-1px, -1px);
  box-shadow: var(--shadow-card);
}
.bench-chip.armed {
  border-color: var(--accent-gold-dark);
  box-shadow: 2px 2px 0 var(--accent-gold-dark);
  animation: bench-pulse 1.2s ease-in-out infinite;
}
@keyframes bench-pulse {
  0%, 100% { box-shadow: 2px 2px 0 var(--accent-gold-dark); }
  50% { box-shadow: 3px 3px 0 var(--accent-gold); }
}

/* ═══ 陪审员详情浮层 ═══ */
.detail-overlay {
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
  max-height: 88vh;
  overflow-y: auto;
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
  flex-shrink: 0;
}
.d-title {
  flex: 1;
}
.d-name {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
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
.buff-dur {
  color: var(--ink-mute);
  font-size: var(--font-size-xs);
  margin-left: auto;
}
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
.btn-hire,
.btn-swap {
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
.btn-swap {
  background: var(--paper-white);
  color: var(--ink-black);
  border-color: var(--ink-black);
  flex-direction: row;
  align-items: center;
}
.btn-swap:hover {
  background: var(--ink-black);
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
