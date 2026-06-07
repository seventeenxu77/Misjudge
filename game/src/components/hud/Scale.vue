<script setup lang="ts">
/**
 * 天平 — CSS 几何物理天平（paper-noir M3 重写）
 *
 * 视觉：底座立柱 + 三角支撑 + 横杆（按 value 旋转）+ V 型吊绳 + 左右托盘 + 砝码（盘上叠放）
 * - 黑色砝码：每个代表一名陪审员倾向无罪（currentLeaning < 0）
 * - 红色砝码：每个代表一名陪审员倾向有罪（currentLeaning > 0）
 * - 中心红色指针指示"绝对中线"，与横杆的倾斜形成视觉对比
 *
 * Props：
 * - value: 天平派生值（trialStore.scale = Σ currentLeaning，控制横杆旋转）
 * - range?: 视觉范围（默认 30）
 * - guiltyCount?: 倾向有罪的陪审员人数（决定红砝码数；未传则按 abs(value)/2 估算）
 * - innocentCount?: 倾向无罪的陪审员人数（决定黑砝码数；同上）
 *
 * 砝码显示上限 6 个/盘，超出在标签上显示 +N。
 */
import { computed } from 'vue'

const props = defineProps<{
  value: number
  range?: number
  guiltyCount?: number
  innocentCount?: number
}>()

const range = computed(() => props.range ?? 30)

/** 横杆旋转角度：value 映射到 -12deg ~ +12deg（避免过度倾斜出框） */
const beamAngle = computed(() => {
  const clamped = Math.max(-range.value, Math.min(range.value, props.value))
  return (clamped / range.value) * 12
})

const MAX_WEIGHTS_PER_PAN = 6

const guiltyWeights = computed(() => {
  const n =
    props.guiltyCount !== undefined
      ? props.guiltyCount
      : props.value > 0
        ? Math.ceil(props.value / 2)
        : 0
  return Math.min(MAX_WEIGHTS_PER_PAN, n)
})

const innocentWeights = computed(() => {
  const n =
    props.innocentCount !== undefined
      ? props.innocentCount
      : props.value < 0
        ? Math.ceil(-props.value / 2)
        : 0
  return Math.min(MAX_WEIGHTS_PER_PAN, n)
})

const guiltyOverflow = computed(() =>
  props.guiltyCount !== undefined && props.guiltyCount > MAX_WEIGHTS_PER_PAN
    ? props.guiltyCount - MAX_WEIGHTS_PER_PAN
    : 0,
)
const innocentOverflow = computed(() =>
  props.innocentCount !== undefined && props.innocentCount > MAX_WEIGHTS_PER_PAN
    ? props.innocentCount - MAX_WEIGHTS_PER_PAN
    : 0,
)

const sideLabel = computed(() => {
  if (props.value > 0) return '倾向有罪'
  if (props.value < 0) return '倾向无罪'
  return '平衡'
})
</script>

<template>
  <div class="scale">
    <div class="scale-container">
      <!-- 底座立柱 + 三角支撑 -->
      <div class="scale-base" />

      <!-- 横杆 -->
      <div class="scale-beam" :style="{ transform: `rotate(${beamAngle}deg)` }">
        <!-- 中心指针在 ::before -->

        <!-- 左托盘（无罪） -->
        <div
          class="scale-pan-container pan-left"
          :style="{ transform: `rotate(${-beamAngle}deg)` }"
        >
          <div class="scale-pan-bottom">
            <div
              v-for="i in innocentWeights"
              :key="`i-${i}`"
              class="weight-box"
            />
          </div>
        </div>

        <!-- 右托盘（有罪） -->
        <div
          class="scale-pan-container pan-right"
          :style="{ transform: `rotate(${-beamAngle}deg)` }"
        >
          <div class="scale-pan-bottom">
            <div
              v-for="i in guiltyWeights"
              :key="`g-${i}`"
              class="weight-box red"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- 标签 -->
    <div class="scale-labels">
      <span class="label-left">
        ← 偏无罪 ({{ innocentWeights }}<span v-if="innocentOverflow">+{{ innocentOverflow }}</span>)
      </span>
      <span class="label-center">
        {{ sideLabel }} {{ value > 0 ? '+' : '' }}{{ value }}
      </span>
      <span class="label-right">
        偏有罪 ({{ guiltyWeights }}<span v-if="guiltyOverflow">+{{ guiltyOverflow }}</span>) →
      </span>
    </div>
  </div>
</template>

<style scoped>
.scale {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: var(--font-mono);
}

/* ───────────── 天平本体 ───────────── */
.scale-container {
  width: 260px;
  height: 170px;
  position: relative;
  margin-bottom: 14px;
}

/* 底座立柱 */
.scale-base {
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 8px;
  height: 130px;
  background: var(--ink-black);
}

/* 底座三角支撑 */
.scale-base::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: -26px;
  border-bottom: 20px solid var(--ink-black);
  border-left: 30px solid transparent;
  border-right: 30px solid transparent;
}

/* 横杆 */
.scale-beam {
  position: absolute;
  top: 50px;
  left: 50%;
  margin-left: -120px;
  width: 240px;
  height: 6px;
  background: var(--ink-black);
  transform-origin: center center;
  transition: transform var(--transition-slow);
}

/* 中心指针 */
.scale-beam::before {
  content: '';
  position: absolute;
  top: -18px;
  left: 50%;
  margin-left: -2px;
  width: 4px;
  height: 32px;
  background: var(--accent-red);
}

/* 托盘容器（顶部对齐横杆，反向旋转保持水平） */
.scale-pan-container {
  position: absolute;
  top: 6px;
  width: 60px;
  height: 70px;
  transform-origin: center top;
  transition: transform var(--transition-slow);
}
.pan-left {
  left: 0;
  margin-left: -30px;
}
.pan-right {
  right: 0;
  margin-right: -30px;
}

/* V 型吊绳 */
.scale-pan-container::before {
  content: '';
  position: absolute;
  top: 0;
  left: 50%;
  margin-left: -30px;
  width: 60px;
  height: 50px;
  border-left: 2px solid var(--ink-black);
  border-right: 2px solid var(--ink-black);
  clip-path: polygon(50% 0%, 0% 100%, 100% 100%);
}

/* 盘底横条 */
.scale-pan-bottom {
  position: absolute;
  bottom: 15px;
  width: 100%;
  height: 6px;
  background: var(--ink-black);
  display: flex;
  justify-content: center;
  align-items: flex-end;
  gap: 2px;
  padding: 0 4px;
}

/* 砝码（黑=无罪，红=有罪） */
.weight-box {
  width: 14px;
  height: 14px;
  background: var(--ink-black);
  border-top: 2px solid var(--paper-white);
  transition: background var(--transition-base);
}
.weight-box.red {
  background: var(--accent-red);
}

/* ───────────── 标签（垂直堆叠 3 行避免溢出窄列） ───────────── */
.scale-labels {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-sm);
  align-items: center;
  white-space: nowrap;
  width: 100%;
}
.label-left {
  color: var(--ink-black);
}
.label-center {
  background: var(--ink-black);
  color: var(--paper-white);
  padding: 3px 12px;
  font-size: var(--font-size-base);
  letter-spacing: 0.05em;
  order: -1;
}
.label-right {
  color: var(--accent-red);
}
</style>
