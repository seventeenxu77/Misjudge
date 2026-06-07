/**
 * 证人实体 - 类型定义
 *
 * 证人独立于陪审员（Juror），可以是任何身份：
 * 妻子 / 路人 / 上司 / 同事 / 专家 / 被杀陪审员（boss 战来源）等。
 *
 * 被 CardType === '证人牌' 的卡牌通过 effect.witnessId 引用。
 */

import type { DimensionAxis } from './dimension';

export type WitnessIdentity =
  | 'spouse'           // 配偶
  | 'bystander'        // 路人
  | 'boss'             // 上司
  | 'colleague'        // 同事
  | 'family'           // 其他家人
  | 'expert'           // 专家证人
  | 'killed_juror'     // 被杀的陪审员（boss 战特殊来源）
  | 'other';

/** [task32] 司法陈述的段落类型 → 决定右侧「法官的思考」面板的配色 */
export type JudicialTone = 'meta' | 'header' | 'time' | 'fact' | 'key' | 'evidence';
/** [task32] 司法陈述的一个段落（分段 + 按 tone 上色） */
export interface JudicialBlock {
  tone: JudicialTone;
  text: string;
}

export interface Witness {
  /** 数字主键（Excel 自增） */
  id: number;
  /** 可选英文调试标识（如 'witness_spouse_li'），便于日志阅读 */
  slug?: string;
  /** 中文 UI 显示名（如 '李某（被告妻子）'） */
  name: string;
  identity: WitnessIdentity;
  /** @deprecated 1.0 空置字段，2.0 用 dimensions 取代 */
  background?: string[];
  /** 2.0 证人简介（witnesses.json 已有此字段，补进类型） */
  description?: string;
  /** [task32] 证据卡表面概述（审查模式卷宗封面一句话） */
  summary?: string;
  /** [task32] 口语证词（卡面直接看；内嵌 [显示文字|词条key] 标记，**词条从口语取**） */
  colloquial?: string;
  /** [task32] 司法扩充版（"法官的思考"，桌子右侧；分段 + 按 tone 上色，无词条） */
  judicial?: JudicialBlock[];
  /** [task33] 交叉问询内容（被对方律师质询本证人时）：卡面专业表述 + 律师陈述 + 法官揣测真实意图 */
  crossExam?: {
    /** 卡面：专业、表面的质询语（不写 gamey 效果） */
    surface: string;
    /** 点开：该律师针对本证人的完整论证 */
    argument: string;
    /** 点开：法官的思考，揣测律师的真实意图 */
    judgeThought: string;
  };
  /** 2.0 已激活的维度标签（决定证词命中哪些陪审员群体） */
  dimensions?: DimensionAxis[];
  /** 2.0 可被"引导证人"激活的潜在维度槽 */
  latentDimensions?: DimensionAxis[];
  /** [多案分离] 该证人属于哪个案件（initTrialV2 按 caseId 选证人，不再写死 [0]/[1]） */
  caseId?: number;
  /** [多案分离] 证人为哪一方作证：原告方（证词推有罪）/ 被告方（证词推无罪） */
  side?: '原告' | '被告';
  /** [立绘] 证人头像图片 key（CourtPageV2 PORTRAIT_MAP 映射；缺省=不显示头像） */
  avatarImage?: string;
  /** 仅当 identity === 'killed_juror' 时填，用于追溯被杀陪审员 */
  fromJurorId?: number;
}
