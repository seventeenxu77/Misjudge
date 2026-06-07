/**
 * 法官健康与医疗 - 类型定义（06 完整版）
 *
 * 核心循环（已落地）：寿命倒计时 + 压力累积 + 心脏病发作 + 死亡。
 * J 段新增：MedicalTech / HospitalInvestment / PillMarket。
 */

// ─────────────────────────────────────────────────────────────
// 药片档位
// ─────────────────────────────────────────────────────────────

export type PillTier = 'free' | 'basic' | 'advanced' | 'premium';

// ─────────────────────────────────────────────────────────────
// 法官健康状态（运行时）
// ─────────────────────────────────────────────────────────────

export type DeathReason =
  | 'lifespan'
  | 'heart_attack'
  | 'bankruptcy'
  | 'assassinated'
  | 'final_trial';

export interface JudgeHealth {
  totalMonthsLived: number;
  monthsRemaining: number;
  stressLevel: number;                       // 0-100
  heartAttacksUsed: number;                  // 0 ~ HEART_ATTACK_LIMIT
  isDead: boolean;
  deathReason?: DeathReason;
  unlockedTechs: number[];                   // 已研发的科技 id（数字）
}

// ─────────────────────────────────────────────────────────────
// 医疗科技
// ─────────────────────────────────────────────────────────────

export type MedicalTechTier = 'junior' | 'intermediate' | 'senior' | 'godlike';

// ─────────────────────────────────────────────────────────────
// 生化改造（implant）—— 医疗科技的「功能」类（systems/15 第二产出线）
// ─────────────────────────────────────────────────────────────

/** 身体部位槽（每槽装 1 个改造，换同槽需替换旧的） */
export type ImplantSlot = 'limbs' | 'heart' | 'neural' | 'organ';

/** 改造的功能增益效果（discriminated union；先全定义，消费端分批接入） */
export type ImplantEffect =
  | { type: 'walk_discount'; value: number }          // 🦿四肢：走路体力消耗 ×(1−value)，接 10 体力
  | { type: 'monthly_stress_relief'; value: number }  // 🫀心脏：每月 −value 压力，接 06 健康
  | { type: 'hand_size_init'; value: number }         // 🧠神经：庭审初始手牌 +value，接 04 卡牌
  | { type: 'hand_size_max'; value: number }          // 🧠神经：手牌上限 +value
  | { type: 'draw_per_turn'; value: number }          // 🧠神经：每回合抽牌 +value
  | { type: 'surgery_cost_discount'; value: number }; // 🩸器官：延寿手术费 ×(1−value)，接 §一涨价管线

/** 4 槽改造装备状态：槽 → 已装改造 id（null = 空） */
export type ImplantState = Record<ImplantSlot, number | null>;

export interface MedicalTech {
  id: number;
  slug?: string;
  name: string;                              // 中文 UI
  tier: MedicalTechTier;                     // implant 按 rank 映射档位，逻辑只看 kind/slot/rank
  cost: number;                              // 单次费用（¥）
  hospitalId: number;                        // 归属哪家医院
  requiredProgress: number;                  // 解锁所需的献祭进度（%）
  description: string;                       // 一句话说明
  /** 科技类别：缺省视为续命手术（向后兼容现有 6 条 surgery 数据） */
  kind?: 'surgery' | 'implant';
  /** [surgery] 延寿月数；implant 无此字段 */
  lifeExtensionMonths?: 3 | 6 | 12 | 36;
  /** [implant] 身体部位槽 */
  slot?: ImplantSlot;
  /** [implant] 档位 I/II/III/IV = 1/2/3/4 */
  rank?: number;
  /** [implant] 功能增益效果 */
  implantEffect?: ImplantEffect;
}

// ─────────────────────────────────────────────────────────────
// 医院投资
// ─────────────────────────────────────────────────────────────

export interface HospitalInvestment {
  hospitalId: number;
  hospitalName: string;
  /** 持股比例 0-100（每 10 股 = 5% pill discount，上限 50%） */
  sharesHeld: number;
  /** 持股带来的药片折扣率 0-0.5 */
  pillDiscountRate: number;
  /** 累积的献祭进度（0-100），每到达一个科技的 requiredProgress 即解锁 */
  medicalProgress: number;
}

// ─────────────────────────────────────────────────────────────
// 药片市场
// ─────────────────────────────────────────────────────────────

export interface PillMarket {
  /** 各档位药片的基准价格（每月开支时使用对应 tier 的价格） */
  basePrices: Record<PillTier, number>;
  /** 各档位买到假药的概率（0-1） */
  fakeProbability: Record<PillTier, number>;
}

// ─────────────────────────────────────────────────────────────
// 事件结果
// ─────────────────────────────────────────────────────────────

export interface HeartAttackResult {
  newHealth: JudgeHealth;
  isDeath: boolean;
  trialForcedLoss: boolean;
  stressReduction: number;
  lifeMonthsPenalty: number;
  heartAttacksUsedAfter: number;
}

export interface PillConsumeResult {
  /** 是否吃到了假药 */
  fake: boolean;
  /** 若假药，额外加的压力 */
  fakeStressDelta: number;
}

export interface SurgeryResult {
  tech: MedicalTech;
  /** 实际延长的月数（受 5 年硬封顶 clamp 后的值） */
  actualExtension: number;
  /** 手术后剩余寿命 */
  monthsRemainingAfter: number;
}
