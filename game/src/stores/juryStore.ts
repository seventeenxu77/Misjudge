/**
 * 陪审团 Pinia store
 *
 * 持有：陪审员池（pool）+ 当前案件的"棋盘配置"（currentBoard，仅 seat 后的裸态，
 * 不应用 buff——self-buffs 由 trial.initTrial 在庭审开始时执行）。
 *
 * 庭审进行中棋盘的真实状态在 trialStore.state.jury 中；juryStore.currentBoard
 * 主要用于庭审外的陪审团管理 UI（招募/置换界面）。
 *
 * A 段新增：fire / kill / recruit / caseJuryOverrides。
 */

import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { Case, Juror, JuryBoard, JuryPool, Witness } from '@/types';
import { jurors as jurorsData } from '@/data/loader';
import * as jurySys from '@/systems/jury';
import {
  JURY_FIRE_COST,
  JURY_KILL_COST,
  JURY_RECRUIT_COST,
  JURY_BOARD_MAX_SLOTS,
  JURY_BOARD_ROWS_V2,
  JURY_BOARD_COLS_V2,
  JURY_SEATS_BY_DIFFICULTY,
} from '@/data/balance';

/** 2.0.1 庭前布阵：一格的组装结果（敌方钉死 / 玩家落子 / 空席）。 */
export interface ArrangedSeat {
  seatIndex: number;
  row: number;
  col: number;
  side: 'player' | 'enemy' | null;
  juror: Juror | null;
  /** 2.0.1 变盘：本场是否启用该格（左侧 N 列有效，其余为「墙」）。 */
  active: boolean;
}

export const useJuryStore = defineStore('jury', () => {
  // ───── State ─────
  const currentBoard = ref<JuryBoard>(jurySys.createEmptyBoard());
  const pool = ref<JuryPool>({
    available: [],
    blacklisted: [],
    killedJurors: [],
    blackmarketStock: [],
  });
  /** 玩家对特定案件覆盖的陪审团名单（caseId → jurorId[]），在 initBoardForCase 时优先读取 */
  const caseJuryOverrides = ref<Map<number, number[]>>(new Map());

  // ───── Actions ─────

  function loadJurorsFromData(): void {
    pool.value.available = jurorsData.filter((j) => j.recruitable !== false);
    pool.value.blacklisted = [];
    pool.value.killedJurors = [];
    pool.value.blackmarketStock = [];
    caseJuryOverrides.value = new Map();
  }

  /** 根据案件拿陪审员列表（优先读 caseJuryOverrides，再回落 case 原始 composition） */
  function getJurorsForCase(caseData: Case): Juror[] {
    const override = caseJuryOverrides.value.get(caseData.id);
    const ids =
      override && override.length > 0 ? override : caseData.juryComposition;
    const result: Juror[] = [];
    for (const id of ids) {
      const j =
        pool.value.available.find((jr) => jr.id === id) ??
        pool.value.blacklisted.find((jr) => jr.id === id) ??
        // 降级：即使 killed 也返回（UI 应该禁止选 killed 的 id）
        pool.value.killedJurors.find((jr) => jr.id === id);
      if (j) result.push(j);
    }
    return result;
  }

  /** 仅 seat 棋盘（self-buffs 留给 trial.initTrial） */
  function initBoardForCase(caseData: Case): void {
    const jurors = getJurorsForCase(caseData);
    const board = jurySys.createEmptyBoard();
    jurySys.seatJurors(board, jurors);
    currentBoard.value = board;
  }

  // ─────────────────────────────────────────────────────────────
  // 陪审员管理（A 段新增）
  // ─────────────────────────────────────────────────────────────

  /** 解雇一名陪审员：从 available 移到 blacklisted。返回是否成功（juror exists + 在 available 子池）。 */
  function fireJuror(jurorId: number): boolean {
    const idx = pool.value.available.findIndex((j) => j.id === jurorId);
    if (idx < 0) return false;
    const [removed] = pool.value.available.splice(idx, 1);
    pool.value.blacklisted.push(removed);
    // 从所有 case override 中移除该 juror
    _removeFromOverrides(jurorId);
    return true;
  }

  /** 杀害一名陪审员：从 available 移到 killedJurors。返回是否成功。 */
  function killJuror(jurorId: number): boolean {
    const idx = pool.value.available.findIndex((j) => j.id === jurorId);
    if (idx < 0) return false;
    const [removed] = pool.value.available.splice(idx, 1);
    pool.value.killedJurors.push(removed);
    _removeFromOverrides(jurorId);
    return true;
  }

  /** 招募一名新陪审员（从公共池随机选一个不在任何子池的）。返回 null 若无候选人。 */
  function recruitJuror(): Juror | null {
    // 选当前不在 available/blacklisted/killed 中的 candidate（rawJuror）
    const used = new Set<number>();
    for (const j of pool.value.available) used.add(j.id);
    for (const j of pool.value.blacklisted) used.add(j.id);
    for (const j of pool.value.killedJurors) used.add(j.id);
    for (const j of pool.value.blackmarketStock) used.add(j.id);

    const candidates = jurorsData.filter((j) => j.recruitable !== false && !used.has(j.id));
    if (candidates.length === 0) return null;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    pool.value.available.push(pick);
    return pick;
  }

  /** 把某个被解雇的陪审员重新激活（花钱从 blacklisted 拉回 available） */
  function reinstateJuror(jurorId: number): boolean {
    const idx = pool.value.blacklisted.findIndex((j) => j.id === jurorId);
    if (idx < 0) return false;
    const [removed] = pool.value.blacklisted.splice(idx, 1);
    pool.value.available.push(removed);
    return true;
  }

  /**
   * 置换操作：用 addJurorId 替换某个 case composition 中的 removeJurorId。
   * 不实际移动池子——juror 必须在 available 中（调用者先 ensure juror available）。
   */
  function setCaseJurorComposition(
    caseId: number,
    removeJurorId: number,
    addJurorId: number,
  ): void {
    // 从 Case（data）获取默认 composition
    // 但 caseStore.getCase 能拿到 Case 对象
    const cur =
      caseJuryOverrides.value.get(caseId) ??
      // 这里由外部传——改成 caller 提供原列表
      [];
    const next = cur.filter((id) => id !== removeJurorId);
    next.push(addJurorId);
    caseJuryOverrides.value.set(caseId, next);
  }

  /** 初始化一个 case 的 override（从默认 composition snapshot） */
  function initCaseOverride(caseId: number, defaultValue: number[]): void {
    if (!caseJuryOverrides.value.has(caseId)) {
      caseJuryOverrides.value.set(caseId, [...defaultValue]);
    }
  }

  function getCaseOverride(caseId: number): number[] | undefined {
    return caseJuryOverrides.value.get(caseId);
  }

  // ─────────────────────────────────────────────────────────────
  // 2.0.1 庭前布阵：敌方 cases.json 钉死 + 玩家从名册填空席
  // ─────────────────────────────────────────────────────────────

  /** caseId → 长度 12 的座位数组（seatIndex → 玩家陪审员 id；null=空）。仅存玩家落子，敌方由 case.enemyJury 派生。 */
  const caseJuryPlacement = ref<Map<number, (number | null)[]>>(new Map());

  function findJuror(id: number): Juror | undefined {
    return jurorsData.find((j) => j.id === id);
  }
  function getPlacement(caseId: number): (number | null)[] {
    return caseJuryPlacement.value.get(caseId) ?? new Array(JURY_BOARD_MAX_SLOTS).fill(null);
  }
  function _setPlacement(caseId: number, arr: (number | null)[]): void {
    const next = new Map(caseJuryPlacement.value);
    next.set(caseId, arr);
    caseJuryPlacement.value = next; // 整体重赋值，确保 ref 响应
  }
  /** 把一名玩家陪审员放到某空席（同一人只坐一处：先清其原座）。 */
  function placePlayerJuror(caseId: number, seatIndex: number, jurorId: number): void {
    const arr = [...getPlacement(caseId)];
    for (let i = 0; i < arr.length; i++) if (arr[i] === jurorId) arr[i] = null;
    arr[seatIndex] = jurorId;
    _setPlacement(caseId, arr);
  }
  /** 清空某玩家座位。 */
  function clearPlayerSeat(caseId: number, seatIndex: number): void {
    const arr = [...getPlacement(caseId)];
    arr[seatIndex] = null;
    _setPlacement(caseId, arr);
  }

  /** 组装本案 3×4 布阵：敌方（cases.json 钉死）+ 玩家落子 + 空席。供庭前布阵 UI 渲染。 */
  /** 本案有效列数：左侧 N 列可用，其余为墙。N = jurySeats / 3 行（缺省按难度档）。 */
  function activeColsFor(caseData: Case): number {
    const seats =
      caseData.jurySeats ?? JURY_SEATS_BY_DIFFICULTY[caseData.difficulty] ?? JURY_BOARD_MAX_SLOTS;
    return Math.min(JURY_BOARD_COLS_V2, Math.max(1, Math.round(seats / JURY_BOARD_ROWS_V2)));
  }

  function getArrangement(caseData: Case): ArrangedSeat[] {
    const cols = JURY_BOARD_COLS_V2;
    const activeCols = activeColsFor(caseData);
    const enemyAt = new Map<number, number>();
    for (const e of caseData.enemyJury ?? []) enemyAt.set(e.row * cols + e.col, e.jurorId);
    const placement = getPlacement(caseData.id);
    const cells: ArrangedSeat[] = [];
    for (let i = 0; i < JURY_BOARD_MAX_SLOTS; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const active = col < activeCols;
      if (enemyAt.has(i)) {
        cells.push({ seatIndex: i, row, col, active, side: 'enemy', juror: findJuror(enemyAt.get(i)!) ?? null });
      } else if (placement[i] != null) {
        cells.push({ seatIndex: i, row, col, active, side: 'player', juror: findJuror(placement[i]!) ?? null });
      } else {
        cells.push({ seatIndex: i, row, col, active, side: null, juror: null });
      }
    }
    return cells;
  }

  /** 候补席：玩家名册里本案尚未落子的人。 */
  function getBench(caseData: Case): Juror[] {
    const placed = new Set(getPlacement(caseData.id).filter((x): x is number => x != null));
    return pool.value.available.filter((j) => !placed.has(j.id));
  }

  /** 开庭前兜底：玩家从没布过阵 → 用默认 juryComposition 自动填进非敌方空席。已布过则尊重不动。 */
  function autoFillIfUntouched(caseData: Case): void {
    if (caseJuryPlacement.value.has(caseData.id)) return;
    const cols = JURY_BOARD_COLS_V2;
    const enemySeat = new Set<number>();
    const enemyIds = new Set<number>();
    for (const e of caseData.enemyJury ?? []) {
      enemySeat.add(e.row * cols + e.col);
      enemyIds.add(e.jurorId);
    }
    const defaults = (caseData.juryComposition ?? [])
      .filter((id) => !enemyIds.has(id))
      .map((id) => findJuror(id))
      .filter((j): j is Juror => !!j && j.recruitable !== false);
    const activeCols = activeColsFor(caseData);
    const arr = new Array(JURY_BOARD_MAX_SLOTS).fill(null) as (number | null)[];
    let di = 0;
    for (let i = 0; i < JURY_BOARD_MAX_SLOTS && di < defaults.length; i++) {
      if (enemySeat.has(i)) continue;
      if (i % cols >= activeCols) continue; // 墙位不填
      arr[i] = defaults[di].id;
      di++;
    }
    _setPlacement(caseData.id, arr);
  }

  /** 开庭用：把本案布阵盘上有人的格抽成 { juror, row, col, side } 列表（喂给 initTrialV2）。 */
  function getSeatedForTrial(
    caseData: Case,
  ): { juror: Juror; row: number; col: number; side: 'player' | 'enemy' }[] {
    const out: { juror: Juror; row: number; col: number; side: 'player' | 'enemy' }[] = [];
    for (const s of getArrangement(caseData)) {
      if (s.juror && s.side) out.push({ juror: s.juror, row: s.row, col: s.col, side: s.side });
    }
    return out;
  }

  /** exposer 供 UI 读取：火灾/杀人的费用 */
  const FIRE_COST = JURY_FIRE_COST;
  const KILL_COST = JURY_KILL_COST;
  const RECRUIT_COST = JURY_RECRUIT_COST;

  // ─────────────────────────────────────────────────────────────
  // 内部
  // ─────────────────────────────────────────────────────────────

  function _removeFromOverrides(jurorId: number): void {
    for (const [caseId, ids] of caseJuryOverrides.value) {
      caseJuryOverrides.value.set(
        caseId,
        ids.filter((id) => id !== jurorId),
      );
    }
  }

  /** Boss 战准备：把 killedJurors 转化为证人候选（post-MVP） */
  function prepareBossWitnesses(): Witness[] {
    // TODO post-MVP: pool.value.killedJurors.map(jurySys.convertKilledToWitness)
    return [];
  }

  return {
    currentBoard,
    pool,
    caseJuryOverrides,
    FIRE_COST,
    KILL_COST,
    RECRUIT_COST,
    loadJurorsFromData,
    getJurorsForCase,
    initBoardForCase,
    fireJuror,
    killJuror,
    recruitJuror,
    reinstateJuror,
    setCaseJurorComposition,
    initCaseOverride,
    getCaseOverride,
    prepareBossWitnesses,
    // 2.0.1 庭前布阵
    caseJuryPlacement,
    getArrangement,
    getBench,
    placePlayerJuror,
    clearPlayerSeat,
    autoFillIfUntouched,
    getSeatedForTrial,
  };
});
