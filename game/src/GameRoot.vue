<script setup lang="ts">
/**
 * 游戏主体（原 App.vue）—— 资源预加载完成后由 App.vue 编排层挂载。
 *
 * 顶层视图切换 — H1 路由扩展。
 *
 * view 类型：
 *   'hub'         — 月度大厅（地图驱动）
 *   'trial'       — 庭审（CourtPage）
 *   'trial-v2'    — [V2-TEMP] 庭审 2.0 四阶段骨架（CourtPageV2，并存测试）
 *   'court-hub'   — 最高法院（案件列表 + 受理）
 *   'prison'      — 附属监狱
 *   'hospital'    — 市立医院
 *   'blackmarket' — 地下盘口
 *   'jury'        — 陪审团事务所
 *   'news'        — 新闻媒体中心
 *   'residence'   — 法官宅邸
 *
 * 全局覆盖层（按优先级从高到低）：
 *   1. EndingScreen  — healthStore.isDead 或 endingStore.current 时显示，覆盖一切
 *   2. HeartAttackEvent — lastHeartAttack 非 null 且未死时显示
 */
import { onMounted, ref, watch } from 'vue'
import * as orchestrator from '@/stores/orchestrator'
import { setBgmScene, unlockBgm } from '@/audio/bgm'
import { useHealthStore } from '@/stores/healthStore'
import { useEventStore } from '@/stores/eventStore'
import { useEndingStore } from '@/stores/endingStore'
import CourtPage from '@/pages/CourtPage.vue'
import CourtPageV2 from '@/pages/CourtPageV2.vue' // [V2-TEMP]
import MonthHubPage from '@/pages/MonthHubPage.vue'
import CourtHubPage from '@/pages/CourtHubPage.vue'
import PrisonPage from '@/pages/PrisonPage.vue'
import HospitalPage from '@/pages/HospitalPage.vue'
import BlackMarketPage from '@/pages/BlackMarketPage.vue'
import JuryPage from '@/pages/JuryPage.vue'
import NewsPage from '@/pages/NewsPage.vue'
import ResidencePage from '@/pages/ResidencePage.vue'
import HeartAttackEvent from '@/components/health/HeartAttackEvent.vue'
import EndingScreen from '@/components/ending/EndingScreen.vue'
import EventModal from '@/components/event/EventModal.vue'

type View =
  | 'hub'
  | 'trial'
  | 'trial-v2'
  | 'court-hub'
  | 'prison'
  | 'hospital'
  | 'blackmarket'
  | 'jury'
  | 'news'
  | 'residence'

const view = ref<View>('hub')
const trialCaseId = ref<number | null>(null)
const trialV2CaseId = ref<number | null>(null) // [V2-TEMP]

const healthStore = useHealthStore()
const eventStore = useEventStore()
const endingStore = useEndingStore()

onMounted(() => {
  orchestrator.bootstrapData()
  // 浏览器自动播放策略：首次用户手势后才允许出声 → 此时解锁并播放当前场景 BGM
  const onFirstGesture = () => {
    unlockBgm()
    window.removeEventListener('pointerdown', onFirstGesture)
    window.removeEventListener('keydown', onFirstGesture)
  }
  window.addEventListener('pointerdown', onFirstGesture)
  window.addEventListener('keydown', onFirstGesture)
})

// 场景 → BGM：庭审（trial / trial-v2）播 judge，其余一切播 mainScene
watch(
  view,
  (v) => setBgmScene(v === 'trial' || v === 'trial-v2' ? 'judge' : 'main'),
  { immediate: true },
)

function navigate(target: Exclude<View, 'trial' | 'trial-v2' | 'hub'>) {
  view.value = target
}

function onStartTrial(caseId: number) {
  // [V2-TEMP] 正式开庭入口已切到四阶段 V2（1.0 CourtPage 退役保留、不再触达）
  trialV2CaseId.value = caseId
  view.value = 'trial-v2'
}

function onReturnToHub() {
  trialCaseId.value = null
  view.value = 'hub'
}

// [V2-TEMP] 退出四阶段 V2 返回大厅
function onReturnFromV2() {
  trialV2CaseId.value = null
  view.value = 'hub'
}

function onDismissHeartAttack() {
  healthStore.dismissHeartAttack()
}

function onRestart() {
  orchestrator.resetGame()
  trialCaseId.value = null
  trialV2CaseId.value = null // [V2-TEMP]
  view.value = 'hub'
}
</script>

<template>
  <MonthHubPage v-if="view === 'hub'" @navigate="navigate" />
  <CourtPage
    v-else-if="view === 'trial' && trialCaseId !== null"
    :case-id="trialCaseId"
    @return-to-hub="onReturnToHub"
  />
  <!-- [V2-TEMP] 四阶段骨架页 -->
  <CourtPageV2
    v-else-if="view === 'trial-v2' && trialV2CaseId !== null"
    :case-id="trialV2CaseId"
    @return-to-hub="onReturnFromV2"
  />
  <CourtHubPage
    v-else-if="view === 'court-hub'"
    @return-to-hub="onReturnToHub"
    @start-trial="onStartTrial"
  />
  <PrisonPage v-else-if="view === 'prison'" @return-to-hub="onReturnToHub" />
  <HospitalPage v-else-if="view === 'hospital'" @return-to-hub="onReturnToHub" />
  <BlackMarketPage v-else-if="view === 'blackmarket'" @return-to-hub="onReturnToHub" />
  <JuryPage v-else-if="view === 'jury'" @return-to-hub="onReturnToHub" />
  <NewsPage v-else-if="view === 'news'" @return-to-hub="onReturnToHub" />
  <ResidencePage v-else-if="view === 'residence'" @return-to-hub="onReturnToHub" />

  <!-- [12 事件系统] 事件对话弹窗（覆盖子页之上，心脏病 / 死亡之下） -->
  <EventModal v-if="eventStore.hasActiveEvent" />

  <!-- 心脏病发作弹窗（非死亡情形） -->
  <HeartAttackEvent
    v-if="healthStore.lastHeartAttack && !healthStore.isDead"
    :result="healthStore.lastHeartAttack"
    @dismiss="onDismissHeartAttack"
  />

  <!-- 结局覆盖层（优先级最高）：A-E 死亡 + F-H 终局庭审分流 -->
  <EndingScreen
    v-if="healthStore.isDead || endingStore.current"
    :ending="endingStore.current ?? healthStore.state.deathReason"
    :total-months-lived="healthStore.state.totalMonthsLived"
    :heart-attacks-used="healthStore.state.heartAttacksUsed"
    @restart="onRestart"
  />
</template>
