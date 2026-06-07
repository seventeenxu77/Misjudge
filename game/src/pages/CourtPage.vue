<script setup lang="ts">
/**
 * 庭审页面 — paper-noir dd.html 迭代版
 *
 * 布局（按 dd.html 1:1 复刻）：
 *   ┌─ HUD 悬浮 tag（绝对定位顶部，无 60px 实体横条）──────────────────────────┐
 *   │  左 hud-group：[← 大厅] [案件#X 标题] [药片 blister-pack(dark)]            │
 *   │  右 hud-group：[权威] [金钱] [寿命(danger)] [压力(danger)]                  │
 *   ├─ 主舞台 main-stage (flex:1, padding-top: 60px)──────────────────────────┤
 *   │  📝 庭审日志(浮于左下 abs)                                                 │
 *   │  center-zone (flex-row, gap:30px)                                          │
 *   │    左：原告 party-panel(130×190)                                           │
 *   │    中：desk-column-wrapper                                                  │
 *   │       ├── 被告 party-panel(130×190)                                        │
 *   │       └── #evidence-desk(flex:1) 证物桌 — 100×140 卡牌散开                  │
 *   │    右：scale-zone(240px)                                                   │
 *   │       ├── #evidence-display(130×190 虚线) — 呈堂证供中转槽（D3）            │
 *   │       └── .scale-box — Scale + 标签                                        │
 *   │  陪审团右栏 right-zone(380px)：3 列 grid                                   │
 *   ├─ judge-zone 260px ──────────────────────────────────────────────────────┤
 *   │  draw-area(200px)：deck-visual + 牌库张数                                  │
 *   │  hand-area(flex:1)：[ModifierQueue] + 5 张手牌 + 敲下法槌 hammer-btn        │
 *   │  discard-area(180px)：弃牌堆                                               │
 *   └────────────────────────────────────────────────────────────────────────────┘
 */
import { computed, onMounted, ref, watch } from 'vue'
import * as orchestrator from '@/stores/orchestrator'
import { useTrialStore } from '@/stores/trialStore'
import { useCardStore } from '@/stores/cardStore'
import { useCaseStore } from '@/stores/caseStore'
import { useHealthStore } from '@/stores/healthStore'
import { useWalletStore } from '@/stores/walletStore'
import { useReputationStore } from '@/stores/reputationStore'
import { getCardById } from '@/data/loader'
import { TRIAL_ROUNDS, JUDGE_CARDS_PER_ROUND_MAX } from '@/data/balance'
import type {
  CardTarget,
  JurorTrait,
  PlayedCard,
  TrialPhase,
} from '@/types'

import Scale from '@/components/hud/Scale.vue'
import CardHand from '@/components/card/CardHand.vue'
import Card from '@/components/card/Card.vue'
import ModifierQueueDisplay from '@/components/card/ModifierQueueDisplay.vue'
import JuryBoard from '@/components/jury/JuryBoard.vue'

const props = defineProps<{
  caseId: number
}>()

const emit = defineEmits<{
  returnToHub: []
}>()

const trialStore = useTrialStore()
const cardStore = useCardStore()
const caseStore = useCaseStore()
const healthStore = useHealthStore()
const walletStore = useWalletStore()
const repStore = useReputationStore()

const ALL_TRAITS: JurorTrait[] = ['狂躁症', '社恐', '煽动家', '暴力狂']

function sleep(ms: number) {
  return new Promise<void>((r) => setTimeout(r, ms))
}

const log = ref<string[]>([])

function pushLog(line: string) {
  log.value.unshift(`[R${trialStore.state?.currentRound ?? '-'}] ${line}`)
  if (log.value.length > 50) log.value.pop()
}

onMounted(async () => {
  startTrialForCase(props.caseId)
})

function startTrialForCase(caseId: number) {
  trialStore.resetTrial()
  cardStore.discardHand()
  const c = caseStore.getCase(caseId)
  if (!c) {
    pushLog(`⚠️ 案件 #${caseId} 不存在`)
    return
  }
  const ac = caseStore.activeCases.find((a) => a.case.id === caseId)
  const trialNum = ac ? ac.completedTrials.length + 1 : 1
  pushLog(`开庭 #${caseId} ${c.title} — 第 ${trialNum} / ${c.durationMonths} 次`)
  orchestrator.startTrial(caseId)
  handlePhase(trialStore.state?.currentPhase)
}

function onReturnToHub() {
  emit('returnToHub')
}

// ─────────────────────────────────────────────────────────────
// Phase 状态机
// ─────────────────────────────────────────────────────────────

const isAutoRunning = ref(false)

watch(
  () => trialStore.state?.currentPhase,
  (newPhase, oldPhase) => {
    if (newPhase === oldPhase) return
    handlePhase(newPhase)
  },
)

async function handlePhase(phase: TrialPhase | undefined) {
  if (!phase) return
  if (isAutoRunning.value) return
  switch (phase) {
    case '原告回合':
      await autoRunScriptedSide('原告')
      break
    case '被告回合':
      await autoRunScriptedSide('被告')
      break
    case '法官回合':
      orchestrator.startJudgeTurn()
      pushLog('法官回合开始（已抽 3 张，上限 5）')
      break
    case '回合结算':
      break
    case '庭审结束':
      pushLog(`庭审结束 → ${trialStore.verdict?.result ?? '?'}`)
      break
  }
}

async function autoRunScriptedSide(side: '原告' | '被告') {
  if (!trialStore.state) return
  isAutoRunning.value = true
  await sleep(700)
  const round = trialStore.state.currentRound
  const caseId = trialStore.state.caseId
  const c = caseStore.getCase(caseId)
  if (!c) {
    isAutoRunning.value = false
    return
  }
  const turns = c.opponentScript.filter(
    (t) => t.round === round && t.actor === side,
  )
  for (const turn of turns) {
    orchestrator.runScriptedTurn(turn)
    const card = turn.cardId !== undefined ? getCardById(turn.cardId) : undefined
    if (card) {
      pushLog(`${side} 打出 "${card.name}"  目标=${formatTarget(turn.target)}`)
    }
    await sleep(400)
  }
  trialStore.nextPhase()
  isAutoRunning.value = false
}

function formatTarget(t: CardTarget | undefined): string {
  if (!t) return '(none)'
  switch (t.kind) {
    case 'juror':
      return `陪审员#${t.jurorId}`
    case 'card':
      return `卡#${t.cardInstanceId}`
    case 'trait':
      return `trait=${t.trait}`
    case 'side':
      return `side=${t.side}`
  }
}

// ─────────────────────────────────────────────────────────────
// 法官出牌
// ─────────────────────────────────────────────────────────────

const selectedInstanceId = ref<number | null>(null)

const selectedCard = computed(() => {
  if (selectedInstanceId.value === null) return null
  return (
    cardStore.currentDeck.hand.find(
      (c) => c.instanceId === selectedInstanceId.value,
    )?.card ?? null
  )
})

const targetMode = computed<
  'none' | 'juror' | 'trait' | 'side' | 'card' | null
>(() => {
  const card = selectedCard.value
  if (!card) return null
  const e = card.effect
  switch (e.kind) {
    case 'leaning':
    case 'witness':
      return e.targetKind
    case 'buff':
      return e.targetKind
    case 'remove':
      return 'card'
    case 'push_modifier':
      return 'none'
    case 'interrogate':
      // [2.0] 质询牌仅 V2 交叉问询使用；1.0 不发此牌，返回 none 占位满足类型穷尽
      return 'none'
    case 'move':
      // [2.0 task20] 移动牌仅 V2 棋盘移动模式使用（自带选目标流程）；1.0 不发此牌，none 占位
      return 'none'
    case 'procedure':
      // [2.0 task21] 程序牌仅 V2 交叉问询使用；1.0 不发此牌，none 占位
      return 'none'
    case 'mark':
    case 'spread':
      // [2.0 task29] 联动牌仅 V2 活棋盘使用（自带点棋盘选目标流程）；1.0 不发此牌，none 占位
      return 'none'
  }
})

const canPlay = computed(
  () => trialStore.isJudgeTurn && trialStore.canPlayMoreCards,
)

const playedCardsThisRound = computed(() => {
  const s = trialStore.state
  if (!s) return []
  return [
    ...s.prosecutorCardsPlayedThisRound,
    ...s.defendantCardsPlayedThisRound,
    ...s.judgeCardsPlayedThisRound,
  ]
})

/**
 * 单击手牌（onSelectCard）：
 *   - 未选中或选中的是别的牌 → 切换选中（放大显示），不触发
 *   - 已选中同一张:
 *       · targetless 类型（none/side，如精神亢奋）→ 触发
 *       · need-target 类型（juror/trait/card）→ 取消选择（回到未选状态）
 *
 * 双击手牌（onConfirmCardDblClick）：
 *   - 立刻选中并尝试触发（仅 targetless 类型有效；need-target 类型仅放大不触发）
 */
function onSelectCard(instanceId: number) {
  if (!canPlay.value) return
  if (selectedInstanceId.value === instanceId) {
    if (targetMode.value === 'none' || targetMode.value === 'side') {
      confirmSelectedIfTargetless()
    } else {
      cancelSelection()
    }
    return
  }
  selectedInstanceId.value = instanceId
}

function onConfirmCardDblClick(instanceId: number) {
  if (!canPlay.value) return
  // 浏览器双击会先触发两次 click，再触发 dblclick。两次 click 可能已经
  // confirm 把卡 play 出去了，hand 里就没这张牌了——这时不要再触发一次。
  const stillInHand = cardStore.currentDeck.hand.some(
    (c) => c.instanceId === instanceId,
  )
  if (!stillInHand) return
  selectedInstanceId.value = instanceId
  confirmSelectedIfTargetless()
}

function confirmSelectedIfTargetless() {
  if (targetMode.value === 'none') {
    playSelected(undefined)
  } else if (targetMode.value === 'side') {
    playSelected({ kind: 'side', side: '原告' })
  }
  // juror/trait/card 模式下不在这里 play，玩家应当点目标
}

function onSelectJuror(jurorId: number) {
  if (selectedInstanceId.value === null) return
  if (targetMode.value !== 'juror') return
  playSelected({ kind: 'juror', jurorId })
}

function onSelectTrait(trait: JurorTrait) {
  if (selectedInstanceId.value === null) return
  if (targetMode.value !== 'trait') return
  playSelected({ kind: 'trait', trait })
}

function onSelectPlayedCard(cardInstanceId: number) {
  if (selectedInstanceId.value === null) return
  if (targetMode.value !== 'card') return
  playSelected({ kind: 'card', cardInstanceId })
}

function playSelected(target: CardTarget | undefined) {
  if (selectedInstanceId.value === null) return
  const card = selectedCard.value
  if (card) {
    pushLog(`法官 打出 "${card.name}"  目标=${formatTarget(target)}`)
  }
  orchestrator.playJudgeCard(selectedInstanceId.value, target)
  selectedInstanceId.value = null
}

function cancelSelection() {
  selectedInstanceId.value = null
}

function onEndJudgeTurn() {
  if (!trialStore.isJudgeTurn) return
  selectedInstanceId.value = null
  pushLog('法官 结束回合')
  orchestrator.endJudgeTurn()
}

// ─────────────────────────────────────────────────────────────
// 庭审结束 / 否决
// ─────────────────────────────────────────────────────────────

const isTied = computed(() => {
  const v = trialStore.verdict
  return v ? v.guiltyVotes === v.innocentVotes : false
})

function onExerciseVeto() {
  const ok = orchestrator.exerciseVeto()
  if (ok) {
    pushLog('法官行使一票否决权（-50 权威 + 压力）')
  } else {
    pushLog('⚠ 权威不足，无法行使一票否决')
  }
}

// ─────────────────────────────────────────────────────────────
// 顶部 HUD 派生数据
// ─────────────────────────────────────────────────────────────

const currentCaseTitle = computed(() => {
  if (!trialStore.state) return '?'
  return caseStore.getCase(trialStore.state.caseId)?.title ?? '?'
})

const lifespanDanger = computed(() => healthStore.state.monthsRemaining < 12)
const stressDanger = computed(() => healthStore.state.stressLevel >= 80)

const pillBudget = TRIAL_ROUNDS

/** 第 i 颗药片（1-indexed）的状态：consumed/active/intact */
function pillState(i: number): 'consumed' | 'active' | 'intact' {
  const used = trialStore.state?.pillsUsed ?? 0
  const round = trialStore.state?.currentRound ?? 0
  if (i <= used) return 'consumed'
  if (i === round) return 'active'
  return 'intact'
}

function pillTitle(i: number): string {
  switch (pillState(i)) {
    case 'consumed':
      return `第 ${i} 回合（已消耗）`
    case 'active':
      return `第 ${i} 回合（进行中）`
    case 'intact':
      return `第 ${i} 回合（未消耗）`
  }
}

// ─────────────────────────────────────────────────────────────
// 陪审员倾向计数（天平砝码数）
// ─────────────────────────────────────────────────────────────

const allJurorIds = computed(() => {
  const board = trialStore.state?.jury
  if (!board) return []
  return board
    .flat()
    .map((s) => s.juror?.id)
    .filter((id): id is number => id !== undefined)
})

const juryLeaningCounts = computed(() => {
  const board = trialStore.state?.jury
  if (!board) return { guilty: 0, innocent: 0 }
  let guilty = 0
  let innocent = 0
  for (const row of board) {
    for (const slot of row) {
      if (!slot.juror) continue
      if (slot.currentLeaning > 0) guilty++
      else if (slot.currentLeaning < 0) innocent++
    }
  }
  return { guilty, innocent }
})

// ─────────────────────────────────────────────────────────────
// 日志抽屉
// ─────────────────────────────────────────────────────────────

const showLog = ref(false)

// ─────────────────────────────────────────────────────────────
// 证物桌卡牌伪随机位移/旋转（通过 --base-tf CSS 变量注入，Card.vue compact 模式叠加 hover）
// ─────────────────────────────────────────────────────────────

const CARD_ROTS = [-4, 3, -6, 2, -3, 5]
const CARD_OFFSETS: Array<[number, number]> = [
  [-20, -20],
  [30, 10],
  [-10, 40],
  [40, -10],
  [-30, 25],
  [20, 30],
]

function cardCompactStyle(i: number): string {
  const rot = CARD_ROTS[i % CARD_ROTS.length]
  const [x, y] = CARD_OFFSETS[i % CARD_OFFSETS.length]
  return `--base-tf: rotate(${rot}deg) translate(${x}px, ${y}px);`
}

// ─────────────────────────────────────────────────────────────
// 呈堂证供槽 — 出牌中转动画（D3）
//
// 当 playedCardsThisRound 长度增加时，最新一张先飞到 #evidence-display 槽展示 ~0.7s，
// 然后槽清空（牌在证物桌上已经渲染好了，槽只是「提交证据」的仪式）。
//
// 剧本 AI 连出多张时按顺序逐张播放（queue）。
// ─────────────────────────────────────────────────────────────

const transitCard = ref<PlayedCard | null>(null)
const transitQueue: PlayedCard[] = []
let transitRunning = false
let lastSeenCount = 0
const TRANSIT_DURATION_MS = 700

function runTransitQueue() {
  if (transitRunning) return
  const next = transitQueue.shift()
  if (!next) return
  transitRunning = true
  transitCard.value = next
  setTimeout(() => {
    transitCard.value = null
    transitRunning = false
    // 50ms 留白让 leave transition 跑完
    setTimeout(runTransitQueue, 50)
  }, TRANSIT_DURATION_MS)
}

watch(
  () => playedCardsThisRound.value.length,
  (n) => {
    if (n > lastSeenCount) {
      const newest = playedCardsThisRound.value.slice(lastSeenCount, n)
      transitQueue.push(...newest)
      runTransitQueue()
    }
    lastSeenCount = n
  },
)

// trialStore.resetTrial 或案件切换时复位
watch(
  () => trialStore.state?.caseId,
  () => {
    transitQueue.length = 0
    transitCard.value = null
    transitRunning = false
    lastSeenCount = 0
  },
)
// 每个 round 开始时 played 数组会清空 → length 归 0，要把 lastSeenCount 同步归 0
watch(
  () => trialStore.state?.currentRound,
  () => {
    lastSeenCount = 0
  },
)
</script>

<template>
  <div class="court-page">
    <!-- ═══════════════ HUD 悬浮 tag（绝对定位） ═══════════════ -->
    <header id="hud">
      <div class="hud-group">
        <button class="hud-tag" @click="onReturnToHub" title="返回月度大厅">
          ← 大厅
        </button>
        <div class="hud-tag" v-if="trialStore.state">
          案件 #{{ trialStore.state.caseId }} {{ currentCaseTitle }}
        </div>
        <div class="hud-tag dark blister-pack" :title="`法官存活回合 ${trialStore.state?.pillsUsed ?? 0} / ${pillBudget}`">
          <span class="blister-label">法官存活:</span>
          <div
            v-for="i in pillBudget"
            :key="i"
            class="pill-slot"
            :class="pillState(i)"
            :title="pillTitle(i)"
          />
        </div>
      </div>
      <div class="hud-group">
        <div class="hud-tag">权威 {{ repStore.authority }}/100</div>
        <div class="hud-tag">¥{{ walletStore.balance }}</div>
        <div class="hud-tag" :class="{ danger: lifespanDanger }">
          寿命 {{ healthStore.state.monthsRemaining }}月
        </div>
        <div class="hud-tag" :class="{ danger: stressDanger }">
          压力 {{ healthStore.state.stressLevel }}/100
        </div>
      </div>
    </header>

    <!-- ═══════════════ 主舞台 ═══════════════ -->
    <div id="main-stage">
      <!-- 浮动日志按钮（左下） -->
      <button id="log-btn" @click="showLog = true">📝 庭审日志</button>

      <!-- 中央：原告 + 被告/证物桌 -->
      <div id="center-zone">
        <!-- 原告 -->
        <div class="plaintiff-wrapper">
          <div class="party-panel" title="原告检察官">
            <div class="avatar">🏛️</div>
            <b>原告:<br>检察官</b>
          </div>
        </div>

        <!-- 被告 + 证物桌（竖列） -->
        <div class="desk-column-wrapper">
          <div class="party-panel" :title="`被告: ${currentCaseTitle}`">
            <div class="avatar">👤</div>
            <b>被告:<br>{{ currentCaseTitle }}</b>
          </div>

          <div id="evidence-desk">
            <div class="desk-label">本回合证物桌
              <em v-if="targetMode === 'card'">（点选要敲锤的牌）</em>
            </div>
            <div v-if="playedCardsThisRound.length === 0" class="desk-empty">
              （还没人出牌）
            </div>
            <Card
              v-for="(pc, i) in playedCardsThisRound"
              :key="pc.cardInstanceId"
              :card="pc.card"
              :show-side-badge="true"
              :playable="targetMode === 'card'"
              compact
              :style="cardCompactStyle(i)"
              @click="onSelectPlayedCard(pc.cardInstanceId)"
            />
          </div>
        </div>
      </div>

      <!-- 天平 + 呈堂证供 -->
      <div id="scale-zone" v-if="trialStore.state">
        <!-- 呈堂证供槽：出牌中转动画 -->
        <div id="evidence-display" :class="{ active: transitCard }">
          <transition name="evidence-fly">
            <Card
              v-if="transitCard"
              :key="transitCard.cardInstanceId"
              class="evidence-transit-card"
              :card="transitCard.card"
              :show-side-badge="true"
              compact
            />
            <span v-else class="placeholder">呈堂证供</span>
          </transition>
        </div>

        <!-- 天平外框 -->
        <div class="scale-box">
          <Scale
            :value="trialStore.scale"
            :guilty-count="juryLeaningCounts.guilty"
            :innocent-count="juryLeaningCounts.innocent"
          />
        </div>
      </div>

      <!-- 陪审团右栏 -->
      <div id="right-zone">
        <div class="jury-header">陪审团席 (照片档案)</div>
        <div class="jury-board-scroll" v-if="trialStore.state">
          <JuryBoard
            :board="trialStore.state.jury"
            :selectable-juror-ids="targetMode === 'juror' ? allJurorIds : undefined"
            @select-juror="onSelectJuror"
          />
        </div>
      </div>
    </div>

    <!-- ═══════════════ 底部 judge-zone 260px ═══════════════ -->
    <div id="judge-zone">
      <!-- 左：抽牌区 -->
      <div id="draw-area">
        <div class="deck-visual" :title="`牌库剩余: ${cardStore.currentDeck.drawPile.length} 张`" />
        <span class="pile-label">牌库 ({{ cardStore.currentDeck.drawPile.length }})</span>
      </div>

      <!-- 中：手牌 + 法槌 + ModifierQueue -->
      <div id="hand-area">
        <div class="hand-aux">
          <ModifierQueueDisplay :tokens="cardStore.modifierQueue.multiplierTokens" />
          <span v-if="isAutoRunning" class="auto-tag">▶ 剧本 AI…</span>
        </div>
        <div class="cards-container">
          <CardHand
            :hand="cardStore.currentDeck.hand"
            :playable="canPlay"
            :selected-instance-id="selectedInstanceId ?? undefined"
            @select="onSelectCard"
            @confirm="onConfirmCardDblClick"
          />
        </div>
        <div class="hammer-container">
          <button
            v-if="trialStore.isJudgeTurn && !trialStore.isFinished"
            class="hammer-btn"
            @click="onEndJudgeTurn"
          >
            敲下法槌
          </button>
          <button
            v-else-if="trialStore.isFinished"
            class="hammer-btn"
            @click="onReturnToHub"
          >
            回到大厅 →
          </button>
        </div>
      </div>

      <!-- 右：弃牌堆 -->
      <div id="discard-area">
        <div
          class="discard-bin"
          :class="{ empty: cardStore.currentDeck.discardPile.length === 0 }"
          :title="`弃牌堆 ${cardStore.currentDeck.discardPile.length} 张`"
        >
          弃牌堆<br>({{ cardStore.currentDeck.discardPile.length }})
        </div>
      </div>
    </div>

    <!-- ═══════════════ 浮窗：目标选择提示 ═══════════════ -->
    <div v-if="selectedInstanceId !== null && targetMode !== 'none'" class="target-prompt-floating">
      <template v-if="targetMode === 'juror'">
        <span>👆 点击一个陪审员作为目标</span>
      </template>
      <template v-else-if="targetMode === 'trait'">
        <span>👆 选择 trait：</span>
        <button
          v-for="t in ALL_TRAITS"
          :key="t"
          class="btn-trait"
          @click="onSelectTrait(t)"
        >
          {{ t }}
        </button>
      </template>
      <template v-else-if="targetMode === 'card'">
        <span>👆 在证物桌点一张要敲锤的牌</span>
      </template>
      <button class="btn-cancel" @click="cancelSelection">取消</button>
    </div>

    <!-- ═══════════════ 浮窗：庭审结束面板 ═══════════════ -->
    <div
      v-if="trialStore.verdict"
      class="verdict-modal"
      :class="{ forced: trialStore.wasForcedByHeartAttack }"
    >
      <div class="verdict-modal-inner">
        <h2 v-if="trialStore.wasForcedByHeartAttack">⚡ 心脏病强制判负 — 庭审中断</h2>
        <h2 v-else>
          庭审结束 — {{ trialStore.verdict.result === 'guilty' ? '有罪 ⚖️' : '无罪 ○' }}
        </h2>
        <div class="verdict-rows">
          <template v-if="!trialStore.wasForcedByHeartAttack">
            <div>有罪票：<b>{{ trialStore.verdict.guiltyVotes }}</b></div>
            <div>无罪票：<b>{{ trialStore.verdict.innocentVotes }}</b></div>
            <div>弃权票：<b>{{ trialStore.verdict.abstainVotes }}</b></div>
            <div v-if="trialStore.verdict.judgeUsedVeto" class="veto-tag">⚡ 已行使一票否决</div>
          </template>
          <template v-else>
            <div class="forced-msg">
              法官倒在了法官席上 — 案件按"逆舆论判负"结算，不计绩效奖金。
            </div>
          </template>
        </div>
        <div
          v-if="isTied && !trialStore.verdict.judgeUsedVeto && !trialStore.wasForcedByHeartAttack"
          class="veto-prompt"
        >
          <button
            class="btn-veto"
            :title="repStore.canVeto ? '消耗 50 权威' : `权威不足（需 50，当前 ${repStore.authority}）`"
            :disabled="!repStore.canVeto"
            @click="onExerciseVeto"
          >
            <template v-if="repStore.canVeto">
              行使一票否决（−50 权威 → 翻为 guilty + 压力）
            </template>
            <template v-else>
              ⚠ 权威不足（需 50，当前 {{ repStore.authority }}）
            </template>
          </button>
        </div>
        <button class="btn-modal-confirm" @click="onReturnToHub">回到月度大厅 →</button>
      </div>
    </div>

    <!-- ═══════════════ 浮窗：庭审日志 ═══════════════ -->
    <div v-if="showLog" class="log-modal" @click.self="showLog = false">
      <div class="log-modal-inner">
        <div class="log-modal-head">
          <h3>📝 庭审日志</h3>
          <button class="btn-close" @click="showLog = false">×</button>
        </div>
        <div class="log-modal-body">
          <div v-for="(line, i) in log" :key="i" class="log-line">{{ line }}</div>
          <div v-if="log.length === 0" class="log-empty">（空）</div>
        </div>
        <div class="log-modal-foot">
          <div>当前月：{{ caseStore.currentMonth }} · 受理 {{ caseStore.activeCases.length }} 件 · 已审 {{ caseStore.completedCases.length }} 件 · 出牌已 {{ trialStore.state?.judgeCardsPlayedThisRound.length ?? 0 }}/{{ JUDGE_CARDS_PER_ROUND_MAX }}</div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ───────────────── 页面容器 ───────────────── */
.court-page {
  width: 100%;
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  color: var(--ink-black);
  font-family: var(--font-mono);
  position: relative;
}

/* ═══════════════ HUD：悬浮 tag（绝对定位顶部） ═══════════════ */
#hud {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  display: flex;
  justify-content: space-between;
  padding: 0 25px;
  z-index: 100;
  pointer-events: none;
}
.hud-group {
  display: flex;
  gap: 15px;
  align-items: flex-start;
}
.hud-tag {
  background: var(--paper-white);
  border: 4px solid var(--ink-black);
  border-top: none;
  padding: 10px 18px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  letter-spacing: 1px;
  box-shadow: 3px 3px 0px rgba(0, 0, 0, 0.1);
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: auto;
  cursor: default;
  white-space: nowrap;
  color: var(--ink-black);
  line-height: 1;
}
button.hud-tag {
  cursor: pointer;
  transition: all var(--transition-bouncy);
}
button.hud-tag:hover {
  background: var(--ink-black);
  color: var(--paper-white);
  transform: translateY(2px);
}
.hud-tag.dark {
  background: var(--ink-black);
  color: var(--paper-white);
}
.hud-tag.danger {
  border-color: var(--accent-red);
  color: var(--accent-red);
  border-bottom: 4px solid var(--accent-red);
}

/* blister-pack 药片 */
.blister-pack {
  gap: 8px;
}
.blister-label {
  font-size: var(--font-size-sm);
  letter-spacing: 0.5px;
}
.pill-slot {
  width: 18px;
  height: 10px;
  border-radius: 10px;
  border: 2px solid var(--paper-white);
  flex-shrink: 0;
}
.pill-slot.consumed {
  background: transparent;
  border: 2px dashed rgba(255, 255, 255, 0.4);
}
.pill-slot.intact {
  background: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 1px 1px 0 #000;
}
.pill-slot.active {
  background: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 0 0 12px var(--accent-red);
  animation: pill-pulse 1.2s infinite alternate;
}
@keyframes pill-pulse {
  from {
    opacity: 0.7;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1.1);
  }
}

/* ═══════════════ 主舞台 ═══════════════ */
#main-stage {
  flex: 1;
  display: flex;
  padding-top: 60px;
  overflow: hidden;
  min-height: 0;
  position: relative;
}

#log-btn {
  position: absolute;
  bottom: 20px;
  left: 20px;
  z-index: 10;
  background: var(--ink-black);
  color: var(--paper-white);
  border: 2px solid var(--ink-black);
  padding: 12px 20px;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  font-family: inherit;
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
  transition: all var(--transition-fast);
  letter-spacing: 1px;
}
#log-btn:hover {
  background: var(--accent-red);
  border-color: var(--accent-red);
}
#log-btn:active {
  transform: translate(2px, 2px);
  box-shadow: 3px 3px 0px rgba(26, 26, 26, 0.9);
}

/* ── 中央：原告 + 被告/证物桌 ── */
#center-zone {
  flex: 1;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  justify-content: center;
  padding: 20px 40px;
  gap: 30px;
  overflow-y: auto;
  min-width: 0;
}

.plaintiff-wrapper {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}

.party-panel {
  width: var(--portrait-width);
  height: var(--portrait-height);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 15px;
  padding: 15px 10px;
  border: 4px solid var(--ink-black);
  background: var(--paper-white);
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
  text-align: center;
  font-size: var(--font-size-md);
  font-weight: 900;
  cursor: pointer;
  transition: all var(--transition-bouncy);
}
.party-panel:hover {
  transform: translateY(-15px);
  box-shadow: 8px 8px 0px rgba(193, 41, 46, 0.8);
  border-color: var(--accent-red);
  z-index: 10;
}
.party-panel .avatar {
  width: 60px;
  height: 60px;
  border: 2px solid var(--ink-black);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  background: var(--paper-bg);
}

.desk-column-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 20px;
  flex: 1;
  max-width: 650px;
  min-width: 0;
}

#evidence-desk {
  width: 100%;
  flex: 1;
  min-height: 250px;
  border: 4px solid var(--ink-black);
  background: rgba(255, 255, 255, 0.85);
  padding: 30px;
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 15px;
  flex-wrap: wrap;
  position: relative;
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
}
.desk-label {
  position: absolute;
  top: -14px;
  left: 20px;
  background: var(--paper-bg);
  padding: 2px 12px;
  font-weight: 900;
  border: 4px solid var(--ink-black);
  font-size: var(--font-size-sm);
  letter-spacing: 0.5px;
}
.desk-label em {
  color: var(--accent-red);
  font-style: normal;
  margin-left: 6px;
}
.desk-empty {
  color: var(--ink-mute);
  font-style: italic;
}

/* ── 天平 + 呈堂证供（右侧列；呈堂证供贴顶，天平贴底） ── */
#scale-zone {
  width: var(--scale-zone-width);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 20px 20px 30px;
  border-left: 3px dashed rgba(0, 0, 0, 0.15);
}

#evidence-display {
  width: var(--evidence-slot-width);
  height: var(--evidence-slot-height);
  border: 3px dashed var(--ink-black);
  background: rgba(255, 255, 255, 0.4);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  font-weight: 900;
  color: var(--ink-graphite);
  text-align: center;
  padding: 10px;
  transition: all var(--transition-bouncy);
  cursor: default;
  font-size: var(--font-size-sm);
  letter-spacing: 1px;
}
#evidence-display:hover {
  background: rgba(255, 255, 255, 0.9);
  border-style: solid;
  border-color: var(--accent-red);
  color: var(--ink-black);
}
#evidence-display.active {
  border-style: solid;
  border-color: var(--accent-red);
  background: rgba(255, 255, 255, 0.95);
  box-shadow: 0 0 20px rgba(193, 41, 46, 0.4);
}
#evidence-display .placeholder {
  opacity: 0.5;
}

/* 中转卡片：进入时从 scale(1.3) + 红光闪一下，离开时 fade + 缩小 */
.evidence-transit-card {
  --base-tf: none;
}
.evidence-fly-enter-active {
  transition: all 0.35s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
.evidence-fly-leave-active {
  transition: all 0.25s ease-in;
}
.evidence-fly-enter-from {
  opacity: 0;
  transform: scale(1.4) rotate(-8deg);
  filter: drop-shadow(0 0 12px var(--accent-red));
}
.evidence-fly-leave-to {
  opacity: 0;
  transform: scale(0.8) translateY(10px);
}

.scale-box {
  border: 4px solid var(--ink-black);
  background: var(--paper-white);
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
  padding: 16px 12px 14px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}

/* ── 陪审团右栏 ── */
#right-zone {
  width: var(--right-zone-width);
  flex-shrink: 0;
  border-left: 4px solid var(--ink-black);
  background: #e5e1d5;
  display: flex;
  flex-direction: column;
  padding: 20px;
  box-shadow: inset 8px 0 15px rgba(0, 0, 0, 0.03);
  overflow: hidden;
}
.jury-header {
  font-size: var(--font-size-lg);
  font-weight: 900;
  border-bottom: 4px solid var(--ink-black);
  padding-bottom: 12px;
  margin-bottom: 20px;
  text-align: center;
  letter-spacing: 1px;
}
.jury-board-scroll {
  flex: 1;
  overflow-y: auto;
  padding-right: 5px;
  padding-bottom: 20px;
}

/* ═══════════════ 底部 judge-zone 260px ═══════════════ */
#judge-zone {
  height: var(--judge-zone-height);
  border-top: 4px solid var(--ink-black);
  background: var(--paper-white);
  display: flex;
  align-items: stretch;
  z-index: 20;
  position: relative;
  flex-shrink: 0;
}

#draw-area {
  width: var(--draw-area-width);
  border-right: 4px solid var(--ink-black);
  background: var(--paper-bg);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 15px;
  box-shadow: inset -5px 0 10px rgba(0, 0, 0, 0.02);
  flex-shrink: 0;
}
.deck-visual {
  width: 100px;
  height: 140px;
  border: 4px solid var(--ink-black);
  background-image: repeating-linear-gradient(
    45deg,
    var(--paper-bg-deep),
    var(--paper-bg-deep) 6px,
    var(--ink-black) 6px,
    var(--ink-black) 10px
  );
  box-shadow: 5px 5px 0px rgba(26, 26, 26, 0.9);
  cursor: pointer;
  transition: all var(--transition-bouncy);
}
.deck-visual:hover {
  transform: translateY(-10px);
  box-shadow: 8px 8px 0px rgba(193, 41, 46, 0.8);
  border-color: var(--accent-red);
}
.deck-visual:active {
  transform: translate(2px, 2px);
  box-shadow: 3px 3px 0px rgba(26, 26, 26, 0.9);
}
.pile-label {
  font-weight: 900;
  font-size: var(--font-size-lg);
  letter-spacing: 1px;
}

#hand-area {
  flex: 1;
  display: flex;
  align-items: stretch;
  padding: 0 20px;
  position: relative;
  background: linear-gradient(to bottom, var(--paper-white), #fdfdfd);
  min-width: 0;
}
.hand-aux {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  width: 130px;
  flex-shrink: 0;
}
.auto-tag {
  font-size: var(--font-size-sm);
  color: var(--accent-red);
  font-style: italic;
  letter-spacing: 0.05em;
}
.cards-container {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  /* 不剪任何方向 — 选中卡牌 scale(2) 需要向上溢出到 main-stage。
     注：CSS 规范要求 overflow-x/y 任一为非 visible 时另一轴也会被计算为 clip/auto，
     所以这里必须 visible 双轴。 */
  overflow: visible;
}
.hammer-container {
  display: flex;
  align-items: flex-end;
  height: 100%;
  padding-bottom: 25px;
  flex-shrink: 0;
}
.hammer-btn {
  background: var(--ink-black);
  color: var(--paper-white);
  border: 4px solid var(--ink-black);
  padding: 20px 30px;
  font-size: 22px;
  font-weight: 900;
  cursor: pointer;
  box-shadow: 6px 6px 0px var(--accent-red);
  white-space: nowrap;
  transition: all var(--transition-fast);
  margin-left: 20px;
  letter-spacing: 2px;
  font-family: inherit;
}
.hammer-btn:hover {
  background: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 6px 6px 0px var(--ink-black);
}
.hammer-btn:active {
  transform: translate(4px, 4px);
  box-shadow: 2px 2px 0px var(--ink-black);
}

#discard-area {
  width: var(--action-area-width);
  border-left: 4px solid var(--ink-black);
  background: var(--paper-bg);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  box-shadow: inset 5px 0 10px rgba(0, 0, 0, 0.02);
  flex-shrink: 0;
}
.discard-bin {
  width: 110px;
  height: 110px;
  border: 4px dashed rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  color: rgba(0, 0, 0, 0.4);
  text-align: center;
  transition: all var(--transition-bouncy);
  cursor: pointer;
  font-size: var(--font-size-base);
  line-height: 1.3;
}
.discard-bin:hover {
  border-style: solid;
  border-color: var(--accent-red);
  color: var(--ink-black);
  transform: scale(1.05);
  background: var(--paper-white);
  box-shadow: 8px 8px 0px rgba(193, 41, 46, 0.8);
}
.discard-bin.empty {
  /* 已是默认样式，保留 hook */
}

/* ═══════════════ 浮窗 ═══════════════ */
/* 目标选择提示：放在 HUD 下方主舞台顶部，避免与选中卡牌 scale(2) 上浮区重叠 */
.target-prompt-floating {
  position: fixed;
  top: 80px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 22px;
  background: var(--ink-black);
  color: var(--paper-white);
  border: var(--border-thick);
  box-shadow: var(--shadow-red);
  z-index: 50;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  animation: target-prompt-in 0.25s ease-out;
}
@keyframes target-prompt-in {
  from {
    transform: translate(-50%, -10px);
    opacity: 0;
  }
  to {
    transform: translate(-50%, 0);
    opacity: 1;
  }
}
.btn-trait {
  background: var(--paper-white);
  color: var(--ink-black);
  border: var(--border-thin);
  padding: 4px 10px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-sm);
}
.btn-trait:hover {
  background: var(--paper-bg-deep);
}
.btn-cancel {
  background: var(--paper-bg-deep);
  color: var(--ink-black);
  border: var(--border-thin);
  padding: 4px 14px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  margin-left: 8px;
}

.verdict-modal {
  position: fixed;
  inset: 0;
  background: rgba(17, 17, 17, 0.6);
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: center;
}
.verdict-modal-inner {
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: var(--shadow-card);
  padding: 28px 40px;
  min-width: 480px;
  text-align: center;
}
.verdict-modal.forced .verdict-modal-inner {
  border-color: var(--accent-red);
  box-shadow: var(--shadow-red);
}
.verdict-modal h2 {
  margin: 0 0 16px 0;
  font-size: var(--font-size-xl);
}
.verdict-modal.forced h2 {
  color: var(--accent-red);
}
.verdict-rows {
  display: flex;
  justify-content: center;
  gap: 22px;
  font-size: var(--font-size-md);
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.veto-tag {
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
}
.forced-msg {
  color: var(--accent-red-dark);
  font-style: italic;
}
.veto-prompt {
  margin: 16px 0;
}
.btn-veto {
  background: var(--accent-red);
  color: var(--paper-white);
  border: var(--border-medium);
  padding: 10px 18px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-card);
}
.btn-veto:hover:not(:disabled) {
  background: var(--accent-red-dark);
}
.btn-veto:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: var(--shadow-pressed);
}
.btn-veto:disabled {
  background: var(--ink-mute);
  cursor: not-allowed;
}
.btn-modal-confirm {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 10px 28px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  box-shadow: var(--shadow-red);
  margin-top: 10px;
  font-size: var(--font-size-md);
}
.btn-modal-confirm:hover {
  background: var(--ink-graphite);
}
.btn-modal-confirm:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--accent-red);
}

.log-modal {
  position: fixed;
  inset: 0;
  background: rgba(17, 17, 17, 0.5);
  z-index: 150;
  display: flex;
  align-items: center;
  justify-content: center;
}
.log-modal-inner {
  width: 540px;
  max-height: 70vh;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
}
.log-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 18px;
  border-bottom: var(--border-thin);
  background: var(--paper-bg);
}
.log-modal-head h3 {
  margin: 0;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
}
.btn-close {
  background: transparent;
  border: var(--border-thin);
  width: 28px;
  height: 28px;
  cursor: pointer;
  font-family: inherit;
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-bold);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
}
.btn-close:hover {
  background: var(--paper-bg-deep);
}
.log-modal-body {
  padding: 12px 18px;
  overflow-y: auto;
  font-size: var(--font-size-sm);
  flex: 1;
}
.log-line {
  padding: 2px 0;
  line-height: 1.5;
  border-bottom: 1px dotted var(--ink-faint);
}
.log-empty {
  color: var(--ink-mute);
  font-style: italic;
}
.log-modal-foot {
  padding: 8px 18px;
  border-top: var(--border-thin);
  background: var(--paper-bg);
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
}
</style>
