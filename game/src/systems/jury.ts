/**
 * 陪审团 - 纯逻辑层
 *
 * 约定：本文件内的助手函数**原地变更**传入的 board 并返回同一引用，
 * 由 trial.ts 等 top-level 函数负责入口 structuredClone（避免多次深拷贝）。
 * createEmptyBoard 例外（它必然新建）。
 */

import type { Juror, JurorSlot, JuryBoard, BuffInstance } from '../types';
import { JURY_BOARD_ROWS, JURY_BOARD_COLS } from '../data/balance';

// ─────────────────────────────────────────────────────────────
// 棋盘构建
// ─────────────────────────────────────────────────────────────

/** 初始化空棋盘（3×6 全是 null slot） */
export function createEmptyBoard(): JuryBoard {
  const board: JuryBoard = [];
  for (let row = 0; row < JURY_BOARD_ROWS; row++) {
    const rowSlots: JurorSlot[] = [];
    for (let col = 0; col < JURY_BOARD_COLS; col++) {
      rowSlots.push({
        position: { row, col },
        juror: null,
        appliedBuffs: [],
        currentLeaning: 0,
        vote: null,
      });
    }
    board.push(rowSlots);
  }
  return board;
}

/**
 * 把 jurors 数组放进棋盘（默认顺序：左上 → 右 → 下一行）。
 * 垂直切片简化实现；post-MVP 玩家拖拽指定坐标。
 */
export function seatJurors(board: JuryBoard, jurors: Juror[]): JuryBoard {
  let idx = 0;
  for (let row = 0; row < board.length && idx < jurors.length; row++) {
    for (let col = 0; col < board[row].length && idx < jurors.length; col++) {
      const slot = board[row][col];
      slot.juror = jurors[idx];
      slot.currentLeaning = jurors[idx].baseLeaning;
      slot.appliedBuffs = [];
      slot.vote = null;
      idx++;
    }
  }
  return board;
}

// ─────────────────────────────────────────────────────────────
// 几何 / 遍历
// ─────────────────────────────────────────────────────────────

/** 取 4 邻接（上下左右，不含对角线），越界返回 null */
export function getNeighbors(
  board: JuryBoard,
  row: number,
  col: number,
): (JurorSlot | null)[] {
  const deltas: ReadonlyArray<readonly [number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  return deltas.map(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= board.length) return null;
    if (c < 0 || c >= board[r].length) return null;
    return board[r][c];
  });
}

/** 按"左上 → 右 → 下一行"顺序遍历所有有人 slot */
export function* settlementOrder(board: JuryBoard): Generator<JurorSlot> {
  for (let row = 0; row < board.length; row++) {
    for (let col = 0; col < board[row].length; col++) {
      const slot = board[row][col];
      if (slot.juror !== null) yield slot;
    }
  }
}

// ─────────────────────────────────────────────────────────────
// Buff 应用
// ─────────────────────────────────────────────────────────────

/**
 * 庭审开始时调用一次：把每个 juror 的 buffsSelfApplies 应用到自己。
 * random_swing 在此处摇一次随机数，转化为 leaning delta 快照（避免每次 calculateLeaning 时再摇）。
 */
export function applySelfBuffs(board: JuryBoard): JuryBoard {
  for (const slot of settlementOrder(board)) {
    const juror = slot.juror!;
    if (!juror.buffsSelfApplies) continue;
    for (const buff of juror.buffsSelfApplies) {
      if (buff.kind === 'random_swing' && buff.range !== undefined) {
        const sign = Math.random() < 0.5 ? -1 : 1;
        const swing = Math.floor(Math.random() * (buff.range + 1)) * sign;
        const inst: BuffInstance = {
          kind: 'leaning',
          delta: swing,
          sourceJurorId: juror.id,
        };
        slot.appliedBuffs.push(inst);
      } else {
        const inst: BuffInstance = { ...buff, sourceJurorId: juror.id };
        slot.appliedBuffs.push(inst);
      }
    }
  }
  return board;
}

/**
 * 传播相邻陪审员的 contagious buff（每回合开始调用）。
 * 注意：此函数依赖 slot.currentLeaning 当前值（amplify 用），
 * 调用前应该已经 recomputeAllLeaning。
 */
export function propagateBuffs(board: JuryBoard): JuryBoard {
  for (const slot of settlementOrder(board)) {
    const juror = slot.juror!;
    if (!juror.buffsContagious) continue;
    const neighbors = getNeighbors(board, slot.position.row, slot.position.col);
    for (const neighbor of neighbors) {
      // 空位 / 边界 / 墙阻断传播
      if (neighbor === null || neighbor.juror === null) continue;
      for (const buff of juror.buffsContagious) {
        const sourceId = juror.id;
        switch (buff.kind) {
          case 'leaning': {
            if (buff.delta === undefined) break;
            neighbor.appliedBuffs.push({
              kind: 'leaning',
              delta: buff.delta,
              sourceJurorId: sourceId,
            });
            break;
          }
          case 'amplify': {
            if (buff.magnitude === undefined) break;
            const sign = Math.sign(neighbor.currentLeaning);
            if (sign === 0) break; // 中立邻居不被煽动
            neighbor.appliedBuffs.push({
              kind: 'leaning',
              delta: sign * buff.magnitude,
              sourceJurorId: sourceId,
            });
            break;
          }
          case 'silence': {
            neighbor.appliedBuffs.push({
              kind: 'silence',
              sourceJurorId: sourceId,
            });
            break;
          }
          case 'random_swing': {
            if (buff.range === undefined) break;
            const sign = Math.random() < 0.5 ? -1 : 1;
            const swing = Math.floor(Math.random() * (buff.range + 1)) * sign;
            neighbor.appliedBuffs.push({
              kind: 'leaning',
              delta: swing,
              sourceJurorId: sourceId,
            });
            break;
          }
        }
      }
    }
  }
  return board;
}

/**
 * [task22] 结算相邻羁绊（位置触发，动态）：先清除上一轮 bond buff，再按当前相邻关系重加。
 * - lover 情侣相邻：双方各朝自身立场方向 +1（在一起更坚定；中立不变）
 * - enemy 仇人相邻：双方各朝中立 −1 内耗（吵架抵消；中立不变）
 * - nemesis 宿敌：躲避是移动反应，不在此结算（见 trial-v2 moveJurorStepV2）
 * sign 取「无 bond 基线」currentLeaning，故先清 bond buff 再 recompute 一次。
 */
export function propagateBonds(board: JuryBoard): JuryBoard {
  for (const slot of settlementOrder(board)) {
    slot.appliedBuffs = slot.appliedBuffs.filter((b) => !b.bond);
  }
  recomputeAllLeaning(board); // 无 bond 的基线倾向
  for (const slot of settlementOrder(board)) {
    const juror = slot.juror!;
    if (!juror.bonds || juror.bonds.length === 0) continue;
    const sign = Math.sign(slot.currentLeaning);
    if (sign === 0) continue; // 立场中立者不被羁绊强化 / 内耗
    const neighbors = getNeighbors(board, slot.position.row, slot.position.col);
    for (const neighbor of neighbors) {
      if (neighbor === null || neighbor.juror === null) continue;
      const bond = juror.bonds.find((b) => b.withId === neighbor.juror!.id);
      if (!bond) continue;
      if (slot.side !== neighbor.side) continue; // 2.0.1：羁绊只在同阵营之间生效（side 均 undefined 的旧盘照旧）
      if (bond.type === 'lover') {
        slot.appliedBuffs.push({ kind: 'leaning', delta: sign * 1, bond: true });
      } else if (bond.type === 'enemy') {
        slot.appliedBuffs.push({ kind: 'leaning', delta: -sign * 1, bond: true });
      }
    }
  }
  recomputeAllLeaning(board); // 含 bond
  return board;
}

// ─────────────────────────────────────────────────────────────
// 倾向计算 + 投票
// ─────────────────────────────────────────────────────────────

/**
 * 单个 slot 的当前倾向（base + 所有 buff 累积）。
 * 两遍处理：先把所有 leaning delta 加到 base 上，再用 amplify 按符号放大。
 */
export function calculateLeaning(slot: JurorSlot): number {
  if (slot.juror === null) return 0;
  let leaning = slot.juror.baseLeaning;
  // Pass 1: 加性 leaning
  for (const buff of slot.appliedBuffs) {
    if (buff.kind === 'leaning' && buff.delta !== undefined) {
      leaning += buff.delta;
    }
  }
  // Pass 2: amplify（按符号）
  for (const buff of slot.appliedBuffs) {
    if (buff.kind === 'amplify' && buff.magnitude !== undefined) {
      leaning += Math.sign(leaning) * buff.magnitude;
    }
  }
  return leaning;
}

/** 把 calculateLeaning 应用到所有有人 slot（in-place） */
export function recomputeAllLeaning(board: JuryBoard): JuryBoard {
  for (const slot of settlementOrder(board)) {
    slot.currentLeaning = calculateLeaning(slot);
  }
  return board;
}

/** 单个 slot 的投票（基于 currentLeaning + silence buff） */
export function castVote(slot: JurorSlot): 'guilty' | 'innocent' | 'abstain' {
  if (slot.juror === null) return 'abstain';
  if (slot.appliedBuffs.some((b) => b.kind === 'silence')) return 'abstain';
  if (slot.currentLeaning > 0) return 'guilty';
  if (slot.currentLeaning < 0) return 'innocent';
  return 'abstain';
}

// ─────────────────────────────────────────────────────────────
// 派生值
// ─────────────────────────────────────────────────────────────

/** 天平派生值：所有 slot.currentLeaning 之和（纯视觉用，不参与判决） */
export function computeScale(board: JuryBoard): number {
  let sum = 0;
  for (const slot of settlementOrder(board)) {
    sum += slot.currentLeaning;
  }
  return sum;
}
