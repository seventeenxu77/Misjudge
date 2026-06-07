/**
 * 任务系统（11）- 委托类型
 *
 * 委托驱动密约方向与报酬：固定人物绑案件必刷，随机人物（后续）不绑案件给局外奖励。
 * 完整设计见 systems/11_任务系统.md。
 */

/** 委托报酬维度（同一案件的多个委托强制各不相同——逼玩家按"当前缺什么"权衡） */
export type CommissionRewardKind =
  | 'money' //     钱（walletStore）
  | 'card' //      卡（往案件 initialHand 注入专属卡，value = 卡 id）
  | 'authority' // 权威（reputationStore.applyDelta）
  | 'stress' //    压力 delta（负 = 减压，healthStore.addStress）
  | 'affinity'; // 势力好感（13，待实装）

export interface CommissionReward {
  kind: CommissionRewardKind;
  /** money=金额 / card=卡 id / authority=权威 delta / stress=压力 delta(负=减压) / affinity=好感 delta */
  value: number;
  /** affinity 时的势力 slug（13 势力关系） */
  faction?: string;
}

/** 委托（固定人物·案件委托；随机人物后续扩展 caseId 可空 + 局外奖励） */
export interface Commission {
  id: number;
  /** 绑定的案件 id */
  caseId: number;
  /** 给予者名（NPC / 势力代表） */
  giver: string;
  /** 固定人物（绑案件必刷）/ 随机人物（不绑案件、可能不出现） */
  giverType: 'fixed' | 'random';
  /** 是否常驻某节点（false = 偶遇 / 限时出现） */
  resident: boolean;
  /** 在哪个节点遇到（与大厅 SubView 对齐：blackmarket / news / ...） */
  location: string;
  /** 要求方向：帮原告（推有罪）/ 帮被告（推无罪） */
  side: '原告' | '被告';
  reward: CommissionReward;
  title: string;
  desc: string;
}
