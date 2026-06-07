/**
 * 经济 - 类型定义
 *
 * 本轮范围（B 段）：钱包余额 / 流水记录 / 月度入账 / 月度支出 / 破产判定。
 * 钱包不复杂——核心是把已有的 CaseResolution.earnings 真正入账，
 * 加上几项 stub 月度支出（药片、安保），让玩家"现金流"有压力。
 */

export type TransactionCategory =
  | 'case_earnings'       // 案件基础工资
  | 'case_bonus'          // 顺民意奖金
  | 'monthly_pills'       // 月度药片支出
  | 'monthly_security'    // 月度私人安保
  | 'monthly_prison'      // 监狱维护（post-MVP，目前 stub）
  | 'jury_fire'           // 解雇陪审员
  | 'jury_kill'           // 杀死陪审员（暗杀）
  | 'jury_recruit'        // 招募新陪审员
  | 'jury_blackmarket'    // 黑市买黑心陪审员
  | 'bribe'               // 贿赂（post-MVP）
  | 'medical'             // 医疗手术（post-MVP）
  | 'ransom_income'       // 赎买黑钱（post-MVP）
  | 'covenant_income'     // [task36] 密约报酬（暗中操纵判决收的钱）
  | 'event_income'        // [12 事件] 事件后果的收支（封口费/保护费/打点等）
  | 'taxi'                // [10 体力] 打车费（花钱免体力的移动）
  | 'bet'                 // [08 黑市] 地下盘口下注本金 / 派彩
  | 'other';

export interface Transaction {
  /** 数字主键（钱包内自增） */
  id: number;
  /** 触发该笔流水的月份 */
  month: number;
  /** 正数收入 / 负数支出 */
  delta: number;
  category: TransactionCategory;
  /** 人类可读描述（UI 用） */
  description: string;
}

export interface Wallet {
  balance: number;
  transactions: Transaction[];
  /** 流水自增 id 计数器（不进 JSON / 不显示，仅内部用） */
  nextTxId: number;
}
