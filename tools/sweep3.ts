// Grid sweep around the best region found so far (tp~0.2, sl~0.15, runup~1.8, no adds).
import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const results: Array<{ name: string; net: number; trips: number; wins: number; coins: number; dd: number }> = [];
for (const tp of [0.12, 0.15, 0.18, 0.2, 0.25]) {
  for (const sl of [0.08, 0.1, 0.12, 0.15]) {
    for (const runup of [1.5, 1.8, 2.0]) {
      for (const hold of [150, 250, 400]) {
        const over: Partial<Params> = { takeProfit: tp, stopLoss: sl, maxRunup: runup, maxHold: hold, addSol: 0 };
        const r = simulate(ds, hello, createStrategy({ ...DEFAULT_PARAMS, ...over }));
        const wins = r.trips.filter((t) => t.pnl > 0n).length;
        results.push({ name: `tp${tp} sl${sl} ru${runup} h${hold}`, net: sol(r.netPnl), trips: r.trips.length, wins, coins: r.mints, dd: r.maxDrawdown });
      }
    }
  }
}
results.sort((a, b) => b.net - a.net);
for (const r of results.slice(0, 15)) {
  console.log(`${r.name.padEnd(28)} net ${r.net.toFixed(3)} trips ${r.trips} wins ${r.wins} coins ${r.coins} dd ${r.dd.toFixed(3)}`);
}
console.log('... worst:', results[results.length - 1].name, results[results.length - 1].net.toFixed(3));
