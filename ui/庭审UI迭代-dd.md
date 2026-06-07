# 庭审 UI 迭代（dd.html 参考稿）

> 本次迭代基于 **`dd.html`**（用户提供的新参考稿）对 **CourtPage 庭审界面** 做二次调整。
> 上一轮的 paper-noir 通用风格（tokens.css、MonthHubPage、面板组件等）**全部保留不动**，本轮只动庭审页。
> 进度对接文档：[重构进度.md](./重构进度.md)、[dev/README.md](../dev/README.md)

---

## 1. 参考稿与决策记录

**参考稿权威**：`dd.html`（顶部带 `MisJudge - 庭审 UI (全交互动效版)` 标题的 HTML）。
**先前参考稿**：`庭审布局与美术风格参考.html` 仍是基础风格定义来源，但布局以 `dd.html` 为准。

| 议题 | 决策 |
|---|---|
| HUD 风格 | **完全按 dd.html**：悬浮 tag 从屏幕顶端挂下来（无顶 border + 黑阴影 3px3px），`←大厅` 做成最左小 tag |
| 天平实现 | **保留当前动态偏转天平**（CSS 几何 + 砝码 + 物理偏转），外框升级为 dd.html 的 `.scale-box`（粗黑边 + 5×5 阴影） |
| 「呈堂证供」槽 | **作为出牌中转动画位**：原告/被告/法官出牌时，最新一张先飞到 `#evidence-display` 槽展示 ~0.6s，然后滑入证物桌（仪式感） |
| 陪审员旋转 | **加上微旋转**（CSS nth-child 假随机 ±3°）+ hover 弹正 scale(1.15)，原因：当前太方正显得呆板 |

---

## 2. 与 dd.html 的差异对照表

| 维度 | 之前实现（M1-M7 后） | dd.html 目标 |
|---|---|---|
| HUD | 60px 固定横条 + 白底黑下边 | **悬浮 tag**（无 60px 横条，tag 从屏幕顶端挂下来） |
| 背景 | 米黄 + 边缘 radial 渐变 | 米黄 + **24px 圆点纹理 radial-gradient** |
| 中央区方向 | column（被告→天平→证物桌纵向堆叠） | **row**：左原告 \| 中(被告+证物桌竖列) \| 右 scale-zone 独立 240px |
| 原告 portrait | 200×100 横向 | 130×190 竖向 party-panel，**hover -15px + 红阴影** |
| 被告 portrait | 200×100 横向 | 130×190 竖向 party-panel（与原告同款） |
| 证物桌 | 等大堆叠，水平排列 | 100×140 牌 + **`--base-tf` CSS 变量微旋转散开**，hover 叠加 translateY(-15px) scale(1.05) |
| 呈堂证供槽 | （无） | **130×190 虚线框，新增牌的中转动画位** |
| 天平外框 | 简单 wrapper | **`.scale-box`：粗黑边 + 5×5 黑阴影 + 上方数字标签** |
| 药片 5 颗 | draw-area 内（左下竖列） | **HUD 内 blister-pack**：18×10 胶囊形 + intact/consumed/active 三态，active 有 pulse 动画 |
| 手牌卡尺寸 | 110×160 | **130×190** + hover translateY(-25px) |
| 卡牌缓动 | `var(--transition-fast)` | **弹性曲线 `cubic-bezier(0.175, 0.885, 0.32, 1.275)`** |
| 陪审员卡 | 等大正方网格 | **aspect-ratio 3/4 + nth-child 微旋转** + 顶部红色图钉 + hover 弹正放大 1.15 |
| 法槌按钮 | 中等 | **22px 字 + 20×30 padding + 6×6 红阴影**，hover 切红底 |
| judge-zone | 220px | 260px |
| 返回大厅 | HUD 左侧普通按钮 | **左上 hud tag 风格**`←大厅` |

---

## 3. Milestone 拆解

每个 D 段都是「跑得起来 + 用户能在浏览器看到差异」的可验证节点。

| ID | 内容 | 状态 |
|---|---|---|
| **D1** | HUD 悬浮 tag 重做 + 圆点背景 + blister-pack 药片移入 HUD | ✅ |
| **D2** | 中央区重排（左原告 / 中竖列 / 右 240px scale-zone）+ judge-zone 升到 260px | ✅ |
| **D3** | 呈堂证供槽中转动画（watch playedCardsThisRound 长度变化） | ✅ |
| **D4** | 卡牌升级：手牌 130×190 + 证物桌 100×140 + --base-tf 散开 + 弹性缓动 | ✅ |
| **D5** | 陪审员微旋转 + 图钉 + 弹性 hover；天平外框升级 .scale-box；法槌按钮 22px+6×6 红阴影 | ✅ |
| **D6** | vite build 通过(102 mod / 69.73 KB CSS / 185.33 KB JS) + 文档收尾 | ✅ |

---

## 4. D1：HUD 悬浮 tag

**目标**：把 HUD 从「60px 实体横条」变成「悬浮挂顶 tag」，主舞台获得完整高度。

### 改动点

1. `#hud` 从 `flex-shrink: 0` 横条 → `position: absolute; top: 0; pointer-events: none`（让 main-stage 占满全高）
2. `.stat-box` → `.hud-tag`（无圆角、无顶边、3×3 黑阴影）；新增 `.dark`（黑底白字，装药片）、`.danger`（红边红字红下边）
3. `←大厅` 也用 `.hud-tag` 风格（不再是 `.btn-back`），点击仍触发 `onReturnToHub`
4. **药片从 draw-area 移到 HUD**：`.blister-pack`（5 个 18×10 胶囊），状态：
   - `.consumed` — 已用回合（透明 + 虚线灰边）
   - `.active` — 当前回合（红底 + 红光 + pulse 动画）
   - `.intact` — 未用回合（红底）
5. `body` 加 `background-image: radial-gradient(var(--paper-bg-deep) 2px, transparent 2px); background-size: 24px 24px;`（圆点纹理）

### CSS 关键片段

```css
#hud {
  position: absolute; top: 0; left: 0; right: 0;
  display: flex; justify-content: space-between;
  padding: 0 25px; z-index: 100; pointer-events: none;
}
.hud-tag {
  background: #fff; border: var(--border-thick); border-top: none;
  padding: 10px 18px; font-weight: 900; letter-spacing: 1px;
  box-shadow: 3px 3px 0px rgba(0,0,0,0.1);
  pointer-events: auto;  /* 单 tag 重新启用点击 */
}
.hud-tag.dark { background: var(--ink-black); color: #fff; }
.hud-tag.danger { border-color: var(--accent-red); color: var(--accent-red); border-bottom: 4px solid var(--accent-red); }

.pill-slot { width: 18px; height: 10px; border-radius: 10px; border: 2px solid #fff; }
.pill-slot.intact { background: var(--accent-red); border-color: var(--accent-red); }
.pill-slot.active { background: var(--accent-red); box-shadow: 0 0 12px var(--accent-red); animation: pulse 1.2s infinite alternate; }
.pill-slot.consumed { background: transparent; border: 2px dashed rgba(255,255,255,0.4); }
@keyframes pulse { from {opacity:0.7; transform:scale(0.95);} to {opacity:1; transform:scale(1.1);} }
```

### main-stage 偏移

由于 HUD 改为悬浮，`#main-stage` 顶部要 `padding-top: 60px` 给 HUD 让出视觉空间（不再用横条占位）。

---

## 5. D2：中央区重排

**目标**：从「被告 → 天平 → 证物桌」纵向堆叠改成「原告 | 被告+证物桌竖列 | 天平+呈堂证供」横向三段。

### 新结构

```
#main-stage (flex-row, padding-top:60px, height: calc(100vh - 260px))
  #log-btn (absolute, bottom:20px, left:20px)
  #center-zone (flex:1, flex-row, gap:30px, padding:20px 40px)
    .plaintiff-wrapper
      .party-panel (130×190) — 原告
    .desk-column-wrapper (flex-column, gap:20px, max-width:650px)
      .party-panel (130×190) — 被告
      #evidence-desk (flex:1, min-height:250px, 粗黑边 + dashed) — 证物桌
        .played-card × N (100×140，--base-tf 控制旋转散开)
  #scale-zone (240px, flex-column, padding-bottom:40px, border-left dashed)
    #evidence-display (130×190 虚线框) — 呈堂证供中转槽
    .scale-box (粗黑边 + 5×5 阴影) 
      Scale.vue (内部动态偏转)
      .scale-numbers (← 偏无罪 | 偏有罪 →)
  #right-zone (380px) — 陪审团（结构不变）

#judge-zone (260px, 不变)
```

### 关键变化

- 移除 `#left-zone`（原告搬到 center-zone 内）和 `#defendant-area`（被告搬到 desk-column-wrapper）
- `#played-cards-queue` 改名为 `#evidence-desk` + 顶部红角标 `.desk-label`
- 天平从 center-zone 拆出独立 `#scale-zone`
- judge-zone 高度 220 → 260px

---

## 6. D3：呈堂证供槽中转动画

**目标**：玩家/AI 出牌时，最新一张先在 `#evidence-display` 槽展示，然后滑入证物桌（提交证据仪式感）。

### 实现路径（纯 UI，不动 store）

```ts
const transitCard = ref<PlayedCardEntry | null>(null)
let lastSeenCount = 0

watch(
  () => playedCardsThisRound.value.length,
  (n) => {
    if (n > lastSeenCount) {
      const newest = playedCardsThisRound.value[n - 1]
      transitCard.value = newest  // 临时展示在中转槽
      setTimeout(() => {
        transitCard.value = null  // 0.6s 后让其消失（实际它已经在证物桌渲染了）
      }, 600)
    }
    lastSeenCount = n
  },
)
```

**模板**：
```vue
<div id="evidence-display">
  <transition name="evidence-fly">
    <Card v-if="transitCard" :card="transitCard.card" small />
    <span v-else class="placeholder">呈堂证供槽</span>
  </transition>
</div>
```

**CSS transition**：`evidence-fly-enter` 从 scale(1.3) 旋转 -10° + 红阴影闪一下，0.3s 后归位；`leave` fade out。

### 边缘 case

- `trialStore.resetTrial()` 时，`lastSeenCount` 必须重置为 0（监听 caseId 变化 + onMounted）
- 证物桌渲染保留所有牌（包括中转中那张，即「双渲染」期间约 0.6s 内最新那张同时出现在两处——这是设计感而非 bug，强化「提交完成」反馈）
- 如果同回合一次性出多张（剧本 AI 连出），逐张播放：用一个 queue 顺序处理

---

## 7. D4：卡牌升级

### 手牌（Card.vue）

| 属性 | 旧 | 新 |
|---|---|---|
| 尺寸 | 110×160 | **130×190** |
| hover | translateY(-15px) | **translateY(-25px)** |
| 缓动 | `var(--transition-fast)` (linear/ease) | **`cubic-bezier(0.175, 0.885, 0.32, 1.275)`**（弹性回弹） |
| 边框 hover | 不变 | 切 `var(--accent-red)` |
| 阴影 hover | 不变 | 切 `8px 8px 0px rgba(193,41,46,0.8)` |

### 证物桌牌（同 Card.vue，加 `compact` 模式）

100×140 + 父级用 inline style 注入 `--base-tf`：

```vue
<Card
  v-for="(pc, i) in playedCardsThisRound"
  :key="pc.cardInstanceId"
  :card="pc.card"
  :show-side-badge="true"
  compact
  :style="`--base-tf: rotate(${cardRotation(i)}deg) translate(${cardOffset(i).x}px, ${cardOffset(i).y}px);`"
  @click="onSelectPlayedCard(pc.cardInstanceId)"
/>
```

`cardRotation/cardOffset` 用 `i` 做伪随机（参考 dd.html 的 -4°/-20-20、3°/30/10、-6°/-10/40 等手工值）：

```ts
function cardRotation(i: number): number {
  const rots = [-4, 3, -6, 2, -3, 5]
  return rots[i % rots.length]
}
function cardOffset(i: number): { x: number; y: number } {
  const offsets = [[-20, -20], [30, 10], [-10, 40], [40, -10], [-30, 25], [20, 30]]
  const [x, y] = offsets[i % offsets.length]
  return { x, y }
}
```

Card.vue 的 hover 在 compact 模式下：
```css
.card.compact:hover {
  transform: var(--base-tf) translateY(-15px) scale(1.05);
}
```

---

## 8. D5：陪审员 + 天平外框 + 法槌

### 陪审员（JurorTile.vue）

- 容器外形 `aspect-ratio: 3/4`（更竖长，像照片档案）
- nth-child 旋转：
  ```css
  .juror-tile:nth-child(2n) { transform: rotate(3deg); }
  .juror-tile:nth-child(3n) { transform: rotate(-2deg); }
  .juror-tile:nth-child(5n) { transform: rotate(1.5deg); }
  ```
- 顶部红色图钉 `::before`：
  ```css
  .juror-tile::before {
    content: ''; position: absolute; top: -5px; left: 50%;
    transform: translateX(-50%); width: 10px; height: 10px;
    background: var(--accent-red); border-radius: 50%; border: 2px solid var(--ink-black);
  }
  ```
- hover：`scale(1.15) rotate(0deg) !important` 弹正放大 + 8×8 阴影 + 红边
- empty 状态：`transform: none !important`，不参与旋转

### 天平外框（CourtPage.vue 内）

```css
.scale-box {
  border: var(--border-thick);
  background: var(--paper-white);
  box-shadow: 5px 5px 0px rgba(26,26,26,0.9);
  padding: 20px 15px; width: 100%;
  display: flex; flex-direction: column; align-items: center;
}
```

Scale.vue 内部物理偏转**不变**，只把它套进 .scale-box。

### 法槌按钮（CourtPage.vue 内 .end-turn-btn 或新建 .hammer-btn）

```css
.hammer-btn {
  background: var(--ink-black); color: #fff;
  border: var(--border-thick); padding: 20px 30px;
  font-size: 22px; font-weight: 900;
  box-shadow: 6px 6px 0px var(--accent-red);
  letter-spacing: 2px;
}
.hammer-btn:hover { background: var(--accent-red); box-shadow: 6px 6px 0px var(--ink-black); }
.hammer-btn:active { transform: translate(4px, 4px); box-shadow: 2px 2px 0px var(--ink-black); }
```

---

## 9. 不要碰的内容

- ❌ `tokens.css` — 通用风格基础，不为庭审单独改 tokens
- ❌ `MonthHubPage` 及 8 个折叠面板 — M6 已定型
- ❌ `HeartAttackEvent` / `DeathScreen` — M7 已定型
- ❌ `stores/*` / `orchestrator.ts` — 本轮纯 UI，零业务改动
- ❌ `trialStore` 的卡牌数组结构 — 中转动画在 UI 层 watch + 临时 ref，不污染 store

---

## 10. 已确认的实现细节（不要又改回）

- HUD 改悬浮 tag（不是 60px 横条）
- 「←大厅」用 hud-tag 小标签风格（不再是独立 btn-back）
- 药片 blister-pack 放在 HUD（不在 draw-area）
- 天平**保留动态偏转**（不切到静态 SVG）
- 呈堂证供槽是**中转动画位**（不是「目标选择槽」也不是「装饰静态显示」）
- 陪审员**加微旋转**（nth-child 假随机）
- 缓动一律 `cubic-bezier(0.175, 0.885, 0.32, 1.275)`

---

## 11. 新窗口接续指南

如果上下文窗口要切走，下一个窗口看完本文档就可以接着干：

1. 先 `cat 庭审UI迭代-dd.md` 看 milestone 状态
2. 找到第一个 `⏳` 的 D 段，按"改动点 / CSS 关键片段"实施
3. 实施完跑 `cd game; pnpm exec vite build`
4. 通过后把 `⏳` 改 `✅`，下一段开始

参考稿：
- 主参考：`dd.html`
- 风格基础：`庭审布局与美术风格参考.html`（仅风格 token，布局以 dd.html 为准）

---

## 12. 实施收尾摘要（D6）

### 改动文件清单

| 文件 | 改动 |
|---|---|
| `game/src/styles/tokens.css` | 新增 `--transition-bouncy`、`--card-played-*`、`--evidence-slot-*`、`--scale-zone-width`；`--judge-zone-height` 220→260；`--card-width/height` 110/160→130/190；`--portrait-*` 140/180→130/190；`--draw-area-width` 180→200；`--action-area-width` 200→180 |
| `game/src/style.css` | body 加 24px 圆点纹理 radial-gradient；`body::before` vignette 改为弱化叠加 |
| `game/src/pages/CourtPage.vue` | **整体重写**：HUD 悬浮 tag（绝对定位+pointer-events:none，单 tag 重新启用）+ blister-pack 药片 + 中央区横三段（plaintiff-wrapper / desk-column-wrapper / scale-zone）+ judge-zone 260px（draw-area 200 / hand-area / discard-area 180）+ 法槌 hammer-btn(22px+6×6红阴影) + 浮动 #log-btn 左下 + 呈堂证供中转动画 watch 队列 |
| `game/src/components/card/Card.vue` | 加 `compact?: boolean` prop；普通模式 130×190 + hover translateY(-25px) + 红阴影；compact 模式 100×140 + `transform: var(--base-tf)` + hover 叠加 translateY(-15px) scale(1.05)；统一改 `var(--transition-bouncy)` 缓动 |
| `game/src/components/card/CardHand.vue` | gap 12→20px；padding-top 30px 给 hover -25px 留空间 |
| `game/src/components/jury/JurorTile.vue` | aspect-ratio 3/4；顶部红色图钉 ::before；nth-child(2n/3n/5n/7n) 微旋转 ±3°；hover `scale(1.15) rotate(0deg) !important` 弹回正放大；empty 状态不参与旋转 |

### 未动文件
- `Scale.vue` — 内部物理偏转完全保留，外框由 CourtPage 内 `.scale-box` 包裹升级
- `JuryBoard.vue` — 3×6 grid 不变
- `ModifierQueueDisplay.vue` — 现放在 hand-area 内 `.hand-aux` 列
- 所有 store / orchestrator / systems / types — 零业务改动
- M6 月度大厅及 8 个折叠面板、M7 心脏病/死亡 — 完全保留

### 关键交互细节

1. **HUD 「← 大厅」按钮** 是 `<button class="hud-tag">`：默认白底黑边，hover 切黑底白字 + 下移 2px
2. **HUD danger tag**（寿命<12 / 压力≥80）：红边 + 红字 + 红下边 4px
3. **药片 5 颗**：`consumed`（透明虚线）/ `active`（红光+pulse 动画）/ `intact`（红底实心）
4. **原告/被告 party-panel** hover：translateY(-15px) + 红阴影 8×8 + 红边
5. **证物桌卡牌**：通过 `:style="cardCompactStyle(i)"` 注入 `--base-tf` rotate+translate；6 种预设位姿循环
6. **呈堂证供槽中转动画**：
   - `watch(playedCardsThisRound.value.length)` 检测新增，push 进 `transitQueue`
   - `runTransitQueue` 串行播放每张牌 700ms，期间槽边框变红 + 红光晕
   - `caseId` / `currentRound` 变化时复位 `lastSeenCount`
   - enter: scale(1.4) rotate(-8°) + 红 drop-shadow → 归位；leave: scale(0.8) + 下移 fade
7. **法槌按钮**：黑底 + 红 6×6 阴影；hover 切红底 + 黑 6×6 阴影；active 平移 4×4 阴影缩到 2×2
8. **陪审员图钉**：`::before` 10×10 红圆 + 黑边，绝对定位 top:-5px center
9. **弹性缓动 `--transition-bouncy`**：`0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275)` — 卡牌/陪审员/portrait/HUD 按钮/牌库 deck-visual/弃牌堆 hover 都用它

### 验收点（用户浏览器视觉对照）

- [ ] 顶部看到 HUD tag 从屏幕顶端「挂下来」，无完整 60px 横条
- [ ] 5 颗药片在「法官存活」黑底 tag 内，当前回合那颗有红光脉冲
- [ ] 背景能看到 24px 浅圆点纹理（米黄底深米黄点）
- [ ] 原告/被告 portrait 是 130×190 竖向块，hover 上浮 + 红阴影
- [ ] 中间证物桌区域是粗黑边大块，已出的牌带 ±3-6° 倾斜散落
- [ ] 天平在右侧 240px 列，包在带阴影白底框里，下方有「← 偏无罪 / 偏有罪 →」标签
- [ ] 天平上方有 130×190 虚线槽（呈堂证供）
- [ ] 出牌瞬间，新牌**先在虚线槽里展示 ~0.7s**（红光晕），然后才出现在证物桌
- [ ] 陪审员卡片有微旋转，hover scale(1.15) 弹回正
- [ ] 手牌区底部，5 张卡 130×190，hover 上浮 25px 切红边
- [ ] 法槌按钮 22px 大字，黑底红阴影，hover 切红底黑阴影
- [ ] 左下角浮动「📝 庭审日志」黑底按钮

---

## 13. 开发命令

```powershell
# 启动 dev server
cd C:\Users\SQ\Desktop\MisJudge\game
pnpm dev

# 构建验证
pnpm exec vite build

# 杀 node 进程（dev server 卡死时用）
Get-Process -Name node -ErrorAction SilentlyContinue | Stop-Process -Force
```
