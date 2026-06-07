<script setup lang="ts">
/**
 * 应用顶层编排 —— 阶段切换（资源加载 → 主界面 → 游戏）。
 *
 * phase:
 *   'loading' — 资源预加载页（LoadingScreen，真实进度条）
 *   'menu'    — 主界面 / 标题页（MainMenu，像素复古风，参考 input/主界面.html）
 *   'game'    — 游戏主体（GameRoot，原 App.vue 内容）
 *
 * 衔接逻辑全部收敛在本文件：LoadingScreen 完成 → 'menu'；MainMenu 点 BEGIN → 'game'。
 * 不动 GameRoot / LoadingScreen 内部。
 */
import { onMounted, ref } from 'vue'
import { installGlobalClickSfx } from '@/audio/sfx'
import LoadingScreen from '@/components/loading/LoadingScreen.vue'
import MainMenu from '@/components/menu/MainMenu.vue'
import GameRoot from '@/GameRoot.vue'

type Phase = 'loading' | 'menu' | 'game'

const phase = ref<Phase>('loading')

onMounted(() => {
  // 全局按钮点击音（document 委托，覆盖 loading / menu / game 全层）
  installGlobalClickSfx()
})

function onPreloadDone() {
  // 关键资源就绪 → 进主界面
  phase.value = 'menu'
}

function onBegin() {
  // 主界面点「BEGIN」→ 进游戏主体
  phase.value = 'game'
}
</script>

<template>
  <LoadingScreen v-if="phase === 'loading'" @done="onPreloadDone" />
  <MainMenu v-else-if="phase === 'menu'" @begin="onBegin" />
  <GameRoot v-else />
</template>
