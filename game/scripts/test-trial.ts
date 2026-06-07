/**
 * 控制台庭审验证脚本 - Phase 3 玩法验证
 *
 * 用法：pnpm --dir game exec tsx scripts/test-trial.ts
 *
 * 流程：
 *   1) 加载测试案件 → initTrial
 *   2) 每回合执行剧本 AI 的原告/被告出牌
 *   3) 法官在指定回合演示三张关键牌：精神亢奋 → 施威(×2) → 敲锤
 *   4) settleRound → nextPhase → 下一回合
 *   5) 5 回合后 finalizeVerdict + 演示一票否决
 *
 * 验证关注点（plans/01 §「验证要点」）：
 *   - 5 回合自动结束
 *   - 三方出牌顺序正确
 *   - 敲锤能移除并撤销对方本回合的牌
 *   - 精神亢奋 token 队列让下一张牌 ×2
 *   - 煽动家 contagious amplify 传给上下左右邻居
 *   - 空位阻断 buff 传播
 *   - 暴力狂 self-leaning 在 trial 开始时生效
 *   - 结算顺序左上 → 右 → 下一行
 *   - 平票疑罪从无 + 一票否决
 */

import { cases, getCardById, getJurorById } from '../src/data/loader';
import * as trial from '../src/systems/trial';
import * as jury from '../src/systems/jury';
import * as cardSys from '../src/systems/card';
import { TRIAL_ROUNDS } from '../src/data/balance';
import type {
  Card,
  CardModifier,
  CardTarget,
  JuryBoard,
  ScriptedTurn,
  TrialState,
  Verdict,
} from '../src/types';

// ─────────────────────────────────────────────────────────────
// 工具
// ─────────────────────────────────────────────────────────────

function divider(label = '') {
  const line = '─'.repeat(60);
  if (label) console.log(`\n${line}\n  ${label}\n${line}`);
  else console.log(line);
}

function printJury(board: JuryBoard, label?: string) {
  if (label) console.log(`  · ${label}`);
  for (const slot of jury.settlementOrder(board)) {
    const j = slot.juror!;
    const buffCount = slot.appliedBuffs.length;
    const cardBuffs = slot.appliedBuffs.filter(
      (b) => b.sourceCardInstanceId !== undefined,
    ).length;
    const contagBuffs = slot.appliedBuffs.filter(
      (b) => b.sourceJurorId !== undefined && b.sourceJurorId !== j.id,
    ).length;
    const selfBuffs = slot.appliedBuffs.filter(
      (b) => b.sourceJurorId === j.id,
    ).length;
    console.log(
      `    [${slot.position.row},${slot.position.col}] ${j.name.padEnd(18)} ` +
        `leaning=${String(slot.currentLeaning).padStart(3)}  ` +
        `buffs=${buffCount}(self ${selfBuffs} / contag ${contagBuffs} / card ${cardBuffs})`,
    );
  }
  console.log(`    Scale: ${jury.computeScale(board)}`);
}

function playScripted(state: TrialState, turn: ScriptedTurn): TrialState {
  if (turn.cardId === undefined) return state;
  const card = getCardById(turn.cardId);
  if (!card) {
    console.warn(`  ⚠️  cardId ${turn.cardId} 不存在`);
    return state;
  }
  console.log(
    `  ${turn.actor} 打出 "${card.name}"  target=${formatTarget(turn.target)}`,
  );
  return trial.playCard(state, card, turn.target);
}

function formatTarget(t: CardTarget | undefined): string {
  if (!t) return '(none)';
  switch (t.kind) {
    case 'juror':
      return `juror#${t.jurorId}`;
    case 'card':
      return `card#${t.cardInstanceId}`;
    case 'trait':
      return `trait=${t.trait}`;
    case 'side':
      return `side=${t.side}`;
  }
}

function playJudge(
  state: TrialState,
  card: Card,
  target: CardTarget | undefined,
  modifier: CardModifier,
): { state: TrialState; modifier: CardModifier } {
  if (card.effect.kind === 'push_modifier') {
    console.log(`  法官 打出 "${card.name}" (push_modifier)`);
    const newModifier = cardSys.pushModifierToken(
      modifier,
      card.effect.multiplierToken,
    );
    console.log(
      `    modifier queue: [${newModifier.multiplierTokens.join(', ')}]`,
    );
    // 精神亢奋本身不影响陪审团，但仍走 playCard（牌进 allPlayedCards 便于日志一致性）
    return { state: trial.playCard(state, card, target), modifier: newModifier };
  }
  const { newEffect, newModifier } = cardSys.applyModifierQueue(
    card.effect,
    modifier,
  );
  const consumed = modifier.multiplierTokens.length !== newModifier.multiplierTokens.length;
  if (consumed) {
    console.log(
      `  法官 打出 "${card.name}" (×token 消耗，新 effect: ${JSON.stringify(newEffect)})  target=${formatTarget(target)}`,
    );
  } else {
    console.log(
      `  法官 打出 "${card.name}"  target=${formatTarget(target)}`,
    );
  }
  const newCard: Card = { ...card, effect: newEffect };
  return { state: trial.playCard(state, newCard, target), modifier: newModifier };
}

// ─────────────────────────────────────────────────────────────
// 主流程
// ─────────────────────────────────────────────────────────────

const testCase = cases[0];
if (!testCase) throw new Error('cases.json 没有案件');

const caseJurors = testCase.juryComposition.map((id) => {
  const j = getJurorById(id);
  if (!j) throw new Error(`陪审员 id=${id} 不存在`);
  return j;
});

const judgeStartHand = testCase.initialHand.map((id) => {
  const c = getCardById(id);
  if (!c) throw new Error(`卡牌 id=${id} 不存在`);
  return c;
});

divider('Trial setup');
console.log(`  Case:       [#${testCase.id}] ${testCase.title}`);
console.log(`  Expected:   ${testCase.expectedOpinion}`);
console.log(`  Duration:   ${testCase.durationMonths} 月`);
console.log(`  Jurors:     ${caseJurors.length} 人`);
console.log(`  JudgeHand:  ${judgeStartHand.map((c) => c.name).join(', ')}`);

let state = trial.initTrial(testCase, caseJurors, judgeStartHand);
let modifier: CardModifier = { multiplierTokens: [] };

divider('After initTrial (self-buffs + first propagate)');
printJury(state.jury);

// 演示用法官出牌脚本（除了案件 opponentScript 之外）
// round 2：精神亢奋（push ×2 token）
// round 3：施威 on juror 2（消耗 token → +6 倾向）
// round 4：敲锤——目标 = 原告本回合刚出的牌
const judgePlan: Array<{ round: number; cardId: number; target?: CardTarget } | { round: number; gavel: true }> = [
  { round: 2, cardId: 3 }, // 精神亢奋
  { round: 3, cardId: 2, target: { kind: 'juror', jurorId: 2 } }, // 施威 → 煽动家
  { round: 4, gavel: true }, // 敲锤
];

for (let round = 1; round <= TRIAL_ROUNDS; round++) {
  divider(`Round ${round}`);

  // ── 原告回合 ─────────────────────────────
  console.log(`Phase: ${state.currentPhase}`);
  const prosTurns = testCase.opponentScript.filter(
    (t) => t.round === round && t.actor === '原告',
  );
  for (const t of prosTurns) state = playScripted(state, t);
  state = trial.nextPhase(state); // → 被告回合

  // ── 被告回合 ─────────────────────────────
  console.log(`Phase: ${state.currentPhase}`);
  const defTurns = testCase.opponentScript.filter(
    (t) => t.round === round && t.actor === '被告',
  );
  for (const t of defTurns) state = playScripted(state, t);
  state = trial.nextPhase(state); // → 法官回合

  // ── 法官回合 ─────────────────────────────
  console.log(`Phase: ${state.currentPhase}`);
  for (const plan of judgePlan) {
    if (plan.round !== round) continue;
    if ('gavel' in plan) {
      // 敲锤：选中本回合原告的第一张牌
      const target = state.prosecutorCardsPlayedThisRound[0];
      if (!target) {
        console.log('  法官 想敲锤但本回合原告未出牌');
        continue;
      }
      const gavel = getCardById(1)!;
      const t: CardTarget = { kind: 'card', cardInstanceId: target.cardInstanceId };
      console.log(`  法官 打出 "${gavel.name}"（撤销 cardInstanceId=${target.cardInstanceId}: "${target.card.name}"）`);
      state = trial.playCard(state, gavel, t);
    } else {
      const card = getCardById(plan.cardId)!;
      const result = playJudge(state, card, plan.target, modifier);
      state = result.state;
      modifier = result.modifier;
    }
  }
  state = trial.nextPhase(state); // → 回合结算

  // ── 回合结算 ─────────────────────────────
  console.log(`Phase: ${state.currentPhase}`);
  printJury(state.jury, '回合结算前');
  state = trial.settleRound(state);
  printJury(state.jury, '回合结算后（contagious 已清）');
  state = trial.nextPhase(state); // → 下一回合 原告 OR 庭审结束
  console.log(`Next phase: ${state.currentPhase}, round=${state.currentRound}`);
}

// ─────────────────────────────────────────────────────────────
// 终审
// ─────────────────────────────────────────────────────────────

divider('Final state');
printJury(state.jury);

const verdict = trial.finalizeVerdict(state);
divider('Verdict (normal)');
printVerdict(verdict);

const vetoed = trial.exerciseVeto(state);
divider('Verdict (after exercise veto)');
printVerdict(vetoed);
if (vetoed.judgeUsedVeto) {
  console.log('  ✓ 平票被一票否决翻为 guilty');
} else if (verdict.guiltyVotes === verdict.innocentVotes) {
  console.log('  ⚠️  平票但 veto 未生效（逻辑 bug）');
} else {
  console.log(
    `  · 非平票（${verdict.guiltyVotes}:${verdict.innocentVotes}），veto 无效（设计正确）`,
  );
}

function printVerdict(v: Verdict) {
  console.log(`  Guilty:   ${v.guiltyVotes}`);
  console.log(`  Innocent: ${v.innocentVotes}`);
  console.log(`  Abstain:  ${v.abstainVotes}`);
  console.log(`  Result:   ${v.result}${v.judgeUsedVeto ? ' (veto used)' : ''}`);
}

console.log('\n=== test-trial.ts 运行结束 ===\n');
