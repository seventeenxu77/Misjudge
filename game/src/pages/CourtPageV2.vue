<script setup lang="ts">
/**
 * [V2-TEMP] 庭审 2.0 四阶段页面 —— dd.html 固定单屏布局
 *
 * ⚠️ 临时并存层。布局复刻 input/dd.html：HUD 悬浮 / 中央(原告·证物桌·被告·天平) / 陪审团右栏 / 底部 judge-zone。
 * 100vh 不滚动，区域固定，四阶段靠"证物桌中央内容 + 底部动作区"切换。
 * 交叉问询当前仍是占位按钮（task8 改 AI 互询）；聚光灯 task9。清除指南见 dev/庭审2.0-V2并存说明.md。
 */
import { computed, ref, watch, onMounted } from 'vue'
import { useTrialStoreV2 } from '@/stores/trialStoreV2'
import { useCaseStore } from '@/stores/caseStore'
import { useCommissionStore } from '@/stores/commissionStore'
import * as orchestrator from '@/stores/orchestrator' // [V2-TEMP] 入口已接入正式庭审
import { jurors as allJurors, cardsV2, jurorLines, witnesses as allWitnesses } from '@/data/loader'
import ReviewModeV2 from '@/components/trial-v2/ReviewModeV2.vue'
import type { Card as CardType, JurorSlot, CommissionReward, DefenseStrategy } from '@/types'
import type { TrialPhaseV2, CovenantSide } from '@/types/trial-v2'
import { DEFENSE_STRATEGY_LABELS } from '@/types' // [第三幕] 辩护路线标签
import { useEventStore } from '@/stores/eventStore' // [第三幕] flag 源
import { useEndingStore } from '@/stores/endingStore' // [第三幕] 结局状态
import { availableStrategies } from '@/systems/ending' // [第三幕] 路线 gate
import { resolveFinalThreats } from '@/systems/finalTrial' // [第三幕49] 终局威胁收口
import { FINAL_CASE_ID } from '@/data/balance' // [第三幕] 终局案 id
import { playSfx } from '@/audio/sfx' // [音效] 法槌敲击
import Scale from '@/components/hud/Scale.vue'
import Card from '@/components/card/Card.vue'
// [task17] 美术资源（仓库根 art/，经 @art 别名引入，单一来源不复制）
import bgImg from '@art/backgrounds/Background.png'
import imgProsecutor from '@art/characters/authoritarian.png'
import imgDefendant from '@art/characters/doctor.png'
import imgOlderWoman from '@art/characters/older woman.png'
import imgJudge from '@art/characters/Judge.png'
import imgTycoon from '@art/characters/business tycoon.png'
import imgOfficial from '@art/characters/government official.png'
import imgJournalist from '@art/characters/investigative journalist.png'
import imgCitizen from '@art/characters/ordinary citizen.png'
import imgVagrant from '@art/characters/vagrant.png'
import imgForeman from '@art/characters/construction foreman.png'
import imgAccountant from '@art/characters/accountant.png'
import imgJurorAngry from '@art/jurors/angry juror.png'
import imgJurorCult from '@art/jurors/cult leader juror.png'
import imgJurorChild from '@art/jurors/child juror.png'
import imgJurorDrunk from '@art/jurors/drunk juror.png'
import imgJurorNoble from '@art/jurors/nobleman juror.png'

const props = defineProps<{ caseId: number }>()
const emit = defineEmits<{ returnToHub: [] }>()

const trialV2 = useTrialStoreV2()
// [task32] 审查模式浮层开关
const showReview = ref(false)
const caseStore = useCaseStore()
const commissionStore = useCommissionStore()
const eventStore = useEventStore() // [第三幕] flag 源
const endingStore = useEndingStore() // [第三幕] 结局状态

const PHASES: TrialPhaseV2[] = ['证人引出', '交叉问询', '庭审辩驳', '总结陈词']

// [task6] 密约
// [task36] 密约方向选择（报酬改由「委托任务系统」驱动，暂未接入——庭前不显示凭空报酬）
const COVENANT_OPTIONS: { side: CovenantSide; desc: string }[] = [
  { side: '支持被告', desc: '暗中把陪审团推向【无罪】' },
  { side: '支持原告', desc: '暗中把陪审团推向【有罪】' },
]
function chooseCovenant(side: CovenantSide | null) {
  start(side)
}
function start(covenant: CovenantSide | null) {
  // [V2-TEMP] 初始化经 orchestrator（受理 + 发牌 + 组装陪审员），守"跨 store 走 orchestrator"铁律
  orchestrator.startTrialV2(props.caseId, covenant)
}

// ─── [第三幕] 终局庭审：法官坐被告席，庭前选辩护路线（取代密约三选一） ───
const isFinalCase = computed(() => props.caseId === FINAL_CASE_ID)
/** 当前可选辩护路线（前两幕 flag 解锁拖人下水 / 反戈一击） */
const finalStrategies = computed(() => availableStrategies(eventStore.state.flags))
/** [task49] 终局威胁收口：控方证人 / 庇护名单（展示；难度 hostileDelta 已在 orchestrator 接入） */
const finalThreats = computed(() => resolveFinalThreats(eventStore.state.flags))

// [批2] 进入开庭页：检查庭前(pre)案件绑定事件，有则 EventModal 先弹（盖在庭前 modal 上，
// 处理完再选辩护/密约；pre 的 effect 先于庭审初始化生效，可影响这场）
onMounted(() => {
  orchestrator.fireCaseEvent(props.caseId, 'pre')
})
/** 每条路线的玩家可见描述（西化叙事） */
const STRATEGY_DESC: Record<DefenseStrategy, string> = {
  plea: '低头认罪，换一纸从轻发落——你保住性命，但法袍再也穿不回身。',
  deny: '一口咬定清白，把生死交给陪审团。赢则全身而退，输则一切清算。',
  turn_witness: '供出同谋的名字，当一回污点证人。从此隐姓埋名，但能活着走出法庭。',
  counter_attack: '把所有把柄一并甩上台面，与他们同归于尽——谁也别想干净脱身。',
}
/** 庭前选定辩护路线 → 暂存 + 以「求脱罪」方向开庭（法官作被告，covenant=支持被告=推无罪） */
function chooseStrategy(strategy: DefenseStrategy) {
  endingStore.chooseStrategy(strategy)
  start('支持被告')
}
/** 终局 verdict 出炉：辩护路线 × 是否脱罪 → 结局，落 endingStore（EndingScreen 覆盖） */
function onFinalVerdict() {
  const v = trialV2.verdict
  if (!v) return
  endingStore.concludeWithVerdict(v.result === 'innocent') // innocent = 法官脱罪
  trialV2.reset()
  emit('returnToHub')
}

// [task36/11] 已接委托：有则庭前通知制、方向锁定；无则保留三选一自选
const acceptedCommission = computed(() => commissionStore.acceptedForCase(props.caseId))
function commissionRewardText(r: CommissionReward): string {
  switch (r.kind) {
    case 'money': return `💰 ${r.value} 元`
    case 'authority': return `⚖ 权威 +${r.value}`
    case 'stress': return `😌 压力 ${r.value}`
    case 'card': return `🃏 案件专属卡`
    case 'affinity': return `🤝 好感 +${r.value}`
    default: return '—'
  }
}
function startFromCommission(): void {
  const cm = acceptedCommission.value
  if (!cm) return
  start(cm.side === '原告' ? '支持原告' : '支持被告')
}

const st = computed(() => trialV2.state)
const caseTitle = computed(() => caseStore.getCase(props.caseId)?.title ?? '?')

// [多案分离] 原告/被告立绘按案读（case.plaintiff/defendant.avatarImage = 图片 key；缺图回退默认）
const PORTRAIT_MAP: Record<string, string> = {
  authoritarian: imgProsecutor,
  doctor: imgDefendant,
  older_woman: imgOlderWoman,
  judge: imgJudge,
  business_tycoon: imgTycoon,
  government_official: imgOfficial,
  journalist: imgJournalist,
  citizen: imgCitizen,
  // 证人立绘 key（图已 import，待证人头像 UI 接入后启用）
  vagrant: imgVagrant,
  foreman: imgForeman,
  accountant: imgAccountant,
}
const plaintiffPortrait = computed(
  () => PORTRAIT_MAP[caseStore.getCase(props.caseId)?.plaintiff.avatarImage ?? ''] ?? imgProsecutor,
)
const defendantPortrait = computed(
  () => PORTRAIT_MAP[caseStore.getCase(props.caseId)?.defendant.avatarImage ?? ''] ?? imgDefendant,
)
// [立绘] 证人头像：按 witnessId 查 Witness.avatarImage → PORTRAIT_MAP（缺图返回 undefined → 证人卡不显示头像）
function witnessPortrait(witnessId: number): string | undefined {
  const wit = allWitnesses.find((x) => x.id === witnessId)
  return wit?.avatarImage ? PORTRAIT_MAP[wit.avatarImage] : undefined
}

const phaseLabel = computed(() => {
  const p = trialV2.phase
  if (p === '庭审辩驳') return `庭审辩驳 ${st.value?.debateRound ?? 1}/2`
  return p ?? '—'
})

// 证物桌标签 / 非辩驳阶段动作提示（按阶段）
const deskLabel = computed(() => {
  switch (trialV2.phase) {
    case '证人引出': return '证人席'
    case '交叉问询': return '交叉问询 · 证人席'
    case '庭审辩驳': return '本回合证物桌'
    case '总结陈词': return '总结陈词'
    default: return '法庭'
  }
})
const stageActionHint = computed(() => {
  switch (trialV2.phase) {
    case '证人引出': return '双方证人已登场 —— 敲锤推进到交叉问询'
    case '交叉问询': return '打「程序瑕疵/特许采信」干预质询，或放过 —— 处理完敲锤推进'
    case '总结陈词': return '陈词完毕 —— 敲锤宣判'
    default: return ''
  }
})

// [task11] 统一「当前对方出牌」：交叉问询=质询事件 / 辩驳=辩驳事件 / 陈词=陈词事件
const currentPlay = computed(() => {
  switch (trialV2.phase) {
    case '交叉问询': return trialV2.currentCrossExam
    case '庭审辩驳': return trialV2.currentDebatePlay
    case '总结陈词': return trialV2.currentClosingPlay
    default: return null
  }
})
// 出牌动词（字幕用）
const playVerb = computed(() => {
  switch (trialV2.phase) {
    case '交叉问询': return '打出质询牌'
    case '庭审辩驳': return '打出辩驳牌'
    case '总结陈词': return '打出陈词牌'
    default: return ''
  }
})
// 交叉问询专属：质询目标证人名（辩驳/陈词无目标）
const currentTargetName = computed(() =>
  trialV2.phase === '交叉问询' ? (trialV2.currentCrossExam?.targetWitnessName ?? '') : '',
)

// [task9] 聚光灯：聚光当前发言律师方人物卡，其余只是不点亮（不调暗）
const spotlight = computed<'plaintiff' | 'defendant' | null>(() => {
  const cur = currentPlay.value
  return cur ? (cur.attacker === '原告' ? 'plaintiff' : 'defendant') : null
})

// [task11] 敲锤按钮文案 + 行为按阶段/进度变化
// [task33] 证人引出阶段必须传唤所有证人才能推进
const allWitnessesSummoned = computed(
  () => trialV2.witnesses.length > 0 && trialV2.witnesses.every((w) => w.summoned),
)
const hammerLabel = computed(() => {
  switch (trialV2.phase) {
    case '证人引出': return allWitnessesSummoned.value ? '敲锤推进 →' : '⚖ 请先传唤所有证人'
    case '交叉问询': return trialV2.crossExamDone ? '敲锤推进 →' : '看下一句质询 →'
    case '庭审辩驳': return trialV2.debateDone ? '敲锤推进 →' : '敲锤应对 →'
    case '总结陈词': return trialV2.closingDone ? '敲锤宣判 ⚖️' : '敲锤陈词 →'
    default: return '敲锤推进 →'
  }
})

function phaseIndex(p: TrialPhaseV2): number {
  return PHASES.indexOf(p)
}
function isCurrent(p: TrialPhaseV2): boolean {
  return trialV2.phase === p
}
function isDone(p: TrialPhaseV2): boolean {
  const cur = trialV2.phase
  if (!cur || cur === '庭审结束') return cur === '庭审结束'
  return phaseIndex(p) < phaseIndex(cur as TrialPhaseV2)
}

const leaningCounts = computed(() => {
  const board = st.value?.jury
  if (!board) return { guilty: 0, innocent: 0 }
  let g = 0
  let i = 0
  for (const row of board) {
    for (const slot of row) {
      if (!slot.juror) continue
      if (slot.currentLeaning > 0) g++
      else if (slot.currentLeaning < 0) i++
    }
  }
  return { guilty: g, innocent: i }
})

function shortName(name: string): string {
  return name.replace(/（[^）]*）/, '').slice(0, 5)
}
// [task13] 维度轴中文（证人命中维度 / 引导用）
function axisLabel(a: string): string {
  return ({ justice: '法理', politics: '政治', gender: '性别', class: '阶级', religion: '宗教' } as Record<string, string>)[a] ?? a
}
// [task17] 陪审员立绘：按特性挑图，无匹配则按 id 兜底（5 张图循环），保证每人都有脸
const JUROR_IMG_POOL = [imgJurorAngry, imgJurorCult, imgJurorChild, imgJurorDrunk, imgJurorNoble]
function jurorImg(juror: NonNullable<JurorSlot['juror']>): string {
  const t = juror.traits
  if (t.includes('暴力狂')) return imgJurorAngry
  if (t.includes('煽动家')) return imgJurorCult
  if (t.includes('社恐')) return imgJurorChild
  if (t.includes('狂躁症')) return imgJurorDrunk
  if (juror.dimensions?.class === 'elitist') return imgJurorNoble
  return JUROR_IMG_POOL[juror.id % JUROR_IMG_POOL.length]!
}
function dimsText(juror: NonNullable<JurorSlot['juror']>): string {
  if (!juror.dimensions) return '无维度立场'
  const map: Record<string, string> = {
    justice: '法理', politics: '政治', gender: '性别', class: '阶级', religion: '宗教',
    punitive: '严刑', lenient: '宽恕', left: '左', right: '右',
    pro_women: '女性同情', patriarchal: '父权', populist: '平民', elitist: '权贵',
    devout: '虔诚', secular: '世俗',
  }
  return Object.entries(juror.dimensions)
    .map(([k, v]) => `${map[k] ?? k}:${map[v as string] ?? v}`)
    .join(' / ')
}
function isHostileSlot(slot: JurorSlot): boolean {
  return !!slot.juror && trialV2.hostileJurorIds.includes(slot.juror.id)
}

// [task22] 羁绊显示
function bondLabel(type: string): string {
  return ({ lover: '❤情侣', enemy: '⚔仇人', nemesis: '⚡宿敌' } as Record<string, string>)[type] ?? type
}
function bondsText(juror: NonNullable<JurorSlot['juror']>): string {
  if (!juror.bonds || !juror.bonds.length) return ''
  return juror.bonds
    .map((b) => `${bondLabel(b.type)}·${allJurors.find((j) => j.id === b.withId)?.name ?? '#' + b.withId}`)
    .join('、')
}
function bondIcon(juror: NonNullable<JurorSlot['juror']>): string {
  if (!juror.bonds || !juror.bonds.length) return ''
  const types = new Set(juror.bonds.map((b) => b.type))
  return [...types].map((t) => ({ lover: '❤', enemy: '⚔', nemesis: '⚡' } as Record<string, string>)[t] ?? '').join('')
}

// [task25] 悬浮陪审员 → 其羁绊对象高亮抬起（不连线）
const hoverBondId = ref<number | null>(null)
const bondHighlightIds = computed<number[]>(() => {
  const id = hoverBondId.value
  if (id === null) return []
  const j = allJurors.find((x) => x.id === id)
  return j?.bonds?.map((b) => b.withId) ?? []
})

// 悬停浮层
// [task18] 悬停陪审员 → 详情固定显示在陪审团席下方（不跟随鼠标，右侧也不出界）；移开保留上一个
const hovered = ref<JurorSlot | null>(null)
function onSlotEnter(slot: JurorSlot) {
  if (!slot.juror) return
  hovered.value = slot
  hoverBondId.value = slot.juror.id
}
function onSlotLeave() {
  hoverBondId.value = null
}

// [task20] 移动牌「调度席位」：出牌→选陪审员→划路线→执行（逐步交换动画+落桌）
const movingIdx = ref<number | null>(null)
const executing = ref(false)
/** 正在播放交换动画的两格 key（"r-c"） */
const swapAnim = ref<{ a: string; b: string } | null>(null)
/** [task23] 正在演出羁绊触发的陪审员 id（标感叹号 + 金框） */
const bondFlash = ref<number[]>([])
/** 当前棋盘上所有「相邻」的 bond 对（去重，只查右/下邻避免重复） */
function currentAdjacentBondPairs(): Array<{ key: string; a: number; b: number }> {
  const board = st.value?.jury
  if (!board) return []
  const out: Array<{ key: string; a: number; b: number }> = []
  const seen = new Set<string>()
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[r]!.length; c++) {
      const j = board[r]![c]!.juror
      if (!j || !j.bonds?.length) continue
      for (const [dr, dc] of [[0, 1], [1, 0]] as const) {
        const nr = r + dr
        const nc = c + dc
        if (!inBoard(nr, nc)) continue
        const nj = board[nr]![nc]!.juror
        if (!nj) continue
        if (j.bonds.some((bd) => bd.withId === nj.id)) {
          const key = Math.min(j.id, nj.id) + '-' + Math.max(j.id, nj.id)
          if (!seen.has(key)) {
            seen.add(key)
            out.push({ key, a: j.id, b: nj.id })
          }
        }
      }
    }
  }
  return out
}

// [task30] 法官气泡台词：打出法官牌时弹立绘 + 台词，几秒后自动消失（台词数据在 cards-v2.json 的 quip 字段）
const judgeBubble = ref<string | null>(null)
let judgeBubbleTimer: ReturnType<typeof setTimeout> | null = null
function showJudgeBubble(text: string) {
  if (!text) return
  playSfx('judgeYawn') // [音效] 法官发声
  judgeBubble.value = text
  if (judgeBubbleTimer !== null) clearTimeout(judgeBubbleTimer)
  judgeBubbleTimer = setTimeout(() => {
    judgeBubble.value = null
    judgeBubbleTimer = null
  }, 6400)
}
function showJudgeQuip(card: CardType) {
  if (card.quip) showJudgeBubble(card.quip)
}

// [task33] 传唤证人：登场 + 法官报词（证词此时进卷宗袋）
function onSummon(witnessId: number, name: string): void {
  trialV2.summonWitness(witnessId)
  showJudgeBubble(`传唤证人——${name.split('（')[0]}，上庭作证。`)
}
// [task33] 交叉问询·质询卡：当前被质询证人的「卡面 / 律师陈述 / 法官揣测」内容 + 展开态
const ceExpanded = ref(false)
const ceContent = computed(() => {
  const ev = trialV2.currentCrossExam
  if (!ev) return null
  return allWitnesses.find((x) => x.id === ev.targetWitnessId)?.crossExam ?? null
})
watch(
  () => trialV2.currentCrossExam?.id,
  (id) => {
    ceExpanded.value = false
    if (id != null) playSfx('push') // [音效] 对方律师质询发言
  },
)
// [task34] 庭审辩驳·辩驳卡：当前对方辩驳牌的「卡面 / 律师陈词 / 法官揣测」+ 展开态
const dbExpanded = ref(false)
const dbContent = computed(() => trialV2.currentDebatePlay?.card.pleading ?? null)
watch(
  () => trialV2.currentDebatePlay?.id,
  (id) => {
    dbExpanded.value = false
    if (id != null) playSfx('push') // [音效] 辩驳者发言（对方辩驳牌登场）
  },
)
// [task34] 总结陈词·陈词卡：当前对方陈词牌的「卡面 / 最终陈词 / 法官揣测」+ 展开态
const clExpanded = ref(false)
const clContent = computed(() => trialV2.currentClosingPlay?.card.pleading ?? null)
watch(
  () => trialV2.currentClosingPlay?.id,
  (id) => {
    clExpanded.value = false
    if (id != null) playSfx('push') // [音效] 对方律师陈词发言
  },
)
// [音效] 庭审结束：判决出炉（verdict 非空 → isFinished）即播
watch(
  () => trialV2.isFinished,
  (fin) => {
    if (fin) {
      playSfx('victory')
      // [08 刺杀法官] verdict 出炉即更新民愤（终局案不涉及），结果在判决 modal 显示
      if (!isFinalCase.value) orchestrator.updateGrudgeAfterTrial()
    }
  },
)
// [音效] 拉开卷宗袋审查页（ReviewMode 打开）
watch(
  () => showReview.value,
  (open) => {
    if (open) playSfx('drawer')
  },
)

// [task31] 陪审员气泡：出牌后受影响者 / 羁绊双方冒气泡表态（台词在 juror-lines.json，按 特性×倾向方向 挑）
const jurorBubbles = ref<Record<number, string>>({})
let jurorBubbleTimer: ReturnType<typeof setTimeout> | null = null
function popJurorBubbles(entries: Array<{ id: number; line: string }>, ms = 5200) {
  const next: Record<number, string> = {}
  for (const e of entries) if (e.line) next[e.id] = e.line
  if (!Object.keys(next).length) return
  jurorBubbles.value = next
  playSfx('bubble') // [音效] 陪审员表态气泡
  if (jurorBubbleTimer !== null) clearTimeout(jurorBubbleTimer)
  jurorBubbleTimer = setTimeout(() => {
    jurorBubbles.value = {}
    jurorBubbleTimer = null
  }, ms)
}
function lineFrom(arr: string[] | undefined): string {
  return arr && arr.length ? arr[Math.floor(Math.random() * arr.length)]! : ''
}
function pickJurorLine(juror: { traits: string[] }, dir: 'guilty' | 'innocent'): string {
  const trait = juror.traits.find((t) => jurorLines.byTrait[t])
  const pool = trait ? jurorLines.byTrait[trait]![dir] : jurorLines.generic[dir]
  return lineFrom(pool) || lineFrom(jurorLines.generic[dir])
}
function pickBondLine(type: string): string {
  return lineFrom(jurorLines.bond[type])
}
function bondTypeBetween(a: number, b: number): string | null {
  const ja = allJurors.find((x) => x.id === a)
  return ja?.bonds?.find((bd) => bd.withId === b)?.type ?? null
}
function pickRandom<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return [...arr]
  const copy = [...arr]
  const out: T[] = []
  for (let i = 0; i < n && copy.length; i++)
    out.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]!)
  return out
}
function favDir(): 'guilty' | 'innocent' {
  return st.value && st.value.favorableSign > 0 ? 'guilty' : 'innocent'
}
function oppDir(card: CardType): 'guilty' | 'innocent' {
  return card.effect.kind === 'leaning' && card.effect.delta > 0 ? 'guilty' : 'innocent'
}
/** 一张牌打出后：随机挑至多 3 名命中陪审员，按方向冒气泡表态 */
function reactToCard(card: CardType, dir: 'guilty' | 'innocent', max = 3) {
  const ids = pickRandom(trialV2.matchedFor(card), max)
  popJurorBubbles(
    ids.map((id) => {
      const j = allJurors.find((x) => x.id === id)
      return { id, line: j ? pickJurorLine(j, dir) : '' }
    }),
  )
}
/** 羁绊触发：成对冒气泡（情侣互撑 / 仇人对骂） */
function popBondBubbles(pairs: Array<{ a: number; b: number }>) {
  const entries: Array<{ id: number; line: string }> = []
  for (const pp of pairs) {
    const type = bondTypeBetween(pp.a, pp.b)
    if (!type) continue
    entries.push({ id: pp.a, line: pickBondLine(type) }, { id: pp.b, line: pickBondLine(type) })
  }
  popJurorBubbles(entries, 2800)
}
// [task32 slice3] 戳穿矛盾的即时演出：被动摇的陪审员 ❓ + 震动 + 动摇气泡（减倾向已在 store 落地）
const doubtIds = ref<number[]>([])
let doubtTimer: ReturnType<typeof setTimeout> | null = null
function onDiscreditShake(ids: number[]) {
  if (!ids.length) return
  doubtIds.value = ids
  for (const id of ids) jurorShake.value = { ...jurorShake.value, [id]: true }
  popJurorBubbles(
    ids.map((id) => ({ id, line: '这证词……还能信吗？' })),
    2600,
  )
  if (doubtTimer !== null) clearTimeout(doubtTimer)
  doubtTimer = setTimeout(() => {
    doubtIds.value = []
    jurorShake.value = {}
    doubtTimer = null
  }, 1500)
}

async function onPlay(card: CardType, idx: number) {
  showJudgeQuip(card) // [task30] 法官出牌即报台词
  playSfx('card') // [音效] 出牌 / 推动卡牌
  if (card.effect.kind === 'move') {
    movingIdx.value = idx
    trialV2.beginMove(card)
    return
  }
  // [task29] 联动牌：进入「点棋盘选目标」模式（立威=标记 / 杀鸡儆猴=中心+邻座扩散）
  if (card.effect.kind === 'mark' || card.effect.kind === 'spread') {
    targetingIdx.value = idx
    trialV2.beginTarget(card)
    return
  }
  if (scanning.value) return
  const mag = card.effect.kind === 'leaning' ? Math.abs(card.effect.delta) : 2
  await playDimensionScan(card) // 扫描命中群体（维度牌只抖命中者 / 全体牌抖所有人）
  trialV2.playJudgeDebateCard(card, mag)
  reactToCard(card, favDir()) // [task31] 命中陪审员表态
  // [抽牌制] 出牌已由 playJudgeDebateCardV2 从手牌移入弃牌堆，无需再隐藏
}
function onSlotClick(slot: JurorSlot) {
  if (trialV2.isMoving && !executing.value && slot.juror) {
    trialV2.pickMover(slot.juror.id)
    return
  }
  // [task29] 目标选择模式：点陪审员 = 确认联动牌目标
  if (trialV2.isTargeting && !targeting.value && slot.juror) onConfirmTarget(slot.juror.id)
}
const DIRV: Record<'up' | 'down' | 'left' | 'right', { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 }, down: { dr: 1, dc: 0 }, left: { dr: 0, dc: -1 }, right: { dr: 0, dc: 1 },
}
function inBoard(r: number, c: number): boolean {
  const board = st.value?.jury
  return !!board && r >= 0 && r < board.length && c >= 0 && c < board[0]!.length
}
function moverPos(): { row: number; col: number } | null {
  const id = trialV2.movingJurorId
  const board = st.value?.jury
  if (id === null || id === undefined || !board) return null
  for (let r = 0; r < board.length; r++)
    for (let c = 0; c < board[r]!.length; c++)
      if (board[r]![c]!.juror?.id === id) return { row: r, col: c }
  return null
}
function jurorPos(id: number): { row: number; col: number } | null {
  const board = st.value?.jury
  if (!board) return null
  for (let r = 0; r < board.length; r++)
    for (let c = 0; c < board[r]!.length; c++)
      if (board[r]![c]!.juror?.id === id) return { row: r, col: c }
  return null
}
/** 预览路线轨迹：mover 起点按已划方向推进得到的格子链（含起点，index 0=起点） */
const plannedTrail = computed<Array<{ row: number; col: number }>>(() => {
  const start = moverPos()
  if (!start) return []
  const trail = [start]
  let cur = start
  for (const dir of trialV2.plannedPath) {
    const d = DIRV[dir]
    const nr = cur.row + d.dr
    const nc = cur.col + d.dc
    if (!inBoard(nr, nc)) break
    cur = { row: nr, col: nc }
    trail.push(cur)
  }
  return trail
})
/** 某格在路线轨迹中的序号（0=起点；-1=不在轨迹） */
function trailIndex(ri: number, ci: number): number {
  return plannedTrail.value.findIndex((p) => p.row === ri && p.col === ci)
}
/** 能否再往某方向划一步：未达步数上限 + 从轨迹末端朝该方向在界内 */
function canAddDir(dir: 'up' | 'down' | 'left' | 'right'): boolean {
  if (executing.value) return false
  if (trialV2.plannedPath.length >= trialV2.maxMoveSteps) return false
  const trail = plannedTrail.value
  const tail = trail[trail.length - 1]
  if (!tail) return false
  const d = DIRV[dir]
  return inBoard(tail.row + d.dr, tail.col + d.dc)
}
function onAddDir(dir: 'up' | 'down' | 'left' | 'right') {
  if (canAddDir(dir)) trialV2.addPlanStep(dir)
}
/** 执行已划路线：逐步交换 + 动画，播完落桌消耗牌（执行即终结） */
async function onExecutePath() {
  if (executing.value || trialV2.plannedPath.length === 0) return
  executing.value = true
  // 移动前已相邻的 bond 对（不演出，避免开局即闪）
  let settledKeys = new Set(currentAdjacentBondPairs().map((pp) => pp.key))
  const path = [...trialV2.plannedPath]
  for (const dir of path) {
    const p = moverPos()
    if (!p) break
    const d = DIRV[dir]
    const tr = p.row + d.dr
    const tc = p.col + d.dc
    if (!inBoard(tr, tc)) break
    swapAnim.value = { a: `${p.row}-${p.col}`, b: `${tr}-${tc}` }
    playSfx('swap') // [音效] 陪审员交换
    await sleepMs(60) // 让动画 class 先挂上
    trialV2.moveStep(dir) // 位置交换（羁绊尚未结算）
    await sleepMs(300) // 等交换动画播完
    swapAnim.value = null
    // [task24] 宿敌躲避：mover 相邻宿敌 → 惊吓标记 + 暂停 + 躲开一格（远离 mover）
    const moverId = trialV2.movingJurorId
    if (moverId !== null) {
      const dodgers = trialV2.nemesisNeighbors(moverId)
      if (dodgers.length) {
        bondFlash.value = [moverId, ...dodgers]
        popJurorBubbles(dodgers.map((did) => ({ id: did, line: pickBondLine('nemesis') })), 2200) // [task31] 宿敌警惕气泡
        await sleepMs(750)
        bondFlash.value = []
        for (const did of dodgers) {
          const dp = jurorPos(did)
          const mp = jurorPos(moverId)
          if (!dp || !mp) continue
          const ar = Math.sign(dp.row - mp.row)
          const ac = Math.sign(dp.col - mp.col)
          swapAnim.value = { a: `${dp.row}-${dp.col}`, b: `${dp.row + ar}-${dp.col + ac}` }
          await sleepMs(60)
          trialV2.dodgeNemesis(did, moverId)
          await sleepMs(300)
          swapAnim.value = null
        }
      }
    }
    // [task23] 这步是否新触发羁绊 → 暂停 + 高亮双方(感叹号金框) → 触发数值 → 继续
    const cur = currentAdjacentBondPairs()
    const fresh = cur.filter((pp) => !settledKeys.has(pp.key))
    if (fresh.length) {
      bondFlash.value = fresh.flatMap((pp) => [pp.a, pp.b])
      playSfx('wow') // [音效] 羁绊触发高光
      popBondBubbles(fresh) // [task31] 羁绊双方同时冒气泡
      await sleepMs(800) // 画面停一下，让玩家看到感叹号 + 金框
      trialV2.settleBonds() // 触发羁绊数值
      await sleepMs(450)
      bondFlash.value = []
    } else {
      trialV2.settleBonds() // 无新触发（可能有拆开）→ 静默结算
    }
    settledKeys = new Set(cur.map((pp) => pp.key))
  }
  trialV2.settleBonds() // 兜底
  trialV2.clearPlan()
  trialV2.endMove() // 执行 = 落证物桌消耗牌（[抽牌制] commitMoveCardV2 已从手牌移入弃牌堆）
  movingIdx.value = null
  executing.value = false
}
function onCancelMove() {
  if (executing.value) return
  trialV2.cancelMove()
  movingIdx.value = null
}

// [task29] 联动牌「立威 / 杀鸡儆猴」目标选择交互：出牌 → 点棋盘选陪审员 → 演出 + 落地（执行即消耗）
const targetingIdx = ref<number | null>(null)
const targeting = ref(false) // 演出/结算进行中（防重复点）
const targetingTitle = computed(() => {
  const c = trialV2.targetingCard
  if (!c) return ''
  return c.effect.kind === 'mark' ? '🎯 立威示众' : '⚖ 杀鸡儆猴'
})
async function onConfirmTarget(jurorId: number) {
  const card = trialV2.targetingCard
  if (!card || targeting.value) return
  targeting.value = true
  if (card.effect.kind === 'spread') await playSpreadScan(jurorId)
  else await playMarkScan(jurorId)
  trialV2.confirmTarget(jurorId)
  // [抽牌制] 出牌已由 playMark/playSpreadCardV2 从手牌移入弃牌堆
  targetingIdx.value = null
  targeting.value = false
}
function onCancelTarget() {
  if (targeting.value) return
  trialV2.cancelTarget()
  targetingIdx.value = null
}
/** 杀鸡儆猴演出：中心先抖，正交相邻邻座依次抖（呼应 ±3 / ±1 的波及范围） */
async function playSpreadScan(centerId: number) {
  const board = st.value?.jury
  const pos = jurorPos(centerId)
  if (!board || !pos) return
  scanning.value = true
  jurorShake.value = { ...jurorShake.value, [centerId]: true }
  await sleepMs(SCAN_STEP_MS)
  for (const { dr, dc } of Object.values(DIRV)) {
    const nr = pos.row + dr
    const nc = pos.col + dc
    if (!inBoard(nr, nc)) continue
    const nj = board[nr]![nc]!.juror
    if (!nj) continue
    jurorShake.value = { ...jurorShake.value, [nj.id]: true }
    await sleepMs(SCAN_STEP_MS)
  }
  await sleepMs(360)
  jurorShake.value = {}
  scanning.value = false
}
/** 立威演出：被点名者❗金框抖一下（复用 bondFlash），强调「他被盯上了」 */
async function playMarkScan(id: number) {
  bondFlash.value = [id]
  jurorShake.value = { ...jurorShake.value, [id]: true }
  await sleepMs(650)
  bondFlash.value = []
  jurorShake.value = {}
}
async function onNext() {
  if (scanning.value) return // 维度扫描动画中，不抢
  // [task33] 证人引出：必须传唤所有证人才能推进
  if (trialV2.phase === '证人引出' && !allWitnessesSummoned.value) {
    showJudgeBubble('先把所有证人都传唤上庭，再推进。')
    return
  }
  playSfx('hammer') // [音效] 通过前置拦截 = 真正敲下法槌
  // [task11/12] 辩驳/陈词：先放维度命中扫描动画，再结算当前对方出牌；结算完才推进阶段
  if (trialV2.phase === '庭审辩驳' && !trialV2.debateDone) {
    const card = trialV2.currentDebatePlay?.card
    if (card) {
      await playDimensionScan(card)
      trialV2.resolveDebatePlay()
      reactToCard(card, oppDir(card)) // [task31] 对方辩驳牌→命中陪审员表态
    }
    return
  }
  if (trialV2.phase === '总结陈词' && !trialV2.closingDone) {
    const card = trialV2.currentClosingPlay?.card
    if (card) {
      await playDimensionScan(card)
      trialV2.resolveClosingPlay()
      reactToCard(card, oppDir(card)) // [task31] 对方陈词牌→命中陪审员表态
    }
    return
  }
  // [task33] 交叉问询未处理完：敲锤 = 看完当前质询、推进到下一条（删血量后无裁决，纯推进演出）
  if (trialV2.phase === '交叉问询' && !trialV2.crossExamDone) {
    trialV2.advanceCrossExam()
    return
  }
  trialV2.nextPhase()
}

// [task8] 中性质询描述（对方律师在质询哪位证人；具体说辞 + 法官揣测见证人卡 crossExam）
const crossExamDesc = computed(() => {
  const ev = trialV2.currentCrossExam
  if (!ev) return ''
  return `${ev.attacker}律师质询「${ev.targetWitnessName}」`
})


// [task12] 维度命中扫描：按阅读顺序（左→右、上→下）逐个命中者剧烈震动；未命中保持静止
const jurorShake = ref<Record<number, true>>({})
const scanning = ref(false)
const SCAN_STEP_MS = 150
function sleepMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}
async function playDimensionScan(card: CardType): Promise<void> {
  const board = trialV2.state?.jury
  if (!board) return
  scanning.value = true
  const matched = new Set(trialV2.matchedFor(card))
  for (const row of board) {
    for (const slot of row) {
      const j = slot.juror
      if (!j || !matched.has(j.id)) continue // 未命中 → 不抖、不占时序
      jurorShake.value = { ...jurorShake.value, [j.id]: true }
      await sleepMs(SCAN_STEP_MS)
    }
  }
  await sleepMs(420)
  jurorShake.value = {}
  scanning.value = false
}

// [task28] 法官陈词手牌来自 cards-v2.json（judgeClosing：法庭训诫 + 援引判例×3），方向按有利方向
const favorableArrow = computed(() => ((st.value?.favorableSign ?? 0) > 0 ? '+' : '−'))
const judgeClosingHand = computed<CardType[]>(() => cardsV2.judgeClosing)
async function onJudgeClosing(card: CardType): Promise<void> {
  if (scanning.value) return
  showJudgeQuip(card) // [task30] 法官终审陈词即报台词
  playSfx('card') // [音效] 打出陈词牌
  const mag = card.effect.kind === 'leaning' ? Math.abs(card.effect.delta) : 0
  await playDimensionScan(card) // 扫描命中群体
  trialV2.playJudgeClosing(card, mag)
  reactToCard(card, favDir()) // [task31] 命中陪审员表态
}

// [task15] 敲锤禁言：移除对方一张落桌牌（仅 辩驳/陈词 的 leaning 牌，质询牌不在此列）
const silenceMode = ref(false)
const silenceableCards = computed(() =>
  trialV2.deskCards.filter((pc) => pc.card.side !== '法官' && pc.card.effect.kind === 'leaning'),
)
const canSilence = computed(
  () =>
    !silenceMode.value &&
    !scanning.value &&
    trialV2.silenceLeft > 0 &&
    (trialV2.phase === '庭审辩驳' || trialV2.phase === '总结陈词') &&
    silenceableCards.value.length > 0,
)
function onSilencePick(cardInstanceId: number): void {
  playSfx('hammer') // [音效] 敲锤禁言
  trialV2.silenceCard(cardInstanceId)
  silenceMode.value = false
}

// [task16] 子弹时间 QTE（考反应的反打锤）已删除——冗余设计。
// 辩驳现在：对方辩驳牌滑入中央 → 敲锤应对（维度扫描 + 落地）；法官可用「敲锤禁言」反制。

function onReturn() {
  // [V2-TEMP] 先把 verdict 接回案件结算（recordTrialResult + 压力），再清局部状态返回
  orchestrator.finishTrialV2()
  trialV2.reset()
  emit('returnToHub')
}
</script>

<template>
  <div class="court-v2">
    <!-- [task17] 法庭背景图（弱化，纸张 UI 之下） -->
    <div class="cv2-bg" :style="{ backgroundImage: `url(${bgImg})` }" />

    <!-- ═══ HUD 悬浮 tag ═══ -->
    <div class="cv2-hud">
      <div class="cv2-hud-group">
        <button class="cv2-hud-tag cv2-hud-btn" @click="onReturn">← 大厅</button>
        <div class="cv2-hud-tag">案件 · {{ caseTitle }}</div>
      </div>
      <div class="cv2-hud-group">
        <div v-if="isFinalCase && endingStore.pendingStrategy" class="cv2-hud-tag danger">辩护：{{ DEFENSE_STRATEGY_LABELS[endingStore.pendingStrategy] }}</div>
        <div v-else-if="trialV2.covenant" class="cv2-hud-tag danger">密约：{{ trialV2.covenant }}</div>
        <div class="cv2-hud-tag dark">{{ phaseLabel }}</div>
      </div>
    </div>

    <!-- ═══ 四阶段进度条 ═══ -->
    <div v-if="st" class="cv2-phases">
      <span
        v-for="(p, i) in PHASES"
        :key="p"
        class="cv2-phase-step"
        :class="{ active: isCurrent(p), done: isDone(p) }"
      >
        {{ i + 1 }}. {{ p }}
      </span>
    </div>

    <!-- ═══ 主舞台 ═══ -->
    <div v-if="st" class="cv2-stage">
      <div class="cv2-center">
        <!-- 原告列（左）：人物卡牌 + 发言字幕（质询牌从此处现身后滑向中央，见中央呈堂证供台） -->
        <div class="cv2-party-col">
          <div class="cv2-party" :class="{ 'cv2-lit': spotlight === 'plaintiff' }">
            <img class="cv2-portrait" :src="plaintiffPortrait" alt="原告检察官" />
            <b>原告<br />检察官</b>
          </div>
          <div v-if="spotlight === 'plaintiff' && currentPlay" class="cv2-ce-caption">
            <span class="cv2-ce-side p">原告律师</span>，{{ playVerb }}
            <div v-if="currentTargetName" class="cv2-ce-target">→ {{ currentTargetName }}</div>
          </div>
        </div>

        <!-- 中央证物桌（按阶段切内容）：不调暗，靠当前质询牌自身高亮突出 -->
        <div class="cv2-desk">
          <div class="cv2-desk-label">{{ deskLabel }}</div>

          <!-- 证人引出 / 交叉问询 -->
          <template v-if="trialV2.phase === '证人引出' || trialV2.phase === '交叉问询'">
            <!-- 证人 HP 行（质询目标） -->
            <div class="cv2-ce-witnesses">
              <div
                v-for="w in trialV2.witnesses"
                :key="w.witnessId"
                class="cv2-witness"
                :class="{
                  dead: w.discredited,
                  unsummoned: !w.summoned,
                  target:
                    trialV2.phase === '交叉问询' &&
                    trialV2.currentCrossExam?.targetWitnessId === w.witnessId,
                }"
              >
                <img
                  v-if="witnessPortrait(w.witnessId)"
                  :src="witnessPortrait(w.witnessId)"
                  class="cv2-w-portrait"
                  :alt="w.name"
                />
                <div class="cv2-w-name">{{ w.side }}证人<br />{{ w.name }}</div>
                <!-- [task33] 未传唤：证人引出阶段「传唤」按钮 / 待传唤占位 -->
                <template v-if="!w.summoned">
                  <div class="cv2-w-pending">— 待传唤 —</div>
                  <button
                    v-if="trialV2.phase === '证人引出'"
                    class="cv2-w-summon"
                    @click="onSummon(w.witnessId, w.name)"
                  >
                    ⚖ 传唤证人
                  </button>
                </template>
                <!-- 已传唤：HP + 命中维度 + 引导 -->
                <template v-else>
                  <div v-if="w.discredited" class="cv2-w-void">⊘ 证词已作废</div>
                  <div class="cv2-w-dims">
                    证词命中：<b>{{ w.dimensions && w.dimensions.length ? w.dimensions.map(axisLabel).join('/') : '全体' }}</b>
                  </div>
                  <button
                    v-if="trialV2.phase === '证人引出' && trialV2.guideLeft > 0 && w.latentDimensions && w.latentDimensions.length"
                    class="cv2-w-guide"
                    @click="trialV2.guideWitness(w.witnessId)"
                  >
                    引导 · 激活【{{ axisLabel(w.latentDimensions[0]) }}】（剩 {{ trialV2.guideLeft }}）
                  </button>
                </template>
              </div>
            </div>

            <!-- [出牌] 交叉问询：质询牌从发言人处现身 → 停顿 → 滑入中央呈堂证供台 → 法官裁决 → 落证物桌 -->
            <template v-if="trialV2.phase === '交叉问询'">
              <div
                v-if="!trialV2.crossExamDone && trialV2.currentCrossExam"
                :key="trialV2.currentCrossExam.id"
                class="cv2-ce-stage"
              >
                <div
                  class="cv2-qcard"
                  :class="[
                    trialV2.currentCrossExam.attacker === '原告' ? 'q-p' : 'q-d',
                    trialV2.currentCrossExam.attacker === '原告' ? 'deliver-p' : 'deliver-d',
                  ]"
                  @click="ceExpanded = !ceExpanded"
                >
                  <div class="cv2-qcard-head">{{ trialV2.currentCrossExam.attacker }}律师 · 交叉问询</div>
                  <div class="cv2-qcard-target">质询对象 ▸ {{ trialV2.currentCrossExam.targetWitnessName }}</div>
                  <p class="cv2-qcard-surface">「{{ ceContent?.surface ?? crossExamDesc }}」</p>
                  <div v-if="ceExpanded && ceContent" class="cv2-qcard-detail">
                    <div class="cv2-qcard-block lawyer">
                      <div class="cv2-qcard-lbl">律师陈述</div>
                      <p>{{ ceContent.argument }}</p>
                    </div>
                    <div class="cv2-qcard-block judge">
                      <div class="cv2-qcard-lbl">⚖ 法官的思考 · 揣测真实意图</div>
                      <p>{{ ceContent.judgeThought }}</p>
                    </div>
                  </div>
                  <div class="cv2-qcard-foot">
                    {{ ceExpanded ? '收起 ▴' : '点击展开 · 律师陈述 + 本席揣测 ▾' }}
                  </div>
                </div>
                <div class="cv2-ce-rule">
                  <div class="cv2-ce-hint">{{ crossExamDesc }}</div>
                  <div class="cv2-ce-actions-tip">↓ 在下方手牌区打「程序瑕疵 / 特许采信」干预，或「放过」</div>
                </div>
              </div>
              <p v-else-if="trialV2.crossExamDone" class="cv2-desk-hint">
                交叉问询完毕 —— 敲锤推进到辩论。
              </p>
              <!-- 证物桌：已裁决落桌的质询牌（compact 散开） -->
              <div v-if="trialV2.deskCards.length" class="cv2-deskcards">
                <div class="cv2-deskcards-label">证物桌</div>
                <Card
                  v-for="pc in trialV2.deskCards"
                  :key="pc.cardInstanceId"
                  :card="pc.card"
                  :show-side-badge="true"
                  compact
                  class="cv2-desk-card"
                />
              </div>
            </template>
          </template>

          <!-- 庭审辩驳：对方打辩驳牌（呈堂证供·滑入中央）→ 推陪审团 -->
          <template v-else-if="trialV2.phase === '庭审辩驳'">
            <div
              v-if="!trialV2.debateDone && trialV2.currentDebatePlay"
              :key="trialV2.currentDebatePlay.id"
              class="cv2-ce-stage"
            >
              <div
                class="cv2-qcard"
                :class="[
                  trialV2.currentDebatePlay.attacker === '原告' ? 'q-p' : 'q-d',
                  trialV2.currentDebatePlay.attacker === '原告' ? 'deliver-p' : 'deliver-d',
                ]"
                @click="dbExpanded = !dbExpanded"
              >
                <div class="cv2-qcard-head">{{ trialV2.currentDebatePlay.attacker }}律师 · 庭审辩驳</div>
                <p class="cv2-qcard-surface">「{{ dbContent?.surface ?? trialV2.currentDebatePlay.card.name }}」</p>
                <div v-if="dbExpanded && dbContent" class="cv2-qcard-detail">
                  <div class="cv2-qcard-block lawyer">
                    <div class="cv2-qcard-lbl">律师陈词</div>
                    <p>{{ dbContent.argument }}</p>
                  </div>
                  <div class="cv2-qcard-block judge">
                    <div class="cv2-qcard-lbl">⚖ 法官的思考 · 揣测真实意图</div>
                    <p>{{ dbContent.judgeThought }}</p>
                  </div>
                </div>
                <div class="cv2-qcard-foot">
                  {{ dbExpanded ? '收起 ▴' : '点击展开 · 律师陈词 + 本席揣测 ▾' }}
                </div>
              </div>
              <div class="cv2-ce-rule">
                <div class="cv2-ce-hint neutral">敲锤应对 —— 让这张辩驳牌对命中群体生效</div>
              </div>
            </div>
            <p v-else class="cv2-desk-hint">辩驳完毕 —— 敲锤推进到陈词。</p>
            <div v-if="trialV2.deskCards.length" class="cv2-deskcards">
              <div class="cv2-deskcards-label">证物桌</div>
              <Card
                v-for="pc in trialV2.deskCards"
                :key="pc.cardInstanceId"
                :card="pc.card"
                :show-side-badge="true"
                compact
                class="cv2-desk-card"
              />
            </div>
          </template>

          <!-- 总结陈词：对方打陈词牌（呈堂证供·滑入中央）→ 高威力，不可反制 -->
          <template v-else-if="trialV2.phase === '总结陈词'">
            <div
              v-if="!trialV2.closingDone && trialV2.currentClosingPlay"
              :key="trialV2.currentClosingPlay.id"
              class="cv2-ce-stage"
            >
              <div
                class="cv2-qcard"
                :class="[
                  trialV2.currentClosingPlay.attacker === '原告' ? 'q-p' : 'q-d',
                  trialV2.currentClosingPlay.attacker === '原告' ? 'deliver-p' : 'deliver-d',
                ]"
                @click="clExpanded = !clExpanded"
              >
                <div class="cv2-qcard-head">{{ trialV2.currentClosingPlay.attacker }}律师 · 最终陈词</div>
                <p class="cv2-qcard-surface">「{{ clContent?.surface ?? trialV2.currentClosingPlay.card.name }}」</p>
                <div v-if="clExpanded && clContent" class="cv2-qcard-detail">
                  <div class="cv2-qcard-block lawyer">
                    <div class="cv2-qcard-lbl">最终陈词</div>
                    <p>{{ clContent.argument }}</p>
                  </div>
                  <div class="cv2-qcard-block judge">
                    <div class="cv2-qcard-lbl">⚖ 法官的思考 · 揣测真实意图</div>
                    <p>{{ clContent.judgeThought }}</p>
                  </div>
                </div>
                <div class="cv2-qcard-foot">
                  {{ clExpanded ? '收起 ▴' : '点击展开 · 最终陈词 + 本席揣测 ▾' }}
                </div>
              </div>
              <div class="cv2-ce-rule">
                <div class="cv2-ce-hint neutral">陈词高威力综合，不可被敲锤反制 —— 敲锤让其生效。</div>
              </div>
            </div>
            <!-- [task14] 对方陈词完毕 → 法官在底部手牌区打出终审陈词牌（见 judge-zone） -->
            <p v-else class="cv2-desk-hint">
              {{ trialV2.judgeClosingPlayed
                ? '陈词完毕 —— 敲锤宣判，结算陪审团投票。'
                : '对方陈词完毕 —— 在下方手牌区打出终审陈词牌（有利方向 ' + favorableArrow + '），或直接敲锤宣判。' }}
            </p>
            <div v-if="trialV2.deskCards.length" class="cv2-deskcards">
              <div class="cv2-deskcards-label">证物桌</div>
              <Card
                v-for="pc in trialV2.deskCards"
                :key="pc.cardInstanceId"
                :card="pc.card"
                :show-side-badge="true"
                compact
                class="cv2-desk-card"
              />
            </div>
          </template>
        </div>

        <!-- 被告列（右）：人物卡牌 + 发言字幕（质询牌从此处现身后滑向中央，见中央呈堂证供台） -->
        <div class="cv2-party-col">
          <div class="cv2-party" :class="{ 'cv2-lit': spotlight === 'defendant' }">
            <img class="cv2-portrait" :src="defendantPortrait" alt="被告" />
            <b>被告<br />{{ caseTitle }}</b>
          </div>
          <div v-if="spotlight === 'defendant' && currentPlay" class="cv2-ce-caption">
            <span class="cv2-ce-side d">被告律师</span>，{{ playVerb }}
            <div v-if="currentTargetName" class="cv2-ce-target">→ {{ currentTargetName }}</div>
          </div>
        </div>

        <!-- 天平 zone -->
        <div class="cv2-scalezone">
          <div class="cv2-scale-box">
            <Scale
              :value="trialV2.scale"
              :guilty-count="leaningCounts.guilty"
              :innocent-count="leaningCounts.innocent"
            />
          </div>
        </div>
      </div>

      <!-- 陪审团右栏 -->
      <div class="cv2-juryzone">
        <div class="cv2-jury-header">陪审团席 · {{ trialV2.hostileJurorIds.length }} 敌对</div>
        <div class="cv2-jury-grid">
          <template v-for="(row, ri) in st.jury" :key="ri">
            <div
              v-for="(slot, ci) in row"
              :key="ri + '-' + ci"
              class="cv2-jslot"
              :class="{
                empty: !slot.juror,
                hostile: isHostileSlot(slot),
                guilty: slot.currentLeaning > 0,
                innocent: slot.currentLeaning < 0,
                'cv2-shake-hit': slot.juror && jurorShake[slot.juror.id],
                'cv2-movable': trialV2.isMoving && !executing && !!slot.juror,
                'cv2-mover-sel': trialV2.movingJurorId === slot.juror?.id,
                'cv2-trail': trialV2.isMoving && trailIndex(ri, ci) > 0,
                'cv2-swapping': !!swapAnim && (swapAnim.a === ri + '-' + ci || swapAnim.b === ri + '-' + ci),
                'cv2-bond-flash': bondFlash.includes(slot.juror?.id ?? -1),
                'cv2-bond-hl': bondHighlightIds.includes(slot.juror?.id ?? -1),
                'cv2-targetable': trialV2.isTargeting && !targeting && !!slot.juror,
                'cv2-marked': trialV2.markedJurorId === slot.juror?.id,
              }"
              :style="slot.juror ? { backgroundImage: `url(${jurorImg(slot.juror)})` } : undefined"
              @mouseenter="onSlotEnter(slot)"
              @mouseleave="onSlotLeave"
              @click="onSlotClick(slot)"
            >
              <template v-if="slot.juror">
                <span v-if="trialV2.isMoving && trailIndex(ri, ci) > 0" class="cv2-trail-num">{{ trailIndex(ri, ci) }}</span>
                <span v-if="slot.juror.traits.includes('游说者')" class="cv2-jslot-lobby" title="游说者：移动时沿途感染邻座">游</span>
                <span v-if="slot.juror.bonds?.length" class="cv2-jslot-bond" :title="bondsText(slot.juror)">{{ bondIcon(slot.juror) }}</span>
                <span v-if="trialV2.markedJurorId === slot.juror.id" class="cv2-jslot-mark" title="立威标记：你下一张命中他的辩驳/陈词牌对他翻倍">🎯</span>
                <span v-if="bondFlash.includes(slot.juror.id)" class="cv2-bond-excl">❗</span>
                <span v-if="doubtIds.includes(slot.juror.id)" class="cv2-doubt-excl">❓</span>
                <span class="cv2-jslot-lean">
                  {{ slot.currentLeaning > 0 ? '+' + slot.currentLeaning : slot.currentLeaning }}
                </span>
                <span class="cv2-jslot-name">{{ shortName(slot.juror.name) }}</span>
                <div v-if="jurorBubbles[slot.juror.id]" class="cv2-jbub">{{ jurorBubbles[slot.juror.id] }}</div>
              </template>
            </div>
          </template>
        </div>
        <div class="cv2-jury-legend">
          <span class="lg hostile">■ 敌对</span><span class="lg">■ 自选</span>
        </div>
        <!-- [task18] 陪审员详情：固定显示在陪审团席下方 -->
        <div class="cv2-jury-info">
          <template v-if="hovered && hovered.juror">
            <div class="cv2-ji-name">
              {{ hovered.juror.name }}
              <span class="cv2-ji-camp" :class="{ hostile: isHostileSlot(hovered) }">
                {{ isHostileSlot(hovered) ? '敌对' : '自选' }}
              </span>
            </div>
            <div>
              当前倾向 <b>{{ hovered.currentLeaning }}</b>
              （{{ hovered.currentLeaning > 0 ? '倾向有罪' : hovered.currentLeaning < 0 ? '倾向无罪' : '中立' }}）
              · 基础 {{ hovered.juror.baseLeaning }}
            </div>
            <div v-if="hovered.juror.traits.length">特性：{{ hovered.juror.traits.join('、') }}</div>
            <div>维度：{{ dimsText(hovered.juror) }}</div>
            <div v-if="hovered.juror.bonds?.length">羁绊：{{ bondsText(hovered.juror) }}</div>
          </template>
          <span v-else class="cv2-ji-hint">悬停陪审员查看详情</span>
        </div>
      </div>
    </div>

    <!-- ═══ 底部 judge-zone ═══ -->
    <div v-if="st" class="cv2-judge">
      <!-- [task30] 法官气泡：打出法官牌时弹立绘 + 台词 -->
      <transition name="cv2-jb">
        <div v-if="judgeBubble" class="cv2-judge-bubble">
          <img class="cv2-jb-portrait" :src="imgJudge" alt="法官" />
          <p class="cv2-jb-text">{{ judgeBubble }}</p>
        </div>
      </transition>
      <div class="cv2-draw">
        <div class="cv2-deck" />
        <span class="cv2-zone-label">牌库</span>
      </div>

      <div class="cv2-action">
        <!-- [task20] 移动牌「调度席位」：选陪审员 → 划路线 → 执行（动画交换） -->
        <div v-if="trialV2.isMoving" class="cv2-move-panel">
          <span class="cv2-move-hint">
            🪧 调度席位 · 已划 {{ trialV2.plannedPath.length }}/{{ trialV2.maxMoveSteps }} 步 —
            {{ executing ? '执行中…' : trialV2.movingJurorId === null ? '点击棋盘上的陪审员选择移动对象' : '点方向划出路线，再「执行移动」' }}
          </span>
          <div v-if="trialV2.movingJurorId !== null" class="cv2-move-dirs">
            <button :disabled="!canAddDir('up')" @click="onAddDir('up')">↑</button>
            <div class="cv2-move-dirs-mid">
              <button :disabled="!canAddDir('left')" @click="onAddDir('left')">←</button>
              <button :disabled="!canAddDir('right')" @click="onAddDir('right')">→</button>
            </div>
            <button :disabled="!canAddDir('down')" @click="onAddDir('down')">↓</button>
          </div>
          <div v-if="trialV2.movingJurorId !== null" class="cv2-move-acts">
            <button class="cv2-move-undo" :disabled="executing || trialV2.plannedPath.length === 0" @click="trialV2.undoPlanStep()">撤销一步</button>
            <button class="cv2-move-end" :disabled="executing || trialV2.plannedPath.length === 0" @click="onExecutePath">▶ 执行移动（{{ trialV2.plannedPath.length }} 步）</button>
            <button class="cv2-move-cancel" :disabled="executing" @click="onCancelMove">取消</button>
          </div>
          <div v-else class="cv2-move-acts">
            <button class="cv2-move-cancel" @click="onCancelMove">取消</button>
          </div>
        </div>
        <!-- [task29] 联动牌「立威 / 杀鸡儆猴」：点击棋盘选一名陪审员落地 -->
        <div v-else-if="trialV2.isTargeting" class="cv2-target-panel">
          <span class="cv2-target-hint">
            {{ targetingTitle }} —— {{ targeting ? '结算中…' : '点击棋盘上的陪审员选择目标' }}
          </span>
          <button class="cv2-target-cancel" :disabled="targeting" @click="onCancelTarget">取消</button>
        </div>
        <!-- [task15] 敲锤禁言：点选要移除的对方落桌牌 -->
        <div v-else-if="silenceMode" class="cv2-silence-pick">
          <span class="cv2-silence-hint">🔨 敲锤禁言 —— 点选移除对方一张牌（撤销其影响）：</span>
          <button
            v-for="pc in silenceableCards"
            :key="pc.cardInstanceId"
            class="cv2-silence-opt"
            data-sfx-skip
            @click="onSilencePick(pc.cardInstanceId)"
          >
            《{{ pc.card.name }}》<small>{{ pc.card.side }}</small>
          </button>
          <button class="cv2-silence-cancel" @click="silenceMode = false">取消</button>
        </div>
        <!-- [删血量] 交叉问询：对方律师质询为演出，敲锤「看下一句质询 →」推进；证人攻防靠翻阅卷宗戳穿矛盾 -->
        <div
          v-else-if="trialV2.phase === '交叉问询' && !trialV2.crossExamDone && trialV2.currentCrossExam"
          class="cv2-hand cv2-ce-tip"
        >
          对方律师正在质询你的证人 —— 敲锤「看下一句质询 →」推进；翻阅卷宗可戳穿证词矛盾、令其作废。
        </div>
        <!-- 辩驳：法官手牌（复用 1.0 Card 组件，paper-noir 三段式 130×190） -->
        <div v-else-if="trialV2.isDebate" class="cv2-hand">
          <Card
            v-for="(card, i) in st.judgeHand"
            :key="card.id"
            :card="card"
            :playable="true"
            @click="onPlay(card, i)"
          />
          <span v-if="st.judgeHand.length === 0" class="cv2-empty">（无手牌）</span>
        </div>
        <!-- [task14] 总结陈词·对方陈词完毕 → 法官终审陈词牌（手牌区出牌） -->
        <div
          v-else-if="trialV2.phase === '总结陈词' && trialV2.closingDone && !trialV2.judgeClosingPlayed"
          class="cv2-hand"
        >
          <Card
            v-for="card in judgeClosingHand"
            :key="card.id"
            :card="card"
            :playable="true"
            @click="onJudgeClosing(card)"
          />
        </div>
        <p v-else class="cv2-action-hint">{{ stageActionHint }}</p>

        <div class="cv2-hammer-wrap">
          <button
            v-if="trialV2.phase === '交叉问询' || trialV2.phase === '证人引出'"
            class="cv2-review-btn"
            data-sfx-skip
            @click="showReview = true"
          >
            🗂️ 卷宗袋（{{ trialV2.witnesses.filter((w) => w.summoned).length }}）
          </button>
          <button v-if="canSilence" class="cv2-silence-btn" @click="silenceMode = true">
            🔨 禁言（剩 {{ trialV2.silenceLeft }}）
          </button>
          <button
            v-if="!trialV2.isFinished"
            class="cv2-hammer"
            data-sfx-skip
            :class="{ 'cv2-hammer-off': trialV2.phase === '证人引出' && !allWitnessesSummoned }"
            :disabled="trialV2.phase === '证人引出' && !allWitnessesSummoned"
            @click="onNext"
          >
            {{ hammerLabel }}
          </button>
        </div>
      </div>

      <div class="cv2-discard">
        <div class="cv2-bin">弃牌堆</div>
      </div>
    </div>

    <!-- ═══ overlays ═══ -->
    <!-- [task6] 庭前密约 -->
    <div v-if="!st" class="cv2-modal cv2-covenant">
      <div class="cv2-modal-inner">
        <!-- [第三幕] 终局庭审：法官受审，庭前选辩护路线（取代密约三选一） -->
        <template v-if="isFinalCase">
          <h2>⚖️ 最终审判 · {{ caseTitle }}</h2>
          <p class="cv2-final-lead">被告席上坐着的，是你自己。开庭之前，定下你的辩护路线——</p>
          <!-- [task49] 前两幕 flag 收口：控方证人 / 庇护名单 -->
          <div class="cv2-final-threats">
            <div v-if="finalThreats.witnesses.length" class="cv2-threat-col cv2-threat-bad">
              <div class="cv2-threat-head">⚠ 控方传唤了 {{ finalThreats.witnesses.length }} 名证人指证你</div>
              <div v-for="(w, i) in finalThreats.witnesses" :key="`w${i}`" class="cv2-threat-item">· {{ w }}</div>
            </div>
            <div v-if="finalThreats.shields.length" class="cv2-threat-col cv2-threat-good">
              <div class="cv2-threat-head">🛡 为你说话的力量</div>
              <div v-for="(s, i) in finalThreats.shields" :key="`s${i}`" class="cv2-threat-item">· {{ s }}</div>
            </div>
            <div v-if="!finalThreats.witnesses.length && !finalThreats.shields.length" class="cv2-threat-none">
              没人站出来指证你，也没人替你说话——这场审判，全凭你的辩护。
            </div>
          </div>
          <div class="cv2-cov-options">
            <button
              v-for="s in finalStrategies"
              :key="s"
              class="cv2-cov-btn cv2-cov-final"
              @click="chooseStrategy(s)"
            >
              <div class="cv2-cov-side">{{ DEFENSE_STRATEGY_LABELS[s] }}</div>
              <div class="cv2-cov-desc">{{ STRATEGY_DESC[s] }}</div>
            </button>
          </div>
        </template>
        <!-- 普通案件：庭前密约（暗中操纵他人的审判） -->
        <template v-else>
        <h2>⚖️ 庭前密约 · {{ caseTitle }}</h2>
        <!-- [11] 接了委托：通知制（方向锁定 = 委托方向，不再选择） -->
        <template v-if="acceptedCommission">
          <div class="cv2-cm-notice">
            <div class="cv2-cm-line">你已接受〔<b>{{ acceptedCommission.giver }}</b>〕的委托</div>
            <div class="cv2-cm-name">「{{ acceptedCommission.title }}」</div>
            <div class="cv2-cm-row">
              本场需帮 <b>{{ acceptedCommission.side }}</b>（推{{ acceptedCommission.side === '原告' ? '有罪' : '无罪' }}）
            </div>
            <div class="cv2-cm-row">
              完成报酬：<span class="cv2-cm-reward">{{ commissionRewardText(acceptedCommission.reward) }}</span>
            </div>
          </div>
          <button class="cv2-hammer" @click="startFromCommission">⚖ 开庭 →</button>
        </template>
        <!-- 未接委托：自己选方向操纵（无报酬、操纵成功增暴露）或清白审理 -->
        <template v-else>
          <p>未接委托。可暗中支持一方操纵庭审（无报酬、操纵成功会增暴露），或不接清白审理：</p>
          <div class="cv2-cov-options">
            <button
              v-for="o in COVENANT_OPTIONS"
              :key="o.side"
              class="cv2-cov-btn"
              @click="chooseCovenant(o.side)"
            >
              <div class="cv2-cov-side">{{ o.side }}</div>
              <div class="cv2-cov-desc">{{ o.desc }}</div>
            </button>
            <button class="cv2-cov-btn cv2-cov-clean" @click="chooseCovenant(null)">
              <div class="cv2-cov-side">不接密约</div>
              <div class="cv2-cov-desc">清白审理 —— 无有利方向、无敌对陪审员</div>
            </button>
          </div>
        </template>
        </template>
      </div>
    </div>

    <!-- 判决 -->
    <div v-if="trialV2.verdict" class="cv2-modal cv2-verdict">
      <div class="cv2-modal-inner">
        <h2 v-if="isFinalCase">
          最终裁决 — {{ trialV2.verdict.result === 'guilty' ? '法官有罪 ⚖️' : '法官无罪 ○' }}
        </h2>
        <h2 v-else>庭审结束 — {{ trialV2.verdict.result === 'guilty' ? '有罪 ⚖️' : '无罪 ○' }}</h2>
        <p>
          有罪 <b>{{ trialV2.verdict.guiltyVotes }}</b> ·
          无罪 <b>{{ trialV2.verdict.innocentVotes }}</b> ·
          弃权 <b>{{ trialV2.verdict.abstainVotes }}</b>
        </p>
        <!-- [第三幕] 终局：辩护路线已定，结局由路线 × 胜负决定（点按钮揭晓） -->
        <div v-if="isFinalCase" class="cv2-cov-result">
          🔨 法庭已休庭——你的结局，取决于此前定下的辩护路线。
        </div>
        <template v-else>
          <div v-if="trialV2.covenant === null" class="cv2-cov-result">
            ⚪ 本场未接密约 · 清白审理
          </div>
          <div v-else class="cv2-cov-result" :class="{ met: trialV2.covenantMet }">
            {{ trialV2.covenantMet
              ? `✅ 已把陪审团推向你支持的一方（${trialV2.covenant}）`
              : `❌ 未能左右判决（${trialV2.covenant}）` }}
          </div>
          <!-- [08 刺杀法官] 民愤 / 社会气氛 -->
          <div
            v-if="trialV2.grudgeResult"
            class="cv2-cov-result cv2-grudge"
            :data-tier="trialV2.grudgeResult.tier"
          >
            <div class="grudge-head">
              <span>社会气氛：{{ trialV2.grudgeResult.tierLabel }}</span>
              <span class="grudge-num">民愤 {{ trialV2.grudgeResult.newGrudge }} / {{ trialV2.grudgeResult.killThreshold }}</span>
            </div>
            <div class="grudge-bar">
              <div class="grudge-fill" :style="{ width: Math.min(100, trialV2.grudgeResult.newGrudge / trialV2.grudgeResult.killThreshold * 100) + '%' }" />
            </div>
            <div class="grudge-note">
              {{ trialV2.grudgeResult.delta > 0
                ? `逆判民意，民愤 +${trialV2.grudgeResult.delta}`
                : trialV2.grudgeResult.delta < 0
                  ? `顺应民意，民众稍安（民愤 ${trialV2.grudgeResult.delta}）`
                  : '本场未开盘，民愤不变' }}
              · 民愤填满（{{ trialV2.grudgeResult.killThreshold }}）即命丧街头 🔪
            </div>
          </div>
        </template>
        <button v-if="isFinalCase" class="cv2-hammer" @click="onFinalVerdict">听候最终裁决 →</button>
        <button v-else class="cv2-hammer" @click="onReturn">回大厅 →</button>
      </div>
    </div>

    <!-- [task32] 审查模式浮层（Papers-Please 式翻卷宗对质） -->
    <ReviewModeV2 v-if="showReview" @close="showReview = false" @discredit="onDiscreditShake" />
  </div>
</template>

<style scoped>
/* ══ 容器：透出全局圆点底，100vh 不滚动 ══ */
.court-v2 {
  width: 100%;
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  font-family: var(--font-mono);
  color: var(--ink-black);
  position: relative;
}
/* [task17] 法庭背景图：铺满、弱化，置于纸张 UI 之下 */
.cv2-bg {
  position: absolute;
  inset: 0;
  background-size: cover;
  background-position: center;
  opacity: 0.16;
  z-index: 0;
  pointer-events: none;
}

/* ══ HUD 悬浮 tag ══ */
.cv2-hud {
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
.cv2-hud-group {
  display: flex;
  gap: 15px;
  align-items: flex-start;
}
.cv2-hud-tag {
  background: var(--paper-white);
  border: var(--border-heavy, 4px solid var(--ink-black));
  border-top: none;
  padding: 10px 18px;
  font-weight: 900;
  font-size: var(--font-size-md);
  letter-spacing: 1px;
  box-shadow: 3px 3px 0 rgba(0, 0, 0, 0.1);
  pointer-events: auto;
  white-space: nowrap;
}
.cv2-hud-tag.dark {
  background: var(--ink-black);
  color: var(--paper-white);
}
.cv2-hud-tag.danger {
  border-color: var(--accent-red);
  color: var(--accent-red);
}
.cv2-hud-btn {
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-hud-btn:hover {
  background: var(--ink-black);
  color: var(--paper-white);
  transform: translateY(2px);
}

/* ══ 四阶段进度条（HUD 下居中） ══ */
.cv2-phases {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 8px;
  z-index: 90;
  pointer-events: none;
}
.cv2-phase-step {
  padding: 5px 12px;
  border: var(--border-medium);
  background: var(--paper-white);
  font-weight: 900;
  font-size: var(--font-size-sm);
  opacity: 0.5;
  transition: var(--transition-bouncy);
}
.cv2-phase-step.active {
  opacity: 1;
  border-color: var(--accent-red);
  color: var(--accent-red);
  box-shadow: var(--shadow-red);
  transform: translateY(-2px);
}
.cv2-phase-step.done {
  opacity: 1;
  background: var(--ink-black);
  color: var(--paper-white);
}

/* ══ 主舞台 ══ */
.cv2-stage {
  flex: 1;
  display: flex;
  padding-top: 64px;
  min-height: 0;
  overflow: hidden;
}
.cv2-center {
  flex: 1;
  display: flex;
  flex-direction: row;
  align-items: stretch;
  justify-content: center;
  gap: 24px;
  padding: 16px 28px;
  min-width: 0;
}

/* 原告 / 被告立绘 */
.cv2-party {
  width: var(--portrait-width);
  flex-shrink: 0;
  align-self: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 15px 10px;
  height: var(--portrait-height);
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-white);
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  text-align: center;
  font-size: var(--font-size-md);
  font-weight: 900;
  transition: var(--transition-bouncy);
}
.cv2-party:hover {
  transform: translateY(-12px);
  box-shadow: 8px 8px 0 rgba(193, 41, 46, 0.8);
  border-color: var(--accent-red);
}
.cv2-avatar {
  width: 60px;
  height: 60px;
  border: var(--border-medium);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  background: var(--paper-bg);
}
/* [task17] 原告/被告人物立绘：填充卡牌上半部 */
.cv2-portrait {
  width: 100%;
  flex: 1;
  min-height: 0;
  object-fit: cover;
  object-position: center top;
  border: var(--border-medium);
  background: var(--paper-bg);
}

/* 中央证物桌 */
.cv2-desk {
  flex: 1;
  max-width: 620px;
  min-width: 0;
  align-self: stretch;
  margin: 8px 0;
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: rgba(255, 255, 255, 0.85);
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  padding: 28px 24px;
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  justify-content: center;
  align-items: center;
  align-content: center;
  position: relative;
}
.cv2-desk-label {
  position: absolute;
  top: -14px;
  left: 20px;
  background: var(--paper-bg);
  padding: 2px 12px;
  font-weight: 900;
  border: var(--border-heavy, 4px solid var(--ink-black));
  font-size: var(--font-size-sm);
}
.cv2-desk-hint {
  color: var(--ink-graphite);
  font-size: var(--font-size-base);
  text-align: center;
  font-weight: 700;
}

/* 证人卡 */
.cv2-witness {
  width: 200px;
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-white);
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  padding: 14px 14px 12px;
  text-align: center;
}
.cv2-witness.dead {
  opacity: 0.45;
}
.cv2-w-portrait {
  display: block;
  width: 100%;
  height: 88px;
  object-fit: cover;
  object-position: top center;
  border: var(--border-medium, 2px solid var(--ink-black));
  margin-bottom: 8px;
  filter: grayscale(1) contrast(1.04);
  background: var(--paper-bg-deep, #d8d2c4);
}
.cv2-witness.dead .cv2-w-portrait {
  filter: grayscale(1) opacity(0.55);
}
.cv2-w-name {
  font-weight: 900;
  font-size: var(--font-size-md);
  margin-bottom: 10px;
  line-height: 1.4;
}
/* [删血量] 证人证词被审查戳穿后的作废提示（替代原 HP 条） */
.cv2-w-void {
  font-size: var(--font-size-base);
  font-weight: 800;
  color: var(--accent-red);
  margin: 4px 0;
}
/* [task13] 证词命中维度 + 引导按钮 */
.cv2-w-dims {
  margin-top: 6px;
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
}
.cv2-w-dims b {
  color: var(--accent-red);
}
.cv2-w-guide {
  margin-top: 6px;
  width: 100%;
  border: var(--border-medium);
  background: var(--paper-bg);
  padding: 5px 6px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-xs);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-bouncy);
}
.cv2-w-guide:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  transform: translateY(2px);
  box-shadow: none;
}
.cv2-w-actions {
  display: flex;
  gap: 8px;
  margin-top: 10px;
  justify-content: center;
}
.cv2-w-actions button {
  border: var(--border-medium);
  background: var(--paper-bg);
  padding: 5px 12px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-bouncy);
}
.cv2-w-actions button:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
  transform: translateY(2px);
  box-shadow: none;
}
.cv2-w-actions button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* [task8] 交叉问询：质询目标证人高亮（ce-emit/聚光/裁决样式见文件末尾出牌区块） */
.cv2-witness.target {
  border-color: var(--accent-red);
  box-shadow: 8px 8px 0 rgba(193, 41, 46, 0.55);
}

/* 天平 zone */
.cv2-scalezone {
  width: var(--scale-zone-width-v2, 220px);
  flex-shrink: 0;
  align-self: center;
  display: flex;
  flex-direction: column;
  justify-content: center;
  border-left: 3px dashed rgba(0, 0, 0, 0.12);
  padding-left: 20px;
}
.cv2-scale-box {
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-white);
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  padding: 16px 12px;
}

/* 陪审团右栏 */
.cv2-juryzone {
  width: 340px;
  flex-shrink: 0;
  border-left: var(--border-heavy, 4px solid var(--ink-black));
  background: #e5e1d5;
  display: flex;
  flex-direction: column;
  padding: 16px;
  box-shadow: inset 8px 0 15px rgba(0, 0, 0, 0.03);
}
.cv2-jury-header {
  font-size: var(--font-size-lg);
  font-weight: 900;
  border-bottom: var(--border-heavy, 4px solid var(--ink-black));
  padding-bottom: 10px;
  margin-bottom: 16px;
  text-align: center;
  letter-spacing: 1px;
}
.cv2-jury-grid {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  align-content: start;
  overflow: visible; /* [task31] 让陪审员气泡能浮出格子上方不被裁切（原 overflow-y:auto，12 人 3 行无需滚动）*/
}
/* [task25] 悬浮陪审员 → 其羁绊对象高亮抬起 */
.cv2-jslot.cv2-bond-hl {
  transform: translateY(-10px) scale(1.06) !important;
  border-color: var(--accent-gold, #c79a3b) !important;
  box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 0 10px 14px rgba(0, 0, 0, 0.35) !important;
  z-index: 14;
}
.cv2-jslot {
  position: relative;
  aspect-ratio: 3 / 4;
  border: var(--border-medium);
  background-color: var(--paper-bg-deep);
  background-size: cover;
  background-position: center top;
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.15);
  font-weight: 900;
  text-align: center;
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-jslot:not(.empty):nth-child(2n) {
  transform: rotate(2.5deg);
}
.cv2-jslot:not(.empty):nth-child(3n) {
  transform: rotate(-2deg);
}
.cv2-jslot:not(.empty):nth-child(5n) {
  transform: rotate(1.5deg);
}
.cv2-jslot:not(.empty):hover {
  transform: rotate(0deg) scale(1.12);
  box-shadow: 8px 8px 15px rgba(0, 0, 0, 0.3);
  border-color: var(--accent-red);
  z-index: 10;
}
.cv2-jslot.empty {
  background: transparent;
  border: 2px dashed rgba(0, 0, 0, 0.2);
  box-shadow: none;
}
.cv2-jslot.hostile {
  border-color: var(--accent-red);
}
.cv2-jslot.hostile::before {
  content: '';
  position: absolute;
  top: -5px;
  left: 50%;
  transform: translateX(-50%);
  width: 10px;
  height: 10px;
  background: var(--accent-red);
  border: 2px solid var(--ink-black);
  border-radius: 50%;
}
.cv2-jslot-lean {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: var(--font-size-md);
  font-weight: 900;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--ink-black);
  padding: 0 3px;
  line-height: 1.3;
  z-index: 2;
}
.cv2-jslot.guilty .cv2-jslot-lean {
  color: var(--accent-red);
}
.cv2-jslot.innocent .cv2-jslot-lean {
  color: var(--accent-green);
}
.cv2-jslot-name {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  font-size: var(--font-size-xs);
  background: rgba(17, 17, 17, 0.72);
  color: var(--paper-white);
  padding: 1px 2px;
  z-index: 2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* [task12] 维度命中扫描：只有命中者剧烈震动（未命中保持静止） */
.cv2-jslot.cv2-shake-hit {
  animation: cv2-jshake-hit 0.6s cubic-bezier(0.36, 0.07, 0.19, 0.97);
  border-color: var(--accent-red);
  box-shadow: 0 0 0 3px var(--accent-red), 9px 9px 0 rgba(193, 41, 46, 0.6);
  z-index: 16;
}
@keyframes cv2-jshake-hit {
  0%, 100% { transform: translate(0, 0) scale(1); }
  10% { transform: translate(-11px, 6px) rotate(-10deg) scale(1.3); }
  24% { transform: translate(11px, -6px) rotate(10deg) scale(1.28); }
  38% { transform: translate(-10px, 5px) rotate(-8deg) scale(1.24); }
  52% { transform: translate(9px, -4px) rotate(7deg) scale(1.2); }
  66% { transform: translate(-6px, 3px) rotate(-5deg) scale(1.14); }
  80% { transform: translate(4px, -2px) rotate(2deg) scale(1.08); }
}
.cv2-jury-legend {
  display: flex;
  gap: 14px;
  justify-content: center;
  margin-top: 12px;
  font-size: var(--font-size-sm);
  font-weight: 700;
}
.cv2-jury-legend .lg.hostile {
  color: var(--accent-red);
}

/* ══ 底部 judge-zone ══ */
.cv2-judge {
  height: var(--judge-zone-height);
  flex-shrink: 0;
  border-top: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-white);
  display: flex;
  align-items: stretch;
  z-index: 20;
}
.cv2-draw,
.cv2-discard {
  width: var(--draw-area-width);
  flex-shrink: 0;
  background: var(--paper-bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.cv2-draw {
  border-right: var(--border-heavy, 4px solid var(--ink-black));
}
.cv2-discard {
  width: var(--action-area-width);
  border-left: var(--border-heavy, 4px solid var(--ink-black));
}
.cv2-deck {
  width: 90px;
  height: 130px;
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: repeating-linear-gradient(
    45deg,
    var(--paper-bg-deep),
    var(--paper-bg-deep) 6px,
    var(--ink-black) 6px,
    var(--ink-black) 10px
  );
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
}
.cv2-zone-label {
  font-weight: 900;
  font-size: var(--font-size-md);
}
.cv2-bin {
  width: 100px;
  height: 100px;
  border: 4px dashed rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 900;
  color: rgba(0, 0, 0, 0.4);
  text-align: center;
}
.cv2-action {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  padding: 0 24px;
  gap: 20px;
  background: linear-gradient(to bottom, var(--paper-white), #fdfdfd);
}
.cv2-hand {
  flex: 1;
  display: flex;
  flex-wrap: nowrap;
  gap: 18px;
  align-items: flex-end;
  justify-content: center;
  min-width: 0;
  padding-top: 28px; /* 给 Card hover translateY(-25px) 留上浮空间 */
}
.cv2-action-hint {
  flex: 1;
  text-align: center;
  font-weight: 700;
  font-size: var(--font-size-md);
  color: var(--ink-graphite);
}
.cv2-hammer-wrap {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 12px;
}

/* [task15] 敲锤禁言 */
.cv2-silence-btn {
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-bg);
  padding: 12px 16px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  white-space: nowrap;
  transition: var(--transition-bouncy);
}
.cv2-silence-btn:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  border-color: var(--accent-red);
  transform: translateY(2px);
}
.cv2-silence-pick {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 0 20px;
}
.cv2-silence-hint {
  font-weight: 900;
  font-size: var(--font-size-md);
}
.cv2-silence-opt {
  border: var(--border-medium);
  background: var(--paper-white);
  padding: 8px 14px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-bouncy);
}
.cv2-silence-opt small {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  margin-left: 4px;
}
.cv2-silence-opt:hover {
  background: var(--accent-red);
  color: var(--paper-white);
  transform: translateY(-3px);
  box-shadow: 4px 4px 0 rgba(193, 41, 46, 0.6);
}
.cv2-silence-opt:hover small {
  color: var(--paper-white);
}
.cv2-silence-cancel {
  border: var(--border-medium);
  background: var(--paper-bg-deep);
  padding: 8px 14px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-silence-cancel:hover {
  background: var(--ink-black);
  color: var(--paper-white);
}

/* [task20] 移动牌「调度席位」 */
.cv2-jslot-lobby {
  position: absolute;
  top: 2px;
  left: 3px;
  font-size: var(--font-size-xs);
  font-weight: 900;
  background: var(--accent-gold, #c79a3b);
  color: var(--ink-black);
  border: 1px solid var(--ink-black);
  padding: 0 3px;
  line-height: 1.3;
  z-index: 3;
}
.cv2-jslot-bond {
  position: absolute;
  bottom: 16px;
  left: 2px;
  font-size: var(--font-size-xs);
  line-height: 1;
  z-index: 4;
  filter: drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff);
}
.cv2-jslot.cv2-movable {
  cursor: crosshair;
  box-shadow: 0 0 0 2px var(--accent-gold, #c79a3b), 4px 4px 0 rgba(0, 0, 0, 0.15);
}
.cv2-jslot.cv2-mover-sel {
  box-shadow: 0 0 0 4px var(--accent-red), 0 0 16px 4px rgba(193, 41, 46, 0.55);
  border-color: var(--accent-red);
  z-index: 12;
}
/* [task29] 联动牌目标选择：可选格 crosshair + 金描边，hover 转红强调 */
.cv2-jslot.cv2-targetable {
  cursor: crosshair;
  box-shadow: 0 0 0 2px var(--accent-gold, #c79a3b), 4px 4px 0 rgba(0, 0, 0, 0.15);
}
.cv2-jslot.cv2-targetable:hover {
  box-shadow: 0 0 0 4px var(--accent-red), 0 0 16px 4px rgba(193, 41, 46, 0.55);
  border-color: var(--accent-red);
  z-index: 12;
}
/* [task29] 立威标记：持续金框，直到被翻倍消费 */
.cv2-jslot.cv2-marked {
  box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 0 0 12px 3px rgba(199, 154, 59, 0.6);
  border-color: var(--accent-gold, #c79a3b);
}
.cv2-jslot-mark {
  position: absolute;
  top: 2px;
  right: 3px;
  font-size: var(--font-size-sm, 13px);
  line-height: 1;
  z-index: 6;
  filter: drop-shadow(0 0 2px #fff) drop-shadow(0 0 1px var(--accent-gold, #c79a3b));
}
.cv2-move-panel {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  padding: 0 20px;
}
.cv2-move-hint {
  font-weight: 900;
  font-size: var(--font-size-md);
}
.cv2-move-dirs {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.cv2-move-dirs-mid {
  display: flex;
  gap: 26px;
}
.cv2-move-dirs button {
  width: 34px;
  height: 30px;
  border: var(--border-medium);
  background: var(--paper-white);
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-bouncy);
}
.cv2-move-dirs button:hover:not(:disabled) {
  background: var(--accent-red);
  color: var(--paper-white);
  transform: translateY(-2px);
}
.cv2-move-dirs button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}
.cv2-move-acts {
  display: flex;
  gap: 10px;
}
.cv2-move-end {
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--accent-green, #2f7d4f);
  color: var(--paper-white);
  padding: 10px 16px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  transition: var(--transition-bouncy);
}
.cv2-move-end:hover {
  transform: translateY(2px);
}
.cv2-move-cancel {
  border: var(--border-medium);
  background: var(--paper-bg-deep);
  padding: 10px 16px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-move-cancel:hover {
  background: var(--ink-black);
  color: var(--paper-white);
}
.cv2-move-undo {
  border: var(--border-medium);
  background: var(--paper-white);
  padding: 10px 16px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-move-undo:hover:not(:disabled) {
  background: var(--ink-graphite);
  color: var(--paper-white);
}
.cv2-move-undo:disabled,
.cv2-move-end:disabled,
.cv2-move-cancel:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
/* [task29] 联动牌目标选择面板 */
.cv2-target-panel {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  padding: 0 20px;
}
.cv2-target-hint {
  font-weight: 900;
  font-size: var(--font-size-md);
}
.cv2-target-cancel {
  border: var(--border-medium);
  background: var(--paper-bg-deep);
  padding: 10px 16px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
  transition: var(--transition-bouncy);
}
.cv2-target-cancel:hover:not(:disabled) {
  background: var(--ink-black);
  color: var(--paper-white);
}
.cv2-target-cancel:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
/* [task30] 法官气泡：立绘 + paper-noir 对话框 */
.cv2-judge {
  position: relative;
}
.cv2-judge-bubble {
  position: absolute;
  left: 24px;
  top: -10px;
  transform: translateY(-100%);
  display: flex;
  align-items: flex-end;
  gap: 10px;
  max-width: 480px;
  z-index: 50;
  pointer-events: none;
}
.cv2-jb-portrait {
  width: 64px;
  height: 64px;
  object-fit: cover;
  border: var(--border-medium);
  background: var(--paper-white);
  box-shadow: var(--shadow-hard, 4px 4px 0 rgba(26, 26, 26, 0.9));
  flex-shrink: 0;
}
.cv2-jb-text {
  position: relative;
  margin: 0;
  padding: 12px 16px;
  background: var(--paper-white);
  border: var(--border-heavy, 4px solid var(--ink-black));
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  font-weight: 900;
  font-size: var(--font-size-md);
  line-height: 1.45;
  color: var(--ink-black);
}
.cv2-jb-text::after {
  content: '';
  position: absolute;
  left: -10px;
  bottom: 16px;
  border-width: 8px 10px 8px 0;
  border-style: solid;
  border-color: transparent var(--ink-black) transparent transparent;
}
.cv2-jb-enter-active {
  transition: transform 0.26s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.26s;
}
.cv2-jb-leave-active {
  transition: transform 0.2s ease, opacity 0.2s;
}
.cv2-jb-enter-from,
.cv2-jb-leave-to {
  opacity: 0;
  transform: translateY(-90%) scale(0.92);
}
/* [task31] 陪审员气泡（浮在格子上方，paper-noir 小框 + 下指小尾巴） */
.cv2-jbub {
  position: absolute;
  left: 50%;
  bottom: calc(100% + 7px);
  transform: translateX(-50%);
  width: max-content;
  max-width: 124px;
  padding: 6px 9px;
  background: var(--paper-white);
  border: 2px solid var(--ink-black);
  box-shadow: 3px 3px 0 rgba(26, 26, 26, 0.8);
  font-size: 11px;
  font-weight: 800;
  line-height: 1.3;
  color: var(--ink-black);
  text-align: center;
  white-space: normal;
  z-index: 36;
  pointer-events: none;
  animation: cv2-jbub-pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.cv2-jbub::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 100%;
  transform: translateX(-50%);
  border-width: 7px 6px 0 6px;
  border-style: solid;
  border-color: var(--ink-black) transparent transparent transparent;
}
@keyframes cv2-jbub-pop {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(6px) scale(0.85);
  }
  to {
    opacity: 1;
    transform: translateX(-50%) translateY(0) scale(1);
  }
}
/* [task32] 审查卷宗按钮 */
.cv2-review-btn {
  border: var(--border-medium);
  background: var(--accent-gold, #c79a3b);
  color: var(--ink-black);
  font-family: inherit;
  font-weight: 900;
  padding: 8px 14px;
  cursor: pointer;
  box-shadow: var(--shadow-sm, 3px 3px 0 rgba(0, 0, 0, 0.2));
  transition: transform 0.1s;
}
.cv2-review-btn:hover {
  transform: translateY(-2px);
}
/* [task32 slice3] 戳穿动摇 ❓ */
.cv2-doubt-excl {
  position: absolute;
  top: -14px;
  right: -8px;
  font-size: 24px;
  z-index: 23;
  animation: cv2-bond-excl-shake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97),
    cv2-bond-excl-pulse 0.55s ease-in-out 0.5s infinite alternate;
  filter: drop-shadow(0 0 3px #fff) drop-shadow(0 0 2px var(--accent-red, #c1292e));
}
/* [task33] 传唤未完成 → 敲锤禁用 */
.cv2-hammer:disabled,
.cv2-hammer.cv2-hammer-off {
  opacity: 0.42;
  cursor: not-allowed;
}
/* 路线轨迹高亮（起点除外，起点用 mover-sel 红框） + 步序号 */
.cv2-jslot.cv2-trail {
  box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 4px 4px 0 rgba(0, 0, 0, 0.15);
  z-index: 11;
}
.cv2-trail-num {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 22px;
  height: 22px;
  line-height: 19px;
  background: var(--accent-gold, #c79a3b);
  color: var(--ink-black);
  border: 2px solid var(--ink-black);
  border-radius: 50%;
  font-size: var(--font-size-xs);
  font-weight: 900;
  text-align: center;
  z-index: 6;
}
/* 交换动画：被交换的两格放大 + 红框脉冲 */
.cv2-jslot.cv2-swapping {
  animation: cv2-swap-pulse 0.34s ease;
  z-index: 18;
}
@keyframes cv2-swap-pulse {
  0% { transform: scale(1); }
  45% {
    transform: scale(1.28) rotate(5deg);
    box-shadow: 0 0 0 4px var(--accent-red), 8px 8px 0 rgba(193, 41, 46, 0.5);
  }
  100% { transform: scale(1); }
}

/* [task23] 羁绊触发演出：双方剧烈震动 + 金框脉冲 + 感叹号放大震动 */
.cv2-jslot.cv2-bond-flash {
  animation: cv2-bond-shake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97),
    cv2-bond-flash-glow 0.5s ease-in-out 0.5s infinite alternate;
  border-color: var(--accent-gold, #c79a3b) !important;
  box-shadow: 0 0 0 4px var(--accent-gold, #c79a3b), 0 0 16px 4px rgba(199, 154, 59, 0.8);
  z-index: 21;
}
@keyframes cv2-bond-shake {
  0%, 100% { transform: translate(0, 0) scale(1); }
  12% { transform: translate(-9px, 5px) rotate(-9deg) scale(1.22); }
  26% { transform: translate(9px, -5px) rotate(9deg) scale(1.2); }
  40% { transform: translate(-8px, 4px) rotate(-7deg) scale(1.16); }
  54% { transform: translate(7px, -3px) rotate(6deg) scale(1.13); }
  68% { transform: translate(-5px, 2px) rotate(-4deg) scale(1.09); }
  82% { transform: translate(3px, -1px) rotate(2deg) scale(1.04); }
}
@keyframes cv2-bond-flash-glow {
  0% { box-shadow: 0 0 0 3px var(--accent-gold, #c79a3b), 0 0 8px 2px rgba(199, 154, 59, 0.6); }
  100% { box-shadow: 0 0 0 6px var(--accent-gold, #c79a3b), 0 0 24px 8px rgba(199, 154, 59, 1); }
}
.cv2-bond-excl {
  position: absolute;
  top: -14px;
  right: -8px;
  font-size: 24px;
  z-index: 23;
  animation: cv2-bond-excl-shake 0.5s cubic-bezier(0.36, 0.07, 0.19, 0.97),
    cv2-bond-excl-pulse 0.55s ease-in-out 0.5s infinite alternate;
  filter: drop-shadow(0 0 3px #fff) drop-shadow(0 0 2px var(--accent-gold, #c79a3b));
}
@keyframes cv2-bond-excl-shake {
  0% { transform: scale(0) rotate(0deg); }
  35% { transform: scale(1.9) rotate(-14deg); }
  50% { transform: scale(1.5) rotate(12deg); }
  65% { transform: scale(1.8) rotate(-8deg); }
  80% { transform: scale(1.55) rotate(4deg); }
  100% { transform: scale(1.6) rotate(0deg); }
}
@keyframes cv2-bond-excl-pulse {
  0% { transform: scale(1.4); }
  100% { transform: scale(1.85); }
}

/* [删血量] 交叉问询提示块（替代程序牌手牌区；对方质询为演出，敲锤推进 + 翻卷宗对质） */
.cv2-ce-tip {
  align-items: center !important;
  justify-content: center;
  padding: 0 24px;
  font-size: var(--font-size-md);
  font-weight: 700;
  font-style: italic;
  color: var(--ink-graphite);
  text-align: center;
}
.cv2-ce-actions-tip {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-style: italic;
}

/* 卡牌按钮 */
.cv2-card {
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-white);
  padding: 14px 18px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-md);
  cursor: pointer;
  box-shadow: var(--shadow-hard, 5px 5px 0 rgba(26, 26, 26, 0.9));
  transition: var(--transition-bouncy);
}
.cv2-card:hover:not(:disabled) {
  transform: translateY(-8px);
  border-color: var(--accent-red);
  box-shadow: 8px 8px 0 rgba(193, 41, 46, 0.8);
}
.cv2-card:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.cv2-card-wide {
  font-size: var(--font-size-lg);
}
.cv2-empty {
  color: var(--ink-mute);
  font-style: italic;
}

/* 法槌按钮 */
.cv2-hammer {
  background: var(--ink-black);
  color: var(--paper-white);
  border: var(--border-heavy, 4px solid var(--ink-black));
  padding: 18px 28px;
  font-family: inherit;
  font-size: var(--font-size-xl);
  font-weight: 900;
  letter-spacing: 2px;
  cursor: pointer;
  box-shadow: 6px 6px 0 var(--accent-red);
  white-space: nowrap;
  transition: transform 0.1s;
}
.cv2-hammer:hover {
  background: var(--accent-red);
  border-color: var(--accent-red);
  box-shadow: 6px 6px 0 var(--ink-black);
}
.cv2-hammer:active {
  transform: translate(4px, 4px);
  box-shadow: 2px 2px 0 var(--ink-black);
}

/* ══ overlays ══ */
.cv2-modal {
  position: fixed;
  inset: 0;
  background: rgba(17, 17, 17, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
}
.cv2-covenant {
  z-index: 160;
}
.cv2-verdict {
  z-index: 200;
}
.cv2-modal-inner {
  background: var(--paper-white);
  border: var(--border-heavy, 4px solid var(--ink-black));
  box-shadow: var(--shadow-red);
  padding: 28px 40px;
  text-align: center;
  max-width: 660px;
}
.cv2-modal-inner h2 {
  margin: 0 0 14px;
  font-size: var(--font-size-xl);
}
.cv2-modal-inner p {
  margin: 0 0 18px;
  font-size: var(--font-size-md);
}

/* 密约 */
.cv2-cov-options {
  display: flex;
  gap: 14px;
  justify-content: center;
  flex-wrap: wrap;
}
.cv2-cov-btn {
  flex: 1;
  min-width: 160px;
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-bg);
  box-shadow: var(--shadow-card);
  padding: 18px 12px;
  font-family: inherit;
  cursor: pointer;
  text-align: center;
  transition: var(--transition-bouncy);
}
.cv2-cov-btn:hover {
  background: var(--ink-black);
  color: var(--paper-white);
  transform: translateY(-4px);
  box-shadow: var(--shadow-red);
}
.cv2-cov-side {
  font-weight: 900;
  font-size: var(--font-size-lg);
  margin-bottom: 6px;
}
.cv2-cov-desc {
  font-size: var(--font-size-base);
  margin-bottom: 8px;
}
.cv2-cov-reward {
  font-size: var(--font-size-sm);
  font-weight: 700;
  color: var(--accent-red);
}
.cv2-cov-btn:hover .cv2-cov-reward {
  color: var(--accent-red-light);
}
.cv2-cov-result {
  font-weight: 900;
  font-size: var(--font-size-lg);
  margin: 6px 0 16px;
  padding: 10px;
  border: 2px solid var(--accent-red);
  color: var(--accent-red);
}
.cv2-cov-result.met {
  border-color: var(--accent-green);
  color: var(--accent-green);
}
/* [08 刺杀法官] 民愤 / 社会气氛块 */
.cv2-grudge {
  display: flex;
  flex-direction: column;
  gap: 6px;
  text-align: left;
}
.cv2-grudge .grudge-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-weight: 700;
  font-size: var(--font-size-base);
}
.cv2-grudge .grudge-num {
  font-family: 'Courier New', monospace;
}
.cv2-grudge .grudge-bar {
  height: 12px;
  border: 2px solid var(--ink-black);
  background: var(--paper-white);
  overflow: hidden;
}
.cv2-grudge .grudge-fill {
  height: 100%;
  background: var(--accent-red);
  transition: width 0.4s ease;
}
.cv2-grudge .grudge-note {
  font-size: var(--font-size-xs);
  font-weight: 400;
  color: var(--ink-graphite);
}
.cv2-grudge[data-tier='calm'] {
  border-color: var(--accent-green);
  color: var(--ink-black);
}
.cv2-grudge[data-tier='undercurrent'] {
  border-color: var(--accent-amber);
  color: var(--ink-black);
}
.cv2-grudge[data-tier='outrage'] {
  border-color: var(--accent-red);
  color: var(--accent-red);
}
.cv2-grudge[data-tier='bloodlust'] {
  border-color: var(--accent-red);
  color: var(--accent-red);
  background: var(--accent-red-light);
}
/* [task36] 不接密约（清白审理）：中性灰调，区别于腐败二选一的红 */
.cv2-cov-clean .cv2-cov-reward {
  color: var(--ink-soft, #6b665c);
}
.cv2-cov-clean:hover .cv2-cov-reward {
  color: var(--paper-white);
}
/* [第三幕] 终局辩护：引导语 + 路线按钮（暗红强调，区别于密约二选一） */
.cv2-final-lead {
  margin: 0 0 16px;
  color: var(--ink-soft, #6b665c);
  font-size: var(--font-size-sm);
  line-height: 1.6;
  letter-spacing: 0.04em;
}
.cv2-cov-final {
  border-color: var(--accent-red);
}
.cv2-cov-final:hover {
  background: var(--accent-red);
}
/* [task49] 终局控方证人 / 庇护名单 */
.cv2-final-threats {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 18px;
  text-align: left;
}
.cv2-threat-col {
  border-left: 3px solid var(--ink-graphite);
  padding: 6px 10px;
  background: rgba(0, 0, 0, 0.02);
}
.cv2-threat-bad {
  border-left-color: var(--accent-red);
}
.cv2-threat-good {
  border-left-color: var(--accent-green, #2e7d32);
}
.cv2-threat-head {
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  margin-bottom: 3px;
}
.cv2-threat-bad .cv2-threat-head {
  color: var(--accent-red);
}
.cv2-threat-item {
  font-size: var(--font-size-sm);
  color: var(--ink-soft, #6b665c);
  line-height: 1.5;
}
.cv2-threat-none {
  font-size: var(--font-size-sm);
  color: var(--ink-soft, #6b665c);
  font-style: italic;
}
/* [task36] 顺民意额外加成标签 */
.cv2-cov-bonus {
  margin-left: 8px;
  padding: 1px 6px;
  border: 2px solid var(--accent-green);
  color: var(--accent-green);
  font-size: var(--font-size-sm);
}
/* [11] 庭前委托通知（接了委托时取代三选一选择） */
.cv2-cm-notice {
  border: var(--border-heavy, 4px solid var(--ink-black));
  background: var(--paper-bg);
  padding: 16px 20px;
  margin: 8px 0 16px;
  text-align: left;
}
.cv2-cm-line {
  font-size: var(--font-size-base);
  margin-bottom: 6px;
}
.cv2-cm-name {
  font-weight: 900;
  font-size: var(--font-size-lg);
  margin-bottom: 10px;
}
.cv2-cm-row {
  font-size: var(--font-size-base);
  margin-bottom: 4px;
}
.cv2-cm-reward {
  font-weight: 900;
  color: var(--accent-red);
}

/* [task18] 陪审员详情面板：固定在陪审团席下方（不跟随鼠标，右侧也不出界） */
.cv2-jury-info {
  flex-shrink: 0;
  margin-top: 10px;
  min-height: 92px;
  background: var(--ink-black);
  color: var(--paper-white);
  border: 2px solid var(--accent-red);
  padding: 8px 10px;
  font-size: var(--font-size-sm);
  font-weight: 700;
  line-height: 1.55;
  box-shadow: var(--shadow-card);
}
.cv2-ji-name {
  font-size: var(--font-size-md);
  font-weight: 900;
  margin-bottom: 4px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.3);
  padding-bottom: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.cv2-ji-camp {
  font-size: var(--font-size-xs);
  padding: 1px 6px;
  border: 1px solid var(--paper-white);
  white-space: nowrap;
}
.cv2-ji-camp.hostile {
  border-color: var(--accent-red);
  color: var(--accent-red);
}
.cv2-ji-hint {
  color: rgba(255, 255, 255, 0.5);
  font-style: italic;
}

/* [聚光] 不再调暗/虚化任何区域（看不清）——改为只给发言方人物卡 + 当前质询牌加高亮。 */
/* 发言方人物卡 = 点亮：抬起 + 干净红边红影（不加外发光圈，亮的范围严格收在这张卡） */
.cv2-party.cv2-lit {
  border-color: var(--accent-red);
  box-shadow: 6px 9px 0 rgba(193, 41, 46, 0.85);
  transform: translateY(-8px);
  z-index: 6;
}

/* ══ [出牌] 原告/被告列：人物卡牌 + 发言时质询牌从卡下方飘出 ══ */
.cv2-party-col {
  width: 200px;
  flex-shrink: 0;
  align-self: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}
/* 字幕：发言人人物卡正下方 */
.cv2-ce-caption {
  text-align: center;
  font-size: var(--font-size-sm);
  font-weight: 700;
  line-height: 1.5;
  margin: 0;
}
.cv2-ce-target {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  margin-top: 2px;
}
.cv2-ce-side {
  font-weight: 900;
  padding: 1px 8px;
  border: 2px solid var(--ink-black);
}
.cv2-ce-side.p { background: var(--accent-red); color: var(--paper-white); }
.cv2-ce-side.d { background: var(--accent-green); color: var(--paper-white); }

/* ══ 中央呈堂证供台：质询牌（聚光）+ 裁决 ══ */
.cv2-ce-stage {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
/* 当前质询牌 = 高亮焦点：红粗边 + 红硬影 + 明显放大（不调暗周围、不虚化，纯靠这张牌自身突出）；deliver-* = 发言人处现身 → 停顿 → 滑入中央 */
.cv2-spot-card {
  box-shadow: 7px 10px 0 rgba(193, 41, 46, 0.9) !important;
  border-color: var(--accent-red) !important;
  outline: 2px solid var(--accent-red);
  outline-offset: 2px;
  background: var(--paper-white) !important;
  z-index: 7;
  opacity: 1 !important;
  transform: scale(1.3);
}
/* translate 起点 ±360px 指向左右发言人列，可按实际间距微调 */
.cv2-spot-card.deliver-p { animation: cv2-deliver-p 1s cubic-bezier(0.22, 1, 0.36, 1) both; }
.cv2-spot-card.deliver-d { animation: cv2-deliver-d 1s cubic-bezier(0.22, 1, 0.36, 1) both; }
@keyframes cv2-deliver-p {
  0%   { transform: translate(-360px, 64px) scale(0.9); }
  46%  { transform: translate(-360px, 64px) scale(1); }
  100% { transform: translate(0, 0) scale(1.3); }
}
@keyframes cv2-deliver-d {
  0%   { transform: translate(360px, 64px) scale(0.9); }
  46%  { transform: translate(360px, 64px) scale(1); }
  100% { transform: translate(0, 0) scale(1.3); }
}
/* [task33] 证人传唤 */
.cv2-witness.unsummoned {
  opacity: 0.9;
}
.cv2-w-pending {
  text-align: center;
  font-weight: 800;
  font-style: italic;
  color: var(--ink-graphite, #8a847a);
  padding: 8px 0 4px;
}
.cv2-w-summon {
  display: block;
  width: 100%;
  margin-top: 4px;
  border: var(--border-medium);
  background: var(--accent-gold, #c79a3b);
  color: var(--ink-black);
  font-family: inherit;
  font-weight: 900;
  padding: 6px 8px;
  cursor: pointer;
  transition: transform 0.1s;
}
.cv2-w-summon:hover {
  transform: translateY(-2px);
}
/* [task33] 交叉问询·质询卡（专业卡面 + 点开律师陈述 / 法官揣测） */
.cv2-qcard {
  width: min(520px, 88%);
  background: var(--paper-white);
  border: 3px solid var(--ink-black);
  box-shadow: 6px 7px 0 rgba(0, 0, 0, 0.35);
  cursor: pointer;
  z-index: 7;
  text-align: left;
  transition: box-shadow 0.15s, transform 0.15s;
}
.cv2-qcard:hover {
  box-shadow: 8px 9px 0 rgba(193, 41, 46, 0.7);
  transform: translateY(-2px);
}
.cv2-qcard-head {
  padding: 7px 12px;
  font-weight: 900;
  letter-spacing: 1px;
  color: var(--paper-white);
  background: var(--ink-black);
}
.cv2-qcard.q-p .cv2-qcard-head {
  background: var(--accent-red);
}
.cv2-qcard.q-d .cv2-qcard-head {
  background: var(--ink-graphite, #55534e);
}
.cv2-qcard-target {
  padding: 7px 12px 0;
  font-weight: 800;
  font-size: var(--font-size-xs);
  color: var(--ink-graphite, #4a4a4a);
}
.cv2-qcard-surface {
  margin: 0;
  padding: 8px 12px 10px;
  font-size: var(--font-size-md);
  font-weight: 800;
  line-height: 1.6;
  color: var(--ink-black);
  border-bottom: 1px dashed rgba(26, 26, 26, 0.25);
}
.cv2-qcard-detail {
  max-height: 36vh;
  overflow-y: auto;
}
.cv2-qcard-block {
  padding: 9px 12px;
}
.cv2-qcard-block.judge {
  background: rgba(199, 154, 59, 0.13);
  border-top: 1px solid rgba(199, 154, 59, 0.4);
}
.cv2-qcard-lbl {
  font-weight: 900;
  font-size: var(--font-size-xs);
  margin-bottom: 4px;
  letter-spacing: 1px;
}
.cv2-qcard-block.lawyer .cv2-qcard-lbl {
  color: var(--ink-graphite, #4a4a4a);
}
.cv2-qcard-block.judge .cv2-qcard-lbl {
  color: #8a6a26;
}
.cv2-qcard-block p {
  margin: 0;
  line-height: 1.8;
  font-size: var(--font-size-sm);
  text-align: justify;
  color: #2a2722;
}
.cv2-qcard-block.judge p {
  color: #6e4f1a;
  font-style: italic;
}
.cv2-qcard-foot {
  padding: 6px 12px;
  text-align: center;
  font-weight: 800;
  font-size: var(--font-size-xs);
  color: var(--paper-white);
  background: var(--ink-black);
}
.cv2-qcard.deliver-p {
  animation: cv2-qcard-in-p 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.cv2-qcard.deliver-d {
  animation: cv2-qcard-in-d 0.55s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes cv2-qcard-in-p {
  0% { opacity: 0; transform: translateX(-110px) scale(0.96); }
  100% { opacity: 1; transform: none; }
}
@keyframes cv2-qcard-in-d {
  0% { opacity: 0; transform: translateX(110px) scale(0.96); }
  100% { opacity: 1; transform: none; }
}
/* 裁决：等牌滑到中央后再淡入 */
.cv2-ce-rule {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  animation: cv2-rule-in 0.3s ease 0.95s both;
}
@keyframes cv2-rule-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}
.cv2-ce-hint {
  font-size: var(--font-size-sm);
  font-weight: 700;
  text-align: center;
  line-height: 1.4;
  margin: 0;
  color: var(--ink-graphite);
}
.cv2-ce-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
  flex-wrap: wrap;
}
.cv2-ce-actions button {
  border: var(--border-medium);
  background: var(--paper-white);
  padding: 7px 14px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-sm);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-bouncy);
}
.cv2-ce-actions button:hover:not(:disabled) {
  background: var(--ink-black);
  color: var(--paper-white);
  transform: translateY(2px);
  box-shadow: none;
}
.cv2-ce-actions button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

/* ── 证人 HP 行（中央，质询目标） ── */
.cv2-ce-witnesses {
  width: 100%;
  display: flex;
  justify-content: center;
  gap: 22px;
  flex-wrap: wrap;
}
.cv2-ce-witnesses .cv2-witness {
  width: 168px;
  padding: 10px 12px 9px;
}

/* ── 证物桌：已裁决落桌的牌排成网格 ──
   左→右换行、上→下；行间纵向叠压（下一行盖住上一行下半，只露顶部标题）。
   固定高度 → 分界线（border-top）高度恒定，不随证据增多上浮。悬停某张可短暂上浮看全。 */
.cv2-deskcards {
  width: 100%;
  position: relative;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-content: flex-start;
  gap: 0 5px; /* 仅列间距；行间靠负边距叠压 */
  height: 200px;
  border-top: 3px dashed rgba(0, 0, 0, 0.12);
  padding-top: 18px;
  overflow: visible;
}
.cv2-deskcards-label {
  position: absolute;
  top: -12px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--paper-bg);
  padding: 1px 12px;
  font-weight: 900;
  font-size: var(--font-size-xs);
  border: 2px solid var(--ink-black);
  z-index: 30;
}
/* 证物桌的牌：展示用、未传 playable → 被 Card 当 disabled(0.45) 半透明，这里强制实心 */
.cv2-desk-card {
  opacity: 1 !important;
  flex-shrink: 0;
  margin-bottom: -100px; /* 纵向叠压：每张只露顶部约 40px（标题条） */
  transition: transform 0.14s ease, box-shadow 0.14s ease;
}
/* 悬停：上浮置顶、完整可见 */
.cv2-desk-card:hover {
  transform: translateY(-6px) scale(1.06);
  box-shadow: 7px 7px 0 rgba(193, 41, 46, 0.7);
  border-color: var(--accent-red) !important;
  z-index: 99;
}

/* [task14] 法官终审陈词牌已移到底部手牌区（复用 .cv2-hand / Card 组件） */
</style>
