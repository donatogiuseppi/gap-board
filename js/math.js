// The odds math. Used by the updater and by the page, so both always agree.

// Every rule that decides whether a gap is worth a look. Change them here.
export const RULES = {
  minReturn: 0.02,   // expected return after the fee
  maxReturn: 0.10,   // bigger than this usually means news or a bad match
  minDepth: 250,     // dollars you could spend near the best price
  maxSpread: 0.03,   // distance between Polymarket's buy and sell price
  minBooks: 4,       // sportsbooks needed for a fair Vegas number
  maxDisagree: 0.06, // widest gap allowed between those sportsbooks
  minPrice: 0.10,    // long shots are skewed by how sportsbooks set odds
  moved: 0.02,       // live price change that makes the Vegas odds out of date
  maxAge: 15,        // hours before saved Vegas odds are too old to trust
  // Extra stars, on top of the first one for passing every rule above:
  starReturn: 0.03,  // return after the fee
  starDepth: 2500,   // dollars for sale
  starHours: 24,     // odds are sharper close to the game
};

// Decimal odds of 2.50 pay $2.50 per $1, so they imply a 1 / 2.50 = 40% chance.
export const impliedChance = (decimal) => 1 / decimal;

export const toAmerican = (decimal) =>
  decimal >= 2 ? Math.round((decimal - 1) * 100) : -Math.round(100 / (decimal - 1));

// The two implied chances add up to more than 100%. The extra is the
// sportsbook's cut. Dividing by the total removes it.
export function removeCut(decimalA, decimalB) {
  const a = impliedChance(decimalA), b = impliedChance(decimalB), total = a + b;
  return { a: a / total, b: b / total, cut: total - 1 };
}

export function median(list) {
  if (!list.length) return null;
  const s = [...list].sort((x, y) => x - y), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Polymarket's taker fee for one share: rate x price x (1 - price).
export const feePerShare = (price, rate) => rate * price * (1 - price);

// Best buy price, best sell price, and dollars for sale within 1 cent of the best.
// Sorting is not assumed because the API's order has changed before.
export function readBook(book) {
  const clean = (rows) => (rows || []).map((r) => [Number(r.price), Number(r.size)])
    .filter(([p, s]) => p > 0 && p < 1 && s > 0);
  const asks = clean(book?.asks), bids = clean(book?.bids);
  const ask = asks.length ? Math.min(...asks.map((r) => r[0])) : null;
  const bid = bids.length ? Math.max(...bids.map((r) => r[0])) : null;
  const depth = asks.filter(([p]) => p <= ask + 0.01 + 1e-9).reduce((t, [p, s]) => t + p * s, 0);
  return { ask, bid, depth };
}

// Compare one team's Polymarket price with its fair Vegas chance.
export function judge({ ask, bid, depth, fair, fairs, feeRate }, snapshotAsk = ask) {
  if (ask == null || fair == null) return { gap: null, fee: null, ret: null, status: 'noprice' };
  const fee = feePerShare(ask, feeRate);
  const gap = fair - ask;
  const ret = fair / (ask + fee) - 1;
  const R = RULES, e = 1e-9;
  let status = 'good';
  if ((depth ?? 0) < R.minDepth) status = 'thin';
  else if (bid == null || ask - bid > R.maxSpread + e) status = 'wide';
  else if (snapshotAsk != null && Math.abs(ask - snapshotAsk) >= R.moved - e) status = 'moved';
  else if (gap <= 0) status = 'none';
  else if (ret <= 0) status = 'fee';
  else if (ret < R.minReturn) status = 'small';
  else if (fairs.length < R.minBooks) status = 'few';
  else if (Math.max(...fairs) - Math.min(...fairs) > R.maxDisagree + e) status = 'split';
  else if (ask < R.minPrice) status = 'longshot';
  else if (ret > R.maxReturn) status = 'check';
  return { gap, fee, ret, status };
}

// Five yes-or-no checks, one star each. A gap that fails the board's rules gets
// none. Stars rate how solid the gap looks. They are not the chance of winning.
export function rate(side, hoursToStart) {
  const passed = side.status === 'good', R = RULES;
  const checks = [
    ['Passes every rule on the board', passed],
    [`Return is ${R.starReturn * 100}% or more after the fee`, passed && side.ret >= R.starReturn],
    ['Cheaper than every sportsbook, even after the fee', passed && Math.min(...side.fairs) > side.ask + side.fee],
    [`$${R.starDepth.toLocaleString('en-US')} or more is for sale`, passed && side.depth >= R.starDepth],
    [`Game starts within ${R.starHours} hours`, passed && hoursToStart >= 0 && hoursToStart <= R.starHours],
  ];
  return { checks, stars: checks.filter((c) => c[1]).length };
}
