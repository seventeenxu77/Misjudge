<script setup lang="ts">
/**
 * 地下盘口页面（08）—— 双页笔记本风格（参考 input/地下盘口参考.html 重构）。
 *
 * 布局：顶部 HUD（黑金余额 / 权威）+ 双页笔记本。
 *   左页：法官独白 + 立绘。
 *   右页：NPC 对话 + 关键词交互（子面板）+ 底部 NPC 切换卡。
 *
 * 2 个 NPC = 2 条交互线（参陪审员事务所「保真 + 子面板」惯例）：
 *   维克托（🦇 地下掮客）→ 今日赌盘（下注，真）/ 暗花委托（CommissionBoard）
 *   鼹鼠（👁️ 情报贩子）→ 风险档案（暴露/罪证 + 销毁证据=贿赂，真）
 *
 * 下注逻辑复用 BettingBoard；暴露/贿赂复用 BlackMarketPanel（销毁证据=贿赂，仅此一项无刺杀）。
 */
import { computed, ref } from 'vue'
import { useWalletStore } from '@/stores/walletStore'
import * as orchestrator from '@/stores/orchestrator'
import { useExposureStore } from '@/stores/exposureStore'
import { useReputationStore } from '@/stores/reputationStore'
import { useCommissionStore } from '@/stores/commissionStore'
import { BRIBE_COST_BASE } from '@/data/balance'
import type { ExposureOrg } from '@/types'
import BettingBoard from '@/components/blackmarket/BettingBoard.vue'
import CommissionBoard from '@/components/commission/CommissionBoard.vue'
import BlackMarketPanel from '@/components/blackmarket/BlackMarketPanel.vue'
import judgeImg from '@art/characters/Judge.png'
import victorImg from '@art/characters/Victor.png'
import moleImg from '@art/characters/The Mole.png'
import sceneBgUrl from '@art/backgrounds/Underground Syndicate.png'

defineEmits<{ returnToHub: [] }>()

const walletStore = useWalletStore()
const expStore = useExposureStore()
const repStore = useReputationStore()
const commissionStore = useCommissionStore()

// 场景背景图
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.45), rgba(5, 5, 5, 0.45)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

// ─── NPC（维克托 / 鼹鼠） ───
interface Npc {
  name: string
  role: string
  photo: string
  /** 立绘图（缺省回退到 emoji photo） */
  img?: string
  rosterName: string
  rosterRole: string
  dialogue: string
  red?: boolean
}
const npcs: Npc[] = [
  {
    name: '维克托',
    role: '黑市猎头',
    photo: '🦇',
    img: victorImg,
    rosterName: '维克托',
    rosterRole: '地下掮客 (资金流转)',
    dialogue:
      '"法官大人，大驾光临。今天是想在别人的命运上下注，还是买断自己的麻烦？"',
  },
  {
    name: '鼹鼠',
    role: '情报贩子',
    photo: '👁️',
    img: moleImg,
    rosterName: '鼹鼠',
    rosterRole: '情报贩子 (风险管控)',
    dialogue:
      '"嘘……长官，你身上有条子和记者的味道。一旦被咬住，神仙也救不了你。"',
    red: true,
  },
]

const activeNpc = ref(0)
const current = computed(() => npcs[activeNpc.value])

/** 二级面板：none = 话术；betting = 赌盘；commission = 委托；risk = 风险档案 */
const subPanel = ref<'none' | 'betting' | 'commission' | 'risk'>('none')
const resultMsg = ref('')

function selectNpc(i: number): void {
  activeNpc.value = i
  subPanel.value = 'none'
  resultMsg.value = ''
}
function openPanel(p: 'betting' | 'commission' | 'risk'): void {
  subPanel.value = p
  resultMsg.value = ''
}
function backToWords(): void {
  subPanel.value = 'none'
  resultMsg.value = ''
}

// ─── 鼹鼠：暴露速览（话术内联） ───
const ORGS_TEASER: { key: ExposureOrg; label: string }[] = [
  { key: 'human_rights', label: '人权组织' },
  { key: 'anticorruption', label: '反腐部门' },
  { key: 'media', label: '调查媒体' },
]
function orgVal(org: ExposureOrg): number {
  return expStore.state.orgs[org] ?? 0
}
function orgZone(v: number): 'calm' | 'warn' | 'danger' {
  return v >= 60 ? 'danger' : v >= 36 ? 'warn' : 'calm'
}
function orgZoneText(v: number): string {
  return v >= 60 ? '危险' : v >= 36 ? '警告' : '安全'
}

const hasCommissions = computed(
  () => commissionStore.atLocation('blackmarket').length > 0,
)

// ─── 销毁证据 = 贿赂（跨 store 联动收敛在 orchestrator.bribeOrg；组件只管反馈） ───
function onBribe(org: ExposureOrg): void {
  const res = orchestrator.bribeOrg(org)
  const label =
    org === 'human_rights' ? '人权组织' : org === 'anticorruption' ? '反腐部门' : '调查媒体'
  if (!res) {
    resultMsg.value = `资金不足，销毁证据需 ¥${BRIBE_COST_BASE}。`
    return
  }
  resultMsg.value = `已花 ¥${BRIBE_COST_BASE} 销毁「${label}」的证据，暴露下降 ${res.reduction}。`
}
</script>

<template>
  <div class="bm-scene" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')"><span>⬅</span> 返回月度地图</button>
        <div class="court-title">
          ⚖ 地下盘口
          <span class="sep">|</span>
          <span class="sub">金钱、筹码与情报</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>黑金余额: <strong>¥{{ walletStore.balance }}</strong></span>
        <span>权威: <strong>{{ repStore.authority }}</strong></span>
      </div>
    </header>

    <!-- 双页笔记本 -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            "在这个不见天日的肮脏角落里，所有的正义都已经被暗中标好了价格。而我，是来提货的。"
          </div>
          <div class="player-card">
            <div class="p-photo"><img :src="judgeImg" alt="法官" /></div>
            <div class="p-name">法官阁下</div>
            <div class="p-role">最高法院</div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div class="book-page page-right">
          <div class="interaction-core">
            <!-- NPC 堆叠区 -->
            <div class="npc-stack">
              <div class="npc-card">
                <div class="npc-photo" :class="{ red: current.red }">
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
                <!-- 维克托：资金流转 -->
                <template v-if="activeNpc === 0">
                  <p>他弹了弹烟灰，把一张皱巴巴的赌票推到你面前。</p>
                  <p class="gap">
                    想在别人的命运上下注？看看今天的
                    <button class="keyword-btn" @click="openPanel('betting')">今日赌盘</button>。
                  </p>
                  <p class="gap">
                    商会和各路掮客也发了暗花——查看
                    <button class="keyword-btn special" @click="openPanel('commission')">暗花委托</button>。
                  </p>
                </template>

                <!-- 鼹鼠：风险管控 -->
                <template v-else>
                  <p>他递给你一份印着你名字的绝密监控报告。当前暴露度：</p>
                  <p class="teaser">
                    <template v-for="o in ORGS_TEASER" :key="o.key">
                      {{ o.label }}：<span class="data-tag" :data-zone="orgZone(orgVal(o.key))">{{ orgVal(o.key) }}/100</span>
                      ({{ orgZoneText(orgVal(o.key)) }})<br />
                    </template>
                  </p>
                  <p class="gap">
                    条子和记者随时会咬上来——打开
                    <button class="keyword-btn special" @click="openPanel('risk')">风险档案</button>，必要时我能帮你抹掉痕迹。
                  </p>
                </template>

                <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
              </template>

              <!-- 子面板：今日赌盘 -->
              <template v-else-if="subPanel === 'betting'">
                <div class="sub-head">
                  <span>🎲 今日赌盘</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <BettingBoard />
              </template>

              <!-- 子面板：暗花委托 -->
              <template v-else-if="subPanel === 'commission'">
                <div class="sub-head">
                  <span>📜 暗花委托</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <CommissionBoard v-if="hasCommissions" location="blackmarket" />
                <p v-else class="empty-hint">暂无暗花——商会这阵子没放委托出来。</p>
              </template>

              <!-- 子面板：风险档案 -->
              <template v-else>
                <div class="sub-head">
                  <span>👁️ 风险档案</span>
                  <button class="mini-back" @click="backToWords">← 返回</button>
                </div>
                <BlackMarketPanel
                  :exposure="expStore.state"
                  :wallet-balance="walletStore.balance"
                  @bribe="onBribe"
                />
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
              <div class="rc-photo" :class="{ red: n.red }">
                <img v-if="n.img" :src="n.img" :alt="n.rosterName" />
                <template v-else>{{ n.photo }}</template>
              </div>
              <div class="rc-name">{{ n.rosterName }}</div>
              <div class="rc-role" :class="{ red: n.red }">{{ n.rosterRole }}</div>
            </div>

          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.bm-scene {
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
  max-width: 1400px;
  height: 100%;
  max-height: 850px;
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
.p-photo img {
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

/* ── 右页：交互核心 ── */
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
.npc-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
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
.interactive-text-box p.teaser {
  font-style: normal;
  margin-top: 8px;
  padding-left: 10px;
  border-left: 3px solid var(--ink-faint);
  line-height: 1.9;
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

/* 数据标签（暴露速览） */
.data-tag {
  display: inline-block;
  background: var(--paper-bg-deep);
  padding: 0 6px;
  border: 1px solid var(--ink-faint);
  font-style: normal;
  font-weight: var(--font-weight-bold);
}
.data-tag[data-zone='warn'] {
  color: var(--accent-amber);
  border-color: var(--accent-amber);
}
.data-tag[data-zone='danger'] {
  color: var(--accent-red);
  border-color: var(--accent-red);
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
.empty-hint {
  color: var(--ink-mute);
  font-style: italic;
  text-align: center;
  padding: 16px 0;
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
.rc-photo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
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
</style>
