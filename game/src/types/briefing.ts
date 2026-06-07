/**
 * 每日内参（12 事件与每日内参 §五）—— 大厅侧栏的自动状态告警卡。
 *
 * 派生数据：由 systems/briefing.ts 读各 store 当前状态实时生成，不持久化、无 store。
 */
import type { NodeId } from './map';

/** 内参严重度三档分级（🔴危机 / 🟡警告 / 🔵情报） */
export type BriefingLevel = 'crisis' | 'warning' | 'info';

export interface BriefingItem {
  /** 严重度分级 */
  level: BriefingLevel;
  /** 卡片图标 emoji */
  icon: string;
  /** 标题（一行短句） */
  title: string;
  /** 详情（一两句说明 + 建议） */
  desc: string;
  /** 点击跳转的地图节点；无 = 纯提示不可跳 */
  target?: NodeId;
}
