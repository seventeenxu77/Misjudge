/**
 * 大厅地图节点 id（10 体力与行动点）。
 *
 * 这 7 个是玩家在月度大厅可移动到的地点，与 MonthHubPage 的 `SubView`、
 * GameRoot `View` 的子集对齐。MOVE_COST_MATRIX 的行列键即此类型；
 * staminaStore.currentNode 持有玩家当前所在节点。
 */
export type NodeId =
  | 'court-hub'
  | 'prison'
  | 'hospital'
  | 'blackmarket'
  | 'jury'
  | 'news'
  | 'residence';
