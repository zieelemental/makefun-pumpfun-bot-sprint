// Sweep round 2: earlier entries (the oracle says 3 buyers / 0.5 SOL net beats 5 / 1.0).
import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate } from './sim.ts';
const kit = process.argv[2]!;
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const sol = (x: bigint) => Number(x) / 1e9;
const early = { minBuyers: 3, minBuys: 4, minNetSol: 0.5 };
const variants: Array<[string, Partial<Params>]> = [
  ['early-tp35-sl20', { ...early, takeProfit: 0.35, stopLoss: 0.2 }],
  ['early-tp20-sl15', { ...early, takeProfit: 0.2, stopLoss: 0.15 }],
  ['early-tp25-sl15', { ...early, takeProfit: 0.25, stopLoss: 0.15 }],
  ['early-tp35-sl20-noadd', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0 }],
  ['early-tp20-sl15-noadd', { ...early, takeProfit: 0.2, stopLoss: 0.15, addSol: 0 }],
  ['early-tp35-sl20-noadd-runup35', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxRunup: 3.5 }],
  ['early-tp35-sl20-noadd-runup99', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxRunup: 99 }],
  ['early-tp50-sl20-noadd', { ...early, takeProfit: 0.5, stopLoss: 0.2, addSol: 0 }],
  ['early-tp35-sl25-noadd', { ...early, takeProfit: 0.35, stopLoss: 0.25, addSol: 0 }],
  ['early-tp35-sl20-noadd-hold200', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxHold: 200 }],
  ['early-tp35-sl20-noadd-hold800', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxHold: 800 }],
  ['early4-tp35-sl20-noadd', { minBuyers: 4, minBuys: 5, minNetSol: 0.75, takeProfit: 0.35, stopLoss: 0.2, addSol: 0 }],
  ['early4-tp20-sl15-noadd', { minBuyers: 4, minBuys: 5, minNetSol: 0.75, takeProfit: 0.2, stopLoss: 0.15, addSol: 0 }],
  ['early-tp35-sl20-noadd-trail20', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, trailArm: 0.2, trail: 0.1 }],
  ['early-tp35-sl20-noadd-minrq1', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, minRealSol: 1 }],
  ['early-tp35-sl20-noadd-stake0075', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, firstSol: 0.075 }],
  ['early-tp35-sl20-noadd-age30', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxEntryAge: 30 }],
  ['early-tp35-sl20-noadd-age120', { ...early, takeProfit: 0.35, stopLoss: 0.2, addSol: 0, maxEntryAge: 120 }],
];
for (const [name, over] of variants) {
  const r = simulate(ds, hello, createStrategy({ ...DEFAULT_PARAMS, ...over }));
  const wins = r.trips.filter((t) => t.pnl > 0n).length;
  console.log(`${name.padEnd(32)} net ${sol(r.netPnl).toFixed(3)}  trips ${String(r.trips.length).padStart(3)} wins ${String(wins).padStart(3)} (${(100*wins/Math.max(1,r.trips.length)).toFixed(0)}%) coins ${r.mints} dd ${r.maxDrawdown.toFixed(3)} rej ${r.rejected}`);
}
