<script setup lang="ts">
/**
 * 主界面 / 标题页 —— 像素复古风，忠实还原 input/主界面.html。
 *
 * 由 App.vue 在 phase==='menu' 时渲染（LoadingScreen 之后、GameRoot 之前）。
 *   - BEGIN     → emit('begin')，App.vue 切到 'game'
 *   - TUTORIAL  → 占位：闪一条「即将推出」提示（教程系统未实装）
 *   - SETTINGS  → 打开 SettingsPanel（BGM 音量 / 静音，复用 audio/bgm 层）
 *   - 角标 ⚙   → 同 SETTINGS
 *   - 角标 ✕   → 尝试关闭窗口（桌面/独立窗口有效，普通浏览器标签页无操作）
 *
 * 字体 Press Start 2P / VT323 由 styles/fonts.css 本地打包提供（不依赖 CDN）。
 * 配色刻意沿用参考稿的像素色板（#e9e9e6 / #1a1a1a / #8b2121），区别于游戏内 paper-noir。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { setBgmScene, unlockBgm } from '@/audio/bgm'
import SettingsPanel from '@/components/menu/SettingsPanel.vue'

const emit = defineEmits<{ begin: [] }>()

const settingsOpen = ref(false)
const tutorialToast = ref(false)
let toastTimer: ReturnType<typeof setTimeout> | undefined

// 首次用户手势解锁 BGM，让主界面就开始播主场景音乐（SETTINGS 的音量条立即有声可调）
function onFirstGesture() {
  unlockBgm()
  removeGestureListeners()
}
function removeGestureListeners() {
  window.removeEventListener('pointerdown', onFirstGesture)
  window.removeEventListener('keydown', onFirstGesture)
}

onMounted(() => {
  setBgmScene('main')
  window.addEventListener('pointerdown', onFirstGesture)
  window.addEventListener('keydown', onFirstGesture)
})

onBeforeUnmount(() => {
  removeGestureListeners()
  if (toastTimer) clearTimeout(toastTimer)
})

function onBegin() {
  emit('begin')
}

function onTutorial() {
  // 教程系统尚未实装 —— 闪一条占位提示
  tutorialToast.value = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    tutorialToast.value = false
  }, 2200)
}

function openSettings() {
  settingsOpen.value = true
}

function tryClose() {
  // 桌面 / 脚本打开的窗口可关闭；普通浏览器标签页会被拦截（无操作，符合预期）
  window.close()
}
</script>

<template>
  <div class="main-menu">
    <!-- 右上角关闭按钮 -->
    <button class="corner-btn btn-close" type="button" aria-label="退出" @click="tryClose">
      <svg viewBox="0 0 24 24">
        <path
          d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"
        />
      </svg>
    </button>

    <!-- 左下角扳手（同 SETTINGS） -->
    <button class="corner-btn btn-settings" type="button" aria-label="设置" @click="openSettings">
      <svg viewBox="0 0 24 24">
        <path
          d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"
        />
      </svg>
    </button>

    <div class="container">
      <!-- 法槌徽章 -->
      <div class="emblem-section">
        <div class="stripes">
          <div class="stripe"></div>
          <div class="stripe"></div>
          <div class="stripe"></div>
        </div>

        <svg class="emblem" viewBox="0 0 100 80" aria-hidden="true">
          <!-- 法槌头部 -->
          <rect x="25" y="10" width="50" height="24" />
          <rect x="15" y="14" width="10" height="16" />
          <rect x="75" y="14" width="10" height="16" />
          <!-- 法槌握把 -->
          <rect x="42" y="34" width="16" height="36" />
          <rect x="40" y="44" width="20" height="4" fill="#e9e9e6" />
          <rect x="40" y="54" width="20" height="4" fill="#e9e9e6" />
          <!-- 法槌底座 -->
          <polygon points="25,80 75,80 65,70 35,70" />
        </svg>

        <div class="stripes">
          <div class="stripe"></div>
          <div class="stripe"></div>
          <div class="stripe"></div>
        </div>
      </div>

      <!-- 巨型像素标题 -->
      <div class="title-section">
        <div class="game-title">MISJUDGE,</div>
        <div class="game-title title-line2">NOT GUILTY</div>
      </div>

      <!-- 三个核心按钮 -->
      <nav class="menu-nav">
        <button class="menu-item" type="button" @click="onBegin">BEGIN</button>
        <button class="menu-item" type="button" @click="onTutorial">TUTORIAL</button>
        <button class="menu-item" type="button" @click="openSettings">SETTINGS</button>
      </nav>

      <!-- 制作信息 -->
      <div class="credits">outsider.VER 1.0.77_RC</div>
    </div>

    <!-- 教程占位提示 -->
    <Transition name="toast">
      <div v-if="tutorialToast" class="tutorial-toast">教程即将推出</div>
    </Transition>

    <!-- 设置面板 -->
    <SettingsPanel v-if="settingsOpen" @close="settingsOpen = false" />
  </div>
</template>

<style scoped>
/* 参考稿专属像素色板 —— 刻意区别于游戏内 paper-noir tokens */
.main-menu {
  --mm-bg: #e9e9e6; /* 纸张米灰底 */
  --mm-grid: rgba(0, 0, 0, 0.04);
  --mm-text-face: #ffffff; /* 标题纯白字面 */
  --mm-text-border: #1a1a1a; /* 纯黑描边 + 3D 厚度 */
  --mm-menu-off: #737373;
  --mm-menu-on: #1a1a1a;
  --mm-menu-hover-bg: rgba(0, 0, 0, 0.05);
  --mm-emblem: #8b2121; /* 徽章 + 标题红托底 */
  --mm-line: #1a1a1a;

  position: fixed;
  inset: 0;
  z-index: 50;
  display: flex;
  justify-content: center;
  align-items: center;
  overflow: hidden;

  background-color: var(--mm-bg);
  background-image:
    linear-gradient(var(--mm-grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--mm-grid) 1px, transparent 1px);
  background-size: 30px 30px;
  background-position: center center;
  font-family: 'VT323', monospace;
  user-select: none;
}

.container {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 100%;
  max-width: 800px;
  padding: 0 24px;
}

/* ───── 顶部权威法槌徽章 ───── */
.emblem-section {
  display: flex;
  align-items: center;
  gap: 15px;
  margin-bottom: 25px;
}

.stripes {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.stripe {
  width: 60px;
  height: 6px;
  background-color: var(--mm-line);
}

.emblem {
  width: 80px;
  height: 80px;
  fill: var(--mm-emblem);
}

/* ───── 高反差 3D 像素标题 ───── */
.title-section {
  text-align: center;
  margin-bottom: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.game-title {
  font-family: 'Press Start 2P', monospace;
  /* 桌面定格 52px（同参考稿），窄屏按视宽收缩防溢出 */
  font-size: clamp(26px, 6.4vw, 52px);
  line-height: 1.2;
  text-transform: uppercase;
  letter-spacing: 2px;

  color: var(--mm-text-face);
  -webkit-text-stroke: 2px var(--mm-text-border);

  text-shadow:
    0 2px 0 var(--mm-text-border),
    0 4px 0 var(--mm-text-border),
    0 6px 0 var(--mm-text-border),
    0 8px 0 var(--mm-text-border),
    0 10px 0 var(--mm-text-border),
    0 12px 0 var(--mm-text-border),
    0 14px 0 var(--mm-text-border),
    0 16px 0 var(--mm-text-border),
    /* 底部红色托底层次 */ 0 20px 0 var(--mm-emblem);

  transform: scaleY(1.1);
}

.title-line2 {
  margin-top: 20px;
}

/* ───── 居中纯英文菜单 ───── */
.menu-nav {
  display: flex;
  flex-direction: column;
  width: 250px;
  text-align: center;
}

.menu-item {
  /* 重置 button 默认外观 */
  appearance: none;
  background: transparent;
  border: none;
  width: 100%;
  font-family: 'VT323', monospace;

  color: var(--mm-menu-off);
  font-size: 28px;
  font-weight: bold;
  letter-spacing: 4px;
  padding: 14px 0;
  border-bottom: 2px dotted #b5b5b5;
  transition: all 0.1s;
  cursor: pointer;
  text-transform: uppercase;
}

.menu-item:first-child {
  border-top: 2px dotted #b5b5b5;
}

.menu-item:hover,
.menu-item:focus-visible {
  color: var(--mm-menu-on);
  background-color: var(--mm-menu-hover-bg);
  letter-spacing: 8px; /* 悬停时字母散开 */
  outline: none;
}

/* ───── 底部制作信息 ───── */
.credits {
  margin-top: 60px;
  color: #8c8c8c;
  font-size: 18px;
  letter-spacing: 2px;
}

/* ───── 角落功能按钮 ───── */
.corner-btn {
  appearance: none;
  position: absolute;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 2px dotted #8c8c8c;
  border-radius: 50%;
  display: flex;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  transition: all 0.2s;
  background: transparent;
}

.corner-btn svg {
  width: 20px;
  height: 20px;
  fill: #8c8c8c;
  transition: fill 0.2s;
}

.corner-btn:hover,
.corner-btn:focus-visible {
  border-color: var(--mm-text-border);
  background-color: var(--mm-text-border);
  outline: none;
}

.corner-btn:hover svg,
.corner-btn:focus-visible svg {
  fill: var(--mm-bg);
}

.btn-settings {
  bottom: 30px;
  left: 30px;
}
.btn-close {
  top: 30px;
  right: 30px;
}

/* ───── 教程占位提示 ───── */
.tutorial-toast {
  position: absolute;
  bottom: 96px;
  left: 50%;
  transform: translateX(-50%);
  font-family: 'VT323', monospace;
  font-size: 22px;
  letter-spacing: 2px;
  color: var(--mm-bg);
  background: var(--mm-text-border);
  border: 2px solid var(--mm-text-border);
  padding: 8px 22px;
  white-space: nowrap;
}

.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 8px);
}
</style>
