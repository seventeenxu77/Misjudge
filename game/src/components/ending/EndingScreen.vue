<script setup lang="ts">
/**
 * 游戏结束全屏覆盖（泛化自 DeathScreen）。按结局类型显示不同文案。
 *
 * A-E 死亡结局（lifespan/heart_attack/bankruptcy/assassinated/final_trial）沿用旧文案；
 * F-H 非死亡结局（acquitted/witness_protection/mutual_destruction）为第三幕终局庭审分流。
 *
 * "重新开始"调用 orchestrator.resetGame 重置所有 store。
 */
import { computed } from 'vue'
import type { EndingKind } from '@/types'

const props = defineProps<{
  ending: EndingKind | undefined
  totalMonthsLived: number
  heartAttacksUsed: number
}>()

const emit = defineEmits<{ restart: [] }>()

const title = computed(() => {
  switch (props.ending) {
    case 'lifespan':
      return '寿终正寝'
    case 'heart_attack':
      return '心力衰竭'
    case 'bankruptcy':
      return '身败名裂'
    case 'assassinated':
      return '遇刺身亡'
    case 'final_trial':
      return '最终审判'
    case 'acquitted':
      return '逍遥法外'
    case 'witness_protection':
      return '污点证人'
    case 'mutual_destruction':
      return '玉石俱焚'
    default:
      return '游戏结束'
  }
})

const flavor = computed(() => {
  switch (props.ending) {
    case 'lifespan':
      return '医生早已宣告你的寿命走到尽头。你曾在合法与贪腐之间走过钢丝，如今一切归于沉寂。'
    case 'heart_attack':
      return `第 ${props.heartAttacksUsed} 次心脏病发作。法槌从你颤抖的手中滑落，你倒在法官席上再没有起身。`
    case 'bankruptcy':
      return '你欠下的债务再也无法偿还。债权人翻遍了你的法官袍口袋，你的私章被抵押，你的名字从法官名单上被擦掉。'
    case 'assassinated':
      return '你倒在自家门口的血泊中。再多的私人安保也挡不住一颗精心准备的子弹。'
    case 'final_trial':
      return '罪证已积重难返——最高法院开庭，被告席上坐着的，是你自己。'
    case 'acquitted':
      return '陪审团念出「无罪」的那一刻——你又一次站到了法律的上风。法槌曾握在你手中，如今它终究没能落到你头上。诺切斯的雨还在下，而你自由了，至少在他们找到下一个理由之前。'
    case 'witness_protection':
      return '你把知道的一切都交了出去：名字、账户、那些深夜的通话记录。作为交换，他们给了你一个新身份和一处海边的住所。你不再是法官，甚至不再是你自己——但你还活着，这就够了。'
    case 'mutual_destruction':
      return '既然要沉下去，你决定谁也别想留在岸上。卷宗、录音、照片，你把一切都甩进了听证会。那些曾凌驾于你之上的人随你一同坠落——没有人是赢家，但你让他们陪葬了。'
    default:
      return '一切戛然而止。'
  }
})

const emoji = computed(() => {
  switch (props.ending) {
    case 'lifespan':
      return '⏳'
    case 'heart_attack':
      return '💔'
    case 'bankruptcy':
      return '💸'
    case 'assassinated':
      return '🩸'
    case 'final_trial':
      return '⚖️'
    case 'acquitted':
      return '🕊️'
    case 'witness_protection':
      return '🔒'
    case 'mutual_destruction':
      return '💥'
    default:
      return '☠️'
  }
})

// 结局插画：扫 art/endings/*.png，按 EndingKind → 实际文件名映射；缺图回退 emoji
const endingArt = import.meta.glob('@art/endings/*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>
// EndingKind → art/endings 下的文件名（保留作者提供的描述性英文命名）
const ENDING_ART_FILE: Record<EndingKind, string> = {
  lifespan: 'Natural Death.png',
  heart_attack: 'Heart Failure.png',
  bankruptcy: 'Bankruptcy.png',
  assassinated: 'Assassination.png',
  final_trial: 'LiquidationPurged.png',
  acquitted: 'Not Guilty.png',
  witness_protection: 'Tainted Witness.png',
  mutual_destruction: 'Mutual Destruction.png',
}
const art = computed<string | undefined>(() => {
  if (!props.ending) return undefined
  const file = ENDING_ART_FILE[props.ending]
  const hit = Object.entries(endingArt).find(([p]) => p.endsWith(`/${file}`))
  return hit?.[1]
})
</script>

<template>
  <div class="death-overlay">
    <div class="death-panel">
      <!-- 有结局图：上半插画(3:2)；无图回退 emoji -->
      <div v-if="art" class="ending-art" :style="{ backgroundImage: `url(${art})` }" />
      <div v-else class="emoji">{{ emoji }}</div>
      <h1 class="title">{{ title }}</h1>
      <p class="flavor">{{ flavor }}</p>

      <div class="stats">
        <div>在任：<b>{{ totalMonthsLived }}</b> 月（{{ Math.floor(totalMonthsLived / 12) }} 年 {{ totalMonthsLived % 12 }} 月）</div>
        <div>抢救：<b>{{ heartAttacksUsed }}</b> 次</div>
      </div>

      <button class="btn-restart" @click="emit('restart')">
        重新开始
      </button>
    </div>
  </div>
</template>

<style scoped>
.death-overlay {
  position: fixed;
  inset: 0;
  /* 全屏黑色压顶；保留少量纸纹噪点感（径向轻渐变） */
  background: radial-gradient(
    circle at 50% 40%,
    rgba(40, 30, 28, 0.92) 0%,
    rgba(17, 17, 17, 0.98) 80%
  );
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2000;
  font-family: var(--font-mono);
  /* 结局画面入场动画 */
  animation: death-fade-in 0.6s ease-out;
}
@keyframes death-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

.death-panel {
  background: var(--paper-white);
  border: var(--border-thick);
  padding: 48px 56px 40px;
  max-width: 600px;
  width: 90%;
  color: var(--ink-black);
  text-align: center;
  box-shadow: 8px 8px 0 var(--accent-red), 16px 16px 0 var(--ink-black);
  position: relative;
  animation: death-panel-in 0.7s cubic-bezier(0.2, 0.8, 0.3, 1.1);
}
@keyframes death-panel-in {
  from {
    transform: translate(-16px, -16px);
    box-shadow: 0 0 0 var(--accent-red), 0 0 0 var(--ink-black);
  }
  to {
    transform: translate(0, 0);
    box-shadow: 8px 8px 0 var(--accent-red), 16px 16px 0 var(--ink-black);
  }
}

/* 顶部 GAME OVER 印章感小标签 */
.death-panel::before {
  content: '— Game Over —';
  position: absolute;
  top: -14px;
  left: 50%;
  transform: translateX(-50%);
  background: var(--accent-red);
  color: var(--paper-white);
  padding: 4px 18px;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-bold);
  letter-spacing: 0.2em;
  border: var(--border-thin);
}

.emoji {
  font-size: 5rem;
  line-height: 1;
  margin-bottom: 12px;
  filter: grayscale(0.2);
}
/* 结局插画（面板大图，3:2，占面板上半；缺图时不渲染、回退 emoji） */
.ending-art {
  width: 100%;
  aspect-ratio: 3 / 2;
  background-size: cover;
  background-position: center;
  margin-bottom: 18px;
  border: var(--border-thin);
  box-shadow: 4px 4px 0 var(--ink-black);
}
.title {
  margin: 0 0 18px 0;
  font-size: var(--font-size-2xl);
  color: var(--accent-red);
  letter-spacing: 0.25em;
  font-weight: var(--font-weight-bold);
  /* 双层文字阴影模拟印刷感 */
  text-shadow: 2px 2px 0 var(--ink-black);
}
.flavor {
  font-size: var(--font-size-md);
  line-height: 1.7;
  color: var(--ink-black);
  margin: 0 0 22px 0;
  padding: 0 8px;
}
.stats {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--ink-black);
  padding: 14px 20px;
  background: var(--paper-bg-deep);
  border: var(--border-thin);
  border-style: dashed;
  margin-bottom: 24px;
  font-size: var(--font-size-base);
  text-align: left;
}
.stats b {
  color: var(--accent-red);
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-md);
}
.btn-restart {
  background: var(--ink-black);
  color: var(--paper-white);
  border: none;
  padding: 14px 40px;
  cursor: pointer;
  font-family: inherit;
  font-weight: var(--font-weight-bold);
  font-size: var(--font-size-lg);
  letter-spacing: 0.15em;
  box-shadow: var(--shadow-red);
  transition: all var(--transition-fast);
}
.btn-restart:hover {
  background: var(--accent-red-dark);
  box-shadow: 4px 4px 0 var(--ink-black);
}
.btn-restart:active {
  transform: translate(2px, 2px);
  box-shadow: 2px 2px 0 var(--accent-red);
}
</style>
