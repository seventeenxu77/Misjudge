# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 仓库性质

本仓库是《MisJudge》的工作目录——既有设计文档（策划 / 开发 / UI 三套），也有 Vue 3 + TypeScript + Pinia 代码工程（`game/`）。

这是一款融合了暗黑资源管理、卡牌庭审博弈与陪审团构筑（DBG）的单人模拟策略游戏。

在本仓库中的工作通常属于以下几类：
- **设计层**：打磨机制、补充新系统 / 卡牌 / 事件、调整数值、撰写叙事 / UI 文案
- **开发层**：实现 store / 组件 / 数据校验、修复 bug、跑 dev server
- **UI 层**：按 html 参考重做子页 / 调整 paper-noir 视觉

除非用户使用英文，否则默认以中文回应。

## 文件说明

仓库分**四类入口**，按需读对应索引：

### 1. 策划入口 —— `systems/`（玩法 / 数值 / 耦合）

- **`systems/README.md`** —— 中心索引：12 份系统文档清单 + 依赖关系图 + 修改注意事项。
- **`systems/00-13_*.md`** —— 按系统拆分的细化设计稿。每份顶部含「涉及内容 / 关联系统 / 锚点数值」三段元信息。**修改具体机制时优先在此目录操作**。
- **`systems/锚点数值.json`** —— 已锁定的核心数值（寿命 / 心脏病 / 庭审 / 陪审团等不可随意改的常量）。
- **`systems/待办设计.md`** —— 未写策划案 + 各系统开放数值 + 跨系统待实现机制 汇总。

辅助稿（原始风格，保留作者笔记，这里仅作保留一般不读取）：
- `策划案.md` —— 原始平铺设计稿（权威的原始草稿）。
- `策划案拆解.md` —— `策划案.md` 的 7 章结构化版本。

### 2. 开发入口 —— `dev/`（程序架构 / store 接口 / 实装情况）

- **`dev/README.md`** —— 索引 + 12 系统完成情况 **X/Y 进度表** + 技术栈 + 接力指南。
- **`dev/00_架构总览.md`** —— 三层分层 + 命名约定 + 数据工作流 + 经济基础设施。
- **`dev/01-08_*.md`** —— 各子系统的代码层架构（类型 / store 接口 / 函数签名）+ M 段实装记录。**文件名与 `systems/` 对齐**（例如 `dev/02_案件系统.md` 对应 `systems/02_案件系统.md`）。

### 3. UI 入口 —— `ui/`（界面状态 / 视觉迭代）

- **`ui/README.md`** —— UI Atlas：所有界面 + 路由 + 绑定策划案 + 实现状态 + 待办（含未写策划案的 E1-E6 占位）。
- **`ui/重构进度.md`** —— UI 整体重构的接力文档（paper-noir 风格落地）。
- **`ui/大厅重构-地图驱动.md`** —— 大厅地图驱动模型重构。
- **`ui/庭审UI迭代-dd.md`** —— 庭审 UI 二次迭代（基于 `dd.html` 参考稿）。

### 4. 代码工程 —— `game/`

Vue 3 + TypeScript + Pinia 项目。详细目录见 [`dev/00_架构总览.md`](dev/00_架构总览.md) §「项目目录结构」。

**dev server**：`pnpm --dir game dev` → `http://localhost:5173/`
**数据校验**：`pnpm --dir game exec tsx scripts/validate-data.ts`

### 5. 美术资源 —— `art/`

paper-noir 风格的位图原始资源，按主题分 4 个子目录：

| 子目录 | 内容 | 关联 UI（参见 `ui/README.md`）|
|---|---|---|
| `art/characters/` | 法官 + NPC 立绘 | 庭审 B1 portrait / E1 NPC 详情 / E4 事件对话 / DeathScreen |
| `art/jurors/` | 陪审员立绘（按特性命名）| 庭审 B4 JurorTile / 陪审团事务所 C5 |
| `art/icons/` | HUD / 道具 / 卡牌图标 | A2 HUD / B1 证物桌+法槌+弃牌堆 / 侧栏内参 |
| `art/backgrounds/` | 场景背景图 | A1 大厅地图 / 子页背景 |

新增资源时**先归类到对应子目录再 import**，避免 `art/` 根目录散乱；命名沿用现有英文小写 + 空格分词（如 `angry juror.png`）。待补的美术清单见 [`ui/README.md`](ui/README.md) §「五、美术资源」与 `dev/README.md` 的 M 段。

### 三层映射关系

```
策划（systems/）        玩法 / 数值 / 系统耦合
   ↓ 同名文档对齐
开发（dev/）            架构 / store / 接口 / 实装情况
   ↓ 按 dev 实施
代码（game/src/）       Vue 组件 / Pinia store / TypeScript 类型
   ↓ 完成的 UI 登记到
UI 文档（ui/）          已有界面 Atlas + 占位 + html 重做计划
```

### 修改时的优先级

1. **优先在 `systems/` 下对应文档操作**（颗粒度最细，关联系统标记最清晰）；
2. 再决定是否同步 `策划案拆解.md` 的对应章节；
3. 最后视情况同步 `策划案.md`（最原始稿，可保留作者风格）；
4. 若改动涉及程序架构 / store 接口 → 同步 `dev/<编号>_*.md`；
5. 若改动影响某个 UI → 在 `ui/README.md` 表格更新状态。

**任意一份的实质性修改都要与用户确认是否需要同步到其他文档**——四套文档刻意保留不同视角，不要默认自动同步。

## 编辑约定

> 玩法 / 数值 / 系统耦合的完整图景见 [`systems/00_总览与核心循环.md`](systems/00_总览与核心循环.md)。CLAUDE.md 只放跨文档约束。

### 术语承载性

以下术语在多个系统间反复引用，**不要在不同处随意改写**：

- **资源/状态量**：暴露值、权威、舆论、支持、压力、暴动系数、【监狱防暴等级】、【法官私人安保】、**罪证**（**不要写回"隐藏关注度"**）、**体力**（大厅"行动半径"，仅由节点移动消耗）、**currentNode**（玩家当前所在节点 ID）
- **行为/机制**：献祭、劳力、赎买、操作法庭、**combo**（**不要再误写为 "comb"**）、心脏病发作 / 强制休庭、剧情预警、**orchestrator**（顶层跨 store 协调层）、**休假**（宅邸专属：-30 压力 + 体力回满）、**打车 / 走路**（庭审月体力不足赴法院的二选一兜底）、**MOVE_COST_MATRIX**（7×7 节点移动消耗静态表）
- **庭审卡牌专名**：敲锤禁言、施威、引导、精神亢奋、法官一票否决权
- **卡牌类型（6 种）**：指认型、效果型、功能牌、特权、**证人牌**、**剧情牌**
- **陪审员示例特性**：狂躁症、社恐、煽动家、**暴力狂**
- **实体术语**：**证人**（独立于陪审员，可以是妻子/路人/上司/被杀陪审员等任何身份）、**证人牌**（引用证人实体的卡牌）
- **陪审员剔除路径**：**解雇**（进黑名单可重新招募）/ **杀死**（永久消失，Boss 战变证人）

若需重命名，须在策划 / 开发 / UI 三套文档中**一并清理**。

### 数值数据源

- **已锁定的核心数值** → [`systems/锚点数值.json`](systems/锚点数值.json)（寿命 / 心脏病 / 庭审回合 / 陪审团底盘 / 出牌数 / 体力等不可随意改动的值）
- **各系统的开放占位数值** → [`systems/待办设计.md`](systems/待办设计.md) §2 + 各 `systems/<编号>_*.md` 末尾「待平衡数值」段落
- **代码层消费源** → `game/src/data/balance.ts`（须与 `锚点数值.json` 对齐）

修改任何锚点数值前**必须先与用户确认**。开放数值在打表阶段调整，不需要每次确认。

### 数据文件入口（JSON 优先，禁硬编码）

> **铁律：所有卡牌 / 实体 / 可调数据进 JSON，绝不硬编码在 `.ts` / `.vue` 逻辑里**（方便自调 + 对接未来 Excel 打表导出）。代码统一从 [`game/src/data/loader.ts`](game/src/data/loader.ts) 读；改数据 / 加牌只动 JSON，**只有加新机制才在代码写 effect / 逻辑**。`balance.ts` 是唯一 TS 例外（集中数值表 + 编译期类型检查）。

| 数据 | 文件 | 说明 |
|---|---|---|
| 卡牌（主循环 1.0） | `game/src/data/cards.json` | 1.0 牌库 |
| 卡牌（庭审 2.0） | `game/src/data/cards-v2.json` | `[V2-TEMP]`，按用途 8 组：`crossExam`/`debate`/`closing`（双方律师，各 `{原告,被告}`）+ `judgeMove`/`judgeDebate`/`judgeSynergy`/`judgeProcedure`/`judgeClosing`（法官）；负 id |
| 陪审员 | `game/src/data/jurors.json` | 含 `traits` / `dimensions` / `bonds`（羁绊） |
| 案件 | `game/src/data/cases.json` | 案情 + 初始手牌 |
| 证人 | `game/src/data/witnesses.json` | 独立于陪审员的实体 |
| 医疗技术 | `game/src/data/medical-techs.json` | 心脏病 / 医疗系统 |
| 已锁定核心数值 | [`systems/锚点数值.json`](systems/锚点数值.json) | 见上「数值数据源」，改前须确认 |
| 平衡数值（代码消费源） | `game/src/data/balance.ts` | **唯一 TS 例外**，须与 `锚点数值.json` 对齐 |

### 跨系统铁律（避免常见错误）

- **跨 store 联动走 `stores/orchestrator.ts`** —— `healthStore` / `staminaStore` 不直接 import `trialStore` / `caseStore` / `walletStore`
- **所有实体主键 id 用 `number`**（Excel 自增）；唯一例外 `dialogueId: string`（YAML key）
- **陪审员倾向 / buff delta 用整数**（禁止浮点）
- **只有节点间移动才消耗体力**（节点内业务不消耗），按 `MOVE_COST_MATRIX` 静态表
- **月末若不在宅邸 → 静默传送回宅邸**，不扣体力，无 modal
- **组件读 Pinia 数据直接走 `xxxStore.foo`，不要 `storeToRefs` / 不要 `computed(() => xxxStore.foo)` 再包一层**——setup-store 的 getter 包装后会丢首次失效通知，症状是 mutation 后视图首屏不更新、重进组件才出现（CourtHubPage 踩过）；本地派生新值的 `computed` 不在此限


