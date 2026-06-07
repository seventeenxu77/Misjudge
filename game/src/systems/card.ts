/**
 * 卡牌 - 纯逻辑层
 *
 * 牌堆操作（draw / play）+ modifier 队列（精神亢奋）。
 * 约定：函数返回新 DeckState / CardModifier 对象，不变更入参。
 */

import type {
  Card,
  CardEffect,
  CardInstance,
  CardModifier,
  CardSourceKind,
  DeckState,
} from '../types';

// ─────────────────────────────────────────────────────────────
// 实例 & 洗牌
// ─────────────────────────────────────────────────────────────

let __instanceCounter = 0;

/** 重置 instance 计数器（庭审开始时调用） */
export function resetInstanceCounter(): void {
  __instanceCounter = 0;
}

/**
 * 创建一个新的 CardInstance（包装 Card），instanceId 用全局自增计数器。
 * 由 cardStore.initDeckForTrial 在庭审开始时调用，先 resetInstanceCounter()。
 */
export function createInstance(
  card: Card,
  source: CardSourceKind,
  month: number,
): CardInstance {
  __instanceCounter += 1;
  return {
    instanceId: __instanceCounter,
    card,
    source,
    acquiredAtMonth: month,
  };
}

/** Fisher-Yates 洗牌（纯函数，返回新数组） */
export function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// 牌堆操作
// ─────────────────────────────────────────────────────────────

/**
 * 从 drawPile 抽 n 张到 hand；drawPile 空时把 discardPile 洗回 drawPile。
 * 不强制手牌上限——上限由 judgeTurnDraw 负责。
 */
export function drawCards(deck: DeckState, n: number): DeckState {
  const next: DeckState = {
    drawPile: deck.drawPile.slice(),
    hand: deck.hand.slice(),
    discardPile: deck.discardPile.slice(),
    exiledPile: deck.exiledPile.slice(),
  };
  for (let i = 0; i < n; i++) {
    if (next.drawPile.length === 0) {
      if (next.discardPile.length === 0) break;
      next.drawPile = shuffle(next.discardPile);
      next.discardPile = [];
    }
    const card = next.drawPile.pop();
    if (card) next.hand.push(card);
  }
  return next;
}

/**
 * 法官回合开始：抽 drawCount 张，超过 handLimit 时把刚抽的多余弃掉。
 * 与 drawCards 区分：drawCards 是底层 N 张抽取，judgeTurnDraw 含手牌上限规则。
 */
export function judgeTurnDraw(
  deck: DeckState,
  drawCount: number,
  handLimit: number,
): DeckState {
  const next = drawCards(deck, drawCount);
  while (next.hand.length > handLimit) {
    const excess = next.hand.pop();
    if (excess) next.discardPile.push(excess);
  }
  return next;
}

/**
 * 打出一张牌：从 hand 移到 discardPile 或 exiledPile。
 * 精神亢奋（push_modifier）建议 exileAfterPlay=true，避免循环加倍自己。
 */
export function playCardFromHand(
  deck: DeckState,
  instanceId: number,
  exileAfterPlay: boolean,
): DeckState {
  const idx = deck.hand.findIndex((c) => c.instanceId === instanceId);
  if (idx < 0) return deck;
  const next: DeckState = {
    drawPile: deck.drawPile.slice(),
    hand: deck.hand.slice(),
    discardPile: deck.discardPile.slice(),
    exiledPile: deck.exiledPile.slice(),
  };
  const [played] = next.hand.splice(idx, 1);
  if (exileAfterPlay) next.exiledPile.push(played);
  else next.discardPile.push(played);
  return next;
}

// ─────────────────────────────────────────────────────────────
// Modifier 队列（精神亢奋 token）
// ─────────────────────────────────────────────────────────────

/**
 * 应用 modifier 队列对 effect 的影响：
 * - 仅 effect 中含 delta 字段时（leaning / witness）才消耗 1 个 token，delta ×= token
 * - effect 无 delta（如 remove / buff / push_modifier）→ 不消耗 token，原样返回
 *
 * 注意：调用方应避免对 push_modifier 类型的牌调用此函数（精神亢奋不消耗自己 token）。
 */
export function applyModifierQueue(
  effect: CardEffect,
  modifier: CardModifier,
): { newEffect: CardEffect; newModifier: CardModifier } {
  if (modifier.multiplierTokens.length === 0) {
    return { newEffect: effect, newModifier: modifier };
  }
  if (effect.kind !== 'leaning' && effect.kind !== 'witness') {
    return { newEffect: effect, newModifier: modifier };
  }
  const [token, ...rest] = modifier.multiplierTokens;
  const newEffect: CardEffect = { ...effect, delta: effect.delta * token };
  return {
    newEffect,
    newModifier: { multiplierTokens: rest },
  };
}

/** 把一个 multiplier token 推入队列尾部（FIFO） */
export function pushModifierToken(
  modifier: CardModifier,
  token: number,
): CardModifier {
  return { multiplierTokens: [...modifier.multiplierTokens, token] };
}
