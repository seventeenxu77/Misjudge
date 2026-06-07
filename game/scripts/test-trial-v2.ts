/**
 * [V2-TEMP] 庭审 2.0 四阶段逻辑层 — 控制台验证脚本
 *
 * 跑法：pnpm --dir game exec tsx scripts/test-trial-v2.ts
 * 验证：四阶段推进 + 辩驳出牌 + [task3] 证人质询演出/终局证词结算 + 宣判。
 * 清除指南见 dev/庭审2.0-V2并存说明.md。
 */

import { cases, jurors, getCardById } from '../src/data/loader';
import * as trialV2 from '../src/systems/trial-v2';
import * as jury from '../src/systems/jury';
import type { Juror, Card } from '../src/types';

const c = cases[0];
if (!c) {
  console.error('❌ 没有案件数据');
  process.exit(1);
}

// [task5] V2 用全局 12 人池 → 6 敌对 + 6 自选
const juryJurors: Juror[] = jurors;

const hand: Card[] = (c.initialHand ?? [])
  .map((id) => getCardById(id))
  .filter((cd): cd is Card => !!cd);

const covenant = '支持被告' as const; // [task6] 测试密约：支持被告（求无罪），有利方向 = 负
let state = trialV2.initTrialV2(c, juryJurors, hand, covenant);
for (const w of state.witnesses) state = trialV2.summonWitnessV2(state, w.witnessId); // [task33] 传唤全部证人（真实流程：终局证词才计入）
console.log(
  `案件《${c.title}》— 陪审员 ${juryJurors.length} / 证人 ${state.witnesses.length}`,
);
console.log(
  '证人初始：' +
    state.witnesses
      .map((w) => `${w.side}·${w.name}（证词 ${w.testimonyDelta > 0 ? '+' : ''}${w.testimonyDelta}）`)
      .join(' | '),
);

let guard = 0;
let interrogated = false;
while (state.currentPhase !== '庭审结束' && guard++ < 30) {
  // [task8] 交叉问询：双方律师 AI 互询，看完逐个推进（删血量后无裁决/血量，纯演出）
  if (state.currentPhase === '交叉问询' && !interrogated) {
    console.log(`交叉问询：${state.crossExamEvents.length} 个质询事件（演出，无裁决/血量）`);
    while (state.crossExamIndex < state.crossExamEvents.length) {
      const ev = state.crossExamEvents[state.crossExamIndex]!;
      state = trialV2.advanceCrossExamV2(state);
      console.log(`  ${ev.attacker}律师质询${ev.targetWitnessName} → 看完推进`);
    }
    interrogated = true;
  }
  // 辩驳阶段出牌
  if (state.currentPhase === '庭审辩驳' && state.judgeHand.length > 0) {
    state = trialV2.playCardOnAllV2(state, state.judgeHand[0]!);
  }
  const before = state.currentPhase;
  state = trialV2.nextPhaseV2(state);
  // 进入庭审结束时，模拟 store：先证人终局结算
  if (before !== '庭审结束' && state.currentPhase === '庭审结束') {
    const sb = jury.computeScale(state.jury);
    state = trialV2.applyWitnessTestimonyV2(state);
    const sa = jury.computeScale(state.jury);
    console.log(
      `证人终局结算：生效 ${state.witnesses.filter((w) => !w.discredited && w.summoned).length} 人　天平 ${sb} → ${sa}`,
    );
  }
  const tag = state.currentPhase === '庭审辩驳' ? `（辩驳${state.debateRound}轮）` : '';
  console.log(`→ ${state.currentPhase}${tag}`);
}

const v = trialV2.finalizeVerdictV2(state);
console.log(
  `\n判决：${v.result === 'guilty' ? '有罪' : '无罪'}` +
    `（有罪 ${v.guiltyVotes} / 无罪 ${v.innocentVotes} / 弃权 ${v.abstainVotes}）`,
);
const met = trialV2.checkCovenantV2(state, v);
console.log(`密约「${covenant}」→ ${met ? '✅ 达成' : '❌ 失败'}`);

// ─── [task20] 移动牌「调度席位」逻辑自测：交换 + 游说者沿途感染 ───
{
  let ms = trialV2.initTrialV2(c, juryJurors, hand, covenant);
  const board = ms.jury;
  let lobby: { r: number; c: number; id: number } | null = null;
  for (let r = 0; r < board.length; r++)
    for (let cc = 0; cc < board[r]!.length; cc++) {
      const j = board[r]![cc]!.juror;
      if (j?.traits.includes('游说者')) lobby = { r, c: cc, id: j.id };
    }
  if (!lobby) {
    console.error('\n❌ task20：棋盘上未找到游说者');
    process.exit(1);
  }
  const dirs = [
    { dir: 'up' as const, dr: -1, dc: 0 },
    { dir: 'down' as const, dr: 1, dc: 0 },
    { dir: 'left' as const, dr: 0, dc: -1 },
    { dir: 'right' as const, dr: 0, dc: 1 },
  ];
  let picked: { dir: 'up' | 'down' | 'left' | 'right'; nr: number; nc: number } | null = null;
  for (const d of dirs) {
    const nr = lobby.r + d.dr;
    const nc = lobby.c + d.dc;
    if (nr >= 0 && nr < board.length && nc >= 0 && nc < board[0]!.length && board[nr]![nc]!.juror) {
      picked = { dir: d.dir, nr, nc };
      break;
    }
  }
  if (!picked) {
    console.error('\n❌ task20：游说者无可移动方向');
    process.exit(1);
  }
  const moverSign = Math.sign(board[lobby.r]![lobby.c]!.currentLeaning);
  const neighbor = board[picked.nr]![picked.nc]!.juror!;
  const neighborLeanBefore = board[picked.nr]![picked.nc]!.currentLeaning;

  ms = trialV2.moveJurorStepV2(ms, lobby.id, picked.dir);

  const moverNow = ms.jury[picked.nr]![picked.nc]!.juror;
  const neighborNow = ms.jury[lobby.r]![lobby.c]!.juror;
  const swapped = moverNow?.id === lobby.id && neighborNow?.id === neighbor.id;
  const neighborLeanNow = ms.jury[lobby.r]![lobby.c]!.currentLeaning;
  const expectedDelta = moverSign !== 0 ? moverSign * 1 : 0;
  const actualDelta = neighborLeanNow - neighborLeanBefore;

  console.log(
    `\n[task20] 游说者#${lobby.id}(${lobby.r},${lobby.c}) 向${picked.dir}与#${neighbor.id}交换 —— ` +
      `游说者倾向sign ${moverSign}，邻座 ${neighborLeanBefore}→${neighborLeanNow}（期望Δ${expectedDelta} 实际Δ${actualDelta}）`,
  );
  if (!swapped) {
    console.error('❌ task20：交换位置失败');
    process.exit(1);
  }
  if (actualDelta !== expectedDelta) {
    console.error('❌ task20：游说者感染数值不符');
    process.exit(1);
  }

  // 普通陪审员移动不加成：找一个无游说者特性的在席陪审员，移动一步，断言被挤开邻座倾向不变
  let plain: { r: number; c: number; id: number } | null = null;
  for (let r = 0; r < board.length && !plain; r++)
    for (let cc = 0; cc < board[r]!.length && !plain; cc++) {
      const j = board[r]![cc]!.juror;
      if (j && !j.traits.includes('游说者')) plain = { r, c: cc, id: j.id };
    }
  if (plain) {
    let ps = trialV2.initTrialV2(c, juryJurors, hand, covenant);
    // 重新定位（新 init 棋盘布局不同），改为在 ps 上找该 id
    const find = (id: number) => {
      for (let r = 0; r < ps.jury.length; r++)
        for (let cc = 0; cc < ps.jury[r]!.length; cc++)
          if (ps.jury[r]![cc]!.juror?.id === id) return { r, c: cc };
      return null;
    };
    const pp = find(plain.id)!;
    let pdir: { dir: 'up' | 'down' | 'left' | 'right'; nr: number; nc: number } | null = null;
    for (const d of dirs) {
      const nr = pp.r + d.dr;
      const nc = pp.c + d.dc;
      if (nr >= 0 && nr < ps.jury.length && nc >= 0 && nc < ps.jury[0]!.length && ps.jury[nr]![nc]!.juror) {
        pdir = { dir: d.dir, nr, nc };
        break;
      }
    }
    if (pdir) {
      const nb = ps.jury[pdir.nr]![pdir.nc]!.juror!;
      const nbBefore = ps.jury[pdir.nr]![pdir.nc]!.currentLeaning;
      ps = trialV2.moveJurorStepV2(ps, plain.id, pdir.dir);
      const nbAfter = ps.jury[pp.r]![pp.c]!.currentLeaning;
      if (nbAfter !== nbBefore) {
        console.error(`❌ task20：普通陪审员#${plain.id}移动不应感染邻座#${nb.id}（${nbBefore}→${nbAfter}）`);
        process.exit(1);
      }
    }
  }
  console.log('✅ task20：移动交换 + 游说者沿途感染 + 普通陪审员不加成 正确');
}

// ─── [task22] 羁绊·相邻型自测：情侣强化 + 仇人内耗 + 拆开消失 ───
{
  // 情侣：杰克(id6,-1) ❤ 索菲亚(id8,-3) 相邻 → 各朝自身(无罪)方向 +1
  const lb = jury.createEmptyBoard();
  const j6 = jurors.find((j) => j.id === 6)!;
  const j8 = jurors.find((j) => j.id === 8)!;
  lb[0]![0]!.juror = j6;
  lb[0]![1]!.juror = j8;
  jury.recomputeAllLeaning(lb);
  const b6 = lb[0]![0]!.currentLeaning;
  const b8 = lb[0]![1]!.currentLeaning;
  jury.propagateBonds(lb);
  const a6 = lb[0]![0]!.currentLeaning;
  const a8 = lb[0]![1]!.currentLeaning;
  console.log(`[task22] 情侣相邻：杰克 ${b6}→${a6}、索菲亚 ${b8}→${a8}（各应朝无罪 −1）`);
  if (a6 !== b6 - 1 || a8 !== b8 - 1) {
    console.error('❌ task22：情侣相邻强化数值不符');
    process.exit(1);
  }

  // 仇人：艾琳(id3) ⚔ 西奥多(id9,+2) 相邻 → 各朝中立内耗（立场绝对值严格减小）
  const eb = jury.createEmptyBoard();
  const j3 = jurors.find((j) => j.id === 3)!;
  const j9 = jurors.find((j) => j.id === 9)!;
  eb[0]![0]!.juror = j3;
  eb[0]![1]!.juror = j9;
  jury.applySelfBuffs(eb); // 艾琳 amplify -1
  jury.recomputeAllLeaning(eb);
  const b3 = eb[0]![0]!.currentLeaning;
  const b9 = eb[0]![1]!.currentLeaning;
  jury.propagateBonds(eb);
  const a3 = eb[0]![0]!.currentLeaning;
  const a9 = eb[0]![1]!.currentLeaning;
  console.log(`[task22] 仇人相邻：艾琳 ${b3}→${a3}、西奥多 ${b9}→${a9}（应各朝中立内耗 1）`);
  if (Math.abs(a3) >= Math.abs(b3) || Math.abs(a9) >= Math.abs(b9)) {
    console.error('❌ task22：仇人内耗未削弱立场');
    process.exit(1);
  }

  // 拆开（不相邻）→ 羁绊消失，回到基线
  const sb = jury.createEmptyBoard();
  sb[0]![0]!.juror = j6;
  sb[0]![2]!.juror = j8; // 隔一格不相邻
  jury.recomputeAllLeaning(sb);
  jury.propagateBonds(sb);
  if (sb[0]![0]!.currentLeaning !== j6.baseLeaning) {
    console.error('❌ task22：拆开后情侣羁绊未消失');
    process.exit(1);
  }
  console.log('✅ task22：情侣强化 + 仇人内耗 + 拆开消失 正确');
}

// ─── [task24] 宿敌躲避自测：戈登靠近 → 戴夫躲开一格 ───
{
  const ns = trialV2.initTrialV2(c, juryJurors, hand, covenant);
  const board = ns.jury;
  for (const row of board)
    for (const slot of row) {
      slot.juror = null;
      slot.appliedBuffs = [];
      slot.currentLeaning = 0;
    }
  board[0]![0]!.juror = jurors.find((j) => j.id === 10)!; // 戈登 nemesis 11
  board[0]![1]!.juror = jurors.find((j) => j.id === 11)!; // 戴夫 nemesis 10（相邻戈登）
  board[0]![2]!.juror = jurors.find((j) => j.id === 5)!; // filler（戴夫躲过去对调的目标）
  jury.recomputeAllLeaning(board);
  const dodgers = trialV2.nemesisNeighborsV2(board, 10);
  console.log(`[task24] 戈登(0,0) → 相邻可躲宿敌 ${JSON.stringify(dodgers)}（应含 11=戴夫）`);
  if (!dodgers.includes(11)) {
    console.error('❌ task24：未检出相邻可躲宿敌');
    process.exit(1);
  }
  const after = trialV2.dodgeNemesisV2(ns, 11, 10);
  let dCol = -1;
  for (let cc = 0; cc < after.jury[0]!.length; cc++)
    if (after.jury[0]![cc]!.juror?.id === 11) dCol = cc;
  console.log(`[task24] 躲避后戴夫在 col=${dCol}（应 2，远离戈登）`);
  if (dCol !== 2) {
    console.error('❌ task24：戴夫未躲到远离格');
    process.exit(1);
  }
  console.log('✅ task24：宿敌相邻检测 + 反向躲避 正确');
}

// ─── [task27] 法官辩驳牌·维度差异化命中 + 有利方向自测 ───
{
  const ts = trialV2.initTrialV2(c, juryJurors, hand, '支持原告'); // favorableSign +1（求有罪）
  const jc = ts.judgeHand.find((cd) => cd.slug === 'jd_justice')!; // 法理裁断
  const gc = ts.judgeHand.find((cd) => cd.slug === 'jd_gender')!; // 性别动员
  const jm = trialV2.matchedJurorIdsV2(ts.jury, jc).length;
  const gm = trialV2.matchedJurorIdsV2(ts.jury, gc).length;
  const before = jury.computeScale(ts.jury);
  const after = jury.computeScale(trialV2.playJudgeDebateCardV2(ts, jc, 2).jury);
  console.log(`[task27] 法理命中 ${jm} 人 / 性别命中 ${gm} 人；法理裁断(有利+) 天平 ${before}→${after}`);
  if (jm === 0 || gm === 0) {
    console.error('❌ task27：维度牌未命中');
    process.exit(1);
  }
  if (gm >= jm) {
    console.error('❌ task27：性别群体应小于法理群体（差异化命中失效）');
    process.exit(1);
  }
  if (after <= before) {
    console.error('❌ task27：有利方向(+)应使天平上升');
    process.exit(1);
  }
  console.log('✅ task27：辩驳牌维度差异化命中 + 有利方向 正确');
}

// ─── [task29] 联动牌自测：杀鸡儆猴中心/邻座扩散 + 立威命中翻倍（断言 appliedBuffs，避开 amplify 非线性）───
{
  const leanSum = (board: typeof state.jury, id: number): number => {
    for (const row of board)
      for (const slot of row)
        if (slot.juror?.id === id)
          return slot.appliedBuffs.reduce((s, b) => s + (b.kind === 'leaning' ? b.delta : 0), 0);
    return 0;
  };

  // 杀鸡儆猴：构造已知十字棋盘（中心 + 上下左右），断言中心 +centerDelta、四邻各 +neighborDelta
  const sp = trialV2.initTrialV2(c, juryJurors, hand, '支持原告'); // favorableSign +1（求有罪）
  for (const row of sp.jury)
    for (const slot of row) {
      slot.juror = null;
      slot.appliedBuffs = [];
      slot.currentLeaning = 0;
    }
  sp.jury[1]![1]!.juror = jurors.find((j) => j.id === 1)!; // 中心
  sp.jury[0]![1]!.juror = jurors.find((j) => j.id === 2)!; // 上
  sp.jury[2]![1]!.juror = jurors.find((j) => j.id === 3)!; // 下
  sp.jury[1]![0]!.juror = jurors.find((j) => j.id === 4)!; // 左
  sp.jury[1]![2]!.juror = jurors.find((j) => j.id === 5)!; // 右
  jury.recomputeAllLeaning(sp.jury);
  const spreadCard = sp.judgeHand.find((cd) => cd.slug === 'jv_spread')!;
  if (spreadCard.effect.kind !== 'spread') {
    console.error('❌ task29：杀鸡儆猴 effect 非 spread');
    process.exit(1);
  }
  const cD = spreadCard.effect.centerDelta;
  const nD = spreadCard.effect.neighborDelta;
  const sp2 = trialV2.playSpreadCardV2(sp, spreadCard, 1);
  const cSum = leanSum(sp2.jury, 1);
  const nSums = [2, 3, 4, 5].map((id) => leanSum(sp2.jury, id));
  console.log(`[task29] 杀鸡儆猴：中心#1 ${cSum}（应 ${cD}）、邻座 ${JSON.stringify(nSums)}（各应 ${nD}）`);
  if (cSum !== cD) {
    console.error('❌ task29：中心施加数值不符');
    process.exit(1);
  }
  if (nSums.some((x) => x !== nD)) {
    console.error('❌ task29：邻座波及数值不符');
    process.exit(1);
  }

  // 立威：标记 id1，再打全体命中牌（法庭训诫）→ 标记者影响 ×multiplier，标记被消费
  const mk = trialV2.initTrialV2(c, juryJurors, hand, '支持原告'); // favorableSign +1
  for (const row of mk.jury)
    for (const slot of row) {
      slot.juror = null;
      slot.appliedBuffs = [];
      slot.currentLeaning = 0;
    }
  mk.jury[0]![0]!.juror = jurors.find((j) => j.id === 1)!; // 标记对象
  mk.jury[0]![1]!.juror = jurors.find((j) => j.id === 2)!; // 对照
  jury.recomputeAllLeaning(mk.jury);
  const markCard = mk.judgeHand.find((cd) => cd.slug === 'jv_mark')!;
  const allCard = mk.judgeHand.find((cd) => cd.slug === 'jd_all')!; // 法庭训诫（全体命中）
  if (markCard.effect.kind !== 'mark') {
    console.error('❌ task29：立威 effect 非 mark');
    process.exit(1);
  }
  const mult = markCard.effect.multiplier;
  let mk2 = trialV2.playMarkCardV2(mk, markCard, 1);
  if (mk2.markedJurorId !== 1 || mk2.markMultiplier !== mult) {
    console.error('❌ task29：立威未正确记录标记');
    process.exit(1);
  }
  mk2 = trialV2.playJudgeDebateCardV2(mk2, allCard, 2); // magnitude 2，favorableSign +1 → 每人 +2
  if (mk2.markedJurorId !== null) {
    console.error('❌ task29：立威标记未在命中后消费');
    process.exit(1);
  }
  const markedSum = leanSum(mk2.jury, 1);
  const plainSum = leanSum(mk2.jury, 2);
  console.log(`[task29] 立威：标记者#1 ${markedSum} / 对照#2 ${plainSum}（应 ${2 * mult} vs 2）`);
  if (plainSum !== 2) {
    console.error('❌ task29：对照陪审员影响异常');
    process.exit(1);
  }
  if (markedSum !== 2 * mult) {
    console.error('❌ task29：标记者未按 multiplier 翻倍');
    process.exit(1);
  }

  console.log('✅ task29：杀鸡儆猴中心+邻座扩散 + 立威命中翻倍并消费 正确');
}

const ok = state.currentPhase === '庭审结束';
console.log(
  ok
    ? '\n✅ task3：四阶段 + 证人质询演出 + 终局证词结算 走通'
    : '\n❌ 未走完四阶段',
);
process.exit(ok ? 0 : 1);
