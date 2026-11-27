// 6-hour slice test: does the bot clear the 20-coin guardrail on a 6h window
// (the final window's length)? Slice = first 6h of the dev window.
import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate, type Dataset } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const startSlot = ds.batches[0]!.slot;
const sixH = 6 * 3600 * 4.667; // dataset: 403213 slots / 86398 s
const slice: Dataset = { ...ds, batches: ds.batches.filter((b) => b.slot - startSlot <= sixH) };
console.log('slice batches:', slice.batches.length, 'of', ds.batches.length);
for (const [name, over] of [['pacing on (default)', {}], ['pacing off', { paceAfterSecs: 10 ** 9 }]] as Array<[string, Partial<Params>]>) {
  const r = simulate(slice, hello, createStrategy({ ...DEFAULT_PARAMS, ...over }));
  const wins = r.trips.filter((t) => t.pnl > 0n).length;
  console.log(`${name}: net ${sol(r.netPnl).toFixed(3)} trips ${r.trips.length} wins ${wins} coins ${r.mints} dd ${r.maxDrawdown.toFixed(3)} fills ${r.fills}`);
}
const full = simulate(ds, hello, createStrategy(DEFAULT_PARAMS));
console.log(`full 24h: net ${sol(full.netPnl).toFixed(3)} trips ${full.trips.length} wins ${full.trips.filter((t) => t.pnl > 0n).length} coins ${full.mints} dd ${full.maxDrawdown.toFixed(3)}`);
