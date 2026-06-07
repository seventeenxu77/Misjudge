/**
 * [12 事件系统] 烟雾测试：触发事件 → 选项结算 effect → 对话推进 + status 递减 + 篇章推进。
 * 跑：pnpm --dir game exec tsx scripts/test-event.ts
 */
import { createPinia, setActivePinia } from 'pinia';
setActivePinia(createPinia());

import { useEventStore } from '../src/stores/eventStore';
import { useWalletStore } from '../src/stores/walletStore';
import { useExposureStore } from '../src/stores/exposureStore';
import { useHealthStore } from '../src/stores/healthStore';
import type { EventEffect } from '../src/types';
import * as orchestrator from '../src/stores/orchestrator';

orchestrator.bootstrapData();

const eventStore = useEventStore();
const wallet = useWalletStore();
const exp = useExposureStore();
const health = useHealthStore();

let ok = true;
function check(label: string, cond: boolean): void {
  console.log(`  ${cond ? '✅' : '❌'} ${label}`);
  if (!cond) ok = false;
}

// ── 1. 触发桃色风波 ──
eventStore.fireEvent(1);
console.log(`\n触发：「${eventStore.activeEvent?.title}」节点=${eventStore.state.activeNodeKey}`);
check(
  'fireEvent 设 active + start 节点',
  eventStore.state.activeEventId === 1 && eventStore.state.activeNodeKey === 'start',
);

// ── 2. 选「塞钱封口」：money -800 / media 暴露 +3 / 跳 hushed ──
const bal0 = wallet.state.balance;
const media0 = exp.state.orgs.media;
orchestrator.resolveEventOption(0);
console.log(
  `封口：余额 ${bal0}→${wallet.state.balance} | media ${media0}→${exp.state.orgs.media} | 节点=${eventStore.state.activeNodeKey}`,
);
check('money effect -800', wallet.state.balance === bal0 - 800);
check('exposure(media) effect +3', exp.state.orgs.media === media0 + 3);
check('goto → hushed 节点', eventStore.state.activeNodeKey === 'hushed');

// ── 3. 选结束选项 → active 清空 ──
orchestrator.resolveEventOption(0);
check('end 选项清空 active', !eventStore.hasActiveEvent);

// ── 4. status：随它去 → scandal_rumor 3 月，月度递减 ──
eventStore.fireEvent(1);
orchestrator.resolveEventOption(2); // 随它去
check(
  'status effect 挂 scandal_rumor:3',
  eventStore.statuses.some((s) => s.status === 'scandal_rumor' && s.monthsLeft === 3),
);
eventStore.monthlyTick(99); // 大 monthsPerChapter，只递减 status 不推篇章
check(
  'status 月度递减到 2',
  eventStore.statuses.some((s) => s.status === 'scandal_rumor' && s.monthsLeft === 2),
);

// ── 5. 篇章推进：3 次 tick → 篇章 0→1（单向）──
const ch0 = eventStore.state.chapter;
for (let i = 0; i < 3; i++) eventStore.monthlyTick(3);
console.log(`篇章：${ch0}→${eventStore.state.chapter}（${eventStore.chapterLabel}）`);
check('每 3 月推进 1 篇章', eventStore.state.chapter === ch0 + 1);

// ── 6. chance 选项不崩（否认造谣含 chance）──
eventStore.gotoNode(null);
eventStore.fireEvent(1);
orchestrator.resolveEventOption(1); // 否认造谣：support -5 + chance
check('chance 选项结算不崩 + 推进 denied', eventStore.state.activeNodeKey === 'denied');

// ── 7. crime effect：隐性罪证 +N（exposureStore.crimeEvidence）──
eventStore.gotoNode(null);
const crime0 = exp.state.crimeEvidence;
orchestrator.resolveEventEffects([{ kind: 'crime', delta: 12 }] as EventEffect[]);
console.log(`罪证：${crime0}→${exp.state.crimeEvidence}`);
check('crime effect +12', exp.state.crimeEvidence === crime0 + 12);

// ── 8. lifespan effect：续命 +N 月（clamp 封顶 60）──
const life0 = health.state.monthsRemaining;
orchestrator.resolveEventEffects([{ kind: 'lifespan', delta: 6 }] as EventEffect[]);
console.log(`寿命：${life0}→${health.state.monthsRemaining} 月`);
check('lifespan effect +6（封顶 60）', health.state.monthsRemaining === Math.min(60, life0 + 6));

// ── 9. 延时触发引擎：scheduleEvent N 月后到期返回 dueEventIds ──
eventStore.scheduleEvent(2, 2); // 2 月后弹事件 id=2
const due1 = eventStore.monthlyTick(99).dueEventIds;
check('延时第 1 月未到期', !due1.includes(2));
const due2 = eventStore.monthlyTick(99).dueEventIds;
console.log(`延时到期：第 2 月 dueEventIds=[${due2.join(',')}]`);
check('延时第 2 月到期返回 eventId=2', due2.includes(2));

console.log(`\n${ok ? '✅ 事件系统烟雾测试全通过' : '❌ 有失败项'}`);
