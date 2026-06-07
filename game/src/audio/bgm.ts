/**
 * BGM 播放层 — 两首背景音乐的场景切换（无第三方依赖，原生 HTMLAudioElement）。
 *
 * 场景映射在 App.vue：庭审（trial / trial-v2）→ 'judge'，其余一切 → 'main'。
 * - 各曲循环播放，切换时交叉淡入淡出（FADE_MS）。
 * - 浏览器自动播放策略：首次用户手势前不能出声，需先在 pointerdown 内调用 unlockBgm()。
 *
 * 音频源在仓库根 audio/（game/ 之外），经 @audio 别名 import（与 @art 同源策略）。
 */
import judgeUrl from '@audio/judge.ogg'
import mainUrl from '@audio/mainScene.ogg'

export type BgmScene = 'judge' | 'main'

const SRC: Record<BgmScene, string> = {
  judge: judgeUrl,
  main: mainUrl,
}

const DEFAULT_VOLUME = 0.5
const STORAGE_KEY = 'misjudge.audio'
const FADE_MS = 800
const FADE_STEPS = 24

const elements: Partial<Record<BgmScene, HTMLAudioElement>> = {}
const fadeTimers: Partial<Record<BgmScene, ReturnType<typeof setInterval>>> = {}

let current: BgmScene | null = null
let pending: BgmScene | null = null
let unlocked = false

// ─── 用户音量 / 静音设置（持久化到 localStorage，供主界面 SettingsPanel 调节）───
let masterVolume = DEFAULT_VOLUME
let muted = false

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v
}

function loadAudioSettings(): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return
    const s = JSON.parse(raw) as { volume?: number; muted?: boolean }
    if (typeof s.volume === 'number') masterVolume = clamp01(s.volume)
    if (typeof s.muted === 'boolean') muted = s.muted
  } catch {
    /* localStorage 不可用或解析失败 → 退回默认值 */
  }
}

function saveAudioSettings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ volume: masterVolume, muted }))
  } catch {
    /* 隐私模式等写入失败 → 忽略 */
  }
}

loadAudioSettings()

/** 当前实际生效音量：静音时为 0，否则为主音量。 */
function effectiveVolume(): number {
  return muted ? 0 : masterVolume
}

/** 把当前播放场景的音量立即设为生效值（滑块拖动 / 静音切换的实时反馈，绕过淡入淡出）。 */
function applyLiveVolume(): void {
  if (!current) return
  const t = fadeTimers[current]
  if (t) {
    clearInterval(t)
    fadeTimers[current] = undefined
  }
  const el = elements[current]
  if (el) el.volume = effectiveVolume()
}

function getEl(scene: BgmScene): HTMLAudioElement {
  let el = elements[scene]
  if (!el) {
    el = new Audio(SRC[scene])
    el.loop = true
    el.preload = 'auto'
    el.volume = 0
    elements[scene] = el
  }
  return el
}

function fadeTo(scene: BgmScene, target: number, onDone?: () => void): void {
  const el = getEl(scene)
  const existing = fadeTimers[scene]
  if (existing) clearInterval(existing)
  const start = el.volume
  let step = 0
  fadeTimers[scene] = setInterval(() => {
    step++
    const v = start + (target - start) * (step / FADE_STEPS)
    el.volume = v < 0 ? 0 : v > 1 ? 1 : v
    if (step >= FADE_STEPS) {
      const t = fadeTimers[scene]
      if (t) clearInterval(t)
      fadeTimers[scene] = undefined
      onDone?.()
    }
  }, FADE_MS / FADE_STEPS)
}

/** 切换到目标场景的 BGM；尚未解锁时只记录待播，留给 unlockBgm 触发。 */
export function setBgmScene(scene: BgmScene): void {
  if (!unlocked) {
    pending = scene
    return
  }
  if (current === scene) return
  const prev = current
  current = scene
  if (prev) {
    fadeTo(prev, 0, () => {
      const el = elements[prev]
      // 若期间又切回 prev，则不暂停（current 已不是 prev 才真正停）
      if (el && current !== prev) el.pause()
    })
  }
  const next = getEl(scene)
  next.play().catch(() => {})
  fadeTo(scene, effectiveVolume())
}

/** 在首次用户手势内调用以解锁音频自动播放，随后立即播放当前应播放的场景。 */
export function unlockBgm(): void {
  if (unlocked) return
  unlocked = true
  const scene = pending ?? current ?? 'main'
  pending = null
  current = null // 复位，让 setBgmScene 真正执行首次播放
  setBgmScene(scene)
}

// ─── 音量 / 静音 公开 API（供主界面 SettingsPanel 使用）──────────────────────

/** 读取当前主音量（0..1）。 */
export function getMasterVolume(): number {
  return masterVolume
}

/** 设置主音量（0..1）：实时应用到当前 BGM 并持久化。 */
export function setMasterVolume(v: number): void {
  masterVolume = clamp01(v)
  applyLiveVolume()
  saveAudioSettings()
}

/** 当前是否静音。 */
export function isMuted(): boolean {
  return muted
}

/** 设置静音开关：实时应用并持久化。 */
export function setMuted(value: boolean): void {
  muted = value
  applyLiveVolume()
  saveAudioSettings()
}
