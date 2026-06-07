/**
 * 卡牌 Pinia store
 *
 * 管理法官的牌堆 + modifier 队列。不直接调 trialStore——卡牌打出的协调由
 * orchestrator 完成（cardStore.consumeModifierForCard → trialStore.playCard）。
 */

import { defineStore } from 'pinia';
import { ref } from 'vue';
import type {
  Case,
  CardEffect,
  CardLibrary,
  CardModifier,
  DeckState,
} from '@/types';
import {
  cards as cardsData,
  getCardById,
} from '@/data/loader';
import * as cardSys from '@/systems/card';
import { JUDGE_DRAW_PER_TURN, JUDGE_HAND_LIMIT } from '@/data/balance';

export const useCardStore = defineStore('card', () => {
  // ───── State ─────
  const library = ref<CardLibrary>({
    unlockedCardIds: new Set<number>(),
    baseDeckIds: [],
  });
  const currentDeck = ref<DeckState>({
    drawPile: [],
    hand: [],
    discardPile: [],
    exiledPile: [],
  });
  const modifierQueue = ref<CardModifier>({ multiplierTokens: [] });

  // ───── Actions ─────
  function loadLibraryFromData(): void {
    library.value = {
      unlockedCardIds: new Set(cardsData.map((c) => c.id)),
      baseDeckIds: cardsData.filter((c) => c.side === '法官').map((c) => c.id),
    };
  }

  /**
   * 庭审开始：把 case.initialHand 装进 hand，其余法官牌装进 drawPile（已洗）。
   * 重置 instance 计数器 + modifier 队列。
   */
  function initDeckForTrial(caseData: Case): void {
    cardSys.resetInstanceCounter();
    modifierQueue.value = { multiplierTokens: [] };

    const handIds = new Set(caseData.initialHand);
    const handInstances = caseData.initialHand
      .map((id) => getCardById(id))
      .filter((c): c is NonNullable<typeof c> => c !== undefined)
      .map((c) => cardSys.createInstance(c, 'base_deck', 1));

    const remainingJudgeCards = library.value.baseDeckIds
      .filter((id) => !handIds.has(id))
      .map((id) => getCardById(id))
      .filter((c): c is NonNullable<typeof c> => c !== undefined)
      .map((c) => cardSys.createInstance(c, 'base_deck', 1));

    currentDeck.value = {
      drawPile: cardSys.shuffle(remainingJudgeCards),
      hand: handInstances,
      discardPile: [],
      exiledPile: [],
    };
  }

  /** 法官回合开始抽 3 张（手牌上限 5，超出弃刚抽多余） */
  function onJudgeTurnStart(): void {
    currentDeck.value = cardSys.judgeTurnDraw(
      currentDeck.value,
      JUDGE_DRAW_PER_TURN,
      JUDGE_HAND_LIMIT,
    );
  }

  /**
   * 普通卡牌打出前调用：消耗一个 modifier token（如有），返回处理后的 effect。
   * 仅对含 delta 字段的 effect 生效（leaning / witness）；其他 effect 原样返回。
   */
  function consumeModifierForCard(effect: CardEffect): CardEffect {
    const { newEffect, newModifier } = cardSys.applyModifierQueue(
      effect,
      modifierQueue.value,
    );
    modifierQueue.value = newModifier;
    return newEffect;
  }

  /** 把一个 ×N token 推入 modifier 队列尾部（FIFO） */
  function pushModifier(token: number): void {
    modifierQueue.value = cardSys.pushModifierToken(modifierQueue.value, token);
  }

  /** 把指定 instance 从 hand 移到 discardPile */
  function discardCard(instanceId: number): void {
    currentDeck.value = cardSys.playCardFromHand(
      currentDeck.value,
      instanceId,
      false,
    );
  }

  /** 把指定 instance 从 hand 移到 exiledPile（精神亢奋用） */
  function exileCard(instanceId: number): void {
    currentDeck.value = cardSys.playCardFromHand(
      currentDeck.value,
      instanceId,
      true,
    );
  }

  /** 庭审结束清理 */
  function discardHand(): void {
    currentDeck.value = {
      drawPile: [],
      hand: [],
      discardPile: [],
      exiledPile: [],
    };
    modifierQueue.value = { multiplierTokens: [] };
  }

  return {
    library,
    currentDeck,
    modifierQueue,
    loadLibraryFromData,
    initDeckForTrial,
    onJudgeTurnStart,
    consumeModifierForCard,
    pushModifier,
    discardCard,
    exileCard,
    discardHand,
  };
});
