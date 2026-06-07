<script setup lang="ts">
/**
 * 法官宅邸页面 —— 双页笔记本风格（参考 input/法官宅子.html 重构）。
 *
 * 布局：
 *   顶部 HUD（可用资金）
 *   ┌──────────┬───────────────────────────────┐
 *   │ 左页法官 │ 右页：女仆对话 + 交互词条      │
 *   │ 独白+立绘│  + 底部访客队列（女仆/锁定）   │
 *   │ +压力条  │                                │
 *   └──────────┴───────────────────────────────┘
 *
 * 当前唯一可用动作：休假（−30 压力 + 体力回满；走 orchestrator.takeVacation）。
 * 锁定占位：查阅藏品（藏品/受贿卷宗）、深夜冥想（关系梳理）；访客黑市私商 / 私人医生未解锁。
 */
import { ref } from 'vue'
import * as orchestrator from '@/stores/orchestrator'
import { useHealthStore } from '@/stores/healthStore'
import { useStaminaStore } from '@/stores/staminaStore'
import { useWalletStore } from '@/stores/walletStore'
import { useExposureStore } from '@/stores/exposureStore'
import {
  VACATION_STRESS_REDUCTION,
  SECURITY_MAX_LEVEL,
  SECURITY_TIER_MONTHLY_COST,
  SECURITY_TIER_KILL_BONUS,
  GRUDGE_MAX,
  GRUDGE_APPEASE_COST,
  GRUDGE_APPEASE_AMOUNT,
} from '@/data/balance'
import judgeImg from '@art/characters/Judge.png'
import maidImg from '@art/characters/anime-style maid.png'
import sceneBgUrl from "@art/backgrounds/Judge's Residence.png"

defineEmits<{ returnToHub: [] }>()

// 场景背景图：绑定到根容器（点击「法官宅邸」后作为背景显示）
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.4), rgba(5, 5, 5, 0.4)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const healthStore = useHealthStore()
const staminaStore = useStaminaStore()
const walletStore = useWalletStore()
const exposureStore = useExposureStore()

/** 操作后的反馈文案 */
const resultMsg = ref('')

// [M4' 宅邸安保] 档位月费 / 致死线（致死线 = GRUDGE_MAX + 安保 bonus）
function secMonthly(level: number): number {
  return SECURITY_TIER_MONTHLY_COST[level] ?? 0
}
function killThreshold(level: number): number {
  return GRUDGE_MAX + (SECURITY_TIER_KILL_BONUS[level] ?? 0)
}

/** 加强(+1)/削减(-1)私人安保 */
function onSecurity(delta: number): void {
  const cur = exposureStore.state.securityLevel
  const next = cur + delta
  if (next < 0 || next > SECURITY_MAX_LEVEL) {
    resultMsg.value =
      delta > 0 ? '安保已是最高等级。' : '已无安保可削减。'
    return
  }
  orchestrator.setSecurityLevel(next)
  resultMsg.value =
    next > cur
      ? `你吩咐管家添置门房与保镖——私人安保升至 ${next} 级（月费 ¥${secMonthly(next)}，刺杀致死线升至 ${killThreshold(next)}）。`
      : `你削减了安保开支——降至 ${next} 级（月费 ¥${secMonthly(next)}，致死线只剩 ${killThreshold(next)}）。`
}

/** 花钱公关平息民愤 */
function onAppease(): void {
  const res = orchestrator.appeaseGrudge()
  if (res) {
    resultMsg.value = `你撒钱四处公关、摆平苦主——花了 ¥${res.spent}，民愤降了 ${res.reduced}（现 ${exposureStore.state.grudge}）。`
  } else if (exposureStore.state.grudge <= 0) {
    resultMsg.value = '眼下民间风平浪静，无需平息。'
  } else {
    resultMsg.value = `公关平息需 ¥${GRUDGE_APPEASE_COST}，你眼下付不起。`
  }
}

function onVacation(): void {
  const stressBefore = healthStore.state.stressLevel
  const staminaBefore = staminaStore.current
  // 休假走 orchestrator（跨 health/stamina）：-30 压力 + 体力回满
  const done = orchestrator.takeVacation()
  if (!done) {
    resultMsg.value = '您此刻神清气爽、精力充沛，无需休假。'
    return
  }
  const stressAfter = healthStore.state.stressLevel
  const staminaAfter = staminaStore.current
  resultMsg.value =
    `您泡了个热水澡，独自度过了平静的一晚。` +
    `压力 ${stressBefore} → ${stressAfter}，体力 ${staminaBefore} → ${staminaAfter}。`
}

function onLocked(): void {
  resultMsg.value = '（该功能尚未上线。）'
}
</script>

<template>
  <div class="residence-scene" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')">
          <span>⬅</span> 返回大厅
        </button>
        <div class="court-title">
          🏠 法官宅邸
          <span class="sep">|</span>
          <span class="sub">私人书房</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>当前可用资金: <strong>¥{{ walletStore.balance }}</strong></span>
      </div>
    </header>

    <!-- 双页笔记本 -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官精神状态区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            "这是漫长的一天，我的精神已濒临崩溃。若带着这种状态走上明天的法庭，任何风吹草动都可能要了我的命。"
          </div>
          <div class="judge-col">
            <div class="player-card">
              <div class="p-photo">
                <img :src="judgeImg" alt="法官" />
              </div>
              <div class="p-name">法官阁下</div>
              <div class="p-role">最高法院</div>
            </div>
            <!-- 压力条：放在卡牌下方，不与卡牌框重叠 -->
            <div class="stress-indicator">
              <div class="s-title">
                <span>精神压力</span>
                <span>{{ healthStore.state.stressLevel }}/100</span>
              </div>
              <div class="s-bar">
                <div
                  class="s-fill"
                  :class="{ danger: healthStore.stressDangerZone }"
                  :style="{ width: healthStore.state.stressLevel + '%' }"
                ></div>
              </div>
            </div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div class="book-page page-right">
          <div class="interaction-core">
            <!-- NPC 堆叠区 -->
            <div class="npc-stack">
              <div class="npc-card">
                <div class="npc-photo"><img :src="maidImg" alt="贴身女仆" /></div>
                <div class="npc-info">
                  <div class="npc-name">私人管家</div>
                  <div class="npc-role">贴身女仆</div>
                </div>
              </div>
              <div class="npc-text-box">
                "老爷，您看起来非常疲惫。今晚是给您准备一些威士忌，还是整理一下您的私人保险箱？"
              </div>
            </div>

            <!-- 交互词条 -->
            <div class="interactive-text-box">
              <p>管家安静地站在书桌旁，等候吩咐。</p>
              <p>
                您可以推掉一切事务，让她准备
                <button class="keyword-btn" @click="onVacation">酒精与热水浴</button>
                （压力 −{{ VACATION_STRESS_REDUCTION }} + 体力回满）。
              </p>
              <p class="gap">
                也可让管家打点门房与保镖——
                <button class="keyword-btn" @click="onSecurity(1)">加强安保</button>
                <button class="keyword-btn" @click="onSecurity(-1)">削减开支</button>
                （私人安保 {{ exposureStore.state.securityLevel }}/{{ SECURITY_MAX_LEVEL }} 级 ·
                月费 ¥{{ secMonthly(exposureStore.state.securityLevel) }} ·
                刺杀致死线 {{ killThreshold(exposureStore.state.securityLevel) }}）。
              </p>
              <p class="gap">
                又或者撒一笔钱
                <button class="keyword-btn" @click="onAppease">公关平息民愤</button>
                （¥{{ GRUDGE_APPEASE_COST }} → 民愤 −{{ GRUDGE_APPEASE_AMOUNT }}；当前民愤 {{ exposureStore.state.grudge }}）。
              </p>
              <p class="gap">
                或者趁夜深人静，让她把那些
                <button class="keyword-btn locked" @click="onLocked">私人藏品与受贿卷宗</button>
                拿出来翻阅（未上线）。
              </p>
              <p class="gap">
                又或者，您只是需要一个人陪您
                <button class="keyword-btn locked" @click="onLocked">深夜冥想梳理关系</button>
                （未上线）？
              </p>

              <p v-if="resultMsg" class="result-msg">{{ resultMsg }}</p>
            </div>
          </div>

          <!-- 底部访客队列 -->
          <div class="roster-zone">
            <div class="roster-card active">
              <div class="rc-photo"><img :src="maidImg" alt="贴身女仆" /></div>
              <div class="rc-name">贴身女仆</div>
              <div class="rc-role">私人管家</div>
            </div>
            <div class="roster-card locked">
              <div class="rc-photo">💼</div>
              <div class="rc-name">黑市私商</div>
              <div class="rc-role">深夜密访 (未解锁)</div>
            </div>
            <div class="roster-card locked">
              <div class="rc-photo">⚕️</div>
              <div class="rc-name">私人医生</div>
              <div class="rc-role">暗中出诊 (未解锁)</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── 容器 ── */
.residence-scene {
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
  padding: 40px;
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
  max-width: 320px;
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
.judge-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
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

/* 压力条：独立放在法官卡牌下方（不嵌入卡牌、不与卡框重叠） */
.stress-indicator {
  width: 200px;
  background: var(--paper-white);
  border: 2px solid var(--accent-red);
  padding: 6px 8px;
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.08);
}
.s-title {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--accent-red);
  display: flex;
  justify-content: space-between;
  margin-bottom: 4px;
}
.s-bar {
  width: 100%;
  height: 8px;
  background: var(--paper-bg-deep);
  border: 1px solid var(--ink-black);
}
.s-fill {
  height: 100%;
  background: var(--accent-amber);
  transition: width var(--transition-base);
}
.s-fill.danger {
  background: var(--accent-red);
}

/* ── 右页：交互核心 ── */
.interaction-core {
  display: flex;
  gap: 36px;
  align-items: center;
  flex: 1;
  min-height: 0;
  justify-content: center;
  margin-bottom: 32px;
}
.npc-stack {
  display: flex;
  flex-direction: column;
  gap: 18px;
  align-items: center;
  width: 260px;
  flex-shrink: 0;
}
.npc-card {
  width: 220px;
  height: 290px;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 8px 8px 0 rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 15px;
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
  margin-bottom: 15px;
  overflow: hidden;
}
.npc-name {
  font-size: var(--font-size-xl);
  font-weight: 900;
  text-align: center;
}
.npc-role {
  font-size: var(--font-size-base);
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
  padding: 15px 18px;
  font-size: var(--font-size-md);
  font-style: italic;
  font-weight: var(--font-weight-bold);
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  text-align: center;
  line-height: 1.5;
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
  max-width: 380px;
  min-width: 0;
  max-height: 100%;
  overflow-y: auto;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 22px 24px;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  line-height: 1.8;
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  position: relative;
}
.interactive-text-box p {
  font-style: italic;
}
.interactive-text-box p.gap {
  margin-top: 12px;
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
  font-size: var(--font-size-md);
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
.keyword-btn.locked {
  color: var(--ink-mute);
  border-color: var(--ink-mute);
  box-shadow: none;
  cursor: not-allowed;
}
.keyword-btn.locked:hover {
  background: transparent;
  color: var(--ink-mute);
  transform: none;
  box-shadow: none;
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

/* ── 底部访客队列 ── */
.roster-zone {
  display: flex;
  gap: 18px;
  padding-top: 16px;
  border-top: 2px dashed var(--ink-faint);
  justify-content: center;
  flex-shrink: 0;
}
.roster-card {
  width: 128px;
  height: 168px;
  background: var(--paper-white);
  border: 2px dashed var(--ink-faint);
  display: flex;
  flex-direction: column;
  padding: 8px;
  position: relative;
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
.roster-card.active {
  border: 3px solid var(--accent-gold-dark);
  filter: grayscale(0%) opacity(1);
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 var(--accent-gold-dark);
}
.roster-card.active::before {
  border-color: var(--accent-gold-dark);
}
.roster-card.locked {
  opacity: 0.3;
  filter: grayscale(100%);
  cursor: not-allowed;
}
.rc-photo {
  flex: 1;
  border: 1px solid var(--ink-faint);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 24px;
  margin-bottom: 8px;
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
