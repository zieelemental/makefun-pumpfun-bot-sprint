// Fine runup sweep + half-window validation for the top candidates.
import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate, type Dataset } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const mid = ds.batches[Math.floor(ds.batches.length / 2)]!.slot;
const rebatch = (evs: any[]): Dataset['batches'] => {
  const batches: { slot: number; events: any[] }[] = [];
  for (const e of evs) {
    const tail = batches[batches.length - 1];
    if (tail !== undefined && tail.slot === e.slot) tail.events.push(e);
    else batches.push({ slot: e.slot, events: [e] });
  }
  return batches;
};
const first: Dataset = { ...ds, batches: ds.batches.filter((b) => b.slot <= mid) };
// Second half keeps every CreateEvent (curves must exist before their trades).
const second: Dataset = { ...ds, batches: rebatch(ds.events.filter((e) => e.event === 'CreateEvent' || e.slot > mid)) };
const cands: Array<[string, Partial<Params>]> = [
  ['ru14-tp1', { maxRunup: 1.4 }],
  ['ru135-tp1', { maxRunup: 1.35 }],
  ['ru138-tp1', { maxRunup: 1.38 }],
  ['ru142-tp1', { maxRunup: 1.42 }],
  ['ru145-tp1', { maxRunup: 1.45 }],
  ['ru14-tp1-minrq4', { maxRunup: 1.4, minRealSol: 4 }],
  ['ru14-tp1-minrq2', { maxRunup: 1.4, minRealSol: 2 }],
  ['ru14-tp1-tp10', { maxRunup: 1.4, tp1: 0.1 }],
  ['ru14-tp1-part75', { maxRunup: 1.4, tp1Part: 0.75 }],
  ['ru14-tp1-hold200', { maxRunup: 1.4, maxHold: 200 }],
  ['ru14-tp1-hold300', { maxRunup: 1.4, maxHold: 300 }],
  ['ru14-notp1', { maxRunup: 1.4, tp1: 99 }],
];
for (const [name, over] of cands) {
  const p = { ...DEFAULT_PARAMS, ...over };
  const r = simulate(ds, hello, createStrategy(p));
  const r1 = simulate(first, hello, createStrategy(p));
  const r2 = simulate(second, hello, createStrategy(p));
  const wins = r.trips.filter((t) => t.pnl > 0n).length;
  console.log(`${name.padEnd(20)} full ${sol(r.netPnl).toFixed(3)} (trips ${r.trips} wins ${wins} coins ${r.mints} dd ${r.maxDrawdown.toFixed(3)}) | 1st-half ${sol(r1.netPnl).toFixed(3)} (${r1.trips} trips) | 2nd-half ${sol(r2.netPnl).toFixed(3)} (${r2.trips} trips)`);
}
