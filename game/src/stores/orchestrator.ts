/**
 * Orchestrator - 跨 store 协调层
 *
 * 不是 Pinia store——仅是一组导出函数，由 UI 层调用以编排跨 store 联动。
 * 所有 store 保持单向依赖 orchestrator（store 之间不互相 import）。
 *
 * 本轮（candidate 2）新增：
 *   - advanceMonth：包装 caseStore.advanceToNextMonth + healthStore.advanceMonth
 *   - handleHeartAttack：替换 stub 为真实链路
 *   - startJudgeTurn：消耗一颗药片
 *   - endJudgeTurn：庭审结束时累积压力（顺/逆舆论不同档位）
 *   - resetGame：death screen 重开时统一重置所有 store
 */

import type { ActiveCase, BetDirection, BlackMarketBet, BribeResult, CardTarget, CaseResolution, ScriptedTurn, Commission, EventEffect, ExposureOrg, OpinionMatrix, NodeId } from '@/types';
import type { CovenantSide } from '@/types/trial-v2'; // [V2-TEMP]
import { getCardById, getCaseById, getV2CardById, newsTemplates, medicalTechs } from '@/data/loader';
import { EXPOSURE_ORG_LABELS } from '@/types';
import {
  BET_MAX_STAKE,
  BET_MIN_STAKE,
  BRIBE_COST_BASE,
  GRUDGE_APPEASE_AMOUNT,
  GRUDGE_APPEASE_COST,
  EXPOSURE_BET_DEFY_EXTRA,
  CASE_EXPIRY_STRESS_PENALTY,
  FINAL_TRIAL_FORCE_EVIDENCE,
  FINAL_TRIAL_UNLOCK_EVIDENCE,
  RANSOM_AMOUNTS,
  RANSOM_AUTHORITY_COST,
  RANSOM_NEXT_CASE_OPINION_MULTIPLIER,
  STRESS_PER_DEFY_OPINION,
  STRESS_PER_TRIAL_BASE,
  STRESS_PER_VETO,
  STRESS_RELIEF_PER_OBEY_OPINION,
  EVENT_MONTHS_PER_CHAPTER,
  EVENT_NUMERIC_EXPOSURE_THRESHOLD,
  EVENT_RANDOM_CHANCE,
  VACATION_STRESS_REDUCTION,
} from '@/data/balance';
import * as repSys from '@/systems/reputation';
import * as eventsSys from '@/systems/events'; // [12 事件系统]
import * as newsSys from '@/systems/news'; // [每月新闻]
import * as bettingSys from '@/systems/betting'; // [08 下注]
import * as exposureSys from '@/systems/exposure'; // [08 刺杀法官]
import { useCardStore } from './cardStore';
import { useCaseStore } from './caseStore';
import { useHealthStore } from './healthStore';
import { useStaminaStore } from './staminaStore'; // [10 体力]
import { useJuryStore } from './juryStore';
import { useTrialStore } from './trialStore';
import { useTrialStoreV2 } from './trialStoreV2'; // [V2-TEMP]
import { useCommissionStore } from './commissionStore'; // [11 任务系统]
import { useWalletStore } from './walletStore';
import { useReputationStore } from './reputationStore';
import { useExposureStore } from './exposureStore';
import { useBettingStore } from './bettingStore'; // [08 下注]
import { usePrisonStore } from './prisonStore';
import { useEventStore } from './eventStore'; // [12 事件系统]
import { useEndingStore } from './endingStore'; // [第三幕 终局结局]
import { useNewsStore } from './newsStore'; // [每月新闻]

// ─────────────────────────────────────────────────────────────
// 启动
// ─────────────────────────────────────────────────────────────

/** App 启动时调用一次：把 JSON 数据加载进各 store。 */
export function bootstrapData(): void {
  useCaseStore().loadCasesFromData();
  useJuryStore().loadJurorsFromData();
  useCardStore().loadLibraryFromData();
  // healthStore / walletStore / repStore 通过 ref 默认值即等价于 createInitial；
  // 但显式调用 reset 让"重开/重载"行为统一。
  useHealthStore().reset();
  useWalletStore().reset();
  useReputationStore().reset();
  useExposureStore().reset();
  usePrisonStore().reset();
  useStaminaStore().reset(); // [10 体力]
  useBettingStore().reset(); // [08 下注]
}

/** Death screen 的"重新开始"调用，统一重置所有运行时状态 */
export function resetGame(): void {
  const caseStore = useCaseStore();
  const juryStore = useJuryStore();
  const cardStore = useCardStore();
  const trialStore = useTrialStore();
  const healthStore = useHealthStore();
  const walletStore = useWalletStore();
  const repStore = useReputationStore();
  const expStore = useExposureStore();
  const prisonStore = usePrisonStore();

  trialStore.resetTrial();
  cardStore.discardHand();
  // caseStore 没有显式 reset action——直接重新加载 + 清运行状态
  caseStore.activeCases = [];
  caseStore.completedCases = [];
  caseStore.lastResolutions = [];
  caseStore.currentMonth = 1;
  caseStore.loadCasesFromData(); // 重填 pending
  // juryStore：重新加载 pool（清掉运行时坐过的 board，currentBoard 在 startTrial 时会重建）
  juryStore.loadJurorsFromData();
  healthStore.reset();
  walletStore.reset();
  repStore.reset();
  expStore.reset();
  prisonStore.reset();
  useCommissionStore().reset();
  useEventStore().reset();
  useEndingStore().reset();
  useNewsStore().reset();
  useStaminaStore().reset(); // [10 体力]
  useBettingStore().reset(); // [08 下注]
}

// ─────────────────────────────────────────────────────────────
// 月度推进（跨 case + health）
// ─────────────────────────────────────────────────────────────

/**
 * 玩家点"推进到下个月"时调用。
 *
 * 顺序：
 *   1. caseStore.advanceToNextMonth → 推进到期案件，产出 CaseResolution[]
 *   2. walletStore.clearLastMonthSnapshot —— 清上月明细
 *   3. 对每个 CaseResolution 调 reputation.applyCaseResult（舆论权威变更）
 *   4. 对每个 CaseResolution 调 wallet.applyCaseEarnings 入账（基础工资 + 顺民意奖金）
 *   5. wallet.applyMonthlyExpenses —— 扣月度固定支出（药片、安保等）
 *   6. wallet.isBankrupt → 若破产 → healthStore.markDead('bankruptcy')
 *   7. healthStore.advanceMonth → 寿命 -1，可能 isDeath='lifespan'
 *
 * UI 监听 healthStore.isDead 显示 DeathScreen；监听 wallet.lastMonthEntries 显示明细。
 */
export function advanceMonth(): { resolutions: CaseResolution[]; isDeath: boolean } {
  const caseStore = useCaseStore();
  const healthStore = useHealthStore();
  const walletStore = useWalletStore();
  const repStore = useReputationStore();
  const prisonStore = usePrisonStore();
  const expStore = useExposureStore();
  const juryStore = useJuryStore();
  const staminaStore = useStaminaStore(); // [10 体力]

  // [10 体力] 月末：不在宅邸则静默传送回宅邸（不扣体力、无 modal），再进结算
  if (staminaStore.currentNode !== 'residence') staminaStore.forceReturnHome();

  const resolutions = caseStore.advanceToNextMonth();
  const month = caseStore.currentMonth;

  // 受理过期：未在 deadlineMonth 前受理的 pending 案件 → 上级批评，+压力
  const expiredCases = caseStore.expirePendingCases();
  if (expiredCases.length > 0) {
    healthStore.addStress(CASE_EXPIRY_STRESS_PENALTY * expiredCases.length);
  }

  walletStore.clearLastMonthSnapshot();

  // 舆论权威变更（对每个到期案件）
  for (const r of resolutions) {
    const c = caseStore.getCase(r.caseId);
    if (c) {
      const dim = repSys.mapCaseToDimension(c.id, c.charges, c.expectedOpinion);
      repStore.applyCaseResult({
        caseId: r.caseId,
        result: r.finalResult,
        expectedOpinion: c.expectedOpinion,
        dimension: dim,
      });
    }
  }

  for (const r of resolutions) {
    const c = caseStore.getCase(r.caseId);
    const title = c?.title ?? `案件 #${r.caseId}`;
    const newTxs = walletStore.applyCaseEarnings(r, month, title);
    walletStore.pushLastMonthEntries(newTxs);
  }

  const { breakdown } = walletStore.applyMonthlyExpenses(
    month,
    expStore.state.securityLevel,
  );
  walletStore.pushLastMonthEntries(breakdown);

  // 破产判定
  if (walletStore.isBankrupt && !healthStore.isDead) {
    healthStore.markDead('bankruptcy');
  }

  // 有罪判决 → 犯人入狱
  for (const r of resolutions) {
    if (!r.forcedLossDueToHeartAttack && r.finalResult === 'guilty') {
      const c = caseStore.getCase(r.caseId);
      const title = c?.title ?? `案件 #${r.caseId}`;
      prisonStore.imprisonFromCase(r.caseId, title, month);
    }
  }

  // 每月监狱维护费（人数越多越重，无条件扣）
  const maintenance = prisonStore.maintenanceFee;
  if (maintenance > 0) {
    walletStore.addTransaction(
      month,
      -maintenance,
      'monthly_prison',
      `第 ${month} 月监狱维护（${prisonStore.prisonerCount} 人）`,
    );
    walletStore.pushLastMonthEntries([
      walletStore.state.transactions[walletStore.state.transactions.length - 1],
    ].filter((t): t is NonNullable<typeof t> => t !== undefined));
  }

  // 每月监狱劳力收入（流水线开启时才收）
  const labor = prisonStore.collectLabor();
  if (prisonStore.state.laborLineActive && labor.totalIncome > 0) {
    walletStore.addTransaction(
      month,
      labor.totalIncome,
      'other',
      `监狱劳力收入（${prisonStore.prisonerCount} 人）`,
    );
    walletStore.pushLastMonthEntries([
      walletStore.state.transactions[walletStore.state.transactions.length - 1],
    ].filter((t): t is NonNullable<typeof t> => t !== undefined));
  }

  // 每月暴动判定
  const riot = prisonStore.checkMonthlyRiot();
  if (riot.occurred) {
    walletStore.addTransaction(
      month,
      -riot.goldLost,
      'other',
      `监狱暴动！损失 ¥${riot.goldLost}`,
    );
    healthStore.addStress(riot.stressDelta);
  }

  // 调查检测：任一组织暴露值 >= 阈值 → 触发调查事件（+ 压力 + 消耗一次调查机会）
  const invEvents = expStore.checkInvestigations();
  for (const ev of invEvents) {
    expStore.resolveInvestigation(ev.org, month);
    healthStore.addStress(ev.stressDelta);
  }

  // 最终审判检测：罪证达标 → Boss 案强制上线
  const evidence = expStore.state.crimeEvidence;
  const bossCompleted = caseStore.completedCases.some((r) => r.caseId === 5);
  const bossAlreadyActive = caseStore.activeCases.some((ac) => ac.case.id === 5);
  const bossInPending = caseStore.pendingCases.some((c) => c.id === 5);

  if (!bossCompleted && !bossAlreadyActive) {
    if (evidence >= FINAL_TRIAL_FORCE_EVIDENCE) {
      // 强制受理 Boss 案
      if (!bossInPending) {
        const bossCase = getCaseById(5);
        if (bossCase && !caseStore.pendingCases.some((c) => c.id === 5)) {
          caseStore.pendingCases.unshift(bossCase);
        }
      }
      // 自动受理
      if (!bossAlreadyActive) {
        caseStore.acceptPendingCase(5);
      }
    } else if (evidence >= FINAL_TRIAL_UNLOCK_EVIDENCE) {
      // 解锁但不强制
      if (!bossInPending) {
        const bossCase = getCaseById(5);
        if (bossCase && !caseStore.pendingCases.some((c) => c.id === 5)) {
          caseStore.pendingCases.unshift(bossCase);
        }
      }
    }
  }

  // 被杀陪审员 → Boss 案件证人
  if (bossAlreadyActive || caseStore.activeCases.some((ac) => ac.case.id === 5)) {
    const killed = juryStore.pool.killedJurors;
    if (killed.length > 0) {
      // 动态生成证人牌：每个被杀陪审员 → 一张 extra 证人牌加入 Boss 案的 opponentScript
      // （这需要修改 case 的 opponentScript 动态追加——保持简单：仅在 UI 提示）
      console.log(
        `[orchestrator] ⚠️ Boss 案件进行中——${killed.length} 名被杀陪审员成为原告证人`,
      );
    }
  }

  // [15 🫀心脏改造] 月度被动减压（在寿命推进/死亡判定前先恢复）
  if (healthStore.monthlyStressRelief > 0) healthStore.addStress(-healthStore.monthlyStressRelief);
  const { isDeath } = healthStore.advanceMonth();
  staminaStore.monthlyRecover(); // [10 体力] 月度恢复 +30（封顶 100，余值累加）
  // [12 事件] 月度事件 tick：status 递减 + 篇章推进 + 触发检查
  if (!isDeath) tickEventsMonthly();

  // [每月新闻] 月末聚合本月头条（判决/调查/时局/花边）。chapterProgress 在月tick后归零=刚跨章
  if (!isDeath) {
    const ev = useEventStore();
    const chapterAdvanced = ev.chapter >= 1 && ev.state.chapterProgress === 0;
    const verdicts = resolutions.map((r) => {
      const c = caseStore.getCase(r.caseId);
      return {
        defendant: c?.defendant.name ?? '被告',
        charge: c?.charges?.[0] ?? '渎职',
        guilty: r.finalResult === 'guilty',
      };
    });
    useNewsStore().setMonthlyNews(
      newsSys.generateMonthlyNews(
        {
          month,
          chapter: ev.chapter,
          chapterAdvanced,
          crimeEvidence: useExposureStore().state.crimeEvidence,
          verdicts,
        },
        newsTemplates,
        Math.random(),
      ),
    );
  }
  return { resolutions, isDeath };
}

// ─────────────────────────────────────────────────────────────
// [10 体力与行动点] 大厅移动 + 休假
// ─────────────────────────────────────────────────────────────

/**
 * 大厅地图移动到目标节点：扣体力 + 更新所在节点。
 * 返回 success/cost；体力不足时 success=false（UI 据此拦截，不进子页）。
 * 同节点（cost 0）= 自由重进。
 */
export function navigateToNode(target: NodeId): { success: boolean; cost: number } {
  const staminaStore = useStaminaStore();
  const healthStore = useHealthStore();
  // [15 🦿四肢改造] 注入义肢减免系数（staminaStore 不能 import healthStore，故由 orchestrator 读取传入）
  const { success, cost } = staminaStore.move(target, healthStore.walkDiscountFactor);
  if (success) maybeFireEncounter(target); // [庭前探案] 到达节点 → 查本案探案点弹调查事件
  return { success, cost };
}

/**
 * [庭前探案] 到达某节点后，若有 active case 在此节点挂着「未探」的探案点 → 弹调查事件。
 * 一次性：事件选项的 flag effect（inv_<caseId>_<node>）置位后不再触发。走路 / 打车到达都触发。
 */
function maybeFireEncounter(node: NodeId): void {
  const eventStore = useEventStore();
  if (eventStore.hasActiveEvent) return; // 已有事件演出中，不叠弹
  const caseStore = useCaseStore();
  for (const ac of caseStore.activeCases) {
    const sites = ac.case.investigationSites;
    if (!sites) continue;
    // 本案第几次庭审月（1-based；当前月非本案庭审月则为 0，带 month 锁的 site 不会命中）
    const trialIdx = ac.scheduledTrialMonths.indexOf(caseStore.currentMonth) + 1;
    for (const s of sites) {
      if (s.node !== node) continue;
      if (s.month != null && s.month !== trialIdx) continue;
      if (eventStore.hasFlag(`inv_${ac.case.id}_${s.node}`)) continue;
      eventStore.fireEvent(s.eventId);
      return; // 一次只弹一个
    }
  }
}

/**
 * 打车前往目标节点：扣车费（移动消耗 × 单价）+ 切换所在节点，**不消耗体力**。
 * 任意移动皆可打车；跨 wallet/stamina，故收口在 orchestrator。钱不足返回 success:false（UI 据此禁用）。
 */
export function takeTaxi(target: NodeId, label: string): { success: boolean; fare: number } {
  const staminaStore = useStaminaStore();
  const walletStore = useWalletStore();
  const caseStore = useCaseStore();
  const fare = staminaStore.taxiFare(target);
  if (walletStore.balance < fare) return { success: false, fare };
  walletStore.addTransaction(caseStore.currentMonth, -fare, 'taxi', `打车前往「${label}」`);
  staminaStore.teleport(target);
  maybeFireEncounter(target); // [庭前探案] 打车到达也触发调查事件
  return { success: true, fare };
}

/**
 * 休假（宅邸专属）：-30 压力 + 体力回满。
 * 守卫：必须在宅邸（currentNode==='residence'）；跨 health/stamina，故收口在 orchestrator。
 * 返回是否实际执行（不在宅邸 / 已满状态 → false，UI 据此给「无需休假」文案）。
 */
export function takeVacation(): boolean {
  const staminaStore = useStaminaStore();
  const healthStore = useHealthStore();
  if (staminaStore.currentNode !== 'residence') return false;
  // 压力已 0 且体力已满 → 无需休假
  if (healthStore.state.stressLevel <= 0 && staminaStore.current >= staminaStore.max) {
    return false;
  }
  healthStore.addStress(-VACATION_STRESS_REDUCTION);
  staminaStore.resetToMax();
  return true;
}

/**
 * [15 生化改造] 安装功能改造：校验是 implant + 进度达标 + 余额够 → 扣钱 + 写入身体槽（替换同槽旧的）。
 * 跨 health/wallet，故收口在 orchestrator。返回 success + 花费。
 */
export function installImplant(techId: number): { success: boolean; cost: number } {
  const healthStore = useHealthStore();
  const walletStore = useWalletStore();
  const caseStore = useCaseStore();
  const tech = medicalTechs.find((t) => t.id === techId);
  if (!tech || tech.kind !== 'implant') return { success: false, cost: 0 };
  if (walletStore.balance < tech.cost) return { success: false, cost: tech.cost };
  if (!healthStore.installImplant(techId)) return { success: false, cost: tech.cost };
  walletStore.addTransaction(caseStore.currentMonth, -tech.cost, 'medical', `生化改造：${tech.name}`);
  return { success: true, cost: tech.cost };
}

// ─────────────────────────────────────────────────────────────
// 赎买（05；入口在监狱「会客探视室」，黑市亦复用）
// ─────────────────────────────────────────────────────────────

/**
 * 赎买一桩在审案件的被告（限特定派系）。
 * 收益：巨额黑钱（不增暴露值）；代价：扣权威 + 标记该案下一轮庭审舆论卡 ×0.5。
 * 成功返回 true；派系不符 / 权威不足返回 false。
 */
export function ransomCase(caseId: number): boolean {
  const caseStore = useCaseStore();
  const repStore = useReputationStore();
  const walletStore = useWalletStore();

  const ac = caseStore.activeCases.find((a) => a.case.id === caseId);
  const faction = ac?.case.defendantFaction;
  if (!faction || RANSOM_AMOUNTS[faction] === undefined) return false;
  if (repStore.authority < RANSOM_AUTHORITY_COST) return false;

  const amount = RANSOM_AMOUNTS[faction] ?? 2000;
  repStore.consume({ kind: 'ransom_penalty' });
  walletStore.addTransaction(
    caseStore.currentMonth,
    amount,
    'ransom_income',
    `赎买 #${caseId}「${ac!.case.title}」→ 黑钱不涨暴露`,
  );
  caseStore.ransomedCaseIds.add(caseId);
  return true;
}

// ─────────────────────────────────────────────────────────────
// 庭审生命周期
// ─────────────────────────────────────────────────────────────

/**
 * 启动一场庭审。若案件还在 pending，先受理；否则用已 active 的案件。
 */
export function startTrial(caseId: number): void {
  const caseStore = useCaseStore();
  const juryStore = useJuryStore();
  const cardStore = useCardStore();
  const trialStore = useTrialStore();

  const isAlreadyActive = caseStore.activeCases.some(
    (ac) => ac.case.id === caseId,
  );
  if (!isAlreadyActive) {
    caseStore.acceptPendingCase(caseId);
  }

  const c = caseStore.getCase(caseId);
  if (!c) throw new Error(`[orchestrator] Case #${caseId} 不存在`);

  // 初始化该案件的陪审团 override（第一次受理时从默认 composition snapshot）
  juryStore.initCaseOverride(caseId, c.juryComposition);

  // 赎买标记：该案是否被赎买过（下一轮庭审舆论卡牌效果 ×0.5）
  if (caseStore.ransomedCaseIds.has(caseId)) {
    trialStore.setRansomed(true);
    caseStore.ransomedCaseIds.delete(caseId);
  } else {
    trialStore.setRansomed(false);
  }

  juryStore.initBoardForCase(c);
  cardStore.initDeckForTrial(c);

  const jurors = juryStore.getJurorsForCase(c);
  const handCards = cardStore.currentDeck.hand.map((inst) => inst.card);
  trialStore.startTrial(c, jurors, handCards);
}

// ─────────────────────────────────────────────────────────────
// [V2-TEMP] 四阶段 V2 庭审生命周期（与上方 1.0 并存；清除见 dev/庭审2.0-V2并存说明.md）
// ─────────────────────────────────────────────────────────────

/**
 * [V2-TEMP] 启动一场四阶段 V2 庭审。仿 startTrial：案件还在 pending 先受理。
 * 跨 store 初始化（受理 + 发牌 + 组装陪审员）集中在此，CourtPageV2 不再直接写 caseStore/cardStore。
 * 注：V2 暂用全量陪审员（allJurors），不走 juryStore 按案 composition / 赎买标记——多案陪审团配置待后续。
 */
export function startTrialV2(caseId: number, covenantSide: CovenantSide | null): void {
  const caseStore = useCaseStore();
  const cardStore = useCardStore();
  const trialStoreV2 = useTrialStoreV2();

  const isAlreadyActive = caseStore.activeCases.some(
    (ac) => ac.case.id === caseId,
  );
  if (!isAlreadyActive) {
    caseStore.acceptPendingCase(caseId);
  }

  const c = caseStore.getCase(caseId);
  if (!c) throw new Error(`[orchestrator] Case #${caseId} 不存在`);

  cardStore.initDeckForTrial(c);
  const handCards = cardStore.currentDeck.hand.map((inst) => inst.card);

  // [庭前探案] 本案已收集的证物剧情牌 → 追加进 V2 判官手牌（initDeckForTrial 的牌 V2 不消费，故单独收集）
  const collectedStoryCards = caseStore
    .getCollectedCards(c.id)
    .map((id) => getV2CardById(id))
    .filter((card): card is NonNullable<typeof card> => card != null && card.type === '剧情牌');

  // [2.0.1] 庭前布阵：敌方 cases.json 钉死 + 玩家填的空席；玩家从没布阵则用默认 juryComposition 补满。
  // TODO[终局]：旧 extraHostile（act-3 flag → 敌对净增减）暂移除，待在 cases.json case5 / 动态 enemyJury 上重做。
  const juryStore = useJuryStore();
  juryStore.autoFillIfUntouched(c);
  trialStoreV2.startTrial(c, juryStore.getSeatedForTrial(c), handCards, covenantSide, collectedStoryCards);
}

/**
 * [V2-TEMP] 结束 V2 庭审：verdict 接回案件结算 + 累积压力，复用 1.0 月末入账链
 * （recordTrialResult 记本月结果 → 月末 advanceMonth 自动入账舆论/权威/钱）。
 * 密约奖励真实入账留待后续（covenantMet 已算出，奖励暂为文案）。
 */
export function finishTrialV2(): void {
  const trialStoreV2 = useTrialStoreV2();
  const caseStore = useCaseStore();
  const healthStore = useHealthStore();

  const v = trialStoreV2.verdict;
  if (!v) return;

  // 先取当前在审案件（recordTrialResult 之后本月已审，currentTrialCase 会变空）
  const c = caseStore.currentTrialCase?.case;
  caseStore.recordTrialResult(v);

  // [08 下注] 用本场判决方向结算该案黑市下注（赢则派彩入账）
  if (c) settleCaseBets(c.id, v.result, caseStore.currentMonth);

  // 压力：庭审基础 + 顺/逆民意档位（与 1.0 endJudgeTurn 同公式）
  let delta = STRESS_PER_TRIAL_BASE;
  if (c) {
    const obeyed = v.result === c.expectedOpinion;
    delta += obeyed
      ? STRESS_RELIEF_PER_OBEY_OPINION
      : STRESS_PER_DEFY_OPINION;
  }
  healthStore.addStress(delta);

  // [task36/11] 操纵暴露 + 委托结算（方案 B：操纵成功即留痕；接了委托才发报酬）
  const covenant = trialStoreV2.covenant;
  if (covenant && trialStoreV2.covenantMet) {
    // 判决达成所选方向 = 暗中操纵成功 → 加暴露留痕（不论有无委托）
    useExposureStore().registerGreyOp('covenant_fulfill', 'anticorruption');
    // 接了委托且本案尚未结算过 → 发委托报酬（多月案件只发一次）
    const commissionStore = useCommissionStore();
    const cm = c ? commissionStore.acceptedForCase(c.id) : null;
    if (cm && !commissionStore.isSettled(cm.caseId)) {
      settleCommissionReward(cm, caseStore.currentMonth);
      commissionStore.markSettled(cm.caseId);
    }
  }
  // [08 刺杀法官] verdict 出炉时已更新民愤（updateGrudgeAfterTrial）→ 民愤满档则此处落刺杀致死
  if (trialStoreV2.grudgeResult?.willKill) {
    healthStore.markDead('assassinated');
    return;
  }

  // [批2] 庭后 post：判决后的反应事件（EventModal 在大厅弹）
  if (c) fireCaseEvent(c.id, 'post');
  // [08 刺杀法官 M3'] 民愤升档提示事件（让位于案件 post 事件）
  fireGrudgeEvent();
}

/**
 * [08 刺杀法官] verdict 出炉时调（CourtPageV2 isFinished watch）：按本场判决更新民愤（逆涨 / 顺降），
 * 结果存 trialStoreV2 供 verdict modal 显示；民愤 ≥ 致死线（GRUDGE_MAX + 安保 bonus）→ willKill，致死落点在 finishTrialV2。
 * M2'：只有玩家在维克托处「手动开盘」的案件才计民愤（未开盘 isOpened=false → delta 0）。
 * M4'：致死线随宅邸私人安保等级抬高（securityKillThreshold）。
 */
export function updateGrudgeAfterTrial(): void {
  const trialStoreV2 = useTrialStoreV2();
  const caseStore = useCaseStore();
  const exposureStore = useExposureStore();
  const bettingStore = useBettingStore();
  const v = trialStoreV2.verdict;
  const c = caseStore.currentTrialCase?.case;
  if (!v || !c) return;
  const { punters } = bettingSys.estimateBetBuzz(c.attentionLevel, c.opinionStrength);
  const delta = exposureSys.calcGrudgeDelta({
    opinionStrength: c.opinionStrength,
    verdict: v.result,
    punters,
    isOpened: bettingStore.isOpened(c.id),
  });
  exposureStore.applyGrudgeDelta(delta);
  const newGrudge = exposureStore.state.grudge;
  const tier = exposureSys.getGrudgeTier(newGrudge);
  // [M4'] 致死线随私人安保等级抬高（GRUDGE_MAX + 安保 bonus）
  const killThreshold = exposureSys.securityKillThreshold(exposureStore.state.securityLevel);
  trialStoreV2.setGrudgeResult({
    delta,
    newGrudge,
    tier,
    tierLabel: exposureSys.grudgeTierLabel(tier),
    killThreshold,
    willKill: newGrudge >= killThreshold,
  });
}

/** [08 黑市] 销毁证据（按组织贿赂）：花 BRIBE_COST_BASE 降该组织暴露。钱不足 → no-op 返回 null。 */
export function bribeOrg(org: ExposureOrg): BribeResult | null {
  const walletStore = useWalletStore();
  const exposureStore = useExposureStore();
  const caseStore = useCaseStore();
  if (walletStore.balance < BRIBE_COST_BASE) return null;
  walletStore.addTransaction(
    caseStore.currentMonth,
    -BRIBE_COST_BASE,
    'bribe',
    `销毁证据 · ${EXPOSURE_ORG_LABELS[org]}`,
  );
  return exposureStore.bribe(org);
}

/**
 * [08 刺杀法官 M4'·宅邸] 花钱平息民愤：扣 GRUDGE_APPEASE_COST，降 GRUDGE_APPEASE_AMOUNT 民愤。
 * 民愤已 0 / 钱不足 → no-op 返回 null。返回实际花费 + 实降量。
 */
export function appeaseGrudge(): { spent: number; reduced: number } | null {
  const walletStore = useWalletStore();
  const exposureStore = useExposureStore();
  const caseStore = useCaseStore();
  if (exposureStore.state.grudge <= 0) return null;
  if (walletStore.balance < GRUDGE_APPEASE_COST) return null;
  const before = exposureStore.state.grudge;
  walletStore.addTransaction(
    caseStore.currentMonth,
    -GRUDGE_APPEASE_COST,
    'bribe',
    '公关平息民愤',
  );
  exposureStore.applyGrudgeDelta(-GRUDGE_APPEASE_AMOUNT);
  return { spent: GRUDGE_APPEASE_COST, reduced: before - exposureStore.state.grudge };
}

/** [08 刺杀法官 M4'·宅邸] 设置私人安保等级（clamp 0-SECURITY_MAX_LEVEL）：影响月费 + 刺杀致死线。 */
export function setSecurityLevel(level: number): void {
  useExposureStore().setSecurityLevel(level);
}

/** [批2] 案件绑定事件：开庭前(pre, CourtPageV2 onMounted 调) / 结算后(post, finishTrialV2 调) */
export function fireCaseEvent(caseId: number, when: 'pre' | 'post'): void {
  const eventStore = useEventStore();
  if (eventStore.hasActiveEvent) return; // 已有事件未处理完，不叠加
  const id = eventsSys.pickCaseEvent(eventStore.state, caseId, when);
  if (id != null) eventStore.fireEvent(id);
}

/**
 * [08 刺杀法官 M3'] 民愤升档提示：本场民愤升高(delta>0)且处于 tier 1/2/3 时，回大厅弹对应提示事件。
 * 提示性、可重复触发（pickGrudgeEvent 不查重）；已有 active 事件则本场让位（民愤再升时自会重提）。
 */
function fireGrudgeEvent(): void {
  const trialStoreV2 = useTrialStoreV2();
  const eventStore = useEventStore();
  if (eventStore.hasActiveEvent) return;
  const gr = trialStoreV2.grudgeResult;
  if (!gr || gr.delta <= 0) return; // 仅在民愤升高时提示
  const tierNum =
    gr.tier === 'undercurrent' ? 1 : gr.tier === 'outrage' ? 2 : gr.tier === 'bloodlust' ? 3 : 0;
  if (tierNum === 0) return; // calm 不提示
  const id = eventsSys.pickGrudgeEvent(tierNum as 1 | 2 | 3);
  if (id != null) eventStore.fireEvent(id);
}

// ─────────────────────────────────────────────────────────────
// 黑市下注（地下盘口，08）
// ─────────────────────────────────────────────────────────────

export interface PlaceBetResult {
  ok: boolean;
  reason?: string;
  bet?: BlackMarketBet;
}

/** 是否有即将开庭（尚未审过）的庭审 */
function caseHasUpcomingTrial(ac: ActiveCase): boolean {
  return ac.scheduledTrialMonths.some(
    (m) => !ac.completedTrials.some((t) => t.trialMonth === m),
  );
}

export interface OpenBoardResult {
  ok: boolean;
  reason?: string;
}

/**
 * [08 下注·M2' 手动开盘] 玩家在维克托处对某案手动开盘。
 * 资格：案件受理中 + 舆论够极端（isBettingActive）+ 有即将开庭的庭审。
 * 开盘后该案才能下注，且本案逆民意判决会累积民愤（见 updateGrudgeAfterTrial）。
 */
export function openBettingBoard(caseId: number): OpenBoardResult {
  const caseStore = useCaseStore();
  const bettingStore = useBettingStore();

  const ac = caseStore.activeCases.find((a) => a.case.id === caseId);
  if (!ac) return { ok: false, reason: '该案件不在受理中。' };
  if (bettingStore.isOpened(caseId)) {
    return { ok: false, reason: '该案已开盘。' };
  }
  if (!bettingSys.isBettingActive(ac.case.opinionStrength)) {
    return { ok: false, reason: '舆论还不够极端——形不成盘口，无法开盘。' };
  }
  if (!caseHasUpcomingTrial(ac)) {
    return { ok: false, reason: '该案没有即将开庭的庭审，无法开盘。' };
  }
  bettingStore.openBoard(caseId);
  return { ok: true };
}

/**
 * [08 下注] 在地下盘口对某案件押注。
 * 赔率由案件 opinionStrength 现算（与舆论反向）并锁定，下注即扣本金；
 * 派彩在 finishTrialV2 用本场判决方向结算。
 */
export function placeBet(
  caseId: number,
  direction: BetDirection,
  amount: number,
): PlaceBetResult {
  const caseStore = useCaseStore();
  const walletStore = useWalletStore();
  const bettingStore = useBettingStore();

  const ac = caseStore.activeCases.find((a) => a.case.id === caseId);
  if (!ac) return { ok: false, reason: '该案件不在受理中。' };
  if (!bettingStore.isOpened(caseId)) {
    return { ok: false, reason: '该案尚未开盘——先在盘口开盘。' };
  }
  if (!caseHasUpcomingTrial(ac)) {
    return { ok: false, reason: '该案没有即将开庭的庭审，无法下注。' };
  }
  if (bettingStore.hasActiveBetForCase(caseId)) {
    return { ok: false, reason: '该案已有未结算的下注，等本场庭审出结果。' };
  }
  if (!Number.isInteger(amount) || amount < BET_MIN_STAKE) {
    return { ok: false, reason: `单注至少 ¥${BET_MIN_STAKE}。` };
  }
  if (amount > BET_MAX_STAKE) {
    return { ok: false, reason: `单注上限 ¥${BET_MAX_STAKE}。` };
  }
  if (walletStore.balance < amount) {
    return { ok: false, reason: '余额不足。' };
  }

  const odds = bettingSys.calculateBettingOdds(ac.case.opinionStrength, direction);
  const dirLabel = direction === 'guilty' ? '有罪' : '无罪';
  walletStore.addTransaction(
    caseStore.currentMonth,
    -amount,
    'bet',
    `黑市下注·${ac.case.title}（押${dirLabel} @${odds}）`,
  );
  const bet = bettingStore.addBet({
    caseId,
    caseTitle: ac.case.title,
    direction,
    amount,
    odds,
    month: caseStore.currentMonth,
  });

  // [step3] 下注 = 灰色操作：抬高反腐部门暴露；逆民意额外暴露
  const expStore = useExposureStore();
  expStore.registerGreyOp('bet', 'anticorruption');
  if (direction !== ac.case.expectedOpinion) {
    expStore.adjustExposure('anticorruption', EXPOSURE_BET_DEFY_EXTRA);
  }

  return { ok: true, bet };
}

/** [08 下注] 结算某案件全部活跃下注（finishTrialV2 调），赢家派彩入账。 */
function settleCaseBets(
  caseId: number,
  verdict: BetDirection,
  month: number,
): void {
  const bettingStore = useBettingStore();
  const walletStore = useWalletStore();
  const settled = bettingStore.settleForCase(caseId, verdict);
  for (const b of settled) {
    if (b.result === 'won' && b.payout) {
      const dirLabel = b.direction === 'guilty' ? '有罪' : '无罪';
      walletStore.addTransaction(
        month,
        b.payout,
        'bet',
        `黑市下注赢·${b.caseTitle}（押${dirLabel} @${b.odds} → ¥${b.payout}）`,
      );
    }
  }
}

/** [11 任务系统] 按委托报酬维度入账（钱 / 权威 / 减压；卡 / 好感待对应系统） */
function settleCommissionReward(cm: Commission, month: number): void {
  const r = cm.reward;
  switch (r.kind) {
    case 'money':
      useWalletStore().addTransaction(month, r.value, 'covenant_income', `委托报酬·${cm.giver}`);
      break;
    case 'authority':
      useReputationStore().applyDelta({ authorityDelta: r.value });
      break;
    case 'stress':
      useHealthStore().addStress(r.value); // 负 = 减压
      break;
    case 'card':
      // TODO：往案件 initialHand 注入专属卡（需 caseStore 支持）
      break;
    case 'affinity':
      // TODO：势力好感（13 factionStore 未实装）
      break;
  }
}

/**
 * 执行剧本 AI 的一个时序节点（来自 cases.json 的 opponentScript）。
 * dialogueId 仅在 UI 层使用——本函数只关心 cardId / target。
 */
export function runScriptedTurn(turn: ScriptedTurn): void {
  if (turn.cardId === undefined) return; // 系统旁白节点，无牌
  const card = getCardById(turn.cardId);
  if (!card) {
    console.warn(`[orchestrator] 剧本引用了不存在的 cardId=${turn.cardId}`);
    return;
  }
  // 赎买惩罚：舆论类卡牌效果 ×0.5
  const trialStore = useTrialStore();
  let effectiveCard = card;
  if (trialStore.isRansomed && (card.effect.kind === 'leaning' || card.effect.kind === 'witness') && card.effect.delta !== undefined) {
    effectiveCard = { ...card, effect: { ...card.effect, delta: Math.round(card.effect.delta * RANSOM_NEXT_CASE_OPINION_MULTIPLIER) } };
  }
  trialStore.playCard(effectiveCard, turn.target);
}

// ─────────────────────────────────────────────────────────────
// 法官回合
// ─────────────────────────────────────────────────────────────

/** 法官回合开始：抽 3 张（上限 5，超出弃刚抽多余） + 消耗一颗药片 */
export function startJudgeTurn(): void {
  const cardStore = useCardStore();
  const trialStore = useTrialStore();
  const caseStore = useCaseStore();
  const healthStore = useHealthStore();

  cardStore.onJudgeTurnStart();

  if (trialStore.state) {
    const c = caseStore.getCase(trialStore.state.caseId);
    if (c) {
      const { fake, fakeStressDelta } = healthStore.consumeRoundPill(c.pillTier);
      if (fake) {
        healthStore.addStress(fakeStressDelta);
        // 假药 = 额外压力但不触发心脏病（addStress 有 guard）
      }
      trialStore.bumpPillsUsed();
    }
  }
}

/**
 * 法官出一张牌（来自 cardStore.hand 的某张 CardInstance）。
 * 协调：cardStore 消耗 modifier + 离手；trialStore 应用效果。
 */
export function playJudgeCard(
  instanceId: number,
  target?: CardTarget,
): void {
  const cardStore = useCardStore();
  const trialStore = useTrialStore();

  const inst = cardStore.currentDeck.hand.find(
    (c) => c.instanceId === instanceId,
  );
  if (!inst) return;

  if (inst.card.effect.kind === 'push_modifier') {
    // 精神亢奋：不影响陪审员，但记入 modifier 队列 + allPlayedCards（便于日志）
    cardStore.pushModifier(inst.card.effect.multiplierToken);
    cardStore.exileCard(instanceId);
    trialStore.playCard(inst.card, target);
    return;
  }

  // 普通卡：先消耗一个 token（如有），再带新 effect 走 trialStore
  let newEffect = cardStore.consumeModifierForCard(inst.card.effect);
  // 赎买惩罚：舆论类卡牌效果 ×0.5
  if (trialStore.isRansomed && (newEffect.kind === 'leaning' || newEffect.kind === 'witness') && newEffect.delta !== undefined) {
    newEffect = { ...newEffect, delta: Math.round(newEffect.delta * RANSOM_NEXT_CASE_OPINION_MULTIPLIER) };
  }
  cardStore.discardCard(instanceId);
  trialStore.playCard({ ...inst.card, effect: newEffect }, target);
}

/**
 * 结束法官回合 → 自动跑 回合结算 → 推进到下一回合 / 庭审结束。
 * 若进入庭审结束，自动 finalizeVerdict + recordTrialResult + 加压力。
 */
export function endJudgeTurn(): void {
  const trialStore = useTrialStore();
  const caseStore = useCaseStore();
  const healthStore = useHealthStore();
  if (!trialStore.state) return;

  trialStore.nextPhase(); // 法官回合 → 回合结算
  trialStore.settleRound(); // 清 contagious
  trialStore.nextPhase(); // 回合结算 → 下一回合原告 OR 庭审结束

  if (trialStore.state?.currentPhase === '庭审结束') {
    const v = trialStore.finalizeVerdict();
    if (v) {
      const c = caseStore.getCase(trialStore.state.caseId);
      caseStore.recordTrialResult(v);
      // 累积压力（庭审结束基础 + 顺/逆民意调整）
      let delta = STRESS_PER_TRIAL_BASE;
      if (c) {
        const obeyed = v.result === c.expectedOpinion;
        delta += obeyed
          ? STRESS_RELIEF_PER_OBEY_OPINION
          : STRESS_PER_DEFY_OPINION;
      }
      healthStore.addStress(delta);
    }
  }
}

/**
 * 行使一票否决权（仅平票有效）。
 * 消耗 50 权威 + 加压力。权威不足返回 false。
 */
export function exerciseVeto(): boolean {
  const trialStore = useTrialStore();
  const caseStore = useCaseStore();
  const healthStore = useHealthStore();
  const repStore = useReputationStore();
  if (!trialStore.state) return false;

  const before = trialStore.verdict;
  if (!before) return false;

  // 权威不足，无法行使
  if (!repStore.canVeto) return false;

  const after = trialStore.exerciseVeto();

  // 只有真翻盘了（平票被强制为 guilty）才消耗权威 + 加压力
  if (after && before && after.judgeUsedVeto && !before.judgeUsedVeto) {
    repStore.consume({ kind: 'veto' });
    // 把记录里最近一次（=本次）替换为 vetoed 结果
    const ac = caseStore.activeCases.find(
      (a) => a.case.id === trialStore.state!.caseId,
    );
    if (ac) {
      const last = ac.completedTrials[ac.completedTrials.length - 1];
      if (last && last.trialMonth === caseStore.currentMonth) {
        last.verdict = after.result;
      }
    }
    healthStore.addStress(STRESS_PER_VETO);
    return true;
  }
  return false;
}

// ─────────────────────────────────────────────────────────────
// 心脏病强制判负（真实链路）
// ─────────────────────────────────────────────────────────────

/**
 * 心脏病发作的跨 store 联动入口。
 * 由 healthStore.addStress 在压力 >= HEART_ATTACK_THRESHOLD 时调用。
 *
 * 步骤：
 *   1. healthStore.recordHeartAttack —— heartAttacksUsed++ / stress→70 / life-2 / 检查猝死
 *   2. 若 isDeath（第 4 次或更多）→ 死亡处理结束（DeathScreen 由 UI watch isDead 显示）
 *   3. 否则继续后续副作用：trialStore 强制判负 + cardStore 弃手牌 + caseStore 强制结算
 */
export function handleHeartAttack(): void {
  const healthStore = useHealthStore();
  const trialStore = useTrialStore();
  const caseStore = useCaseStore();
  const cardStore = useCardStore();

  const result = healthStore.recordHeartAttack();

  // 第 4 次猝死：healthStore 内已置 isDead=true，停止后续
  if (result.isDeath) return;

  // 庭审进行中 → 强制判负
  if (trialStore.state && !trialStore.isFinished) {
    trialStore.forceCurrentTrialLoss();
  }
  // 弃手牌 + 清 modifier 队列
  cardStore.discardHand();
  // 案件强制结算（forcedLoss=true，与 expectedOpinion 反向）
  if (caseStore.currentTrialCase) {
    const forced = caseStore.resolveCurrentCase({ forcedLoss: true });
    // [08 下注] 心脏病中断庭审不走 finishTrialV2：用强制判决方向结算该案下注，避免孤儿注单
    if (forced) settleCaseBets(forced.caseId, forced.finalResult, caseStore.currentMonth);
  }
  // 07 舆论扣分留 post-MVP；当前没有 reputationStore
}

// ─────────────────────────────────────────────────────────────
// [12 事件系统] 事件 effect 结算 + 选项推进
// ─────────────────────────────────────────────────────────────

/** 结算一串事件 effect（事件选项后果）；跨 store 联动全在此编排。 */
export function resolveEventEffects(effects: EventEffect[]): void {
  for (const eff of effects) applyEventEffect(eff);
}

function applyEventEffect(eff: EventEffect): void {
  const eventStore = useEventStore();
  switch (eff.kind) {
    case 'opinion':
      useReputationStore().applyDelta({
        opinionDelta: { [eff.dimension]: eff.delta } as Partial<OpinionMatrix>,
      });
      break;
    case 'support':
      useReputationStore().applyDelta({ supportDelta: eff.delta });
      break;
    case 'authority':
      useReputationStore().applyDelta({ authorityDelta: eff.delta });
      break;
    case 'stress':
      useHealthStore().addStress(eff.delta);
      break;
    case 'money':
      useWalletStore().addTransaction(
        useCaseStore().currentMonth,
        eff.delta,
        'event_income',
        '事件后果',
      );
      break;
    case 'exposure':
      useExposureStore().adjustExposure(eff.org, eff.delta);
      break;
    case 'flag':
      eventStore.setFlag(eff.flag, eff.value);
      break;
    case 'status':
      eventStore.addStatus(eff.status, eff.months);
      break;
    case 'unlockEvent':
      eventStore.unlockEvent(eff.eventId);
      break;
    case 'unlockNode':
      eventStore.unlockNode(eff.node);
      break;
    case 'lockNode':
      eventStore.lockNode(eff.node);
      break;
    case 'grantCommission':
      // TODO[11]：事件给委托（commissionStore 接「事件揭示委托」）
      break;
    case 'grantCard': {
      // [庭前探案] 调查事件给证物卡 → 记进该卡所属案件的收集列表（起庭时合并进判官手牌）
      const caseStore = useCaseStore();
      const card = getV2CardById(eff.cardId) ?? getCardById(eff.cardId);
      const targetCaseId = card?.caseId ?? caseStore.currentTrialCase?.case.id;
      if (targetCaseId != null) caseStore.addCollectedCard(targetCaseId, eff.cardId);
      break;
    }
    case 'affinity':
      // ⏳ 留接口（13 factionStore 未实装）
      break;
    case 'trialModifier':
      // ⏳ 留接口（接 trialStoreV2，承载陪审员/证人/原告被告类后果）
      break;
    case 'crime':
      useExposureStore().addCrimeEvidence(eff.delta);
      break;
    case 'lifespan':
      useHealthStore().addLifeMonths(eff.delta);
      break;
    case 'scheduleEvent':
      eventStore.scheduleEvent(eff.eventId, eff.afterMonths);
      break;
    case 'chance': {
      const p = eff.riggedBy ? riggedProbability(eff.p, eff.riggedBy) : eff.p;
      resolveEventEffects(Math.random() * 100 < p ? eff.onWin : eff.onLose);
      break;
    }
  }
}

/** chance「老千」：权威 / 好感 / 钱偷改概率（公式第一步占位，待平衡） */
function riggedProbability(base: number, by: 'authority' | 'affinity' | 'money'): number {
  if (by === 'authority') {
    return Math.max(0, Math.min(100, base + Math.floor(useReputationStore().authority / 10)));
  }
  // affinity（13 未实装）/ money 折算待接，先返回 base
  return base;
}

/**
 * 玩家在当前 active 事件选了第 optionIndex 个选项：
 * 结算其 effect → 跳 goto 节点 / 结束事件（eventStore 推进对话树）。
 */
export function resolveEventOption(optionIndex: number): void {
  const eventStore = useEventStore();
  const node = eventStore.activeNode;
  if (!node) return;
  const opt = node.options[optionIndex];
  if (!opt) return;
  if (opt.effects) resolveEventEffects(opt.effects);
  eventStore.gotoNode(opt.end || !opt.goto ? null : opt.goto);
}

/**
 * [12 事件] 月度事件 tick（advanceMonth 调用）：
 * status 月度递减 + 篇章推进，然后触发检查（数值驱动优先 → 随机加权）。
 */
export function tickEventsMonthly(): void {
  const eventStore = useEventStore();
  const { dueEventIds } = eventStore.monthlyTick(EVENT_MONTHS_PER_CHAPTER);
  if (eventStore.hasActiveEvent) return; // 已有事件未处理完，不叠加

  // 延时到期事件最优先（剧情因果）：弹第一个，其余顺延下月
  if (dueEventIds.length > 0) {
    const [first, ...rest] = dueEventIds;
    for (const id of rest) eventStore.scheduleEvent(id, 1);
    eventStore.fireEvent(first);
    return;
  }

  // 数值驱动优先：任一组织暴露达标 → 弹威胁事件
  const orgs = useExposureStore().state.orgs;
  const maxExp = Math.max(orgs.human_rights, orgs.anticorruption, orgs.media);
  const numericId = eventsSys.pickNumericEvent(
    eventStore.state,
    maxExp,
    EVENT_NUMERIC_EXPOSURE_THRESHOLD,
  );
  if (numericId != null) {
    eventStore.fireEvent(numericId);
    return;
  }

  // 随机·局势加权
  if (Math.random() < EVENT_RANDOM_CHANCE) {
    const randomId = eventsSys.pickRandomEvent(eventStore.state, Math.random());
    if (randomId != null) eventStore.fireEvent(randomId);
  }
}
