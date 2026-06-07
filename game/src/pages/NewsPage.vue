<script setup lang="ts">
/**
 * 新闻媒体中心 —— 「光影双页笔记本」场景（参考 input/新闻中心参考.html）。
 *
 * 左页：法官独白 + 立绘卡；右页：当前 NPC 对话 + 可点击词条选项 + 底部 NPC 切换队列。
 * 词条 action：
 *   - commission → 进入委托对话，接通 commissionStore（媒体主编@news）
 *   - opinion    → 弹出引导舆论面板（复用 OpinionManipulationPanel + repStore.manipulateOpinion）
 *   - flavor     → in-world 对话反馈占位（敬请期待），不接 store
 * NPC 台词数据在 data/news-npcs.json（不硬编码）。
 */
import { ref, computed } from 'vue'
import { useWalletStore } from '@/stores/walletStore'
import { useCaseStore } from '@/stores/caseStore'
import { useReputationStore } from '@/stores/reputationStore'
import { useExposureStore } from '@/stores/exposureStore'
import { useCommissionStore } from '@/stores/commissionStore'
import { OPINION_MANIPULATE_COST, OPINION_MANIPULATE_DELTA } from '@/data/balance'
import { newsNpcs, type NewsNpc, type NewsNpcOption } from '@/data/loader'
import type { OpinionDimension, CommissionReward } from '@/types'
import OpinionManipulationPanel from '@/components/reputation/OpinionManipulationPanel.vue'
import imgJudge from '@art/characters/Judge.png'
import imgEditor from '@art/characters/newspaper editor.png'
import imgJournalist from '@art/characters/female investigative journalist.png'
import imgTroll from '@art/characters/internet troll leader.png'
import sceneBgUrl from '@art/backgrounds/News Media Center.png'

defineEmits<{ returnToHub: [] }>()

// 场景背景图：绑定到根容器（点击「新闻媒体中心」后作为背景显示）
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(5, 5, 5, 0.4), rgba(5, 5, 5, 0.4)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const walletStore = useWalletStore()
const caseStore = useCaseStore()
const repStore = useReputationStore()
const expStore = useExposureStore()
const commissionStore = useCommissionStore()

// ── 立绘（key → import；缺图回退 emoji） ──────────
const PORTRAIT_MAP: Record<string, string> = {
  editor: imgEditor,
  journalist: imgJournalist,
  troll: imgTroll,
}
function npcPortrait(npc: NewsNpc): string | undefined {
  return npc.portrait ? PORTRAIT_MAP[npc.portrait] : undefined
}

// ── 本地交互状态 ───────────────────────────────
const activeIndex = ref(0)
const activeNpc = computed<NewsNpc | null>(() => newsNpcs[activeIndex.value] ?? null)

/** 当前 NPC 对话框文本：null = 显示开场白；非空 = flavor 回复 / 委托台词 */
const spokenText = ref<string | null>(null)
const mode = ref<'options' | 'commission'>('options')
const showOpinion = ref(false)

const dialogue = computed(() => spokenText.value ?? activeNpc.value?.dialogue ?? '')

/** news 节点的委托（接通 commissionStore） */
const newsCommissions = computed(() => commissionStore.atLocation('news'))

function focusCard(i: number) {
  if (i === activeIndex.value) return
  activeIndex.value = i
  spokenText.value = null
  mode.value = 'options'
}

function onOption(opt: NewsNpcOption) {
  if (opt.action === 'flavor') {
    spokenText.value = opt.reply ?? null
  } else if (opt.action === 'opinion') {
    showOpinion.value = true
  } else if (opt.action === 'commission') {
    mode.value = 'commission'
    spokenText.value =
      newsCommissions.value[0]?.desc ??
      '他摊摊手——最近没什么值得上头条的大案子。空手而来，可不像你的作风。'
  }
}

function backToOptions() {
  mode.value = 'options'
  spokenText.value = null
}

function caseTitle(caseId: number): string {
  return caseStore.getCase(caseId)?.title ?? `#${caseId}`
}

function rewardText(r: CommissionReward): string {
  switch (r.kind) {
    case 'money':
      return `💰 ${r.value} 元`
    case 'authority':
      return `⚖ 权威 +${r.value}`
    case 'stress':
      return `😌 压力 ${r.value}`
    case 'card':
      return `🃏 案件专属卡`
    case 'affinity':
      return `🤝 好感 +${r.value}`
    default:
      return '—'
  }
}

function onOpinionPush(dim: OpinionDimension, dir: 1 | -1) {
  if (walletStore.balance < OPINION_MANIPULATE_COST) return
  const delta = OPINION_MANIPULATE_DELTA * dir
  repStore.manipulateOpinion(dim, delta)
  walletStore.addTransaction(
    caseStore.currentMonth,
    -OPINION_MANIPULATE_COST,
    'bribe',
    `引导舆论：${dim} ${dir > 0 ? '+' : ''}${delta}`,
  )
  expStore.registerGreyOp('opinion_manipulate', 'media')
}
</script>

<template>
  <div class="news-stage" :style="sceneStyle">
    <!-- ── 顶部 HUD ── -->
    <header class="hud-layer">
      <div class="hud-left">
        <button class="back-btn" @click="$emit('returnToHub')"><span>⬅</span> 返回大厅</button>
        <div class="court-title">📢 媒体控制中心</div>
      </div>
      <div class="hud-stats">
        <span>资金: <strong>¥{{ walletStore.balance }}</strong></span>
        <span>权威: <strong>{{ repStore.authority }}</strong></span>
      </div>
    </header>

    <!-- ── 光影双页笔记本 ── -->
    <div class="scene-wrapper">
      <div class="book-container">
        <!-- 左页：法官区 -->
        <div class="book-page page-left">
          <div class="player-text-box">
            所有的舆论机器，无论黑白，最终都得为这座法庭服务。我只需在规则之内，攫取最大的那一份。
          </div>
          <div class="player-card">
            <div class="p-photo">
              <img :src="imgJudge" alt="法官阁下" class="portrait-img" />
            </div>
            <div class="p-name">法官阁下</div>
            <div class="p-role">最高法院</div>
          </div>
        </div>

        <!-- 右页：交互区 -->
        <div v-if="activeNpc" class="book-page page-right">
          <div class="interaction-core">
            <!-- NPC 堆叠 -->
            <div class="npc-stack">
              <div class="npc-card" :class="{ 'accent-red': activeNpc.accentRed }">
                <div class="npc-photo">
                  <img
                    v-if="npcPortrait(activeNpc)"
                    :src="npcPortrait(activeNpc)"
                    :alt="activeNpc.name"
                    class="portrait-img"
                  />
                  <span
                    v-else
                    :style="activeNpc.accentRed ? { color: 'var(--accent-red)' } : undefined"
                  >{{ activeNpc.photo }}</span>
                </div>
                <div class="npc-name">{{ activeNpc.name }}</div>
                <div class="npc-role">{{ activeNpc.role }}</div>
              </div>
              <div class="npc-text-box" :class="{ special: mode === 'commission' }">
                {{ dialogue }}
              </div>
            </div>

            <!-- 交互词条框 -->
            <div class="interactive-text-box" :class="{ special: mode === 'commission' }">
              <!-- 普通选项 -->
              <template v-if="mode === 'options'">
                <p v-for="(opt, i) in activeNpc.options" :key="i" :class="{ 'opt-gap': opt.special }">
                  {{ opt.prefix }}
                  <button
                    class="keyword-btn"
                    :class="{ special: opt.special }"
                    @click="onOption(opt)"
                  >
                    {{ opt.keyword }}
                  </button>
                  {{ opt.suffix }}
                </p>
              </template>

              <!-- 委托对话 -->
              <template v-else>
                <template v-if="newsCommissions.length">
                  <div v-for="c in newsCommissions" :key="c.id" class="cm-row">
                    <div class="cm-title">
                      「{{ c.title }}」· 要求判{{ c.side === '原告' ? '有罪' : '无罪' }}
                    </div>
                    <div class="cm-sub">关于「{{ caseTitle(c.caseId) }}」</div>
                    <div class="cm-foot">
                      <span class="cm-reward">报酬 {{ rewardText(c.reward) }}</span>
                      <button
                        v-if="!commissionStore.isAccepted(c.id)"
                        class="keyword-btn special"
                        @click="commissionStore.accept(c.id)"
                      >
                        接下委托
                      </button>
                      <button
                        v-else
                        class="keyword-btn"
                        @click="commissionStore.abandon(c.caseId)"
                      >
                        ✓ 已接 · 放弃
                      </button>
                    </div>
                  </div>
                </template>
                <p v-else>他摊了摊手——眼下没有值得操作的案子。</p>
                <p class="opt-gap">
                  谈完了，<button class="keyword-btn" @click="backToOptions">结束谈判</button>。
                </p>
              </template>
            </div>
          </div>

          <!-- 底部 NPC 队列 -->
          <div class="roster-zone">
            <div
              v-for="(npc, i) in newsNpcs"
              :key="npc.id"
              class="npc-card-small"
              :class="{ active: i === activeIndex }"
              @click="focusCard(i)"
            >
              <div class="n-s-photo">
                <img
                  v-if="npcPortrait(npc)"
                  :src="npcPortrait(npc)"
                  :alt="npc.name"
                  class="portrait-img"
                />
                <span
                  v-else
                  :style="npc.accentRed ? { color: 'var(--accent-red)' } : undefined"
                >{{ npc.photo }}</span>
              </div>
              <div class="n-s-name">{{ npc.name }}</div>
              <div class="n-s-role">{{ npc.role }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ── 引导舆论 modal（点水军头子「引导舆论」弹出） ── -->
    <div v-if="showOpinion" class="opinion-overlay" @click.self="showOpinion = false">
      <div class="opinion-modal">
        <div class="opinion-modal-head">
          <span>🦇 雇水军 · 引导舆论</span>
          <button class="modal-close" @click="showOpinion = false">✕</button>
        </div>
        <OpinionManipulationPanel
          :opinion="repStore.opinion"
          :wallet-balance="walletStore.balance"
          @push="onOpinionPush"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* ── 舞台 ── */
.news-stage {
  height: 100vh;
  width: 100%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--stage-black);
  color: var(--ink-black);
  font-family: var(--font-mono);
}

/* ── 顶部 HUD ── */
.hud-layer {
  height: var(--hud-height);
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  background: var(--paper-white);
  border-bottom: var(--border-thick);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.3);
  z-index: 100;
}
.hud-left {
  display: flex;
  align-items: center;
  gap: 24px;
}
.back-btn {
  background: var(--paper-white);
  border: var(--border-medium);
  border-bottom: 5px solid var(--ink-black);
  padding: 5px 15px;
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
  border-bottom: var(--border-medium);
  transform: translateY(3px);
  background: var(--paper-bg-deep);
}
.court-title {
  font-size: var(--font-size-xl);
  font-weight: 900;
  letter-spacing: 0.05em;
}
.hud-stats {
  display: flex;
  gap: 15px;
  font-size: var(--font-size-md);
  font-weight: bold;
  color: var(--ink-graphite);
  background: var(--paper-bg-deep);
  padding: 8px 15px;
  border: var(--border-medium);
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

/* ── 场景 ── */
.scene-wrapper {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 30px;
  position: relative;
  overflow: hidden;
}
.scene-wrapper::before {
  content: '';
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 50%, rgba(244, 241, 234, 0.15) 0%, transparent 70%);
  pointer-events: none;
}

/* ── 笔记本封面 ── */
.book-container {
  width: 100%;
  max-width: 1300px;
  height: 100%;
  max-height: 800px;
  background: var(--ink-black);
  position: relative;
  display: flex;
  padding: 15px;
  box-shadow: 0 0 50px rgba(0, 0, 0, 0.8), inset 0 0 0 2px rgba(255, 255, 255, 0.1);
}

/* ── 书页 ── */
.book-page {
  flex: 1;
  background: var(--paper-bg);
  position: relative;
  background-image: linear-gradient(rgba(17, 17, 17, 0.05) 1px, transparent 1px),
    linear-gradient(90deg, rgba(17, 17, 17, 0.05) 1px, transparent 1px);
  background-size: 30px 30px;
  padding: 40px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.book-page > * {
  position: relative;
  z-index: 10;
}

.page-left {
  align-items: center;
  justify-content: center;
  gap: 40px;
  border-right: 1px solid #dcdcdc;
  box-shadow: inset -25px 0 25px rgba(0, 0, 0, 0.06);
}
.page-left::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  background: linear-gradient(
    to right,
    rgba(0, 0, 0, 0.02) 0%,
    rgba(255, 255, 255, 0.7) 25%,
    rgba(0, 0, 0, 0) 60%,
    rgba(0, 0, 0, 0.15) 90%,
    rgba(0, 0, 0, 0.6) 100%
  );
  border-right: 1px solid rgba(0, 0, 0, 0.8);
}

.page-right {
  flex: 2.2;
}
.page-right::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  background: linear-gradient(
    to left,
    rgba(0, 0, 0, 0.02) 0%,
    rgba(255, 255, 255, 0.7) 25%,
    rgba(0, 0, 0, 0) 60%,
    rgba(0, 0, 0, 0.15) 90%,
    rgba(0, 0, 0, 0.6) 100%
  );
}

/* ── 左页：法官 ── */
.player-text-box {
  width: 80%;
  max-width: 300px;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 15px 20px;
  font-size: var(--font-size-lg);
  font-style: italic;
  font-weight: bold;
  text-align: justify;
  line-height: 1.6;
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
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
  padding: 10px;
}
.p-photo {
  flex: 1;
  border: var(--border-thin);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 40px;
  margin-bottom: 15px;
  overflow: hidden;
}

/* 立绘图：填满头像框，等比裁剪（emoji 回退时此类不生效） */
.portrait-img {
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
  font-weight: bold;
  background: var(--ink-black);
  color: var(--accent-gold);
  padding: 2px 8px;
  margin-top: 6px;
  align-self: center;
}

/* ── 右页：交互核心 ── */
.interaction-core {
  flex: 1;
  display: flex;
  gap: 40px;
  align-items: center;
  justify-content: center;
  margin-bottom: 30px;
  overflow-y: auto;
}
.npc-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
  align-items: center;
  width: 260px;
  flex-shrink: 0;
}
.npc-card {
  width: 220px;
  height: 300px;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 8px 8px 0 rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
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
  z-index: 20;
}
.npc-card.accent-red {
  border-color: var(--accent-red);
}
.npc-photo {
  flex: 1;
  border: var(--border-thin);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 50px;
  margin-bottom: 15px;
}
.npc-name {
  font-size: var(--font-size-xl);
  font-weight: 900;
  text-align: center;
}
.npc-role {
  font-size: var(--font-size-sm);
  font-weight: bold;
  color: var(--accent-gold-dark);
  margin-top: 4px;
  text-align: center;
  border-bottom: 1px dashed var(--accent-gold-dark);
  padding-bottom: 2px;
}
.npc-text-box {
  width: 100%;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 15px 20px;
  font-size: var(--font-size-md);
  font-style: italic;
  font-weight: bold;
  text-align: center;
  line-height: 1.5;
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  transition: var(--transition-base);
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
.npc-text-box.special {
  border-color: var(--accent-red);
  box-shadow: 6px 6px 0 rgba(193, 41, 46, 0.3);
}
.npc-text-box.special::before {
  border-bottom-color: var(--accent-red);
}

/* ── 交互词条框 ── */
.interactive-text-box {
  width: 350px;
  flex-shrink: 0;
  background: var(--paper-white);
  border: 3px solid var(--accent-gold-dark);
  padding: 20px 25px;
  font-size: var(--font-size-md);
  font-weight: bold;
  font-style: italic;
  line-height: 1.9;
  box-shadow: 6px 6px 0 rgba(197, 168, 128, 0.3);
  display: flex;
  flex-direction: column;
  justify-content: center;
  transition: var(--transition-base);
}
.interactive-text-box.special {
  border-color: var(--ink-black);
  box-shadow: 6px 6px 0 var(--ink-black);
}
.interactive-text-box .opt-gap {
  margin-top: 15px;
}

/* 词条按钮 */
.keyword-btn {
  font-family: inherit;
  font-weight: 900;
  font-style: normal;
  color: var(--ink-black);
  border: var(--border-medium);
  padding: 2px 6px;
  cursor: pointer;
  background: transparent;
  display: inline-block;
  line-height: 1.2;
  box-shadow: 2px 2px 0 #ccc;
  transition: var(--transition-fast);
  margin: 0 4px;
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

/* 委托行 */
.cm-row {
  border: var(--border-thin);
  background: var(--paper-bg);
  padding: 10px 12px;
  margin-bottom: 10px;
  font-style: normal;
}
.cm-title {
  font-weight: 900;
  font-size: var(--font-size-base);
}
.cm-sub {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin: 2px 0 8px;
}
.cm-foot {
  display: flex;
  align-items: center;
  gap: 10px;
}
.cm-reward {
  font-weight: 900;
  font-size: var(--font-size-sm);
  color: var(--accent-red);
  margin-right: auto;
}

/* ── 底部 NPC 队列 ── */
.roster-zone {
  display: flex;
  gap: 20px;
  padding-top: 20px;
  border-top: 2px dashed var(--ink-faint);
  overflow-x: auto;
  padding-bottom: 6px;
  justify-content: center;
  flex-shrink: 0;
}
.npc-card-small {
  width: 130px;
  height: 170px;
  background: var(--paper-white);
  border: var(--border-dashed);
  border-color: var(--ink-mute);
  display: flex;
  flex-direction: column;
  padding: 8px;
  position: relative;
  cursor: pointer;
  transition: var(--transition-bouncy);
  filter: grayscale(80%) opacity(0.7);
  flex-shrink: 0;
  box-shadow: 4px 4px 0 rgba(0, 0, 0, 0.1);
}
.npc-card-small::before {
  content: '';
  position: absolute;
  top: -6px;
  left: 50%;
  transform: translateX(-50%) rotate(2deg);
  width: 40px;
  height: 12px;
  background: rgba(0, 0, 0, 0.15);
  border: 1px solid rgba(0, 0, 0, 0.2);
  z-index: 10;
}
.npc-card-small:hover {
  filter: grayscale(10%) opacity(1);
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 rgba(0, 0, 0, 0.15);
}
.npc-card-small.active {
  border: 3px solid var(--accent-gold-dark);
  filter: grayscale(0%) opacity(1);
  transform: translateY(-5px);
  box-shadow: 6px 6px 0 var(--accent-gold-dark);
  cursor: default;
}
.npc-card-small.active::before {
  border-color: var(--accent-gold-dark);
}
.n-s-photo {
  flex: 1;
  border: 1px solid var(--ink-faint);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 24px;
  margin-bottom: 8px;
}
.n-s-name {
  font-size: var(--font-size-base);
  font-weight: 900;
  text-align: center;
}
.n-s-role {
  font-size: var(--font-size-xs);
  font-weight: bold;
  color: var(--ink-graphite);
  text-align: center;
  margin-top: 2px;
}

/* ── 引导舆论 modal ── */
.opinion-overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
}
.opinion-modal {
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: var(--shadow-card);
  padding: 18px 20px;
  width: 520px;
  max-width: calc(100vw - 40px);
}
.opinion-modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: var(--font-size-md);
  font-weight: 900;
  letter-spacing: 0.05em;
  padding-bottom: 10px;
  margin-bottom: 12px;
  border-bottom: var(--border-thick);
}
.modal-close {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  width: 26px;
  height: 26px;
  font-family: inherit;
  font-weight: 900;
  cursor: pointer;
}
.modal-close:hover {
  background: var(--accent-red);
}
</style>
