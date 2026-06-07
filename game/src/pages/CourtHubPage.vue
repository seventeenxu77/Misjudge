<script setup lang="ts">
/**
 * 最高法院 — 受理工作流（参考 input/法院大厅.html 重构）
 *
 * 布局（一屏不滚动）：
 *   顶部 HUD 60px
 *   ┌──────┬──────────────┬──────┐
 *   │ 待接 │  卷宗详情     │ 排期 │
 *   │ 卷宗 │  + 盖章受理   │ 剪贴 │
 *   │ 320  │   (flex 1)    │ 320  │
 *   └──────┴──────────────┴──────┘
 *   年度审理排期表（双轨甘特）160px
 */
import { computed, ref, watch } from 'vue'
import { useCaseStore } from '@/stores/caseStore'
import * as caseSys from '@/systems/case'
import { CASE_MAX_PARALLEL, JURY_SEATS_BY_DIFFICULTY } from '@/data/balance'
import type { ActiveCase, AttentionLevel, Case, CaseDifficulty, TrialRecord } from '@/types'
import sceneBgUrl from '@art/backgrounds/Supreme Court.png'
import JuryArrangeConsole from '@/components/jury/JuryArrangeConsole.vue'
import { playSfx } from '@/audio/sfx'

// 场景背景图：绑定到根容器（点击「最高法院」后作为背景显示）
const sceneStyle = {
  backgroundImage: `linear-gradient(rgba(244, 241, 234, 0.25), rgba(244, 241, 234, 0.25)), url("${sceneBgUrl}")`,
  backgroundSize: 'cover',
  backgroundPosition: 'center',
  backgroundRepeat: 'no-repeat',
}

const emit = defineEmits<{
  returnToHub: []
  startTrial: [caseId: number]
}>()

const caseStore = useCaseStore()

// 模板里全部直接走 caseStore.xxx —— 任何包一层（computed wrap 或 storeToRefs）
// 在 setup-store getter 上都遇到过订阅链路丢通知的边界 bug（症状：点击后右栏/甘特图首屏不更新，
// 重进组件才出现）。直接访问 Pinia proxy 是最稳的，render effect 第一次就建立订阅。

// ─── 选中的待接卷宗 ───
const selectedId = ref<number | null>(null)
watch(
  () => caseStore.pendingCases,
  (list) => {
    if (!list.some((c) => c.id === selectedId.value)) {
      selectedId.value = list[0]?.id ?? null
    }
  },
  { immediate: true, deep: true },
)
const selectedCase = computed<Case | null>(
  () => caseStore.pendingCases.find((c) => c.id === selectedId.value) ?? null,
)

// ─── 受理校验 + 冲突提示 ───
const acceptValidation = computed(() =>
  selectedCase.value
    ? caseSys.canAcceptNewCase(caseStore.activeCases, selectedCase.value)
    : { allowed: false, reason: '当前无可受理卷宗' },
)
const showConflict = ref(false)
watch(selectedId, () => {
  showConflict.value = false
})

function acceptCurrent(): void {
  if (!selectedCase.value) return
  if (!acceptValidation.value.allowed) {
    showConflict.value = true
    playSfx('no') // [音效] 受理被拒（排期冲突）
    return
  }
  caseStore.acceptPendingCase(selectedCase.value.id)
}

// ─── 庭前布阵（开庭前一步：先布阵，确认后才真正开庭） ───
const arrangingCase = ref<Case | null>(null)
function onEnterCourt(c: Case): void {
  arrangingCase.value = c
}
function onArrangeConfirm(): void {
  const c = arrangingCase.value
  arrangingCase.value = null
  if (c) emit('startTrial', c.id)
}
/** 陪审团难度预估（敌方 / 我方上限 / 总席）—— 接案 / 开庭前的难度预判。 */
function juryEstimate(c: Case): { enemy: number; seats: number; mine: number } {
  const enemy = c.enemyJury?.length ?? 0
  const seats = c.jurySeats ?? JURY_SEATS_BY_DIFFICULTY[c.difficulty] ?? 12
  return { enemy, seats, mine: Math.max(0, seats - enemy) }
}

// ─── 文案 / 标签格式化 ───
function attentionLabel(level: AttentionLevel): string {
  switch (level) {
    case 'low':
      return '一般'
    case 'medium':
      return '较高'
    case 'high':
      return '极高'
    case 'critical':
      return '全网直播'
    default:
      return ''
  }
}
function attentionColor(level: AttentionLevel): string {
  return level === 'critical' || level === 'high'
    ? 'var(--accent-red)'
    : 'var(--ink-graphite)'
}

function difficultyTag(d: CaseDifficulty): { label: string; cls: string } {
  switch (d) {
    case 'normal':
      return { label: '普通', cls: 'tag-normal' }
    case 'medium':
      return { label: '重大', cls: 'tag-major' }
    case 'boss':
      return { label: '绝密', cls: 'tag-boss' }
  }
}

function deadlineText(c: Case): string {
  const diff = c.deadlineMonth - caseStore.currentMonth
  if (diff < 0) return `已逾期 ${-diff} 月`
  if (diff === 0) return `本月底截止 (刻不容缓)`
  return `${c.deadlineMonth} 月截止 (剩 ${diff} 月)`
}

function opinionText(c: Case): string {
  if (c.expectedOpinion === 'guilty') {
    return `${c.opinionStrength}% 认为有罪`
  }
  return `${100 - c.opinionStrength}% 同情被告`
}

function caseStamp(d: CaseDifficulty): { html: string; color: string } {
  switch (d) {
    case 'boss':
      return { html: 'TOP SECRET<br>BOSS CASE', color: 'var(--accent-red)' }
    case 'medium':
      return { html: 'ATTENTION<br>MAJOR CASE', color: 'var(--accent-amber)' }
    case 'normal':
      return { html: 'STANDARD<br>CASE FILE', color: 'var(--ink-mute)' }
  }
}

// ─── 甘特图 row 分配（贪心，最多 2 轨） ───
interface GanttBlock {
  caseId: number
  title: string
  startMonth: number
  span: number
  row: 1 | 2
  difficulty: CaseDifficulty
}
const ganttBlocks = computed<GanttBlock[]>(() => {
  const blocks: GanttBlock[] = []
  const occ: boolean[][] = [
    new Array(13).fill(false),
    new Array(13).fill(false),
  ]
  const sorted = caseStore.activeCases
    .map((ac) => ({
      caseId: ac.case.id,
      title: ac.case.title,
      startMonth: ac.scheduledTrialMonths[0] ?? caseStore.currentMonth,
      span: ac.case.durationMonths,
      difficulty: ac.case.difficulty,
    }))
    .sort((a, b) => a.startMonth - b.startMonth)

  for (const b of sorted) {
    let placed = false
    for (let r = 0; r < 2; r++) {
      let fit = true
      for (let m = b.startMonth; m < b.startMonth + b.span && m <= 12; m++) {
        if (occ[r][m]) {
          fit = false
          break
        }
      }
      if (fit) {
        for (let m = b.startMonth; m < b.startMonth + b.span && m <= 12; m++) {
          occ[r][m] = true
        }
        blocks.push({ ...b, row: (r + 1) as 1 | 2 })
        placed = true
        break
      }
    }
    if (!placed) {
      blocks.push({ ...b, row: 2 })
    }
  }
  return blocks
})

const hasDualTrack = computed(() => ganttBlocks.value.some((b) => b.row === 2))

// ─── 剪贴板辅助 ───
function trialProgress(ac: ActiveCase): string {
  const n = ac.completedTrials.length + 1
  return `第 ${n} / ${ac.case.durationMonths} 次庭审`
}
function priorTrialText(t: TrialRecord): string {
  return `M${t.trialMonth} ${
    t.verdict === 'guilty' ? '有罪' : '无罪'
  } ${t.guiltyVotes}:${t.innocentVotes}`
}
</script>

<template>
  <div class="court-hub" :style="sceneStyle">
    <!-- 顶部 HUD -->
    <header class="hub-hud">
      <div class="hud-left">
        <button class="back-btn" @click="emit('returnToHub')">
          ⬅ 返回大厅
        </button>
        <div class="court-title">
          🏛 最高法院
          <span class="title-sep">|</span>
          <span class="title-sub">机密档案室</span>
        </div>
      </div>
      <div class="hud-stats">
        <span>📅 第 {{ caseStore.currentMonth }} 月</span>
        <span>排期 {{ caseStore.activeCases.length }} / {{ CASE_MAX_PARALLEL }}</span>
        <span>待审 {{ caseStore.currentMonthPendingTrials.length }}</span>
        <span>已结 {{ caseStore.completedCases.length }}</span>
      </div>
    </header>

    <!-- 三栏工作流 -->
    <div class="workflow-stage">
      <!-- 左：待接卷宗 -->
      <aside class="inbox-zone">
        <div class="zone-header">
          <span>📁 待接卷宗</span>
          <span class="inbox-count">共 {{ caseStore.pendingCases.length }} 份</span>
        </div>
        <div class="folder-list">
          <div
            v-for="c in caseStore.pendingCases"
            :key="c.id"
            class="folder-item"
            :class="[`folder-${c.difficulty}`, { active: c.id === selectedId }]"
            @click="selectedId = c.id"
          >
            <div class="folder-top">
              <span class="f-id">#{{ c.id }} 档案</span>
              <div class="f-tags">
                <span class="f-tag" :class="difficultyTag(c.difficulty).cls">
                  {{ difficultyTag(c.difficulty).label }}
                </span>
                <span class="f-tag tag-time">耗时 {{ c.durationMonths }}月</span>
              </div>
            </div>
            <div class="folder-title">{{ c.title }}</div>
            <div class="folder-meta">
              <span class="folder-attention" :style="{ color: attentionColor(c.attentionLevel) }">
                ● {{ attentionLabel(c.attentionLevel) }}
              </span>
              <span class="folder-deadline">{{ deadlineText(c) }}</span>
            </div>
          </div>
          <div v-if="caseStore.pendingCases.length === 0" class="empty-folders">
            （暂无待接卷宗）
          </div>
        </div>
      </aside>

      <!-- 中：卷宗详情 -->
      <main class="dossier-zone">
        <div v-if="selectedCase" :key="selectedCase.id" class="dossier-paper">
          <div class="paperclip"></div>
          <div
            class="case-stamp"
            :style="{
              color: caseStamp(selectedCase.difficulty).color,
              borderColor: caseStamp(selectedCase.difficulty).color,
            }"
            v-html="caseStamp(selectedCase.difficulty).html"
          ></div>

          <header class="d-header">
            <div class="d-sup">最高法庭 / 卷宗编号 #{{ selectedCase.id }}</div>
            <div class="d-title">{{ selectedCase.title }}</div>
            <div class="d-deadline">{{ deadlineText(selectedCase) }}</div>
          </header>

          <div class="d-parties">
            <div class="party-card plaintiff">
              <div class="tape"></div>
              <div class="party-avatar">{{ selectedCase.plaintiff.avatar }}</div>
              <div class="party-info">
                <div class="party-role">原告方 (Prosecution)</div>
                <div class="party-name">{{ selectedCase.plaintiff.name }}</div>
              </div>
            </div>
            <div class="party-card defendant">
              <div class="tape"></div>
              <div class="party-avatar">{{ selectedCase.defendant.avatar }}</div>
              <div class="party-info">
                <div class="party-role">被告方 (Defendant)</div>
                <div class="party-name">{{ selectedCase.defendant.name }}</div>
              </div>
            </div>
          </div>

          <div class="d-body">
            <div class="d-row">
              <div class="d-label">案情记录</div>
              <div class="d-desc">
                <strong>事实</strong>{{ selectedCase.description }}
              </div>
            </div>
            <div class="d-row">
              <div class="d-label">起诉罪名</div>
              <div>
                <span class="d-charges">{{ selectedCase.charges.join(' / ') }}</span>
              </div>
            </div>
            <div class="d-row">
              <div class="d-label">陪审团预估</div>
              <div class="jury-estimate">
                共 <strong>{{ juryEstimate(selectedCase).seats }}</strong> 席 ·
                敌方 <strong class="est-enemy">{{ juryEstimate(selectedCase).enemy }}</strong> 人 ·
                我方上限 <strong class="est-mine">{{ juryEstimate(selectedCase).mine }}</strong> 席
              </div>
            </div>
          </div>

          <div class="d-rewards">
            <div class="opinion-zone">
              <div class="op-title">社会舆论态势</div>
              <div class="op-stat">
                <span>
                  关注度:
                  <strong :style="{ color: attentionColor(selectedCase.attentionLevel) }">
                    {{ attentionLabel(selectedCase.attentionLevel) }}
                  </strong>
                </span>
                <span>风向: <strong>{{ opinionText(selectedCase) }}</strong></span>
              </div>
              <div class="op-bar">
                <div
                  class="op-fill"
                  :style="{ width: `${selectedCase.opinionStrength}%` }"
                ></div>
              </div>
            </div>
            <div class="r-box">
              <div class="r-label">基础受理费</div>
              <div class="r-val">¥ {{ selectedCase.baseSalary }}</div>
            </div>
            <div class="r-box">
              <div class="r-label">顺民意奖金</div>
              <div class="r-val">+¥ {{ selectedCase.performanceBonusOnWin }}</div>
            </div>
          </div>

          <div class="stamp-btn-container">
            <button
              class="stamp-btn"
              :class="{ disabled: !acceptValidation.allowed }"
              :disabled="!acceptValidation.allowed"
              @click="acceptCurrent"
            >
              盖章受理
            </button>
            <div
              v-if="showConflict && acceptValidation.reason"
              class="conflict-error"
            >
              {{ acceptValidation.reason }}
            </div>
            <div
              v-else-if="!acceptValidation.allowed && acceptValidation.reason"
              class="stamp-hint warn"
            >
              {{ acceptValidation.reason }}
            </div>
            <div v-else class="stamp-hint">
              点击受理后，该案件将进入下方排期日历，无法撤销。
            </div>
          </div>
        </div>

        <div v-else class="dossier-empty">
          <div class="empty-icon">📂</div>
          <p>暂无待审卷宗</p>
          <p class="empty-sub">推进月份开启新案件，或前往法庭审理已受理案件</p>
        </div>
      </main>

      <!-- 右：剪贴板（本月排期 + 已审快照） -->
      <aside class="docket-zone">
        <div class="clipboard-board">
          <div class="metal-clip"></div>
          <div class="docket-header">
            📌 本月排期 ({{ caseStore.currentMonthPendingTrials.length + caseStore.currentMonthDoneTrials.length }})
          </div>
          <div class="docket-list">
            <template
              v-if="caseStore.currentMonthPendingTrials.length === 0 && caseStore.currentMonthDoneTrials.length === 0"
            >
              <div class="empty-docket">
                （桌面为空。<br />请从左侧选择卷宗并盖章受理。）
              </div>
            </template>
            <template v-else>
              <div v-if="caseStore.currentMonthPendingTrials.length > 0" class="docket-section">
                <div class="docket-sub">⚖ 待开庭</div>
                <div
                  v-for="ac in caseStore.currentMonthPendingTrials"
                  :key="`p-${ac.case.id}`"
                  class="docket-item"
                  :style="{
                    borderLeftColor: ac.case.uiColor ?? 'var(--accent-red)',
                  }"
                >
                  <div class="d-item-title">
                    #{{ ac.case.id }} {{ ac.case.title }}
                  </div>
                  <div class="d-item-status">
                    {{ trialProgress(ac) }}
                    <template v-if="ac.completedTrials.length > 0">
                      · 已审：
                      <span
                        v-for="(t, i) in ac.completedTrials"
                        :key="i"
                        class="prior-trial"
                        :class="t.verdict"
                      >
                        [{{ priorTrialText(t) }}]
                      </span>
                    </template>
                  </div>
                  <div class="d-item-jury">
                    陪审团 敌 {{ juryEstimate(ac.case).enemy }} / 共 {{ juryEstimate(ac.case).seats }} 席
                  </div>
                  <button
                    class="enter-court-btn"
                    @click="onEnterCourt(ac.case)"
                  >
                    前往布阵开庭 ➔
                  </button>
                </div>
              </div>

              <div v-if="caseStore.currentMonthDoneTrials.length > 0" class="docket-section">
                <div class="docket-sub">✓ 本月已审</div>
                <div
                  v-for="ac in caseStore.currentMonthDoneTrials"
                  :key="`d-${ac.case.id}`"
                  class="docket-item done"
                >
                  <div class="d-item-title">
                    #{{ ac.case.id }} {{ ac.case.title }}
                  </div>
                  <div
                    v-for="t in ac.completedTrials.filter(
                      (tt) => tt.trialMonth === caseStore.currentMonth,
                    )"
                    :key="t.trialMonth"
                    class="d-item-status done-result"
                    :class="t.verdict"
                  >
                    本月 {{ priorTrialText(t) }}
                  </div>
                </div>
              </div>
            </template>
          </div>
        </div>
      </aside>
    </div>

    <!-- 底部：年度审理排期表（双轨甘特） -->
    <footer class="calendar-footer">
      <div class="cal-title-bar">
        <span>📅 年度审理排期表（双轨制）</span>
        <span class="cal-load-status" :class="{ saturated: hasDualTrack }">
          当前负载: {{ hasDualTrack ? '满负荷 (双轨运行)' : '正常 (单轨)' }}
        </span>
      </div>
      <div class="gantt-grid">
        <div
          v-for="m in 12"
          :key="`head-${m}`"
          class="month-col-head"
          :class="{ current: m === caseStore.currentMonth }"
          :style="{ gridColumn: m, gridRow: 1 }"
        >
          {{ m }}月{{ m === caseStore.currentMonth ? '（今）' : '' }}
        </div>
        <div
          v-for="m in 11"
          :key="`bg-${m}`"
          class="grid-bg-line"
          :style="{ gridColumn: m }"
        ></div>
        <div class="track-bg" :style="{ gridRow: 2 }"></div>
        <div class="track-bg" :style="{ gridRow: 3 }"></div>
        <div
          v-for="b in ganttBlocks"
          :key="`g-${b.caseId}`"
          class="gantt-block"
          :class="`gantt-${b.difficulty}`"
          :style="{
            gridColumn: `${b.startMonth} / span ${b.span}`,
            gridRow: b.row + 1,
          }"
          :title="`#${b.caseId} ${b.title} (M${b.startMonth} 起 共 ${b.span} 月)`"
        >
          #{{ b.caseId }} {{ b.title }}
        </div>
      </div>
    </footer>

    <!-- 庭前布阵（开庭前一步） -->
    <JuryArrangeConsole
      v-if="arrangingCase"
      :case-data="arrangingCase"
      @confirm="onArrangeConfirm"
      @close="arrangingCase = null"
    />
  </div>
</template>

<style scoped>
/* ─────────────────────────────────────────────
 * 容器：全屏 flex column
 * ───────────────────────────────────────────── */
.court-hub {
  width: 100%;
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--paper-bg);
  color: var(--ink-black);
  font-family: var(--font-mono);
  overflow: hidden;
}
.jury-estimate {
  font-size: var(--font-size-base);
}
.jury-estimate strong {
  font-weight: 900;
}
.est-enemy {
  color: var(--accent-red);
}
.est-mine {
  color: var(--accent-green-dark);
}
.d-item-jury {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  margin: 4px 0 6px;
  font-weight: var(--font-weight-bold);
}

/* ─────────────────────────────────────────────
 * 顶部 HUD
 * ───────────────────────────────────────────── */
.hub-hud {
  height: 60px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0 20px;
  border-bottom: var(--border-thick);
  background: var(--paper-white);
  flex-shrink: 0;
  z-index: 50;
}
.hud-left {
  display: flex;
  align-items: center;
  gap: 30px;
}
.back-btn {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 10px 20px;
  font-family: inherit;
  font-weight: 900;
  font-size: var(--font-size-lg);
  cursor: pointer;
  box-shadow: var(--shadow-card);
  letter-spacing: 0.05em;
  transition: all var(--transition-fast);
}
.back-btn:hover {
  background: var(--accent-red-dark);
}
.back-btn:active {
  transform: translate(2px, 2px);
  box-shadow: var(--shadow-pressed);
}
.court-title {
  font-size: var(--font-size-xl);
  font-weight: 900;
  display: flex;
  align-items: center;
  gap: 10px;
}
.title-sep {
  color: var(--ink-faint);
}
.title-sub {
  font-size: var(--font-size-md);
  color: var(--ink-graphite);
}
.hud-stats {
  display: flex;
  gap: 16px;
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.hud-stats span {
  border-left: 1px solid var(--ink-faint);
  padding-left: 16px;
}
.hud-stats span:first-child {
  border-left: none;
}

/* ─────────────────────────────────────────────
 * 三栏工作流
 * ───────────────────────────────────────────── */
.workflow-stage {
  flex: 1;
  display: flex;
  padding: 20px;
  gap: 20px;
  overflow: hidden;
  min-height: 0;
}

/* ─── 左：待接卷宗 ─── */
.inbox-zone {
  width: 320px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 6px 6px 0 var(--ink-black);
}
.zone-header {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 12px 15px;
  font-size: var(--font-size-lg);
  font-weight: 900;
  display: flex;
  justify-content: space-between;
  align-items: center;
  letter-spacing: 0.08em;
}
.inbox-count {
  font-size: var(--font-size-md);
  background: var(--paper-white);
  color: var(--ink-black);
  padding: 2px 10px;
  border-radius: 10px;
  letter-spacing: 0;
}
.folder-list {
  flex: 1;
  overflow-y: auto;
  padding: 15px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  background: var(--paper-bg);
}
.folder-item {
  border: var(--border-medium);
  background: var(--paper-white);
  padding: 12px;
  cursor: pointer;
  position: relative;
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}
.folder-item:hover:not(.active) {
  transform: translateX(4px);
}
.folder-item.active {
  border-width: 3px;
  border-color: var(--accent-red);
  box-shadow: 4px 4px 0 var(--accent-red);
  transform: translateX(10px);
  z-index: 2;
}
.folder-medium {
  background: var(--paper-bg-deep);
}
.folder-boss {
  border-color: var(--accent-red);
  background: var(--accent-red-light);
}
.folder-boss .f-id {
  color: var(--accent-red);
}
.folder-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.f-id {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
}
.f-tags {
  display: flex;
  gap: 4px;
}
.f-tag {
  font-size: var(--font-size-xs);
  border: 1px solid var(--ink-black);
  padding: 1px 6px;
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.04em;
}
.tag-normal {
  color: var(--ink-graphite);
  border-color: var(--ink-faint);
}
.tag-major {
  color: var(--accent-amber);
  border-color: var(--accent-amber);
}
.tag-boss {
  background: var(--accent-red);
  color: var(--paper-white);
  border-color: var(--accent-red);
}
.tag-time {
  color: var(--ink-graphite);
  border-color: var(--ink-faint);
}
.folder-title {
  font-size: var(--font-size-md);
  font-weight: 900;
  margin-bottom: 6px;
}
.folder-meta {
  display: flex;
  justify-content: space-between;
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.folder-attention {
  letter-spacing: 0.05em;
}
.folder-deadline {
  font-style: italic;
}
.empty-folders {
  text-align: center;
  color: var(--ink-mute);
  font-style: italic;
  padding: 20px;
  font-size: var(--font-size-base);
}

/* ─── 中：卷宗详情 ─── */
.dossier-zone {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  min-width: 0;
}
.dossier-paper {
  width: 100%;
  max-width: 720px;
  background: var(--paper-white);
  border: var(--border-thick);
  padding: 36px 36px 28px;
  box-shadow: 12px 12px 0 rgba(0, 0, 0, 0.1);
  transform: rotate(-0.8deg);
  position: relative;
  animation: paper-in 0.22s ease-out;
  max-height: 100%;
  overflow-y: auto;
}
@keyframes paper-in {
  from {
    opacity: 0;
    transform: translateY(-10px) rotate(-0.8deg);
  }
  to {
    opacity: 1;
    transform: translateY(0) rotate(-0.8deg);
  }
}
.paperclip {
  position: absolute;
  top: -14px;
  left: 36px;
  width: 14px;
  height: 38px;
  border: 3px solid var(--ink-black);
  border-radius: 10px;
  background: transparent;
}
.case-stamp {
  position: absolute;
  top: 26px;
  right: 26px;
  border: 4px solid var(--ink-black);
  font-size: var(--font-size-xl);
  font-weight: 900;
  padding: 5px 15px;
  transform: rotate(12deg);
  opacity: 0.85;
  letter-spacing: 2px;
  text-align: center;
  line-height: 1.2;
}

.d-header {
  border-bottom: var(--border-thick);
  padding-bottom: 12px;
  margin-bottom: 18px;
}
.d-sup {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  letter-spacing: 2px;
  margin-bottom: 4px;
}
.d-title {
  font-size: var(--font-size-2xl);
  font-weight: 900;
}
.d-deadline {
  font-family: var(--font-mono);
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  color: var(--accent-red);
  border: 2px solid var(--accent-red);
  padding: 4px 10px;
  display: inline-block;
  margin-top: 8px;
}

.d-parties {
  display: flex;
  gap: 18px;
  margin-bottom: 18px;
}
.party-card {
  flex: 1;
  border: var(--border-medium);
  background: var(--paper-bg);
  padding: 10px;
  box-shadow: var(--shadow-sm);
  display: flex;
  align-items: center;
  gap: 14px;
  position: relative;
}
.tape {
  position: absolute;
  top: -5px;
  left: 50%;
  transform: translateX(-50%) rotate(-3deg);
  width: 40px;
  height: 12px;
  background: rgba(0, 0, 0, 0.08);
  border: 1px solid rgba(0, 0, 0, 0.15);
}
.party-card.plaintiff .tape {
  transform: translateX(-50%) rotate(3deg);
}
.party-avatar {
  width: 56px;
  height: 56px;
  border: var(--border-medium);
  background: var(--paper-white);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 26px;
  flex-shrink: 0;
  box-shadow: 2px 2px 0 var(--ink-black);
}
.party-info {
  flex: 1;
  min-width: 0;
}
.party-role {
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  border-bottom: 1px solid var(--ink-faint);
  display: inline-block;
  padding-bottom: 2px;
  margin-bottom: 3px;
}
.party-name {
  font-size: var(--font-size-md);
  font-weight: 900;
}

.d-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: var(--font-size-base);
  line-height: 1.55;
}
.d-row {
  display: flex;
  align-items: flex-start;
  gap: 14px;
}
.d-label {
  font-weight: 900;
  width: 70px;
  flex-shrink: 0;
  border-right: 2px solid var(--ink-black);
  font-size: var(--font-size-md);
  letter-spacing: 0.05em;
}
.d-desc {
  background: var(--paper-bg);
  padding: 12px;
  border: 1px dashed var(--ink-black);
  font-family: var(--font-mono);
  flex: 1;
}
.d-desc strong {
  background: var(--paper-bg-deep);
  color: var(--ink-black);
  border-radius: 4px;
  padding: 1px 6px;
  margin-right: 8px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  display: inline-block;
}
.d-charges {
  font-weight: 900;
  font-size: var(--font-size-md);
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 4px 10px;
  display: inline-block;
  letter-spacing: 0.05em;
}

.d-rewards {
  margin-top: 16px;
  padding: 12px;
  border: 1px solid var(--ink-faint);
  background: var(--paper-bg-deep);
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}
.opinion-zone {
  flex: 1;
  border-right: 2px dashed var(--ink-faint);
  padding-right: 14px;
}
.op-title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  margin-bottom: 5px;
  letter-spacing: 0.05em;
}
.op-stat {
  font-size: var(--font-size-base);
  margin-bottom: 5px;
  display: flex;
  justify-content: space-between;
  gap: 8px;
}
.op-stat strong {
  font-weight: 900;
}
.op-bar {
  width: 100%;
  height: 8px;
  background: var(--paper-white);
  border: 1px solid var(--ink-black);
  position: relative;
}
.op-fill {
  height: 100%;
  background: var(--accent-red);
}
.r-box {
  text-align: center;
  width: 92px;
  flex-shrink: 0;
}
.r-label {
  font-size: var(--font-size-xs);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.r-val {
  font-size: var(--font-size-lg);
  font-weight: 900;
  margin-top: 4px;
}

.stamp-btn-container {
  text-align: center;
  margin-top: 22px;
  position: relative;
}
.stamp-btn {
  background: transparent;
  color: var(--ink-black);
  border: 6px solid var(--ink-black);
  padding: 14px 46px;
  font-size: var(--font-size-2xl);
  font-weight: 900;
  cursor: pointer;
  text-transform: uppercase;
  letter-spacing: 5px;
  transition: all var(--transition-fast);
  box-shadow: 8px 8px 0 rgba(0, 0, 0, 0.1);
  transform: rotate(-2deg);
  font-family: inherit;
}
.stamp-btn:hover:not(.disabled) {
  background: var(--ink-black);
  color: var(--paper-white);
  transform: rotate(0deg) scale(1.04);
}
.stamp-btn:active:not(.disabled) {
  transform: scale(0.96);
  box-shadow: none;
}
.stamp-btn.disabled {
  border-color: var(--ink-faint);
  color: var(--ink-faint);
  cursor: not-allowed;
  opacity: 0.6;
}
.conflict-error {
  margin-top: 12px;
  color: var(--paper-white);
  background: var(--accent-red);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
  padding: 6px 16px;
  display: inline-block;
}
.stamp-hint {
  margin-top: 12px;
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.stamp-hint.warn {
  color: var(--accent-red);
}

.dossier-empty {
  text-align: center;
  color: var(--ink-mute);
}
.empty-icon {
  font-size: 64px;
  opacity: 0.4;
  margin-bottom: 12px;
}
.dossier-empty p {
  font-size: var(--font-size-md);
  font-weight: var(--font-weight-bold);
  margin: 4px 0;
}
.dossier-empty .empty-sub {
  font-size: var(--font-size-base);
  font-style: italic;
  font-weight: var(--font-weight-normal);
}

/* ─── 右：剪贴板 ─── */
.docket-zone {
  width: 320px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding-top: 18px;
  position: relative;
}
.clipboard-board {
  flex: 1;
  background: var(--paper-white);
  border: var(--border-thick);
  box-shadow: 6px 6px 0 var(--ink-black);
  display: flex;
  flex-direction: column;
  position: relative;
}
.metal-clip {
  position: absolute;
  top: -18px;
  left: 50%;
  transform: translateX(-50%);
  width: 110px;
  height: 32px;
  background: var(--ink-faint);
  border: var(--border-thick);
  border-radius: 5px 5px 0 0;
  z-index: 10;
}
.metal-clip::after {
  content: '';
  position: absolute;
  top: 8px;
  left: 50%;
  transform: translateX(-50%);
  width: 14px;
  height: 14px;
  background: var(--paper-bg);
  border: 2px solid var(--ink-black);
  border-radius: 50%;
}
.docket-header {
  padding: 28px 18px 12px;
  font-size: var(--font-size-lg);
  font-weight: 900;
  border-bottom: var(--border-medium);
  text-align: center;
  letter-spacing: 0.05em;
}
.docket-list {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.docket-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.docket-sub {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--ink-graphite);
  letter-spacing: 0.1em;
  padding-bottom: 4px;
  border-bottom: 1px dashed var(--ink-faint);
}
.docket-item {
  border: var(--border-medium);
  background: var(--paper-white);
  border-left: 6px solid var(--accent-red);
  box-shadow: var(--shadow-sm);
  padding: 12px;
}
.docket-item.done {
  background: var(--paper-bg-deep);
  border-left-color: var(--ink-graphite);
  opacity: 0.85;
}
.d-item-title {
  font-size: var(--font-size-md);
  font-weight: 900;
  margin-bottom: 5px;
}
.d-item-status {
  font-size: var(--font-size-sm);
  color: var(--ink-graphite);
  margin-bottom: 10px;
}
.d-item-status.done-result {
  margin-bottom: 0;
  font-weight: var(--font-weight-bold);
}
.d-item-status.done-result.guilty {
  color: var(--accent-red);
}
.d-item-status.done-result.innocent {
  color: var(--accent-green);
}
.prior-trial.guilty {
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
}
.prior-trial.innocent {
  color: var(--accent-green);
  font-weight: var(--font-weight-bold);
}
.enter-court-btn {
  width: 100%;
  background: var(--accent-red);
  color: var(--paper-white);
  border: var(--border-medium);
  padding: 10px;
  font-weight: var(--font-weight-bold);
  font-family: inherit;
  cursor: pointer;
  box-shadow: 2px 2px 0 var(--ink-black);
  transition: all var(--transition-fast);
  font-size: var(--font-size-base);
  letter-spacing: 0.05em;
}
.enter-court-btn:hover {
  background: var(--accent-red-dark);
}
.enter-court-btn:active {
  transform: translate(2px, 2px);
  box-shadow: none;
}
.empty-docket {
  text-align: center;
  color: var(--ink-mute);
  font-size: var(--font-size-sm);
  font-style: italic;
  margin-top: 30px;
  line-height: 1.6;
}

/* ─────────────────────────────────────────────
 * 底部：年度排期甘特图
 * ───────────────────────────────────────────── */
.calendar-footer {
  height: 160px;
  border-top: var(--border-thick);
  background: var(--paper-bg);
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  padding: 14px 20px;
  box-shadow: 0 -5px 15px rgba(0, 0, 0, 0.04);
}
.cal-title-bar {
  font-weight: 900;
  font-size: var(--font-size-md);
  border-bottom: var(--border-medium);
  padding-bottom: 6px;
  margin-bottom: 8px;
  display: flex;
  justify-content: space-between;
  letter-spacing: 0.05em;
}
.cal-load-status {
  color: var(--ink-graphite);
  font-weight: var(--font-weight-bold);
}
.cal-load-status.saturated {
  color: var(--accent-red);
}
.gantt-grid {
  display: grid;
  grid-template-columns: repeat(12, 1fr);
  grid-template-rows: 20px 32px 32px;
  gap: 6px 8px;
  width: 100%;
  position: relative;
}
.month-col-head {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  text-align: center;
  border-bottom: 2px solid var(--ink-black);
  padding-bottom: 3px;
  color: var(--ink-graphite);
  z-index: 5;
}
.month-col-head.current {
  color: var(--ink-black);
  border-bottom: 4px solid var(--accent-red);
}
.grid-bg-line {
  grid-row: 1 / 4;
  border-right: 1px dashed var(--ink-faint);
  pointer-events: none;
  z-index: 0;
}
.track-bg {
  grid-column: 1 / 13;
  background: rgba(0, 0, 0, 0.03);
  border: 1px solid rgba(0, 0, 0, 0.05);
  border-radius: 4px;
  z-index: 0;
}
.gantt-block {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  padding: 0 10px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  color: var(--paper-white);
  border-radius: 4px;
  border: 1px solid rgba(0, 0, 0, 0.3);
  margin: 0 2px;
  z-index: 4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: 2px 2px 0 rgba(0, 0, 0, 0.1);
  animation: pop-in 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275);
  cursor: default;
}
@keyframes pop-in {
  from {
    transform: scaleX(0.5);
    opacity: 0;
  }
  to {
    transform: scaleX(1);
    opacity: 1;
  }
}
.gantt-boss {
  background: var(--accent-red);
}
.gantt-medium {
  background: var(--accent-amber);
}
.gantt-normal {
  background: var(--ink-black);
}
</style>
