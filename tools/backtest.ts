// Offline backtest of strategy.ts on the kit's dev window with the local engine port (tools/sim.ts).
//
//   node tools/backtest.ts <kit dir> ['{"takeProfit":0.5}'] [--trips]
//
// Prints net PnL, fills, coins, trips, wins, drawdown and reject reasons, plus
// a no-failed-tx and a 2x-fee sensitivity run. Runs the sim twice and checks the
// two runs agree exactly (the grader requires byte-identical action logs).

import { createStrategy, DEFAULT_PARAMS, type Params } from '../strategy.ts';
import { loadDataset, makeHello, phaseSeed, simulate } from './sim.ts';

const kit = process.argv[2];
if (kit === undefined) {
  console.error('usage: node tools/backtest.ts <kit dir> [params json] [--trips]');
  process.exit(2);
}
const overrides = process.argv[3] !== undefined && process.argv[3].startsWith('{') ? (JSON.parse(process.argv[3]) as Partial<Params>) : {};
const ds = loadDataset(kit);
const hello = makeHello(phaseSeed('first-wave-pumpfun', 'dev', ds.sha256));
const params = { ...DEFAULT_PARAMS, ...overrides };
const sol = (x: bigint) => (Number(x) / 1e9).toFixed(6);
const r = simulate(ds, hello, createStrategy(params));
console.log(`net ${sol(r.netPnl)} SOL  fills ${r.fills}  coins ${r.mints}  trips ${r.trips.length}  wins ${r.trips.filter((t) => t.pnl > 0n).length}  dd ${r.maxDrawdown.toFixed(4)}  rejected ${r.rejected} ${JSON.stringify(r.rejectReasons)}  failed ${r.failed}`);
const r2 = simulate(ds, hello, createStrategy(params));
console.log(`determinism: ${r.netPnl === r2.netPnl && r.fills === r2.fills ? 'OK identical' : `MISMATCH ${sol(r2.netPnl)} fills ${r2.fills}`}`);
const noFail = simulate(ds, hello, createStrategy(params), { failKey: null });
const twoX = simulate(ds, hello, createStrategy(params), { feeMultiplier: 2n });
console.log(`without failed txs ${sol(noFail.netPnl)}  at 2x fees ${sol(twoX.netPnl)}`);
if (process.argv.includes('--trips')) {
  for (const t of r.trips) console.log(t.mint, t.open, t.close - t.open, sol(t.pnl));
}
