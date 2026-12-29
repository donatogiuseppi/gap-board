// Works out how the flagged gaps did. Used by the updater and the track record page.
import { feePerShare } from './math.js';

const asList = (v) => (typeof v === 'string' ? JSON.parse(v) : v || []);

// What one share of a team paid once Polymarket settled the game: 1 for a win,
// 0 for a loss, 0.5 for a tie. null means it is not settled yet.
export function settled(market, token) {
  if (!market?.closed) return null;
  const i = asList(market.clobTokenIds).indexOf(token);
  const prices = asList(market.outcomePrices).map(Number);
  if (i < 0 || prices.length !== 2) return null;
  const p = prices[i], other = prices[1 - i];
  if (p >= 0.999 && other <= 0.001) return 1;
  if (p <= 0.001 && other >= 0.999) return 0;
  if (p === 0.5 && other === 0.5) return 0.5;
  return null;
}

// Profit on $1 bet at the price shown when the gap was flagged, after the fee.
export const profit = (x) => x.paid / (x.price + feePerShare(x.price, x.feeRate ?? 0.05)) - 1;

export function summarize(log) {
  const done = log.filter((x) => x.paid != null);
  const seenAgain = log.filter((x) => x.lastSeen !== x.flagged);
  return {
    flagged: log.length,
    done: done.length,
    won: done.filter((x) => x.paid === 1).length,
    lost: done.filter((x) => x.paid === 0).length,
    tied: done.filter((x) => x.paid === 0.5).length,
    expected: done.reduce((t, x) => t + x.fair, 0),
    average: done.length ? done.reduce((t, x) => t + profit(x), 0) / done.length : null,
    seenAgain: seenAgain.length,
    movedToward: seenAgain.filter((x) => x.lastFair > x.fair).length,
  };
}
