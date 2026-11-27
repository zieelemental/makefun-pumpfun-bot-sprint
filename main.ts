// Entry point: the grader runs `node /bot/main.ts` with this directory mounted at /bot.
// The strategy lives in strategy.ts; the protocol shim is vendored in vendor/.

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

await runBot(createStrategy(DEFAULT_PARAMS));
