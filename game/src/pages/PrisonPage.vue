<script setup lang="ts">
/**
 * 附属监狱页面 —— 双页笔记本风格（参考 input/监狱参考.html 重构）。
 *
 * 布局：
 *   顶部 HUD（维护费 / 威望 / 金钱）
 *   ┌──────────┬───────────────────────────────┐
 *   │ 左页法官 │ 右页：监狱简报                  │
 *   │ 独白+立绘│  + 典狱长对话 + 交互词条        │
 *   │          │  + 底部 4 区域卡切换            │
 *   └──────────┴───────────────────────────────┘
 *
 * 4 个区域卡 = 4 个交互场景；关键词按钮接真实功能：
 *   典狱长   → 提取活体样本（展开犯人列表逐个献祭）
 *   禁闭牢房 → 升级防暴网（−¥250）/ 暴力镇压（搁置占位，点击不触发）
 *   劳工车间 → 流水线开关（暂停/恢复，影响月末劳力收入）
 *   会客室   → 保外就医（赎买在审被告，限特定派系）
 */
import { computed, ref } from 'vue'
import { useWalletStore } from '@/stores/walletStore'
import { useCaseStore } from '@/stores/caseStore'
import { useHealthStore } from '@/stores/healthStore'
import { usePrisonStore } from '@/stores/prisonStore'
import { useReputationStore } from '@/stores/reputationStore'
import * as orchestrator from '@/stores/orchestrator'
import { ANTI_RIOT_UPGRADE_COST, MAX_ANTI_RIOT } from '@/systems/prison'
import { RANSOM_AMOUNTS, RANSOM_AUTHORITY_COST } from '@/data/balance'
import judgeImg from '@art/characters/Judge.png'
import wardenImg from '@art/characters/prison warden.png'
import sceneBgUrl from '@art/backgrounds/Affiliated Prison.png'

defineEmits<{ returnToHub: [] }>()

// 场景背景图：绑定到根容器（点击「附属监狱」后作为背景显示）
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.4), rgba(5, 5, 5, 0.4)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const walletStore = useWalletStore()
const caseStore = useCaseStore()
const healthStore = useHealthStore()
const prisonStore = usePrisonStore()
const repStore = useReputationStore()

// ─── 区域卡（典狱长 / 禁闭 / 车间 / 会客） ───
interface Region {
  name: string
  role: string
  photo: string
  /** 人物立绘（仅典狱长有；地点区域用 emoji） */
  img?: string
  rosterName: string
  rosterRole: string
  dialogue: string
}
const regions: Region[] = [
  {
    name: '沃尔克',
    role: '监狱典狱长',
    photo: '👮',
    img: wardenImg,
    rosterName: '沃尔克',
    rosterRole: '典狱长 (常务)',
    dialogue:
      '"法官大人，监狱目前的运作完全在掌控之中。您想了解哪个区域的详细情况？"',
  },
  {
    name: '禁闭牢房',
    role: '防暴管理区',
    photo: '🔒',
    rosterName: '禁闭牢房',
    rosterRole: '防暴管理区',
    dialogue:
      '"大人，牢房的拥挤程度已经逼近警戒线。空气里满是汗水与怒火的味道。"',
  },
  {
    name: '劳工车间',
    role: '黑色创收区',
    photo: '🏭',
    rosterName: '劳工车间',
    rosterRole: '黑色创收区',
    dialogue:
      '"机器轰鸣。犯人在这里进行高强度无偿劳动，这是法院一笔重要的灰色资金来源。"',
  },
  {
    name: '会客探视室',
    role: '赎买与交涉区',
    photo: '🗣️',
    rosterName: '会客探视室',
    rosterRole: '交涉与赎买',
    dialogue:
      '"隔着防弹玻璃，各方势力的高层或家属正在这里，等待与您秘密会面。"',
  },
]

const activeRegion = ref(0)
/** 二级面板：none = 显示词条；sacrifice = 犯人献祭列表；ransom = 赎买列表 */
const subPanel = ref<'none' | 'sacrifice' | 'ransom'>('none')
/** 献祭进度注入的目标医院（默认市立第一；玩家可在献祭面板切换） */
const sacrificeHospitalId = ref(1)
/** 操作后的反馈文案（显示在词条区底部） */
const resultMsg = ref('')

const current = computed(() => regions[activeRegion.value])

function selectRegion(i: number): void {
  activeRegion.value = i
  subPanel.value = 'none'
  resultMsg.value = ''
}

// ─── 简报派生数值 ───
const riotProb = computed(() =>
  Math.max(0, prisonStore.state.riotCoefficient - prisonStore.state.antiRiotLevel),
)
const canUpgrade = computed(
  () =>
    walletStore.balance >= ANTI_RIOT_UPGRADE_COST &&
    prisonStore.state.antiRiotLevel < MAX_ANTI_RIOT,
)

// ─── 赎买候选（在审 + 被告派系可赎买） ───
const ransomCases = computed(() =>
  caseStore.activeCases
    .filter(
      (ac) =>
        ac.case.defendantFaction &&
        RANSOM_AMOUNTS[ac.case.defendantFaction] !== undefined,
    )
    .map((ac) => ({
      caseId: ac.case.id,
      title: ac.case.title,
      faction: ac.case.defendantFaction as string,
      amount: RANSOM_AMOUNTS[ac.case.defendantFaction as string] ?? 2000,
    })),
)
const ransomAffordable = computed(
  () => repStore.authority >= RANSOM_AUTHORITY_COST,
)

// ─── 动作 ───
function showRiotInfo(): void {
  resultMsg.value = `当前暴动系数 ${prisonStore.state.riotCoefficient}，防暴等级 ${prisonStore.state.antiRiotLevel}，预计暴动概率约 ${riotProb.value}%。`
}
function showLaborInfo(): void {
  resultMsg.value = prisonStore.state.laborLineActive
    ? `车间运转中，预计本月劳力分红 ¥${prisonStore.laborIncome}（${prisonStore.prisonerCount} 人）。`
    : '流水线已暂停，本月无劳力收入（避开人权组织风头）。'
}

function onUpgradeAntiRiot(): void {
  if (!canUpgrade.value) {
    resultMsg.value =
      prisonStore.state.antiRiotLevel >= MAX_ANTI_RIOT
        ? '防暴等级已达上限。'
        : `资金不足，升级防暴网需 ¥${ANTI_RIOT_UPGRADE_COST}。`
    return
  }
  const ok = prisonStore.upgradeAntiRiot()
  if (ok) {
    walletStore.addTransaction(
      caseStore.currentMonth,
      -ANTI_RIOT_UPGRADE_COST,
      'other',
      `升级防暴等级 → ${prisonStore.state.antiRiotLevel}`,
    )
    resultMsg.value = `防暴网升级完成 → 等级 ${prisonStore.state.antiRiotLevel}（暴动概率 ${riotProb.value}%）。`
  }
}

/** 暴力镇压：搁置占位，点击不触发任何逻辑 */
function onSuppress(): void {
  resultMsg.value = '（暴力镇压手段尚在筹备，暂未开放。）'
}

function onToggleLabor(): void {
  const next = !prisonStore.state.laborLineActive
  prisonStore.setLaborLine(next)
  resultMsg.value = next
    ? '流水线已恢复运转，本月起重新计入劳力分红。'
    : '流水线已暂停，本月无劳力收入（暂避人权组织调查）。'
}

function onSacrifice(prisonerId: number): void {
  const { medicalProgress, rarePillDropped } = prisonStore.sacrifice(prisonerId)
  const hName =
    healthStore.hospitals.find((h) => h.hospitalId === sacrificeHospitalId.value)?.hospitalName ?? '医院'
  healthStore.advanceMedicalProgress(sacrificeHospitalId.value, medicalProgress)
  const tag = rarePillDropped ? '（产出稀有药品！）' : ''
  walletStore.addTransaction(
    caseStore.currentMonth,
    0,
    'other',
    `献祭犯人 #${prisonerId} → ${hName} 医疗进度 +${medicalProgress}%${tag}`,
  )
  resultMsg.value = `已秘密移交犯人 #${prisonerId} 给「${hName}」，医疗进度 +${medicalProgress}%${tag}（暴露值上升）。`
}

function onRansom(caseId: number): void {
  const ok = orchestrator.ransomCase(caseId)
  resultMsg.value = ok
    ? `已签署保外就医证明 #${caseId} → 入账巨额黑钱（不增暴露），但损失部分权威、下一案舆论手段减半。`
    : `赎买失败：权威不足（需 ${RANSOM_AUTHORITY_COST}）或对象派系不符。`
}
</script>

<template>
  <div class="prison-scene" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')">
          <span>⬅</span> 返回大厅
        </button>
        <div class="court-title">
          ⛓️ 附属监狱
          <span class="sep">|</span>
          <span class="sub">设施与囚犯管理</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>本月维护费: <strong class="danger">−¥{{ prisonStore.maintenanceFee }}</strong></span>
        <span>法院威望: <strong>{{ repStore.authority }}</strong></span>
        <span>金钱: <strong>¥{{ walletStore.balance }}</strong></span>
      </div>
    </header>

    <!-- 双页笔记本 -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            "这些囚犯不只是罪犯。他们是维持法院运转的廉价劳力，也是我延续生命的实验筹码。"
          </div>
          <div class="player-card">
            <div class="p-photo"><img :src="judgeImg" alt="法官" /></div>
            <div class="p-name">法官阁下</div>
            <div class="p-role">最高法院</div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div class="book-page page-right">
          <!-- 监狱状态简报 -->
          <div class="prison-manifest">
            <div class="manifest-col">
              <div class="m-label">在押犯人</div>
              <div class="m-val">{{ prisonStore.prisonerCount }} 人</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">防暴等级</div>
              <div class="m-val">{{ prisonStore.state.antiRiotLevel }} / {{ MAX_ANTI_RIOT }}</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">暴动系数</div>
              <div class="m-val" :class="{ danger: riotProb > 8 }">
                {{ prisonStore.state.riotCoefficient }}
              </div>
            </div>
            <div class="manifest-col">
              <div class="m-label">暴动概率</div>
              <div class="m-val" :class="{ danger: riotProb > 8 }">约 {{ riotProb }}%</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">献祭进度</div>
              <div class="m-val">{{ prisonStore.state.sacrificeProgress }}%</div>
            </div>
          </div>

          <div class="interaction-core">
            <!-- NPC 堆叠区 -->
            <div class="npc-stack">
              <div class="npc-card">
                <div class="npc-photo">
                  <img v-if="current.img" :src="current.img" :alt="current.name" />
                  <template v-else>{{ current.photo }}</template>
                </div>
                <div class="npc-info">
                  <div class="npc-name">{{ current.name }}</div>
                  <div class="npc-role">{{ current.role }}</div>
                </div>
              </div>
              <div class="npc-text-box">{{ current.dialogue }}</div>
            </div>

            <!-- 交互词条 / 二级面板 -->
            <div class="interactive-text-box">
              <!-- 词条层 -->
              <template v-if="subPanel === 'none'">
                <!-- 典狱长（总览） -->
                <template v-if="activeRegion === 0">
                  <p>
                    法官大人，这份文件里是
                    <button class="keyword-btn" @click="showRiotInfo">常规的安保与防暴</button>
                    进度。
                  </p>
                  <p>
                    以及本月的
                    <button class="keyword-btn" @click="showLaborInfo">劳力流水线创收</button>
                    情况。
                  </p>
                  <p class="gap">
                    要不要讨论一下
                    <button class="keyword-btn special" @click="subPanel = 'sacrifice'">提取活体样本</button>
                    的事？只要您处理好了调查组那边，我们随时可以继续……
                  </p>
                </template>

                <!-- 禁闭牢房 -->
                <template v-else-if="activeRegion === 1">
                  <p>典狱长递上了牢房的监控报告。</p>
                  <p>
                    可花资金
                    <button class="keyword-btn" @click="onUpgradeAntiRiot">升级防暴网 (−¥{{ ANTI_RIOT_UPGRADE_COST }})</button>
                    以压制暴动概率。
                  </p>
                  <p class="gap">
                    或者动用武力，直接
                    <button class="keyword-btn special" @click="onSuppress">暴力镇压</button>
                    当前的骚乱苗头。
                  </p>
                </template>

                <!-- 劳工车间 -->
                <template v-else-if="activeRegion === 2">
                  <p>
                    流水线当前状态：
                    <strong :class="prisonStore.state.laborLineActive ? 'ok' : 'off'">
                      {{ prisonStore.state.laborLineActive ? '运转中' : '已暂停' }}
                    </strong>
                  </p>
                  <p>预计本月劳力分红 ¥{{ prisonStore.laborIncome }}（{{ prisonStore.prisonerCount }} 人）。</p>
                  <p class="gap">
                    <button
                      class="keyword-btn"
                      :class="{ special: prisonStore.state.laborLineActive }"
                      @click="onToggleLabor"
                    >
                      {{ prisonStore.state.laborLineActive ? '暂停流水线（避调查）' : '恢复流水线（继续创收）' }}
                    </button>
                  </p>
                </template>

                <!-- 会客探视室 -->
                <template v-else>
                  <p>一位势力代表的律师，提出了赎买请求。</p>
                  <p>
                    只要您同意签署
                    <button class="keyword-btn special" @click="subPanel = 'ransom'">保外就医证明</button>，
                    就能拿到一笔无法追踪的巨款（不增暴露值，但扣权威）。
                  </p>
                </template>

                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 献祭：犯人列表 -->
              <template v-else-if="subPanel === 'sacrifice'">
                <div class="sub-head">
                  <span>🔥 提取活体样本 — 选择移交对象</span>
                  <button class="mini-back" @click="subPanel = 'none'; resultMsg = ''">← 返回</button>
                </div>
                <div class="hospital-picker">
                  <span class="picker-label">进度注入：</span>
                  <button
                    v-for="h in healthStore.hospitals"
                    :key="h.hospitalId"
                    class="picker-btn"
                    :class="{ active: sacrificeHospitalId === h.hospitalId }"
                    @click="sacrificeHospitalId = h.hospitalId"
                  >
                    {{ h.hospitalName }} {{ h.medicalProgress }}%
                  </button>
                </div>
                <div v-if="prisonStore.prisonerCount > 0" class="select-list">
                  <div
                    v-for="p in prisonStore.state.prisoners"
                    :key="p.id"
                    class="select-row"
                  >
                    <div class="row-info">
                      <span class="row-name">#{{ p.id }} {{ p.caseTitle }}</span>
                      <span class="row-meta">
                        危险度 {{ p.dangerLevel }} · 劳力 ¥{{ p.laborValue }}/月
                        <template v-if="p.faction"> · {{ p.faction }}</template>
                      </span>
                    </div>
                    <button class="row-btn danger-btn" @click="onSacrifice(p.id)">移交</button>
                  </div>
                </div>
                <p v-else class="empty">监狱空置——暂无可移交的犯人。</p>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 赎买：可赎买案件列表 -->
              <template v-else>
                <div class="sub-head">
                  <span>🗣️ 保外就医 — 选择赎买对象</span>
                  <button class="mini-back" @click="subPanel = 'none'; resultMsg = ''">← 返回</button>
                </div>
                <div v-if="ransomCases.length > 0" class="select-list">
                  <div v-for="rc in ransomCases" :key="rc.caseId" class="select-row">
                    <div class="row-info">
                      <span class="row-name">#{{ rc.caseId }} {{ rc.title }}</span>
                      <span class="row-meta">派系：{{ rc.faction }} · 黑钱 ¥{{ rc.amount }}</span>
                    </div>
                    <button
                      class="row-btn"
                      :disabled="!ransomAffordable"
                      :title="ransomAffordable ? '签署赎买' : `权威不足（需 ${RANSOM_AUTHORITY_COST}）`"
                      @click="onRansom(rc.caseId)"
                    >
                      签署
                    </button>
                  </div>
                </div>
                <p v-else class="empty">
                  当前无可赎买对象（需在审被告属于黑帮头目 / 富商 / 邪教高层等派系）。
                </p>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>
            </div>
          </div>

          <!-- 底部区域卡 -->
          <div class="roster-zone">
            <div
              v-for="(r, i) in regions"
              :key="i"
              class="roster-card"
              :class="{ active: i === activeRegion }"
              @click="selectRegion(i)"
            >
              <div class="rc-photo">
                <img v-if="r.img" :src="r.img" :alt="r.rosterName" />
                <template v-else>{{ r.photo }}</template>
              </div>
              <div class="rc-name">{{ r.rosterName }}</div>
              <div class="rc-role">{{ r.rosterRole }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.prison-scene {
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
.hud-stats strong.danger {
  color: var(--accent-red);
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
  padding: 20px;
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
}
.p-photo {
  flex: 1;
  width: 100%;
  border: var(--border-thin);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 40px;
  margin-bottom: 15px;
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

/* ── 右页：简报 ── */
.prison-manifest {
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
.prison-manifest::before {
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
  padding: 10px;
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
  font-size: 50px;
  margin-bottom: 10px;
  overflow: hidden;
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
.interactive-text-box p {
  font-style: italic;
}
.interactive-text-box p.gap {
  margin-top: 14px;
}
.interactive-text-box strong.ok {
  color: var(--accent-green);
  font-style: normal;
}
.interactive-text-box strong.off {
  color: var(--accent-red);
  font-style: normal;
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

/* ── 献祭：医院选择器 ── */
.hospital-picker {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--ink-faint);
}
.picker-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.picker-btn {
  background: var(--paper-bg);
  border: var(--border-thin);
  padding: 4px 10px;
  font-family: inherit;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  cursor: pointer;
  transition: var(--transition-fast);
}
.picker-btn:hover {
  background: var(--paper-bg-deep);
}
.picker-btn.active {
  background: var(--ink-black);
  color: var(--paper-white);
}

/* ── 二级面板（献祭 / 赎买列表） ── */
.sub-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: 900;
  font-size: var(--font-size-md);
  padding-bottom: 8px;
  margin-bottom: 12px;
  border-bottom: 2px solid var(--ink-black);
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
.select-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.select-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-black);
  padding: 8px 12px;
}
.row-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.row-name {
  font-size: var(--font-size-md);
  font-weight: 900;
}
.row-meta {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  font-style: normal;
}
.row-btn {
  flex-shrink: 0;
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 6px 14px;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-base);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  transition: var(--transition-fast);
}
.row-btn:hover:not(:disabled) {
  background: var(--accent-red);
}
.row-btn:active:not(:disabled) {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.row-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
.row-btn.danger-btn {
  background: var(--accent-red);
}
.row-btn.danger-btn:hover {
  background: var(--accent-red-dark);
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  text-align: center;
  padding: 20px 0;
}

/* ── 底部区域卡 ── */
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
  font-size: 24px;
  margin-bottom: 6px;
  overflow: hidden;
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
</style>
