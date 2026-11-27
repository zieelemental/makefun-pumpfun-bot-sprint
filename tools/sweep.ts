// Quick parameter sweep: loads the dataset once, runs many param sets, prints a table.
// Usage: node tools/sweep.ts <kit dir>

import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate } from './sim.ts';

const kit = process.argv[2];
if (kit === undefined) {
  console.error('usage: node tools/sweep.ts <kit dir>');
  process.exit(2);
}
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;

const variants: Array<[string, Partial<Params>]> = [
  ['base', {}],
  ['tp20', { takeProfit: 0.2 }],
  ['tp25', { takeProfit: 0.25 }],
  ['tp50', { takeProfit: 0.5 }],
  ['tp20-sl15', { takeProfit: 0.2, stopLoss: 0.15 }],
  ['tp25-sl15', { takeProfit: 0.25, stopLoss: 0.15 }],
  ['tp25-sl10', { takeProfit: 0.25, stopLoss: 0.1 }],
  ['tp30-sl15-trail8', { takeProfit: 0.3, stopLoss: 0.15, trailArm: 0.1, trail: 0.08 }],
  ['sel-buyers8', { minBuyers: 8, minNetSol: 1.5 }],
  ['sel-buyers8-tp25', { minBuyers: 8, minNetSol: 1.5, takeProfit: 0.25 }],
  ['sel-buyers10', { minBuyers: 10, minNetSol: 2 }],
  ['runup20', { maxRunup: 2.0 }],
  ['runup18', { maxRunup: 1.8 }],
  ['runup18-tp25', { maxRunup: 1.8, takeProfit: 0.25 }],
  ['hold200', { maxHold: 200 }],
  ['hold600', { maxHold: 600 }],
  ['noadd', { addSol: 0 }],
  ['stake01', { firstSol: 0.1, addSol: 0.1 }],
  ['tp25-hold200', { takeProfit: 0.25, maxHold: 200 }],
  ['tp25-sl15-hold200', { takeProfit: 0.25, stopLoss: 0.15, maxHold: 200 }],
  ['tp20-sl15-hold200', { takeProfit: 0.2, stopLoss: 0.15, maxHold: 200 }],
  ['tp20-sl15-runup18', { takeProfit: 0.2, stopLoss: 0.15, maxRunup: 1.8 }],
  ['tp25-sl15-runup18', { takeProfit: 0.25, stopLoss: 0.15, maxRunup: 1.8 }],
  ['tp25-sl15-sel8', { takeProfit: 0.25, stopLoss: 0.15, minBuyers: 8, minNetSol: 1.5 }],
  ['age30', { maxEntryAge: 30 }],
  ['age120', { maxEntryAge: 120 }],
  ['fade15', { fadeNetSol: 1.5 }],
  ['bigsell1', { bigSellSol: 1.0 }],
];

for (const [name, over] of variants) {
  const params = { ...DEFAULT_PARAMS, ...over };
  const r = simulate(ds, hello, createStrategy(params));
  const wins = r.trips.filter((t) => t.pnl > 0n).length;
  console.log(
    `${name.padEnd(24)} net ${sol(r.netPnl).toFixed(3)}  trips ${String(r.trips.length).padStart(3)} wins ${String(wins).padStart(3)} (${(100 * wins / Math.max(1, r.trips.length)).toFixed(0)}%) coins ${r.mints} dd ${r.maxDrawdown.toFixed(3)}`,
  );
}
