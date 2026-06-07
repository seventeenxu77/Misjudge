/**
 * 属性维度 - 类型定义（2.0 庭审重构）
 *
 * 5 条社会议题轴，陪审员 / 证人 / 卡牌共用。走「路线乙」：
 * 维度只做匹配 / 分组，**方向写死在卡牌上**——不做"同一张牌对不同陪审员方向相反"。
 * 设计见 systems/庭审系统2.0-玩法血肉.md。
 */

/** 5 条维度轴 */
export type DimensionAxis =
  | 'justice' // 法理观：punitive 严刑 ↔ lenient 宽恕（桥接有罪/无罪）
  | 'politics' // 政治：left 左 ↔ right 右
  | 'gender' // 性别：pro_women 女性同情 ↔ patriarchal 父权
  | 'class' // 阶级：populist 平民 ↔ elitist 权贵
  | 'religion'; // 宗教：devout 虔诚 ↔ secular 世俗

/** 各轴的立场端 */
export type DimensionStance =
  | 'punitive'
  | 'lenient'
  | 'left'
  | 'right'
  | 'pro_women'
  | 'patriarchal'
  | 'populist'
  | 'elitist'
  | 'devout'
  | 'secular';

/** 陪审员在各轴的立场（可只填部分轴；不填 = 不在意该轴） */
export type JurorDimensions = Partial<Record<DimensionAxis, DimensionStance>>;

/** 全部 5 轴常量（遍历用） */
export const DIMENSION_AXES: readonly DimensionAxis[] = [
  'justice',
  'politics',
  'gender',
  'class',
  'religion',
] as const;

/** 每条轴的两端立场（校验 / UI 用） */
export const DIMENSION_STANCES: Record<DimensionAxis, readonly [DimensionStance, DimensionStance]> = {
  justice: ['punitive', 'lenient'],
  politics: ['left', 'right'],
  gender: ['pro_women', 'patriarchal'],
  class: ['populist', 'elitist'],
  religion: ['devout', 'secular'],
};
