import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate, type Dataset } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const startSlot = ds.batches[0]!.slot;
const H = 6 * 3600 * 4.667; // dataset: 403213 slots / 86398 s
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
for (const [name, over] of [['ru142 (default)', {}], ['ru15', { maxRunup: 1.5 }], ['ru16', { maxRunup: 1.6 }]] as Array<[string, Partial<Params>]>) {
  const p = { ...DEFAULT_PARAMS, ...over };
  const line: string[] = [];
  for (let i = 0; i < 4; i++) {
    const s = mkSlice(i * H, (i + 1) * H);
    const r = simulate(s, hello, createStrategy(p));
    line.push(`${i * 6}-${(i + 1) * 6}h: net ${sol(r.netPnl).toFixed(3)} coins ${r.mints}`);
  }
  console.log(`${name.padEnd(16)} | ${line.join(' | ')}`);
}
