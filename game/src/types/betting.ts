/**
 * 黑市下注（地下盘口）- 类型定义（08）
 *
 * 下注对象 = 受理中案件的庭审判决方向（guilty / innocent）。
 * 赔率与舆论反向：押"逆民意"的方向回报更高。
 * 结算在 orchestrator.finishTrialV2（本场庭审出 verdict 即派彩）。
 *
 * 纯逻辑见 systems/betting.ts；状态 + 跨 store 调度见 stores/bettingStore.ts + orchestrator。
 */

export type BetDirection = 'guilty' | 'innocent';
export type BetResult = 'won' | 'lost';

/** 一笔黑市下注。 */
export interface BlackMarketBet {
  /** 数字主键（store 内自增） */
  id: number;
  /** 下注的案件 id */
  caseId: number;
  /** 案件标题快照（案件结算后从 activeCases 消失，仍要能展示历史） */
  caseTitle: string;
  /** 押哪个方向 */
  direction: BetDirection;
  /** 下注本金（正整数） */
  amount: number;
  /** 下注时锁定的赔率（小数，总回报倍数：amount × odds = 总派彩） */
  odds: number;
  /** 下注的月份 */
  placedAtMonth: number;
  /** 结算结果（未结算为 undefined） */
  result?: BetResult;
  /** 赢得的总派彩（amount × odds 取整；输为 0） */
  payout?: number;
  /** 结算时的判决方向 */
  settledVerdict?: BetDirection;
}

export interface BettingState {
  /** 所有下注（活跃 + 已结算；活跃 = result 未定义） */
  bets: BlackMarketBet[];
  /** 自增 id 计数器（不进存档语义，仅内部用） */
  nextBetId: number;
  /** [M2' 手动开盘] 玩家已开盘的案件 id——只有开盘案件可下注，且仅开盘案件逆判才累民愤 */
  openedCaseIds: number[];
}
