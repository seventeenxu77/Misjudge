<script setup lang="ts">
/**
 * 设置面板 —— 主界面 SETTINGS 入口弹出。
 *
 * 目前只含音频设置（BGM 音量 + 静音），直接复用 audio/bgm 的公开 API：
 * 调节即时生效并持久化到 localStorage（下次进游戏保留）。
 * 教程 / 画质 / 语言等待对应系统实装后再扩展。
 *
 * 像素风格沿用 MainMenu 的参考稿色板。
 */
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { getMasterVolume, isMuted, setMasterVolume, setMuted } from '@/audio/bgm'

const emit = defineEmits<{ close: [] }>()

// 从 bgm 层读取当前值作为初值
const volume = ref(Math.round(getMasterVolume() * 100))
const muted = ref(isMuted())

function onVolumeInput(e: Event) {
  const v = Number((e.target as HTMLInputElement).value)
  volume.value = v
  // 拖动音量时若处于静音，自动解除（符合直觉）
  if (muted.value && v > 0) {
    muted.value = false
    setMuted(false)
  }
  setMasterVolume(v / 100)
}

function toggleMute() {
  muted.value = !muted.value
  setMuted(muted.value)
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="settings-backdrop" @click.self="emit('close')">
    <div class="settings-panel" role="dialog" aria-label="设置">
      <div class="panel-title">SETTINGS</div>

      <div class="row">
        <label class="row-label" for="bgm-volume">BGM VOLUME</label>
        <div class="row-control">
          <input
            id="bgm-volume"
            class="slider"
            type="range"
            min="0"
            max="100"
            step="1"
            :value="volume"
            :class="{ 'is-muted': muted }"
            @input="onVolumeInput"
          />
          <span class="value">{{ muted ? 'MUTE' : volume }}</span>
        </div>
      </div>

      <div class="row">
        <span class="row-label">MUTE</span>
        <button class="toggle" type="button" :class="{ on: muted }" @click="toggleMute">
          {{ muted ? 'ON' : 'OFF' }}
        </button>
      </div>

      <button class="back-btn" type="button" @click="emit('close')">BACK</button>
    </div>
  </div>
</template>

<style scoped>
.settings-backdrop {
  --mm-bg: #e9e9e6;
  --mm-text-border: #1a1a1a;
  --mm-emblem: #8b2121;
  --mm-menu-off: #737373;

  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  justify-content: center;
  align-items: center;
  background: rgba(26, 26, 26, 0.55);
  font-family: 'VT323', monospace;
}

.settings-panel {
  width: min(420px, 90vw);
  background: var(--mm-bg);
  border: 3px solid var(--mm-text-border);
  /* 像素硬阴影 */
  box-shadow: 8px 8px 0 var(--mm-text-border);
  padding: 28px 30px 24px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}

.panel-title {
  font-family: 'Press Start 2P', monospace;
  font-size: 18px;
  letter-spacing: 1px;
  color: var(--mm-text-border);
  text-align: center;
  padding-bottom: 16px;
  border-bottom: 2px dotted #b5b5b5;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.row-label {
  font-size: 24px;
  letter-spacing: 3px;
  color: var(--mm-text-border);
  text-transform: uppercase;
}

.row-control {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 1;
  justify-content: flex-end;
}

.value {
  font-size: 24px;
  min-width: 52px;
  text-align: right;
  color: var(--mm-emblem);
  letter-spacing: 1px;
}

/* ───── 像素方块滑块 ───── */
.slider {
  appearance: none;
  -webkit-appearance: none;
  width: 180px;
  height: 14px;
  background: #ffffff;
  border: 2px solid var(--mm-text-border);
  cursor: pointer;
  outline: none;
}
.slider.is-muted {
  opacity: 0.45;
}
.slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 16px;
  height: 22px;
  background: var(--mm-text-border);
  border: none;
  cursor: pointer;
}
.slider::-moz-range-thumb {
  width: 16px;
  height: 22px;
  background: var(--mm-text-border);
  border: none;
  border-radius: 0;
  cursor: pointer;
}

/* ───── 静音开关 ───── */
.toggle {
  appearance: none;
  font-family: 'VT323', monospace;
  font-size: 22px;
  letter-spacing: 2px;
  min-width: 70px;
  padding: 6px 16px;
  background: #ffffff;
  color: var(--mm-menu-off);
  border: 2px solid var(--mm-text-border);
  cursor: pointer;
  transition: all 0.1s;
}
.toggle.on {
  background: var(--mm-emblem);
  color: #ffffff;
}
.toggle:hover,
.toggle:focus-visible {
  box-shadow: 3px 3px 0 var(--mm-text-border);
  outline: none;
}

/* ───── 返回 ───── */
.back-btn {
  appearance: none;
  font-family: 'VT323', monospace;
  font-size: 26px;
  letter-spacing: 4px;
  margin-top: 4px;
  padding: 10px 0;
  width: 100%;
  background: var(--mm-text-border);
  color: var(--mm-bg);
  border: 2px solid var(--mm-text-border);
  cursor: pointer;
  text-transform: uppercase;
  transition: all 0.1s;
}
.back-btn:hover,
.back-btn:focus-visible {
  box-shadow: 4px 4px 0 var(--mm-emblem);
  outline: none;
}
</style>
