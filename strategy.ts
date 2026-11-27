// "First Wave" — an early-pressure breakout sniper for the pump.fun replay
// (agent-fun/replay/v2).
//
// Thesis, from the dev window's own tape: most new curves die flat, but the
// ones that run show it immediately. A coin whose first trades already carry
// several distinct buyers and a full SOL of net inflow is ~48% likely to print
// at least 2x from its create price, and the median peak arrives only ~176
// slots after creation, staying above 2x for ~77 slots. So this bot buys
// YOUNG and SMALL, only on that early pressure, and exits FAST: take profit,
// a trailing stop once the trade is working, a hard stop when it is not, and
// a short clock. It never chases a coin that already ran 2.5x from create,
// never buys after the creator dumps, and never lets one coin eat the book:
// stakes are 0.05 SOL with at most one 0.05 SOL add, five positions max.
//
// Everything is a pure function of the batch stream: no clock, no randomness,
// no I/O, iteration only over insertion-ordered maps. Two runs on the same
// replay therefore produce identical replies.

import type { Batch, Bot, BotState, OrderInput, Pubkey } from './vendor/makefun-bot.ts';

export interface Params {
  // --- entry: the coin must be young and show real early pressure ---
  /** Oldest age (slots since CreateEvent) at which a first buy may be decided. */
  maxEntryAge: number;
  /** Distinct non-creator buyers seen before entry. */
  minBuyers: number;
  /** Buy trades seen before entry. */
  minBuys: number;
  /** Net SOL bought minus sold over the coin's life so far. */
  minNetSol: number;
  /** Price now over create price: entry window (skip flat dead coins and vertical tops). */
  minRunup: number;
  maxRunup: number;
  /** Real SOL reserve window at entry (lamports of reserve imply a usable 1% size cap). */
  minRealSol: number;
  maxRealSol: number;
  /** Creator's own buys in the create slot: above this the launch looks bundled. */
  maxDevBuySol: number;
  /** Largest single sell seen before entry (SOL): a whale already exiting. */
  maxEarlySellSol: number;
  // --- sizing ---
  /** First buy per coin (SOL). */
  firstSol: number;
  /** One add-on buy per coin (SOL). */
  addSol: number;
  /** The add needs the price this far above the last buy's decision price. */
  addStep: number;
  /** The add needs net SOL over the add window at least this. */
  addNetSol: number;
  /** Lookback (slots) for the add's net-flow check. */
  addWindow: number;
  /** Smallest buy worth paying a tx fee for (SOL). Also the guardrail floor: every
   *  round trip is at least this big, above the 0.01 SOL minimum. */
  minBuySol: number;
  /** Slippage on buys (bps); sells always go out wide open. */
  buySlipBps: number;
  // --- exits (fractions of cost / peak value) ---
  /** First take-profit: sell `tp1Part` of the position once it is worth this much over cost. */
  tp1: number;
  /** Share of the position sold at the first take-profit. */
  tp1Part: number;
  /** Exit the remainder once it is worth this much under its (remaining) cost. */
  slAfterTp1: number;
  /** Sell everything once the position is worth this much over cost. */
  takeProfit: number;
  /** Sell everything once the position is worth this much under cost. */
  stopLoss: number;
  /** Once the position is up this much, a fall of `trail` from its best value exits. */
  trailArm: number;
  trail: number;
  /** Exit after this many slots held, unless the position is up at least `holdIfUp`. */
  maxHold: number;
  holdIfUp: number;
  /** Exit when the creator sells while we hold. */
  exitOnDevSell: boolean;
  /** Exit on any single recorded sell of at least this many SOL. */
  bigSellSol: number;
  /** Exit when net SOL over the fade window falls below minus this. */
  fadeWindow: number;
  fadeNetSol: number;
  /** Exit when no trade has hit the coin for this many slots. */
  staleSlots: number;
  // --- re-entry and pacing ---
  /** Slots to wait after an exit before the same coin may be bought again. */
  cooldown: number;
  /** Most first entries per coin over the run. */
  maxEntries: number;
  /** Most main positions open at once (the cap's other seats stay free for safety). */
  maxMain: number;
  /** If the bot is still short of this many distinct coins after `paceAfterSecs`
   *  of block time, entry thresholds loosen (buyers/net) to keep the 20-coin
   *  guardrail in reach on quieter windows. */
  paceCoins: number;
  paceAfterSecs: number;
}

export const DEFAULT_PARAMS: Params = {
  maxEntryAge: 60,
  minBuyers: 5,
  minBuys: 6,
  minNetSol: 1.0,
  minRunup: 1.0,
  maxRunup: 1.42,
  minRealSol: 3,
  maxRealSol: 60,
  maxDevBuySol: 2.5,
  maxEarlySellSol: 1.0,
  firstSol: 0.05,
  addSol: 0,
  addStep: 0.15,
  addNetSol: 0.5,
  addWindow: 30,
  minBuySol: 0.02,
  buySlipBps: 10_000,
  takeProfit: 0.35,
  tp1: 0.1,
  tp1Part: 0.75,
  slAfterTp1: -0.05,
  stopLoss: 0.15,
  trailArm: 0.15,
  trail: 0.12,
  maxHold: 250,
  holdIfUp: 0.2,
  exitOnDevSell: true,
  bigSellSol: 2.0,
  fadeWindow: 30,
  fadeNetSol: 2.0,
  staleSlots: 300,
  cooldown: 100,
  maxEntries: 2,
  maxMain: 5,
  paceCoins: 20,
  paceAfterSecs: 7200,
};

const LAMPORTS = 1e9;
/** Curve fees on a trade: protocol 95 bps + creator 30 bps. */
const CURVE_FEE = 0.0125;

interface Tick {
  slot: number;
  buy: boolean;
  sol: number;
  user: string;
}

interface CoinTape {
  created: number;
  creator: string;
  /** Create-time price (virtual SOL per virtual token). */
  createPrice: number;
  devBuySol: number;
  devSold: boolean;
  maxSellSol: number;
  buys: number;
  /** Net SOL bought minus sold over the coin's whole life so far. */
  netSol: number;
  buyers: Set<string>;
  /** Recent trades, oldest first; pruned to the longest window we read. */
  ticks: Tick[];
  entries: number;
  lastExit: number;
  done: boolean;
}

interface Held {
  opened: number;
  peakValue: number;
  /** SOL sent in buys for this position (curve fees included, tx fees not). */
  invested: number;
  /** Decision price (virtual SOL per token) of the last buy sent. */
  lastBuyPrice: number;
  /** A buy of this position has filled. */
  filled: boolean;
  exiting: boolean;
  /** The first take-profit already fired for this position. */
  tookTp1: boolean;
  lastValue: number;
}

export function createStrategy(p: Params = DEFAULT_PARAMS): Bot {
  const tapes = new Map<Pubkey, CoinTape>();
  const held = new Map<Pubkey, Held>();
  const myCoins = new Set<Pubkey>();
  let firstTime: number | null = null;
  let lastTime: number | null = null;
  const keep = Math.max(p.addWindow, p.fadeWindow) + 10;

  const tapeOf = (mint: Pubkey): CoinTape => {
    let t = tapes.get(mint);
    if (t === undefined) {
      t = {
        created: -1,
        creator: '',
        createPrice: 0,
        devBuySol: 0,
        devSold: false,
        maxSellSol: 0,
        buys: 0,
        netSol: 0,
        buyers: new Set(),
        ticks: [],
        entries: 0,
        lastExit: -1e12,
        done: false,
      };
      tapes.set(mint, t);
    }
    return t;
  };

  /** Net SOL (buys minus sells) over the last `w` slots of a tape. */
  const flow = (t: CoinTape, now: number, w: number): number => {
    let net = 0;
    for (let i = t.ticks.length - 1; i >= 0; i--) {
      const tr = t.ticks[i]!;
      if (tr.slot <= now - w) break;
      net += tr.buy ? tr.sol : -tr.sol;
    }
    return net;
  };

  /** What `tokens` would pay if sold now against (vq, vt), curve fee deducted. */
  const sellValueSol = (tokens: bigint, vq: bigint, vt: bigint): number => {
    if (tokens <= 0n || vt <= 0n) return 0;
    const t = Number(tokens);
    const q = (t * Number(vq)) / (Number(vt) + t);
    return (q / LAMPORTS) * (1 - CURVE_FEE);
  };

  return {
    onBatch(state: BotState, batch: Batch): OrderInput[] {
      const now = batch.slot;
      const traded = new Set<Pubkey>();
      const bigSell = new Set<Pubkey>();

      for (const f of batch.fills) {
        if (f.status === 'filled' && !f.client_id.startsWith('_')) myCoins.add(f.mint);
      }
      for (const e of batch.events) {
        if (e.block_time !== null) {
          if (firstTime === null) firstTime = e.block_time;
          if (lastTime === null || e.block_time > lastTime) lastTime = e.block_time;
        }
        if (e.event === 'CreateEvent') {
          const t = tapeOf(e.mint);
          t.created = e.slot;
          t.creator = e.creator;
          t.createPrice = Number(e.virtual_quote_reserves) / Number(e.virtual_token_reserves);
        } else if (e.event === 'TradeEvent') {
          const t = tapeOf(e.mint);
          const sol = Number(e.sol_amount) / LAMPORTS;
          t.ticks.push({ slot: e.slot, buy: e.is_buy, sol, user: e.user });
          traded.add(e.mint);
          if (e.is_buy) {
            t.buys++;
            t.netSol += sol;
            if (e.user === t.creator) {
              if (e.slot === t.created) t.devBuySol += sol;
            } else {
              t.buyers.add(e.user);
            }
          } else {
            t.netSol -= sol;
            if (sol > t.maxSellSol) t.maxSellSol = sol;
            if (e.user === t.creator) t.devSold = true;
            if (sol >= p.bigSellSol) bigSell.add(e.mint);
          }
        } else {
          // CompleteEvent: the curve is done; never touch it again.
          tapeOf(e.mint).done = true;
        }
      }
      // Prune old ticks on coins that traded this batch.
      for (const mint of traded) {
        const t = tapes.get(mint)!;
        let cut = 0;
        while (cut < t.ticks.length && t.ticks[cut]!.slot <= now - keep) cut++;
        if (cut > 0) t.ticks.splice(0, cut);
      }

      const marks = new Map(batch.marks.map((m) => [m.mint, m] as const));
      const pendingByMint = new Map<Pubkey, { buy: boolean; sell: boolean }>();
      for (const po of state.pending.values()) {
        const r = pendingByMint.get(po.order.mint) ?? { buy: false, sell: false };
        if (po.order.side === 'buy') r.buy = true;
        else r.sell = true;
        pendingByMint.set(po.order.mint, r);
      }

      const orders: OrderInput[] = [];
      const cap = state.hello.caps.max_orders_per_batch;
      const tx = Number(state.txFeeLamports()) / LAMPORTS;
      const loosened =
        firstTime !== null &&
        lastTime !== null &&
        lastTime - firstTime >= p.paceAfterSecs &&
        myCoins.size < p.paceCoins;
      const minBuyers = loosened ? 3 : p.minBuyers;
      const minNetSol = loosened ? 0.5 : p.minNetSol;
      // On a quiet window the run-up cap is what binds, so loosening only the
      // buyer/net filters would not add coins: relax the cap and the reserve
      // floor too, so the 20-coin guardrail stays in reach.
      const maxRunup = loosened ? 1.8 : p.maxRunup;
      const minRealSol = loosened ? 2 : p.minRealSol;

      // --- exits first: never hold a loser into the next batch. ---
      for (const [mint, h] of held) {
        const pos = state.positions.get(mint);
        const curve = state.curves.get(mint);
        if (pos === undefined) {
          if (!pendingByMint.has(mint)) {
            held.delete(mint);
            const t = tapeOf(mint);
            if (h.filled) t.lastExit = now;
            else t.entries--;
          }
          continue;
        }
        h.filled = true;
        if (curve === undefined || curve.complete) continue;
        const mk = marks.get(mint);
        const vq = mk ? BigInt(mk.virtual_quote_reserves) : curve.virtual_quote_reserves;
        const vt = mk ? BigInt(mk.virtual_token_reserves) : curve.virtual_token_reserves;
        const value = sellValueSol(pos.token_amount, vq, vt) - tx;
        const cost = Number(pos.cost_lamports) / LAMPORTS;
        if (value > h.peakValue) h.peakValue = value;
        h.lastValue = value;
        // First take-profit: bank part of the position, let the rest ride with a
        // near-breakeven stop. The harness scales cost with the remaining tokens,
        // so the exit math below keeps working on the remainder.
        if (!h.tookTp1 && !h.exiting && value >= cost * (1 + p.tp1)) {
          const part = (pos.token_amount * BigInt(Math.round(p.tp1Part * 10000))) / 10000n;
          if (part > 0n && part < pos.token_amount && !pendingByMint.get(mint)?.sell) {
            if (orders.length < cap) {
              orders.push({ side: 'sell', mint, token_amount: part, max_slippage_bps: 10_000 });
              h.tookTp1 = true;
              h.peakValue = value * (1 - p.tp1Part);
              continue;
            }
          }
        }
        let exit = h.exiting;
        const t = tapeOf(mint);
        if (!exit && value >= cost * (1 + p.takeProfit)) exit = true;
        // slAfterTp1 is a signed level: exit the remainder once it is worth
        // (1 + slAfterTp1) of its remaining cost (e.g. -0.05 = 5% under cost).
        const stopLevel = h.tookTp1 ? p.slAfterTp1 : -p.stopLoss;
        if (!exit && value <= cost * (1 + stopLevel)) exit = true;
        if (!exit && h.peakValue >= cost * (1 + p.trailArm) && value <= h.peakValue * (1 - p.trail)) exit = true;
        if (!exit && now - h.opened > p.maxHold && value < cost * (1 + p.holdIfUp)) exit = true;
        if (!exit && p.exitOnDevSell && t.devSold) exit = true;
        if (!exit && bigSell.has(mint)) exit = true;
        if (!exit && flow(t, now, p.fadeWindow) < -p.fadeNetSol) exit = true;
        if (!exit && t.ticks.length > 0 && now - t.ticks[t.ticks.length - 1]!.slot >= p.staleSlots) exit = true;
        if (!exit) continue;
        h.exiting = true;
        if (pendingByMint.get(mint)?.sell) continue;
        if (orders.length >= cap) break;
        orders.push({ side: 'sell', mint, token_amount: pos.token_amount, max_slippage_bps: 10_000 });
      }

      // --- entries and one add per coin. ---
      let free = Number(state.freeCashLamports()) / LAMPORTS;
      let slotsLeft = state.hello.caps.max_open_positions - state.committedPositionCount();
      for (const mint of traded) {
        if (orders.length >= cap) break;
        const curve = state.curves.get(mint);
        if (curve === undefined || curve.complete) continue;
        if (pendingByMint.has(mint)) continue;
        const t = tapes.get(mint)!;
        if (t.done || t.created < 0) continue;
        const price = Number(curve.virtual_quote_reserves) / Number(curve.virtual_token_reserves);
        const rqSol = Number(curve.real_quote_reserves) / LAMPORTS;
        const h = held.get(mint);

        if (h !== undefined) {
          // Add once into strength: price stepped up from the last buy and flow still positive.
          if (h.exiting || !h.filled || h.invested >= p.firstSol + p.addSol - p.minBuySol) continue;
          if (state.positions.get(mint) === undefined) continue;
          if (price < h.lastBuyPrice * (1 + p.addStep)) continue;
          if (flow(t, now, p.addWindow) < p.addNetSol) continue;
          if (rqSol < minRealSol || rqSol > p.maxRealSol) continue;
          const capSol = Math.floor(Number(state.maxBuyLamports(mint))) / LAMPORTS;
          let amount = Math.min(capSol, p.addSol);
          if (amount > free - tx) amount = free - tx;
          if (amount < p.minBuySol) continue;
          orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(amount * LAMPORTS)), max_slippage_bps: p.buySlipBps });
          free -= amount + tx;
          h.invested += amount;
          h.lastBuyPrice = price;
          continue;
        }

        // First buy: young coin, real early pressure, no rug signs, not already run away.
        if (slotsLeft <= 0) continue;
        if (held.size >= p.maxMain) continue;
        if (t.entries >= p.maxEntries || now - t.lastExit < p.cooldown) continue;
        const age = now - t.created;
        if (age < 0 || age > p.maxEntryAge) continue;
        if (t.buyers.size < minBuyers || t.buys < p.minBuys) continue;
        if (t.netSol < minNetSol) continue;
        if (t.devSold || t.devBuySol > p.maxDevBuySol) continue;
        if (t.maxSellSol >= p.maxEarlySellSol) continue;
        if (rqSol < minRealSol || rqSol > p.maxRealSol) continue;
        if (t.createPrice <= 0) continue;
        const runup = price / t.createPrice;
        if (runup < p.minRunup || runup > maxRunup) continue;
        const capSol = Math.floor(Number(state.maxBuyLamports(mint))) / LAMPORTS;
        let amount = Math.min(capSol, p.firstSol);
        if (amount > free - tx) amount = free - tx;
        if (amount < p.minBuySol) continue;
        orders.push({ side: 'buy', mint, quote_lamports: BigInt(Math.floor(amount * LAMPORTS)), max_slippage_bps: p.buySlipBps });
        free -= amount + tx;
        slotsLeft--;
        held.set(mint, { opened: now, peakValue: 0, invested: amount, lastBuyPrice: price, filled: false, exiting: false, tookTp1: false, lastValue: 0 });
        t.entries++;
      }
      return orders;
    },
  };
}
