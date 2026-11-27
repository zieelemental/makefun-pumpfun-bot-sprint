import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate, type Dataset } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const startSlot = ds.batches[0]!.slot;
const H = 6 * 3600 * 4.667;
const mkSlice = (a: number, b: number): Dataset => {
  const evs = ds.events.filter((e) => e.event === 'CreateEvent' || (e.slot - startSlot >= a && e.slot - startSlot < b));
  const batches: { slot: number; events: any[] }[] = [];
  for (const e of evs) {
    const tail = batches[batches.length - 1];
    if (tail !== undefined && tail.slot === e.slot) tail.events.push(e);
    else batches.push({ slot: e.slot, events: [e] });
  }
  return { ...ds, batches };
};
const cands: Array<[string, Partial<Params>]> = [
  ['ru142', { maxRunup: 1.42 }],
  ['ru142-tp10', { maxRunup: 1.42, tp1: 0.1 }],
  ['ru142-part75', { maxRunup: 1.42, tp1Part: 0.75 }],
  ['ru142-hold300', { maxRunup: 1.42, maxHold: 300 }],
  ['ru14-tp10', { maxRunup: 1.4, tp1: 0.1 }],
  ['ru138-tp10', { maxRunup: 1.38, tp1: 0.1 }],
];
for (const [name, over] of cands) {
  const p = { ...DEFAULT_PARAMS, ...over };
  const full = simulate(ds, hello, createStrategy(p));
  const slices: string[] = [];
  for (let i = 0; i < 4; i++) {
    const r = simulate(mkSlice(i * H, (i + 1) * H), hello, createStrategy(p));
    slices.push(`${sol(r.netPnl).toFixed(3)}/${r.mints}`);
  }
  console.log(`${name.padEnd(16)} full ${sol(full.netPnl).toFixed(3)} coins ${full.mints} dd ${full.maxDrawdown.toFixed(3)} | 6h slices (net/coins): ${slices.join('  ')}`);
}
