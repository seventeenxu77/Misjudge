<script setup lang="ts">
/**
 * 市立医院页面 —— 双页笔记本风格（参考 input/医院UI.html 重构）。
 *
 * 布局：
 *   顶部 HUD（金钱 / 压力 / 心脏病抢救额度）
 *   ┌──────────┬───────────────────────────────┐
 *   │ 左页法官 │ 右页：健康/投资简报             │
 *   │ 独白     │  + NPC 对话 + 交互词条          │
 *   │ +生命监护│  + 底部 3 NPC 卡切换           │
 *   │ +立绘    │                                │
 *   └──────────┴───────────────────────────────┘
 *
 * 左页新增「生命监护仪」：REMAINING LIFESPAN + 心电图动画，绑定 healthStore 寿命。
 *
 * 3 个 NPC = 3 个交互场景；关键词按钮接真实功能（保真 + 占位）：
 *   主治医师 → 科研赞助(医院投资) / 续命手术 / 日常药片行情（均为真功能）
 *   医药代表 → 黑市药房货架(药片行情，真) / 安全性情报（占位，情报系统未上线）
 *   黑市屠夫 → 活体器官摘除（flavor，献祭在【附属监狱】进行）/ 全身换血（占位，未上线）
 */
import { computed, ref } from 'vue'
import { useWalletStore } from '@/stores/walletStore'
import { useCaseStore } from '@/stores/caseStore'
import { useHealthStore } from '@/stores/healthStore'
import { HOSPITAL_SHARE_COST, HEART_ATTACK_LIMIT, HOSPITAL_INVEST_PROGRESS_GAIN } from '@/data/balance'
import { medicalTechs } from '@/data/loader'
import * as orchestrator from '@/stores/orchestrator'
import type { MedicalTech, PillTier, ImplantSlot } from '@/types'
import judgeImg from '@art/characters/Judge.png'
import surgeonImg from '@art/characters/chief surgeon.png'
import pharmaImg from '@art/characters/black-market pharmaceutical representative.png'
import butcherImg from '@art/characters/back-alley butcher.png'
import sceneBgUrl from '@art/backgrounds/City Hospital.png'

defineEmits<{ returnToHub: [] }>()

// 场景背景图：绑定到根容器（点击「市立医院」后作为背景显示）
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.4), rgba(5, 5, 5, 0.4)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const walletStore = useWalletStore()
const caseStore = useCaseStore()
const healthStore = useHealthStore()

const allTechs = medicalTechs.filter((t) => t.kind !== 'implant') // 续命手术（排除功能改造）
const implantTechs = medicalTechs.filter((t) => t.kind === 'implant') // 功能改造（生化 implant）

// ─── NPC（主治医师 / 医药代表 / 黑市屠夫） ───
interface Npc {
  name: string
  role: string
  photo: string
  /** 立绘（缺图时回退到 emoji photo） */
  img?: string
  rosterName: string
  rosterRole: string
  dialogue: string
  /** 黑市底色（屠夫红，仅 emoji 回退时生效） */
  red?: boolean
}
const npcs: Npc[] = [
  {
    name: '主治医师',
    role: '心脏病专家',
    photo: '👨‍⚕️',
    img: surgeonImg,
    rosterName: '主治医师',
    rosterRole: '市立第一医院',
    dialogue:
      '"法官阁下，您的心脏状况正在恶化。您需要购买些基础药片，还是讨论进一步的手术方案？"',
  },
  {
    name: '医药代表',
    role: '药房网络',
    photo: '💊',
    img: pharmaImg,
    rosterName: '医药代表',
    rosterRole: '药房网络',
    dialogue:
      '"大人，最近风声紧，不过我这里刚到了一批进口的好货。只要您手里有足够的钱。"',
  },
  {
    name: '黑市屠夫',
    role: '地下诊所',
    photo: '🔪',
    img: butcherImg,
    rosterName: '黑市屠夫',
    rosterRole: '地下诊所',
    dialogue:
      '"桀桀... 又送新鲜的肉来了吗，法官大人？我们地下室的手术台都已经生锈了。"',
    red: true,
  },
]

const activeNpc = ref(0)
/** 二级面板：none = 词条；invest = 医院投资；surgery = 续命手术；pills = 药片行情 */
const subPanel = ref<'none' | 'invest' | 'surgery' | 'pills' | 'implants'>('none')
/** 操作 / flavor 反馈文案 */
const resultMsg = ref('')

const current = computed(() => npcs[activeNpc.value])

function selectNpc(i: number): void {
  activeNpc.value = i
  subPanel.value = 'none'
  resultMsg.value = ''
}
function openPanel(p: 'invest' | 'surgery' | 'pills' | 'implants'): void {
  subPanel.value = p
  resultMsg.value = ''
}
function backToWords(): void {
  subPanel.value = 'none'
  resultMsg.value = ''
}

// ─── 派生数值 ───
const lifeYears = computed(() => Math.floor(healthStore.state.monthsRemaining / 12))
const lifeMonths = computed(() => healthStore.state.monthsRemaining % 12)
const maxProgress = computed(() =>
  Math.max(0, ...healthStore.hospitals.map((h) => h.medicalProgress)),
)
const canInvest = computed(() => walletStore.balance >= HOSPITAL_SHARE_COST)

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
function techStatus(tech: MedicalTech): 'locked' | 'available' | 'done' {
  if (healthStore.state.unlockedTechs.includes(tech.id)) return 'done'
  if (healthStore.availableSurgeries.some((t) => t.id === tech.id)) return 'available'
  return 'locked'
}

const pillTiers: PillTier[] = ['free', 'basic', 'advanced', 'premium']

// ─── 动作 ───
function onInvest(hospitalId: number): void {
  if (walletStore.balance < HOSPITAL_SHARE_COST) {
    resultMsg.value = `资金不足，买入 10% 持股需 ¥${HOSPITAL_SHARE_COST}。`
    return
  }
  const ok = healthStore.investInHospital(hospitalId)
  if (ok) {
    walletStore.addTransaction(
      caseStore.currentMonth,
      -HOSPITAL_SHARE_COST,
      'medical',
      `投资医院 #${hospitalId} ( +10% 持股 )`,
    )
    const h = healthStore.hospitals.find((x) => x.hospitalId === hospitalId)
    resultMsg.value = `已买入 ${h?.hospitalName} 10% 持股 → 持股 ${h?.sharesHeld}%，药片折扣 ${Math.round((h?.pillDiscountRate ?? 0) * 100)}%，医疗进度 +${HOSPITAL_INVEST_PROGRESS_GAIN}% → ${h?.medicalProgress}%。`
  } else {
    resultMsg.value = '该医院持股已满（100%）。'
  }
}

function onSurgery(techId: number): void {
  const tech = allTechs.find((t) => t.id === techId)
  if (tech && walletStore.balance < tech.cost) {
    resultMsg.value = `资金不足，手术费需 ¥${tech.cost}。`
    return
  }
  const result = healthStore.performSurgery(techId)
  if (result) {
    walletStore.addTransaction(
      caseStore.currentMonth,
      -result.tech.cost,
      'medical',
      `手术：${result.tech.name}（延寿 ${result.actualExtension} 月）`,
    )
    resultMsg.value = `手术成功：${result.tech.name}，延寿 +${result.actualExtension} 月（当前剩余 ${result.monthsRemainingAfter} 月）。`
  } else {
    resultMsg.value = '手术无法进行：献祭进度不足 / 已做过 / 条件不符。'
  }
}

/** 活体样本：献祭在监狱进行，这里给 flavor + 指路 */
function showSampleInfo(): void {
  resultMsg.value = `活体样本的提取与献祭在【附属监狱】进行；移交犯人后，医疗进度会注入对应医院、解锁更高阶手术。当前最高医疗进度 ${maxProgress.value}%。`
}
/** 未上线占位（安全情报 / 全身换血） */
function notReady(name: string): void {
  resultMsg.value = `（${name}尚在禁忌研究中，暂未开放。）`
}

// ─── 功能改造（生化 implant，systems/15 第二产出线） ───
const IMPLANT_SLOTS: { slot: ImplantSlot; icon: string; label: string; theme: string }[] = [
  { slot: 'limbs', icon: '🦿', label: '四肢 / 骨骼', theme: '行动力' },
  { slot: 'heart', icon: '🫀', label: '心脏', theme: '抗压' },
  { slot: 'neural', icon: '🧠', label: '神经', theme: '庭审手牌' },
  { slot: 'organ', icon: '🩸', label: '器官', theme: '降费' },
]
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
function rankLabel(rank?: number): string {
  return ROMAN[rank ?? 0] ?? String(rank ?? '')
}
/** 某槽位的改造档位列表（按 rank 升序） */
function slotTechs(slot: ImplantSlot): MedicalTech[] {
  return implantTechs.filter((t) => t.slot === slot).sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
}
/** 改造效果的中文一句话 */
function effectDesc(tech: MedicalTech): string {
  const e = tech.implantEffect
  if (!e) return ''
  switch (e.type) {
    case 'walk_discount':
      return `走路体力 −${Math.round(e.value * 100)}%`
    case 'monthly_stress_relief':
      return `每月 −${e.value} 压力`
    case 'hand_size_init':
      return `庭审初始手牌 +${e.value}`
    case 'hand_size_max':
      return `手牌上限 +${e.value}`
    case 'draw_per_turn':
      return `每回合抽牌 +${e.value}`
    case 'surgery_cost_discount':
      return `延寿手术费 −${Math.round(e.value * 100)}%`
    default:
      return ''
  }
}
function implantStatus(tech: MedicalTech): 'installed' | 'available' | 'locked' {
  if (tech.slot && healthStore.implants[tech.slot] === tech.id) return 'installed'
  if (healthStore.availableImplants.some((t) => t.id === tech.id)) return 'available'
  return 'locked'
}
/** 某槽当前装备的改造名（空 = 未改造） */
function equippedName(slot: ImplantSlot): string {
  const id = healthStore.implants[slot]
  if (id === null) return '未改造'
  return implantTechs.find((t) => t.id === id)?.name ?? '未知'
}
function onInstall(techId: number): void {
  const tech = implantTechs.find((t) => t.id === techId)
  if (tech && walletStore.balance < tech.cost) {
    resultMsg.value = `资金不足，安装需 ¥${tech.cost}。`
    return
  }
  const { success, cost } = orchestrator.installImplant(techId)
  if (success && tech) {
    resultMsg.value = `已安装：${tech.name}（−¥${cost}）→ ${effectDesc(tech)}，即时生效。`
  } else {
    resultMsg.value = '安装失败：医疗进度不足 / 资金不足。'
  }
}
</script>

<template>
  <div class="hospital-scene" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')">
          <span>⬅</span> 返回大厅
        </button>
        <div class="court-title">
          🏥 市立医院
          <span class="sep">|</span>
          <span class="sub">投资与医疗终端</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>金钱: <strong>¥{{ walletStore.balance }}</strong></span>
        <span>
          压力:
          <strong :class="{ danger: healthStore.stressDangerZone }">
            {{ healthStore.state.stressLevel }}/100
          </strong>
        </span>
        <span>
          心脏病抢救:
          <strong :class="{ danger: healthStore.heartAttacksRemaining <= 1 }">
            {{ healthStore.heartAttacksRemaining }}/{{ HEART_ATTACK_LIMIT }}
          </strong>
        </span>
      </div>
    </header>

    <!-- 双页笔记本 -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            "这是我的身体。为了活下去，我不介意和魔鬼做交易。哪怕代价是别人的命。"
          </div>

          <!-- 生命监护仪 -->
          <div class="life-monitor">
            <div class="life-label">REMAINING LIFESPAN</div>
            <div class="life-value" :class="{ critical: healthStore.isDying }">
              {{ lifeYears }} 年 {{ lifeMonths }} 月
            </div>
            <div class="life-ecg" />
          </div>

          <div class="player-card">
            <div class="p-photo"><img :src="judgeImg" alt="法官" /></div>
            <div class="p-name">法官阁下</div>
            <div class="p-role">最高法院</div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div class="book-page page-right">
          <!-- 健康 / 投资简报 -->
          <div class="health-manifest">
            <div class="manifest-col">
              <div class="m-label">累计折扣</div>
              <div class="m-val">{{ Math.round(healthStore.currentDiscount * 100) }}%</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">最高医疗进度</div>
              <div class="m-val">{{ maxProgress }}%</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">已解锁手术</div>
              <div class="m-val">{{ healthStore.allUnlockedTechs.length }}</div>
            </div>
            <div class="manifest-col">
              <div class="m-label">可做手术</div>
              <div class="m-val" :class="{ danger: healthStore.availableSurgeries.length > 0 }">
                {{ healthStore.availableSurgeries.length }}
              </div>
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
              <div class="npc-text-box">{{ current.dialogue }}</div>
            </div>

            <!-- 交互词条 / 二级面板 -->
            <div class="interactive-text-box">
              <!-- 词条层 -->
              <template v-if="subPanel === 'none'">
                <!-- 主治医师 -->
                <template v-if="activeNpc === 0">
                  <p>医生推了推眼镜，等待你的指示。</p>
                  <p>
                    你可以查看用于维持庭审的
                    <button class="keyword-btn" @click="openPanel('pills')">日常药片行情</button>。
                  </p>
                  <p class="gap">
                    或者了解各大医院的
                    <button class="keyword-btn" @click="openPanel('invest')">科研赞助项目</button>，
                    以及可进行的
                    <button class="keyword-btn" @click="openPanel('surgery')">续命手术</button>。
                  </p>
                  <p class="gap">
                    此外，医院还能为你的身体植入永久的
                    <button class="keyword-btn special" @click="openPanel('implants')">功能改造</button>。
                  </p>
                  <p class="gap">
                    当然，如果你带来了监狱的"货物"，也可以商讨关于
                    <button class="keyword-btn special" @click="showSampleInfo">解剖实验</button>
                    的事。
                  </p>
                </template>

                <!-- 医药代表 -->
                <template v-else-if="activeNpc === 1">
                  <p>他拉开风衣，露出里面琳琅满目的药瓶。</p>
                  <p>
                    你可以直接浏览他的
                    <button class="keyword-btn" @click="openPanel('pills')">黑市药房货架</button>。
                  </p>
                  <p class="gap">
                    或者打听最近这批药的
                    <button class="keyword-btn special" @click="notReady('药品安全情报网络')">安全性情报</button>。
                  </p>
                </template>

                <!-- 黑市屠夫 -->
                <template v-else>
                  <p>他手里把玩着一把带有血迹的手术刀。</p>
                  <p>
                    将死囚移交给他进行
                    <button class="keyword-btn special" @click="showSampleInfo">活体器官摘除</button>，
                    可大幅推进医疗科技。
                  </p>
                  <p class="gap">
                    或者支付天价黑钱，开启禁忌的
                    <button class="keyword-btn special" @click="notReady('全身换血再生系统')">全身换血再生系统</button>。
                  </p>
                </template>

                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 医院投资 -->
              <template v-else-if="subPanel === 'invest'">
                <div class="sub-head">
                  <span>🏦 科研赞助 — 医院持股</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div class="invest-list">
                  <div v-for="h in healthStore.hospitals" :key="h.hospitalId" class="invest-row">
                    <div class="row-info">
                      <span class="row-name">{{ h.hospitalName }}</span>
                      <span class="row-meta">
                        持股 {{ h.sharesHeld }}% · 折扣 {{ Math.round(h.pillDiscountRate * 100) }}% · 进度 {{ h.medicalProgress }}%
                      </span>
                      <div class="progress-bar">
                        <div class="progress-fill" :style="{ width: h.medicalProgress + '%' }" />
                      </div>
                    </div>
                    <button
                      class="row-btn"
                      :disabled="!canInvest || h.sharesHeld >= 100"
                      :title="
                        h.sharesHeld >= 100
                          ? '已满'
                          : canInvest
                            ? '买入 10% (−¥' + HOSPITAL_SHARE_COST + ')'
                            : '余额不足（需 ¥' + HOSPITAL_SHARE_COST + '）'
                      "
                      @click="onInvest(h.hospitalId)"
                    >
                      买入 −¥{{ HOSPITAL_SHARE_COST }}
                    </button>
                  </div>
                </div>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 续命手术 -->
              <template v-else-if="subPanel === 'surgery'">
                <div class="sub-head">
                  <span>🔬 续命手术 — 临床科技树</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div v-if="allTechs.length === 0" class="empty">暂无可用科技数据。</div>
                <div class="tech-list">
                  <div
                    v-for="tech in allTechs"
                    :key="tech.id"
                    class="tech-row"
                    :class="'status-' + techStatus(tech)"
                  >
                    <div class="row-info">
                      <span class="row-name">
                        <span class="tech-tier">[{{ tierLabel(tech.tier) }}]</span>
                        {{ tech.name }}
                      </span>
                      <span class="row-meta">
                        延寿 {{ tech.lifeExtensionMonths }} 月 · 手术费 ¥{{ tech.cost }} · 需进度 {{ tech.requiredProgress }}%
                        <span v-if="techStatus(tech) === 'done'" class="tag done-tag">✔ 已完成</span>
                        <span v-else-if="techStatus(tech) === 'locked'" class="tag locked-tag">🔒 进度不足</span>
                        <span v-else class="tag avail-tag">✅ 可手术</span>
                      </span>
                    </div>
                    <button
                      v-if="techStatus(tech) === 'available'"
                      class="row-btn"
                      :disabled="walletStore.balance < tech.cost"
                      :title="walletStore.balance >= tech.cost ? '手术 (−¥' + tech.cost + ')' : '余额不足（需 ¥' + tech.cost + '）'"
                      @click="onSurgery(tech.id)"
                    >
                      手术 −¥{{ tech.cost }}
                    </button>
                  </div>
                </div>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 功能改造（生化 implant） -->
              <template v-else-if="subPanel === 'implants'">
                <div class="sub-head">
                  <span>🦾 功能改造 — 生化植入</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div class="implant-slots">
                  <div v-for="s in IMPLANT_SLOTS" :key="s.slot" class="implant-slot">
                    <div class="slot-head">
                      <span class="slot-title">{{ s.icon }} {{ s.label }}</span>
                      <span class="slot-theme">{{ s.theme }}</span>
                      <span class="slot-equipped">当前：{{ equippedName(s.slot) }}</span>
                    </div>
                    <div v-if="slotTechs(s.slot).length === 0" class="empty">该部位改造尚在研发中。</div>
                    <div v-else class="tech-list">
                      <div
                        v-for="tech in slotTechs(s.slot)"
                        :key="tech.id"
                        class="tech-row"
                        :class="'status-' + implantStatus(tech)"
                      >
                        <div class="row-info">
                          <span class="row-name">
                            <span class="tech-tier">{{ rankLabel(tech.rank) }}</span>
                            {{ tech.name }}
                          </span>
                          <span class="row-meta">
                            {{ effectDesc(tech) }} · 费用 ¥{{ tech.cost }} · 需进度 {{ tech.requiredProgress }}%
                            <span v-if="implantStatus(tech) === 'installed'" class="tag done-tag">✔ 已装备</span>
                            <span v-else-if="implantStatus(tech) === 'locked'" class="tag locked-tag">🔒 进度不足</span>
                            <span v-else class="tag avail-tag">✅ 可安装</span>
                          </span>
                        </div>
                        <button
                          v-if="implantStatus(tech) === 'available'"
                          class="row-btn"
                          :disabled="walletStore.balance < tech.cost"
                          :title="walletStore.balance >= tech.cost ? '安装 (−¥' + tech.cost + ')' : '余额不足（需 ¥' + tech.cost + '）'"
                          @click="onInstall(tech.id)"
                        >
                          安装 −¥{{ tech.cost }}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 药片行情 -->
              <template v-else>
                <div class="sub-head">
                  <span>💊 药片行情 — 黑市货架</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <div class="pill-list">
                  <div v-for="tier in pillTiers" :key="tier" class="pill-row">
                    <span class="pill-label">{{ pillTierLabel(tier) }}</span>
                    <span class="pill-price">
                      ¥{{ healthStore.pillPrices[tier] }}
                      <span
                        v-if="healthStore.pillPrices[tier] !== healthStore.pillMarket.basePrices[tier]"
                        class="discounted"
                      >
                        （原价 ¥{{ healthStore.pillMarket.basePrices[tier] }}）
                      </span>
                    </span>
                    <span
                      class="pill-fake"
                      :class="{ safe: healthStore.pillMarket.fakeProbability[tier] === 0 }"
                    >
                      假药率 {{ Math.round(healthStore.pillMarket.fakeProbability[tier] * 100) }}%
                    </span>
                  </div>
                </div>
                <p class="pill-note">※ 药片在庭审中每回合自动消耗（含假药判定），此处仅为行情参考。</p>
              </template>
            </div>
          </div>

          <!-- 底部 NPC 卡 -->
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
              <div class="rc-role">{{ n.rosterRole }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.hospital-scene {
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
  gap: 26px;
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

/* 生命监护仪 */
.life-monitor {
  width: 210px;
  background: var(--ink-black);
  color: var(--paper-white);
  border: 2px solid var(--ink-black);
  padding: 14px 10px;
  box-shadow: -8px 8px 0 rgba(0, 0, 0, 0.1);
  text-align: center;
  flex-shrink: 0;
}
.life-label {
  font-size: var(--font-size-xs);
  color: var(--ink-faint);
  font-weight: var(--font-weight-bold);
  margin-bottom: 5px;
  letter-spacing: 1px;
}
.life-value {
  font-size: var(--font-size-2xl);
  font-weight: 900;
  color: var(--accent-red);
  text-shadow: 0 0 10px rgba(193, 41, 46, 0.5);
}
.life-value.critical {
  animation: life-pulse 1s ease-in-out infinite;
}
@keyframes life-pulse {
  0%, 100% { text-shadow: 0 0 10px rgba(193, 41, 46, 0.5); }
  50% { text-shadow: 0 0 20px rgba(193, 41, 46, 0.95); }
}
.life-ecg {
  margin-top: 10px;
  height: 20px;
  border-top: 1px dashed #444;
  background: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="80" height="20"><path d="M0 10 L15 10 L20 2 L28 18 L32 10 L80 10" stroke="%23c1292e" fill="none" stroke-width="2"/></svg>') repeat-x;
  animation: ecg-scroll 1.5s linear infinite;
}
@keyframes ecg-scroll {
  from { background-position: 0 0; }
  to { background-position: -80px 0; }
}

.player-card {
  width: 190px;
  height: 220px;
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

/* ── 右页：简报 ── */
.health-manifest {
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
.health-manifest::before {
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

/* ── 列表行（投资 / 手术 通用） ── */
.invest-list,
.tech-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.invest-row,
.tech-row {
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
  gap: 3px;
  min-width: 0;
  flex: 1;
}
.row-name {
  font-size: var(--font-size-md);
  font-weight: 900;
  font-style: normal;
}
.row-meta {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  font-style: normal;
  line-height: 1.5;
}
.progress-bar {
  width: 100%;
  height: 6px;
  background: var(--paper-white);
  border: var(--border-thin);
  overflow: hidden;
  margin-top: 4px;
}
.progress-fill {
  height: 100%;
  background: var(--accent-amber);
  transition: width var(--transition-base);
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
  white-space: nowrap;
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
  box-shadow: none;
}

/* 手术行状态着色 */
.tech-row.status-done {
  opacity: 0.55;
  border-left-color: var(--accent-green);
  background: var(--accent-green-light);
}
.tech-row.status-available {
  border-left-color: var(--accent-amber);
  background: #fef9e6;
}
.tech-row.status-locked {
  opacity: 0.55;
}
.tech-tier {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 1px 6px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  margin-right: 4px;
}
.tag {
  margin-left: 4px;
  font-weight: var(--font-weight-bold);
}
.done-tag {
  color: var(--accent-green-dark);
}
.locked-tag {
  color: var(--ink-mute);
}
.avail-tag {
  color: var(--accent-red);
}
.empty {
  color: var(--ink-mute);
  font-style: italic;
  text-align: center;
  padding: 16px 0;
}

/* ── 功能改造（implant） ── */
.implant-slots {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.implant-slot {
  border: var(--border-thin);
  border-left: 6px solid var(--accent-gold-dark);
  padding: 10px 12px;
  background: var(--paper-bg);
}
.slot-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 8px;
  flex-wrap: wrap;
}
.slot-title {
  font-weight: 900;
  font-size: var(--font-size-md);
}
.slot-theme {
  font-size: var(--font-size-xs);
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 1px 6px;
}
.slot-equipped {
  margin-left: auto;
  font-size: var(--font-size-sm);
  color: var(--accent-gold-dark);
  font-weight: var(--font-weight-bold);
}
.tech-row.status-installed {
  opacity: 0.75;
  border-left-color: var(--accent-gold-dark);
  background: var(--accent-green-light);
}

/* ── 药片行情 ── */
.pill-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.pill-row {
  display: flex;
  gap: 10px;
  align-items: baseline;
  padding: 6px 12px;
  background: var(--paper-bg);
  border: var(--border-thin);
  border-left: 6px solid var(--ink-black);
  font-style: normal;
}
.pill-label {
  font-weight: 900;
  width: 64px;
  flex-shrink: 0;
}
.pill-price {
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
.pill-note {
  margin-top: 12px;
  font-size: var(--font-size-sm);
  color: var(--ink-mute);
  font-style: italic;
  line-height: 1.5;
}

/* ── 底部 NPC 卡 ── */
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
</style>
