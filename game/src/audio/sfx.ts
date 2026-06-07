/**
 * 音效（SFX）播放层 —— 一次性触发音，区别于 bgm.ts 的循环背景乐。
 *
 * 与 BGM 不同：不循环、每次 new Audio 允许重叠播放（连敲叠响）。
 * 音效都由用户点击触发，天然在手势栈内，无需像 BGM 那样单独解锁自动播放。
 * 音频源在仓库根 audio/（game/ 之外），经 @audio 别名 import（与 @art 同源策略）。
 *
 * 通用按钮音：installGlobalClickSfx() 在 document 上委托监听，点到 <button> 即播 'click'；
 * 已有专属音效的按钮（法槌 / 走路 / 打车 / 禁言 / 卷宗袋）在模板上标 data-sfx-skip 跳过，避免双响。
 *
 * 循环音（打字机 type）走 startLoop/stopLoop，需要 start/stop 控制，不能用一次性 playSfx。
 */
import hammerUrl from '@audio/hammer_sound.mp3'
import cardUrl from '@audio/card_sound.mp3'
import clickUrl from '@audio/clickbutton_sound.mp3'
import judgeYawnUrl from '@audio/judgeyawn_sound.mp3'
import walkUrl from '@audio/walk_sound.mp3'
import carUrl from '@audio/car_sound.mp3'
import pushUrl from '@audio/push_sound.mp3'
import victoryUrl from '@audio/victory_sound.mp3'
import drawerUrl from '@audio/drawer_sound.mp3'
import bubbleUrl from '@audio/bubble_sound.mp3'
import heartattackUrl from '@audio/heartattack_sound.mp3'
import noUrl from '@audio/no_sound.mp3'
import swapUrl from '@audio/swap_sound.mp3'
import typeUrl from '@audio/type_sound.mp3'
import moneyUrl from '@audio/money_sound.mp3'
import wowUrl from '@audio/wow_sound.mp3'

export type Sfx =
  | 'hammer'
  | 'card'
  | 'click'
  | 'judgeYawn'
  | 'walk'
  | 'car'
  | 'push'
  | 'victory'
  | 'drawer'
  | 'bubble'
  | 'heartattack'
  | 'no'
  | 'swap'
  | 'type'
  | 'money'
  | 'wow'

const SRC: Record<Sfx, string> = {
  hammer: hammerUrl,
  card: cardUrl,
  click: clickUrl,
  judgeYawn: judgeYawnUrl,
  walk: walkUrl,
  car: carUrl,
  push: pushUrl,
  victory: victoryUrl,
  drawer: drawerUrl,
  bubble: bubbleUrl,
  heartattack: heartattackUrl,
  no: noUrl,
  swap: swapUrl,
  type: typeUrl,
  money: moneyUrl,
  wow: wowUrl,
}

// 各音效独立音量：通用 click 最克制（最频繁），打字机循环音压低（持续），法槌/心脏病最突出。
const VOLUME: Record<Sfx, number> = {
  hammer: 0.6,
  card: 0.5,
  click: 0.35,
  judgeYawn: 0.5,
  walk: 0.5,
  car: 0.5,
  push: 0.5,
  victory: 0.6,
  drawer: 0.5,
  bubble: 0.45,
  heartattack: 0.6,
  no: 0.5,
  swap: 0.45,
  type: 0.3,
  money: 0.5,
  wow: 0.55,
}

/** 播放一次音效；每次新建元素以支持快速重叠触发。 */
export function playSfx(name: Sfx): void {
  const el = new Audio(SRC[name])
  el.volume = VOLUME[name]
  el.play().catch(() => {})
}

let clickSfxInstalled = false

/**
 * 全局按钮点击音：document 捕获阶段委托，命中 <button> 即播 'click'。
 * 标了 data-sfx-skip 的按钮（已有专属音效）跳过，避免与专属音叠加。
 * disabled 按钮浏览器不派发 click，天然静音。
 */
export function installGlobalClickSfx(): void {
  if (clickSfxInstalled) return
  clickSfxInstalled = true
  document.addEventListener(
    'click',
    (e) => {
      const target = e.target as HTMLElement | null
      const btn = target?.closest('button')
      if (!btn || btn.hasAttribute('data-sfx-skip')) return
      playSfx('click')
    },
    { capture: true },
  )
}

// ─── 循环音效（打字机等持续音）：需 start/stop 控制，区别于一次性 playSfx ───
const loopEls: Partial<Record<Sfx, HTMLAudioElement>> = {}

/** 开始循环播放某音效（如打字机）。重复调用从头重播。 */
export function startLoop(name: Sfx): void {
  let el = loopEls[name]
  if (!el) {
    el = new Audio(SRC[name])
    el.loop = true
    el.volume = VOLUME[name]
    loopEls[name] = el
  }
  el.currentTime = 0
  el.play().catch(() => {})
}

/** 停止某循环音效。 */
export function stopLoop(name: Sfx): void {
  loopEls[name]?.pause()
}
