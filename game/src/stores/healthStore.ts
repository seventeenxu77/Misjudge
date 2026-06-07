/**
 * 健康 Pinia store（06 完整版）
 *
 * 持有 JudgeHealth + 医院投资 + 药片市场。
 * 跨 store 联动走 orchestrator。
 */

import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import type {
  DeathReason,
  HeartAttackResult,
  HospitalInvestment,
  ImplantState,
  JudgeHealth,
  MedicalTech,
  PillMarket,
  PillTier,
  SurgeryResult,
} from '@/types';
import * as healthSys from '@/systems/health';
import { medicalTechs as allTechs } from '@/data/loader';
import {
  HEART_ATTACK_LIMIT,
  HOSPITAL_INVEST_PROGRESS_GAIN,
  MAX_LIFESPAN_MONTHS,
  PILL_BASE_PRICES,
  PILL_FAKE_PROB,
} from '@/data/balance';
import * as orchestrator from './orchestrator';

export const useHealthStore = defineStore('health', () => {
  // ───── State ─────
  const state = ref<JudgeHealth>(healthSys.createInitialHealth());
  const lastHeartAttack = ref<HeartAttackResult | null>(null);

  /** 3 家医院 */
  const hospitals = ref<HospitalInvestment[]>([
    { hospitalId: 1, hospitalName: '市立第一医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
    { hospitalId: 2, hospitalName: '尚贤私立医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
    { hospitalId: 3, hospitalName: '京都大学附属医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
  ]);

  const pillMarket = ref<PillMarket>({
    basePrices: PILL_BASE_PRICES,
    fakeProbability: PILL_FAKE_PROB,
  });

  /** [15 生化改造] 4 身体槽的装备状态（null = 空槽） */
  const implants = ref<ImplantState>({ limbs: null, heart: null, neural: null, organ: null });

  // ───── Getters ─────
  const isDying = computed(() => state.value.monthsRemaining <= 3);
  const stressDangerZone = computed(() => state.value.stressLevel >= 80);
  const heartAttacksRemaining = computed(
    () => HEART_ATTACK_LIMIT - state.value.heartAttacksUsed,
  );
  const isDead = computed(() => state.value.isDead);

  /** 当前的药片折扣率（所有医院持股汇总） */
  const currentDiscount = computed(() =>
    Math.min(0.5, hospitals.value.reduce((s, h) => s + h.pillDiscountRate, 0)),
  );

  /** 折扣后的各档位药片价格 */
  const pillPrices = computed(() =>
    healthSys.getPillPrices(pillMarket.value.basePrices, hospitals.value),
  );

  /** 当前已解锁但未使用的手术列表 */
  const availableSurgeries = computed<MedicalTech[]>(() =>
    allTechs.filter(
      (t) => t.kind !== 'implant' &&
        !state.value.unlockedTechs.includes(t.id) &&
        hospitals.value.find((h) => h.hospitalId === t.hospitalId && h.medicalProgress >= t.requiredProgress),
    ),
  );

  /** 所有可查看的已解锁科技 */
  const allUnlockedTechs = computed<MedicalTech[]>(() =>
    allTechs.filter((t) => state.value.unlockedTechs.includes(t.id)),
  );

  /** [15 生化改造] 已达进度、可安装的功能改造（含可替换已装的更高/低档） */
  const availableImplants = computed<MedicalTech[]>(() =>
    allTechs.filter(
      (t) => t.kind === 'implant' &&
        hospitals.value.find((h) => h.hospitalId === t.hospitalId && h.medicalProgress >= t.requiredProgress),
    ),
  );

  /** [15 🦿四肢改造] 走路体力消耗保留系数（1=无改造；钛合金骨骼=0.5）。orchestrator 注入 staminaStore.move。 */
  const walkDiscountFactor = computed(() => {
    const id = implants.value.limbs;
    if (id === null) return 1;
    const eff = allTechs.find((t) => t.id === id)?.implantEffect;
    return eff?.type === 'walk_discount' ? 1 - eff.value : 1;
  });

  /** [15 🫀心脏改造] 每月被动减压量（0=无改造；备用心脏=20）。orchestrator.advanceMonth 月初施加。 */
  const monthlyStressRelief = computed(() => {
    const id = implants.value.heart;
    if (id === null) return 0;
    const eff = allTechs.find((t) => t.id === id)?.implantEffect;
    return eff?.type === 'monthly_stress_relief' ? eff.value : 0;
  });

  // ───── Actions ─────

  function reset(): void {
    state.value = healthSys.createInitialHealth();
    lastHeartAttack.value = null;
    hospitals.value = [
      { hospitalId: 1, hospitalName: '市立第一医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
      { hospitalId: 2, hospitalName: '尚贤私立医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
      { hospitalId: 3, hospitalName: '京都大学附属医院', sharesHeld: 0, pillDiscountRate: 0, medicalProgress: 0 },
    ];
    pillMarket.value = { basePrices: PILL_BASE_PRICES, fakeProbability: PILL_FAKE_PROB };
    implants.value = { limbs: null, heart: null, neural: null, organ: null };
  }

  function addStress(delta: number): void {
    if (state.value.isDead) return;
    const { newHealth, heartAttackTriggered } = healthSys.accumulateStress(state.value, delta);
    state.value = newHealth;
    if (heartAttackTriggered) orchestrator.handleHeartAttack();
  }

  function recordHeartAttack(): HeartAttackResult {
    const res = healthSys.triggerHeartAttack(state.value);
    state.value = res.newHealth;
    lastHeartAttack.value = res;
    return res;
  }

  function dismissHeartAttack(): void {
    lastHeartAttack.value = null;
  }

  /** 庭审每回合消耗一片药，含假药判定 */
  function consumeRoundPill(tier: PillTier): { pillEmpty: boolean; fake: boolean; fakeStressDelta: number } {
    const fakeProb = pillMarket.value.fakeProbability[tier] ?? 0.10;
    const { newHealth, pillEmpty, fake, fakeStressDelta } = healthSys.consumePill(state.value, tier, fakeProb);
    state.value = newHealth;
    if (fake) console.warn(`[healthStore] 假药！+${fakeStressDelta} 压力`);
    return { pillEmpty, fake, fakeStressDelta };
  }

  function advanceMonth(): { isDeath: boolean } {
    const { newHealth, isDeath } = healthSys.advanceMonth(state.value);
    state.value = newHealth;
    return { isDeath };
  }

  function markDead(reason: DeathReason): void {
    state.value = healthSys.markDead(state.value, reason);
  }

  // ─────────────────────────────────────────────────────────────
  // 医院投资（J 段新增）
  // ─────────────────────────────────────────────────────────────

  /** 买一家医院的股票：加持股+药价折扣，并推进该院医疗进度（投资=献祭之外的合法产出线）。返回是否买成。 */
  function investInHospital(hospitalId: number): boolean {
    const idx = hospitals.value.findIndex((h) => h.hospitalId === hospitalId);
    if (idx < 0) return false;
    const before = hospitals.value[idx].sharesHeld;
    const { hospital } = healthSys.investInHospital(hospitals.value[idx]);
    if (hospital.sharesHeld === before) return false; // 持股未变 = 已满，没买成
    hospitals.value[idx] = hospital;
    // [15] 投资也推进医疗进度（与献祭并列；advanceMedicalProgress 会顺带检查新解锁）
    advanceMedicalProgress(hospitalId, HOSPITAL_INVEST_PROGRESS_GAIN);
    return true;
  }

  /** 监狱献祭后，把进度注入对应医院并返回新解锁的科技 */
  function advanceMedicalProgress(hospitalId: number, progressGain: number): MedicalTech[] {
    const idx = hospitals.value.findIndex((h) => h.hospitalId === hospitalId);
    if (idx < 0) return [];
    const { hospital, newlyUnlocked } = healthSys.advanceMedicalProgress(
      hospitals.value[idx],
      progressGain,
      allTechs,
      state.value.unlockedTechs,
    );
    hospitals.value[idx] = hospital;
    return newlyUnlocked;
  }

  /** 做寿命延长手术 */
  function performSurgery(techId: number): SurgeryResult | null {
    const tech = allTechs.find((t) => t.id === techId);
    if (!tech) return null;
    if (state.value.unlockedTechs.includes(techId)) return null; // 已做过
    // check hospital has enough progress
    const h = hospitals.value.find((h2) => h2.hospitalId === tech.hospitalId);
    if (!h || h.medicalProgress < tech.requiredProgress) return null;

    const { newHealth, actualExtension } = healthSys.performSurgery(state.value, tech);
    state.value = newHealth;
    return { tech, actualExtension, monthsRemainingAfter: newHealth.monthsRemaining };
  }

  /** [15 生化改造] 安装功能改造到对应身体槽（替换同槽旧的）；纯状态写入，扣钱/校验余额走 orchestrator。 */
  function installImplant(techId: number): boolean {
    const tech = allTechs.find((t) => t.id === techId);
    if (!tech || tech.kind !== 'implant' || !tech.slot) return false;
    const h = hospitals.value.find((h2) => h2.hospitalId === tech.hospitalId);
    if (!h || h.medicalProgress < tech.requiredProgress) return false;
    implants.value = { ...implants.value, [tech.slot]: techId };
    return true;
  }

  /** [12 事件] 续命/折寿：直接增减剩余寿命月数（clamp 0..封顶 60）。区别于 performSurgery（走医疗科技解锁） */
  function addLifeMonths(delta: number): void {
    const next = Math.max(0, Math.min(MAX_LIFESPAN_MONTHS, state.value.monthsRemaining + delta));
    state.value = { ...state.value, monthsRemaining: next };
  }

  return {
    state,
    hospitals,
    pillMarket,
    lastHeartAttack,
    isDying,
    stressDangerZone,
    heartAttacksRemaining,
    isDead,
    currentDiscount,
    pillPrices,
    availableSurgeries,
    allUnlockedTechs,
    reset,
    addStress,
    recordHeartAttack,
    dismissHeartAttack,
    consumeRoundPill,
    advanceMonth,
    markDead,
    investInHospital,
    advanceMedicalProgress,
    performSurgery,
    addLifeMonths,
    implants,
    walkDiscountFactor,
    monthlyStressRelief,
    availableImplants,
    installImplant,
  };
});
