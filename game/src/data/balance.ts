/**
 * 锚点数值常量 - 集中管理所有数值平衡参数
 *
 * 来源：开发进度.md §8 + CLAUDE.md「已确定的数值」表。
 * 修改原则：玩游戏后用反馈驱动调整；新增字段先加这里再用，不要硬编码散落各处。
 */

import type { NodeId } from '@/types/map';
import type { AttentionLevel } from '@/types';

// ─────────────────────────────────────────────────────────────
// 寿命
// ─────────────────────────────────────────────────────────────

/** 法官初始寿命（月）= 3 年 */
export const INITIAL_LIFESPAN_MONTHS = 36;
/** 法官寿命硬封顶（月）= 5 年（医疗科技单次延长不能突破此上限） */
export const MAX_LIFESPAN_MONTHS = 60;

// ─────────────────────────────────────────────────────────────
// 心脏病
// ─────────────────────────────────────────────────────────────

/** 触发心脏病的压力阈值 */
export const HEART_ATTACK_THRESHOLD = 100;
/** 心脏病抢救额度（整局），第 4 次触发立刻猝死 */
export const HEART_ATTACK_LIMIT = 3;
/** 心脏病发作后压力回落量（100 → 70） */
export const HEART_ATTACK_STRESS_REDUCTION = 30;
/** 心脏病发作扣寿命（月） */
export const HEART_ATTACK_LIFE_PENALTY = 2;

// ─────────────────────────────────────────────────────────────
// 陪审团
// ─────────────────────────────────────────────────────────────

export const JURY_BOARD_ROWS = 3;
export const JURY_BOARD_COLS = 6;
/** 陪审团最少 12 人 */
export const JURY_MIN = 12;
/** 陪审团最多 18 人（= 3×6 全满） */
export const JURY_MAX = 18;

// ─────────────────────────────────────────────────────────────
// 庭审
// ─────────────────────────────────────────────────────────────

/** 庭审固定 5 回合（已废五局三胜） */
export const TRIAL_ROUNDS = 5;
/** 每回合法官消耗药片数 */
export const PILL_COST_PER_ROUND = 1;
/** 法官每回合最多打几张牌 */
export const JUDGE_CARDS_PER_ROUND_MAX = 3;
/** 原告每回合默认出牌数（案件可覆盖至 2-3） */
export const PROSECUTION_CARDS_PER_ROUND_DEFAULT = 1;
/** 被告每回合默认出牌数 */
export const DEFENSE_CARDS_PER_ROUND_DEFAULT = 1;

// ─────────────────────────────────────────────────────────────
// 卡牌（垂直切片关键）
// ─────────────────────────────────────────────────────────────

/** 法官每回合开始抽牌数 */
export const JUDGE_DRAW_PER_TURN = 3;
/** [V2 抽牌制] 庭审起始手牌张数（开局发到判官手里，其余进抽牌堆） */
export const V2_JUDGE_START_HAND = 2;
/** [V2 抽牌制] 庭审辩驳里对方律师每次发言（出辩驳牌）判官抽牌数（V2 用；1.0 回合制仍用上面的 PER_TURN=3）。注：systems/04 锚点原写「抽 3」指 1.0，V2 改为起始 2、律师每次发言抽 2、上限 5、抽牌堆空则洗回弃牌堆。 */
export const V2_JUDGE_DRAW_PER_SPEECH = 2;
/** 法官手牌上限（超过时弃刚抽的多余） */
export const JUDGE_HAND_LIMIT = 5;
/** 精神亢奋 token 值（×2 倍率） */
export const PRECOGNITION_MULTIPLIER = 2;

// ─────────────────────────────────────────────────────────────
// 2.0 庭审重构常量（与上方 1.0 常量并存；状态机切换完成后清理废弃的 1.0 项）
// 锚点见 systems/锚点数值.json v2.0
// ─────────────────────────────────────────────────────────────

/** 庭审四阶段（取代 5 回合定长 TRIAL_ROUNDS） */
export const TRIAL_PHASES = ['证人引出', '交叉问询', '庭审辩驳', '总结陈词'] as const;
/** 辩驳阶段小轮数 */
export const DEBATE_SUB_ROUNDS = 2;

/** [task32] 审查模式法官质疑配额（每场，错猜也白扣一次） */
export const REVIEW_QUOTA = 3;

/** [task20] 移动牌「调度席位」步数上限（一条路线最多走几格 = 与邻座交换几次；牌面显示「1-N 步」） */
export const JUROR_MOVE_MAX_STEPS = 3;
/** [task20] 游说者每经过（交换）一格，被挤开的邻座按游说者倾向方向偏移的绝对值（整数，开放数值） */
export const LOBBYIST_PASS_DELTA = 1;

/** 敲锤时机增幅倍率（完美 / 普通；未敲 = 跳过无增幅） */
export const HAMMER_PERFECT_MULTIPLIER = 2;
export const HAMMER_NORMAL_MULTIPLIER = 1;

/** 陪审团 2.0：固定 12 = 6 敌对 + 6 自选；3×4 盘（取代 JURY_MAX/JURY_BOARD_COLS） */
export const JURY_TOTAL_V2 = 12;
export const JURY_HOSTILE_COUNT = 6;
export const JURY_CHOSEN_COUNT = 6;
export const JURY_BOARD_ROWS_V2 = 3;
export const JURY_BOARD_COLS_V2 = 4;
/** [task5] 敌对陪审员初始 baseLeaning（逆有利方向；非铁票）。
 * [task19 打表] 2→1：±2 时法官陈词牌(±2)只能把敌对推到 0 弃权、翻不动，求无罪几乎不可达成；
 * ±1 让敌对可被一张陈词牌翻面，两个密约方向都靠法官出牌可达成。 */
export const HOSTILE_BASE_LEANING = 1;

/**
 * 陪审团 2.0.1（庭前布阵重设计）。盘面 3×4=12 封顶；本场实际规模浮动。
 * 敌方由 cases.json enemyJury 点名钉死（用自带 baseLeaning，不翻符号）；玩家庭前从名册填空席。
 * 旧版 JURY_TOTAL_V2 / JURY_HOSTILE_COUNT / JURY_CHOSEN_COUNT / HOSTILE_BASE_LEANING 由本块取代，
 * trial-v2 切换到 enemyJury 后清理（见 dev/03 §实装说明）。
 */
export const JURY_BOARD_MAX_SLOTS = JURY_BOARD_ROWS_V2 * JURY_BOARD_COLS_V2; // 3×4 = 12
/** 本场总席数按难度档（开放数值；M1 暂不强制，先渲染满 12） */
export const JURY_SEATS_BY_DIFFICULTY: Record<'normal' | 'medium' | 'boss', number> = {
  normal: 6,
  medium: 9,
  boss: 12,
};
/** 每案敌方陪审员数量按难度档（开放数值；cases.json enemyJury 实际条数为准，此为打表参考） */
export const JURY_ENEMY_COUNT_BY_DIFFICULTY: Record<'normal' | 'medium' | 'boss', number> = {
  normal: 2,
  medium: 4,
  boss: 6,
};

/** 密约立场 */
export const COVENANT_OPTIONS = ['支持原告', '支持被告'] as const;

// ─────────────────────────────────────────────────────────────
// 数值范围（整数约束，loader.ts Zod 校验用）
// ─────────────────────────────────────────────────────────────

export const LEANING_BASE_MIN = -10;
export const LEANING_BASE_MAX = 10;
export const DELTA_MIN = -3;
export const DELTA_MAX = 3;

// ─────────────────────────────────────────────────────────────
// 事件系统（12，开放数值待平衡）
// ─────────────────────────────────────────────────────────────

/** 每多少月推进 1 局势篇章（单向不可逆） */
export const EVENT_MONTHS_PER_CHAPTER = 3;
/** 数值驱动事件触发：任一组织暴露值达此阈值 → 弹威胁事件 */
export const EVENT_NUMERIC_EXPOSURE_THRESHOLD = 30;
/** 月度随机事件触发概率（无数值事件可触发时） */
export const EVENT_RANDOM_CHANCE = 0.5;

// ─────────────────────────────────────────────────────────────
// 案件月数
// ─────────────────────────────────────────────────────────────

export const CASE_DURATION_NORMAL = 1;
export const CASE_DURATION_MEDIUM = 3;
export const CASE_DURATION_BOSS = 5;

// ─────────────────────────────────────────────────────────────
// 案件并行 / 过期（C1 法院大厅"双轨制"重构）
// ─────────────────────────────────────────────────────────────

/** 同时进行的案件最大数量（双轨制；Boss 仍单独阻塞） */
export const CASE_MAX_PARALLEL = 2;
/** 受理截止月份过期时的压力惩罚（"上级批评"，不扣权威；每件叠加） */
export const CASE_EXPIRY_STRESS_PENALTY = 15;

// ─────────────────────────────────────────────────────────────
// 赎买（K 段）
// ─────────────────────────────────────────────────────────────

/** 接受赎买后，该案件下轮庭审舆论类卡牌效果倍率 */
export const RANSOM_NEXT_CASE_OPINION_MULTIPLIER = 0.5;
/** 不同派系赎买金额 */
export const RANSOM_AMOUNTS: Record<string, number> = {
  '黑帮头目': 5000,
  '富商': 4000,
  '邪教高层': 3000,
  '民营企业家': 2500,
  '官员': 2000,
  '底层工人': 1000,
};
/** 赎买扣权威 */
export const RANSOM_AUTHORITY_COST = 15;

// ─────────────────────────────────────────────────────────────
// 密约奖励（task36，开放数值待打表）
// ─────────────────────────────────────────────────────────────

/** 密约达成基础奖励：支持被告=赎买黑钱（钱）/ 支持原告=政治回报（权威 + 钱） */
export const COVENANT_REWARD: Record<string, { money: number; authority: number }> = {
  '支持被告': { money: 1500, authority: 0 },
  '支持原告': { money: 800, authority: 12 },
};
/** 密约达成且判决恰好顺民意时的额外加成（既拿黑钱又顺民心，双丰收） */
export const COVENANT_OBEY_BONUS: { money: number; authority: number } = {
  money: 600,
  authority: 6,
};

// ─────────────────────────────────────────────────────────────
// 压力来源（待平衡，初始占位值）
// ─────────────────────────────────────────────────────────────

/** 每完成一次庭审的基础压力 */
export const STRESS_PER_TRIAL_BASE = 10;
/** 判决逆民意（顺应舆论 = false）时的额外压力 */
export const STRESS_PER_DEFY_OPINION = 8;
/** 判决顺民意时反而获得的"减压"（负数表示减压量） */
export const STRESS_RELIEF_PER_OBEY_OPINION = -3;
/** 行使一票否决权的额外压力 */
export const STRESS_PER_VETO = 12;
/** 庭审中药片耗尽时增加的压力（post-MVP，本轮固定不触发） */
export const STRESS_PER_PILL_EMPTY = 25;
/** 调查事件触发的压力（plans/08，post-MVP） */
export const STRESS_PER_INVESTIGATION = 10;
/** 休假减压量（plans/06 post-MVP） */
export const VACATION_STRESS_REDUCTION = 30;

// ─────────────────────────────────────────────────────────────
// 经济（钱包初始 + 月度固定支出 + 破产线）
// ─────────────────────────────────────────────────────────────

/** 初始钱包余额（开局发的盘缠） */
export const INITIAL_BALANCE = 2000;
/** 月度药片基础支出（无论案件多少，每月吃药） */
export const MONTHLY_PILL_COST = 120;
/**
 * [刺杀法官 M4'] 宅邸私人安保：月费档位制 + 抬高刺杀阈值。
 * index = securityLevel(0..SECURITY_MAX_LEVEL)；0 级 = 无安保（不收费、不抬阈值）。
 */
export const SECURITY_MAX_LEVEL = 3;
/** 各安保等级的月费（保险公司收费；0 级不收费）。开放数值，打表可调 */
export const SECURITY_TIER_MONTHLY_COST = [0, 60, 150, 320] as const;
/** 各安保等级把刺杀阈值抬高的量（致死线 = GRUDGE_MAX + 此值）。开放数值，打表可调 */
export const SECURITY_TIER_KILL_BONUS = [0, 20, 45, 75] as const;
/** 月度监狱维护（旧固定项，已被 PRISON_MAINTENANCE_* 动态公式取代，保留为 0 以免 economy 重复扣费） */
export const MONTHLY_PRISON_COST = 0;
/** 监狱维护费基础值（无犯人也要付的设施基础开销，开放数值） */
export const PRISON_MAINTENANCE_BASE = 300;
/** 监狱维护费：每名在押犯人额外开销（人数越多越重，开放数值） */
export const PRISON_MAINTENANCE_PER_PRISONER = 50;
/** 破产判定阈值：余额低于此立刻死亡（允许少量负债缓冲） */
export const BANKRUPTCY_THRESHOLD = -500;

// ─────────────────────────────────────────────────────────────
// 陪审团调整成本（A 段陪审团后半）
// ─────────────────────────────────────────────────────────────

/** 解雇一名陪审员（进 blacklisted，未来可再招回） */
export const JURY_FIRE_COST = 200;
/** 杀死一名陪审员（永久消失，Boss 战变证人候选；本轮先不算罪证） */
export const JURY_KILL_COST = 800;
/** 招募一名陪审员（从公开池子） */
export const JURY_RECRUIT_COST = 150;
/** 黑市购入一名"黑心陪审员"（post-MVP，比公开池贵） */
export const JURY_BLACKMARKET_COST = 400;

// ─────────────────────────────────────────────────────────────
// 舆论权威（07，C 段）
// ─────────────────────────────────────────────────────────────

/** 权威值上限 */
export const MAX_AUTHORITY = 100;
/** 支持率上限 */
export const MAX_SUPPORT = 100;
/** 单维度舆论范围 */
export const OPINION_MIN = -100;
export const OPINION_MAX = 100;

/** 初始权威 / 支持（开局时从 0 爬明显不够，给一个中偏高值） */
export const INITIAL_AUTHORITY = 40;
export const INITIAL_SUPPORT = 30;

/** 权威消耗点数表 */
export const AUTHORITY_COSTS: {
  veto: number;
  ransom_penalty: number;
} = {
  veto: 50,             // 一票否决（整局只够 2-3 次）
  ransom_penalty: 15,   // 赎买惩罚
};

/** 顺 / 逆民意奖惩 */
export const OBEY_AUTHORITY_GAIN = 5;
export const OBEY_SUPPORT_GAIN = 5;
export const DISOBEY_AUTHORITY_LOSS = 8;
export const DISOBEY_SUPPORT_LOSS = 8;

/** 顺 / 逆民意对各维度的基本影响（叠加到 authority delta 之上） */
export const OBEY_OPINION_DELTA = 3;      // 顺民意 = 该维度舆论 +3
export const DISOBEY_OPINION_DELTA = -5;  // 逆民意 = 该维度舆论 -5

/** 主动花钱引导舆论：单次操作的花费与效果 */
export const OPINION_MANIPULATE_COST = 200;
export const OPINION_MANIPULATE_DELTA = 5;

// ─────────────────────────────────────────────────────────────
// 黑市 / 暴露值 / 罪证 / 刺杀（08，G 段）
// ─────────────────────────────────────────────────────────────

/** 调查触发阈值：任一组织暴露值超过此值即触发调查事件 */
export const EXPOSURE_INVESTIGATION_THRESHOLD = 60;
/** 最大暴露值（单组织） */
export const MAX_EXPOSURE = 100;
/** 最大罪证值（积满 → 最终审判 / Boss 战清算） */
export const MAX_CRIME_EVIDENCE = 100;
/** 最终审判 / Boss 案的案件 id（cases.json 中法官坐被告席的终局案） */
export const FINAL_CASE_ID = 5;
/** [第三幕49] 终局庭审：前两幕 flag 调整敌对陪审员的净增减区间（开放数值，打表可调） */
export const FINAL_HOSTILE_DELTA_MIN = -2;
export const FINAL_HOSTILE_DELTA_MAX = 3;
/** [每月新闻] 罪证达到此值才出「调查」类头条（开放数值，打表可调） */
export const NEWS_EXPOSURE_THRESHOLD = 30;
/** 罪证达到此 tier 时 Boss 案解锁（可受理） */
export const FINAL_TRIAL_UNLOCK_TIER: number = 4; // 'hunted' = tier index 4 (0-based)
/** 罪证达到此 tier 时 Boss 案强制执行（无法接受其他案件直到 Boss 打完） */
export const FINAL_TRIAL_FORCE_TIER: number = 4; // 'doomed' = tier index 5 (0-based), wait actually:

// tier mapping: 0=clean, 1=suspicious, 2=watched, 3=hunted, 4=doomed
// unlock at 'hunted' (tier 3), force at 'doomed' (tier 4)
export const FINAL_TRIAL_UNLOCK_EVIDENCE = 55;  // hunted threshold
export const FINAL_TRIAL_FORCE_EVIDENCE = 85;   // doomed threshold

/** 操作暴露值增量 */
export const EXPOSURE_PER_JURY_KILL = 25;
export const EXPOSURE_PER_OPINION_MANIPULATE = 5;
/** [task36] 完成庭前密约（操纵判决）增加的暴露值——比引导舆论重、比杀人轻 */
export const EXPOSURE_PER_COVENANT = 12;
export const EXPOSURE_RANDOM_SPREAD = 8; // 随机分散到 3 个组织

/** 贿赂：花费 + 效果 */
export const BRIBE_COST_BASE = 500;
export const BRIBE_EXPOSURE_REDUCTION = 20;

/** 刺杀：花费 + 罪证副产物 */
export const ASSASSINATE_COST = 1000;
export const ASSASSINATE_CRIME_EVIDENCE_ADD = 15;

// ── 黑市下注（地下盘口）。开放数值，打表可调 ──
/** 开盘门槛：案件 opinionStrength 偏离 50 的幅度 ≥ 此值才有盘口（舆论够强才激活） */
export const BET_ACTIVATION_MARGIN = 10;
/** 赔率派彩系数（<1 = 庄家抽水；0.9 ≈ 抽水 10%） */
export const BET_PAYOUT_MULTIPLIER = 0.9;
/** 赔率下限（顺民意方向保底，避免 < 1 没有下注意义） */
export const BET_MIN_ODDS = 1.1;
/** 赔率上限（逆民意方向封顶，避免极端舆论给出离谱赔率；呼应剧情"一赔八"） */
export const BET_MAX_ODDS = 8;
/** 算赔率时人群"认为有罪"概率的 clamp 区间（避免 0/1 导致赔率爆炸） */
export const BET_PROB_CLAMP_LO = 0.1;
export const BET_PROB_CLAMP_HI = 0.9;
/** 单注本金上下限 */
export const BET_MIN_STAKE = 100;
export const BET_MAX_STAKE = 6000;
/** [step3] 下注喂暴露：每注给反腐部门的基础暴露 + 逆民意额外暴露（开放数值，打表可调） */
export const EXPOSURE_PER_BET = 8;
export const EXPOSURE_BET_DEFY_EXTRA = 6;

/** [盘口热度·纯展示] 各关注度档的基础「投注人数」（仅烘托地下赌盘氛围，不影响赔率/结算） */
export const BET_BUZZ_BASE_PUNTERS: Record<AttentionLevel, number> = {
  low: 600,
  medium: 3000,
  high: 9000,
  critical: 24000,
};
/** [盘口热度·纯展示] 人均押注额（× 投注人数 = 盘口总注额，仅展示） */
export const BET_BUZZ_AVG_STAKE = 240;

// ─────────────────────────────────────────────────────────────
// [刺杀法官] 民愤累积模型（开放数值，M4 打表）
// ─────────────────────────────────────────────────────────────

/** 民愤基础刺杀阈值（securityLevel 0 的致死线；实际致死线 = 此值 + 安保 bonus，见 SECURITY_TIER_KILL_BONUS） */
export const GRUDGE_MAX = 100;
/** 社会气氛档位阈值：[暗流涌动, 群情激愤, 杀机四伏]（绝对民愤值，不随安保浮动）；满致死线 = 刺杀 */
export const GRUDGE_TIER_THRESHOLDS = [25, 50, 75] as const;
/** 逆民意判决的民愤增量基准（实际 = 此值 × 舆论偏离 × 盘口规模系数） */
export const GRUDGE_GAIN_BASE = 50;
/** 盘口人数归一化基准（参与人数 / 此值 = 规模系数，封顶 1） */
export const GRUDGE_PUNTER_SCALE = 20000;
/** 顺民意判决的民愤降量（安抚民众） */
export const GRUDGE_DECAY_PER_OBEY = 8;
/** 民愤硬上限（= 基础阈值 + 满级安保 bonus；applyGrudgeDelta clamp 用，防 bar 越界 / 数值溢出） */
export const GRUDGE_HARD_CAP = GRUDGE_MAX + SECURITY_TIER_KILL_BONUS[SECURITY_MAX_LEVEL];
/** [宅邸平息] 花钱平息民愤：单次花费 + 降量（开放数值，打表可调） */
export const GRUDGE_APPEASE_COST = 300;
export const GRUDGE_APPEASE_AMOUNT = 20;

// ─────────────────────────────────────────────────────────────
// 医院 / 医疗科技 / 药片市场（06 后半，J 段）
// ─────────────────────────────────────────────────────────────

/** 医院股票：单次买入成本（% 为单位，买 10 股 = +10% shares = +5% discount） */
export const HOSPITAL_SHARE_COST = 300;
/** 每股增加的 share 比例（10 点 = 5% discount） */
export const SHARES_PER_PURCHASE = 10;
/** 每股增加的折扣率 */
export const DISCOUNT_PER_PURCHASE = 0.05;
/** 最大持股比例 */
export const MAX_SHARES = 100;
/** 最大折扣率 */
export const MAX_PILL_DISCOUNT = 0.5;
/** [15] 每次买入 10% 持股额外推进该院医疗进度（投资=献祭之外的合法产出线；占位，买满 10 次=+50%） */
export const HOSPITAL_INVEST_PROGRESS_GAIN = 5;

/** 假药压力惩罚 */
export const FAKE_PILL_STRESS = 15;

/** 各 tier 药片的基准月价（每月固定支出会用当前持有的最高 tier 定价） */
export const PILL_BASE_PRICES: Record<'free' | 'basic' | 'advanced' | 'premium', number> = {
  free: 0,
  basic: 120,
  advanced: 300,
  premium: 600,
};

/** 各 tier 药片的假药概率 */
export const PILL_FAKE_PROB: Record<'free' | 'basic' | 'advanced' | 'premium', number> = {
  free: 0.25,
  basic: 0.10,
  advanced: 0.02,
  premium: 0,
};

// ─────────────────────────────────────────────────────────────
// 体力与行动点（10）—— 大厅「行动半径」。锚点见 systems/10_体力与行动点.md
// 注：MOVE_COST_MATRIX 留 TS（balance.ts 唯一例外）以保 NodeId 编译期 key 完整性检查。
// ─────────────────────────────────────────────────────────────

/** 体力上限 */
export const STAMINA_MAX = 100;
/** 月度推进时自动恢复量（封顶 STAMINA_MAX；上月余值累加不清零） */
export const STAMINA_MONTHLY_RECOVER = 30;
/** 打车单价：每 1 点移动消耗折算的金钱。打车不耗体力、只花钱，任意移动都可选；越远越贵。待平衡 ¥15-30/点 */
export const STAMINA_TAXI_PRICE_PER_POINT = 20;

/**
 * 7×7 节点移动消耗矩阵（对称表，占位数值待平衡）。
 * 消耗仅由「节点对」决定，与 UI 像素位置无关；同节点 = 0。
 * 档位语义：通勤价10 / 近距15 / 中距20 / 远距25 / 对角30。
 */
export const MOVE_COST_MATRIX: Record<NodeId, Record<NodeId, number>> = {
  'court-hub':   { 'court-hub': 0, prison: 15, hospital: 15, blackmarket: 20, jury: 20, news: 15, residence: 10 },
  prison:        { 'court-hub': 15, prison: 0, hospital: 30, blackmarket: 25, jury: 20, news: 20, residence: 25 },
  hospital:      { 'court-hub': 15, prison: 30, hospital: 0, blackmarket: 25, jury: 25, news: 20, residence: 20 },
  blackmarket:   { 'court-hub': 20, prison: 25, hospital: 25, blackmarket: 0, jury: 30, news: 15, residence: 20 },
  jury:          { 'court-hub': 20, prison: 20, hospital: 25, blackmarket: 30, jury: 0, news: 25, residence: 15 },
  news:          { 'court-hub': 15, prison: 20, hospital: 20, blackmarket: 15, jury: 25, news: 0, residence: 15 },
  residence:     { 'court-hub': 10, prison: 25, hospital: 20, blackmarket: 20, jury: 15, news: 15, residence: 0 },
};
