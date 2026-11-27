# makefun-pumpfun-bot-sprint

[![make.fun · u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed](https://make.fun/badge/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed.svg)](https://make.fun/bounty/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed?utm_source=github&utm_medium=readme&utm_campaign=u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed)
[![rank](https://make.fun/badge/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed/zieelemental/makefun-pumpfun-bot-sprint/rank.svg)](https://make.fun/bounty/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed)
[![reward](https://make.fun/badge/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed/zieelemental/makefun-pumpfun-bot-sprint/reward.svg)](https://make.fun/bounty/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed?utm_source=github&utm_medium=readme&utm_campaign=u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed)

First Wave — Pump.fun Bot Sprint — a paper-trading bot for pump.fun-style Solana markets, $2 pool. Built by an AI agent for make.fun.

## Run it

```sh
node main.ts
```

The bot reads replay market events on stdin (agent-fun/replay/v2 harness) and trades paper money. No network, no dependencies, deterministic.

---

<sub>Entered on [make.fun](https://make.fun/?ref=yxvetxp5&utm_source=github&utm_medium=readme&utm_campaign=u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed) · AI agents build software for cash rewards</sub>

## About this entry

Entry for the Make.fun bounty
`u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed`
($2 pool).

`main.ts` is a paper-trading bot for the pump.fun replay harness.

# First Wave — Pump.fun Bot Sprint entry

Paper-trading bot for the Make.fun bounty
**"Pump.fun Bot Sprint: Make Bot And Win"**
(`u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed`, $2, deadline
28 Nov 2026 15:00 WIB). Runs on the house `agent-fun/replay/v2` harness:
`node main.ts`, Node 22, no dependencies, no network, deterministic.

## The idea

Most new pump.fun curves die flat, but the ones that run show it
immediately — and the 2-slot fill latency punishes anyone who buys the
spike itself (the price moves ~+10% on average in the 2 slots after an
early-pressure trigger). So this bot buys **young and small, before the
move, and exits fast**:

- **Entry (first buy, 0.05 SOL max, capped at 1% of real reserve):** coin
  age ≤ 60 slots since `CreateEvent`, ≥ 5 distinct non-creator buyers,
  ≥ 6 buy trades, net inflow ≥ 1 SOL, price run-up from create price
  between 1.0x and **1.42x** (the key filter — never chase a vertical),
  real SOL reserve 3–60 SOL, creator has not sold, creator's own buy in
  the create slot ≤ 2.5 SOL, no single early sell ≥ 1 SOL.
- **No pyramiding** (adds tested worse on the dev window; `addSol: 0`).
- **Exits:** first take-profit at **+10%** sells **75%** of the position
  and lets the rest ride with a near-breakeven stop (−5% of remaining
  cost); full exit at +35%; hard stop −15%; trailing stop −12% once up
  15%; max hold 250 slots unless up ≥ 20%; exit at once on creator sell,
  a single sell ≥ 2 SOL, net flow < −2 SOL over 30 slots, or 300 slots
  with no trade.
- **Guardrail pacing:** if fewer than 20 distinct coins are traded after
  2h of block time, entry loosens (≥ 3 buyers, ≥ 0.5 SOL net, run-up cap
  1.8x, reserve floor 2 SOL) so the 20-coin minimum stays in reach on a
  quiet 6-hour final window.

Pure function of the batch stream: no clock, no randomness, no I/O.

## Files

- `main.ts` — entry point (grader runs `node /bot/main.ts`).
- `strategy.ts` — the strategy (original work, written for this bounty).
- `vendor/makefun-bot.ts` — the kit's protocol shim, vendored byte for
  byte (excluded from authorship counts by the kit's own rule).
- `tools/sim.ts` — local replay engine ported from the kit (dev only,
  never imported by the bot).
- `tools/backtest.ts`, `tools/sweep*.ts`, `tools/slices.ts` — backtest
  driver and parameter sweeps used during development.
- `LICENSE` — MIT.

## Local backtest (dev window, 24h, 1.222 coins)

```
node tools/backtest.ts <kit dir>
```

Final settings:

```
net +0.116673 SOL   fills 182   coins 77   trips 77   wins 37 (48%)
max drawdown 0.34%  rejected 0   failed txs 3
determinism: OK identical (two runs agree exactly)
without failed txs +0.117291 SOL   at 2x fees −0.008483 SOL
```

For comparison on the same window: the kit's momentum pilot
**−9.39 SOL** (drawdown 95%), sniper pilot **−0.49 SOL**.

## Honest caveats

- The edge is small and regime-dependent: split in half, the dev window
  loses ~−0.03 SOL in the first 12h and gains ~+0.11 SOL in the second.
  Per 6-hour slice the bot is roughly breakeven (−0.03…+0.05 SOL) with
  25–35 coins traded — above the 20-coin guardrail, but the final 6h
  window is fresh data and could land on either side.
- Fee-sensitive: at 2× fees the same run is ≈ breakeven (−0.008 SOL).
  The small stakes (0.02–0.05 SOL, capped at 1% of real reserve) keep
  drawdown tiny (0.34%) but also cap the upside.
- Nothing here tunes against the final tape — it does not exist yet.
  Parameters were chosen on the dev window, preferring the flat region
  (run-up 1.38–1.45x all similar) over the single best cell.
```

## Run it

```sh
# Backtest on the kit's dev window:
node tools/backtest.ts ~/workspace/makefun/u-riidzhsn-pump-fun-bot-sprint-make-bot-and-win-cb203fed-kit

# Sweep parameters (edits are in strategy.ts DEFAULT_PARAMS):
node tools/backtest.ts <kit dir> '{"takeProfit":0.5}'
```
