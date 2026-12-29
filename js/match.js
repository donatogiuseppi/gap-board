// Joins the same game across both sources and builds the board.
import { RULES, removeCut, toAmerican, median, judge, rate } from './math.js';

const HOUR = 3600e3;
// Polymarket lists NFL games at midnight until the league sets a kickoff time,
// so NFL needs a wider window than NBA, where teams can play on back-to-back days.
const WINDOW = { nfl: 30 * HOUR, nba: 14 * HOUR };

const plain = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
// "Chicago Bulls" matches "Bulls". The space stops partial-word matches.
export const sameTeam = (full, short) => {
  const f = plain(full), s = plain(short);
  return s !== '' && (f === s || f.endsWith(' ' + s));
};

const asList = (v) => (typeof v === 'string' ? JSON.parse(v) : v || []);
export const readTime = (s) => Date.parse(String(s).replace(' ', 'T').replace(/\+00$/, 'Z'));

export function findMarket(game, markets, sport) {
  const start = Date.parse(game.commence_time);
  return markets
    .filter((m) => {
      const o = asList(m.outcomes);
      return m.sportsMarketType === 'moneyline' && m.acceptingOrders !== false && o.length === 2 &&
        [game.home_team, game.away_team].every((t) => o.some((x) => sameTeam(t, x))) &&
        Math.abs(readTime(m.gameStartTime) - start) <= WINDOW[sport];
    })
    .sort((a, b) => Math.abs(readTime(a.gameStartTime) - start) - Math.abs(readTime(b.gameStartTime) - start))[0] || null;
}

export function readVegas(game) {
  const books = [];
  for (const b of game.bookmakers || []) {
    const out = b.markets?.find((m) => m.key === 'h2h')?.outcomes || [];
    const home = out.find((o) => o.name === game.home_team)?.price;
    const away = out.find((o) => o.name === game.away_team)?.price;
    if (!(home > 1 && away > 1)) continue;
    const f = removeCut(home, away);
    books.push({ name: b.title, home: { odds: toAmerican(home), fair: f.a }, away: { odds: toAmerican(away), fair: f.b }, cut: f.cut });
  }
  return books;
}

const round = (n) => (n == null ? null : Math.round(n * 1e5) / 1e5);

// quotes: { tokenId: { ask, bid, depth } }
export function buildGame(game, market, quotes, sport) {
  const outcomes = asList(market.outcomes), tokens = asList(market.clobTokenIds);
  const books = readVegas(game);
  if (!books.length) return null;
  const feeRate = market.feesEnabled === false ? 0 : market.feeSchedule?.rate ?? 0.05;
  const sides = ['away', 'home'].map((where) => {
    const team = game[where + '_team'];
    const i = outcomes.findIndex((o) => sameTeam(team, o));
    const fairs = books.map((b) => round(b[where].fair));
    const q = quotes[tokens[i]] || {};
    const side = {
      team, short: outcomes[i], token: tokens[i], feeRate,
      ask: q.ask ?? null, bid: q.bid ?? null, depth: q.depth == null ? null : Math.round(q.depth),
      fair: round(median(fairs)), fairs, odds: books.map((b) => b[where].odds),
    };
    return side;
  });
  const slug = market.events?.[0]?.slug || market.slug;
  return {
    id: game.id, sport, start: game.commence_time,
    url: slug ? 'https://polymarket.com/event/' + encodeURIComponent(slug) : null,
    books: books.map((b) => b.name), cut: round(median(books.map((b) => b.cut))), sides,
  };
}

// The side with the better expected return is the one worth showing.
// updated and now are times in milliseconds.
export function bestSide(game, live = {}, updated = Date.now(), now = Date.now()) {
  const best = game.sides
    .map((s) => { const now = { ...s, ...(live[s.token] || {}) }; return { ...now, ...judge(now, s.ask) }; })
    .sort((a, b) => (b.ret ?? -9) - (a.ret ?? -9))[0];
  if (best.status === 'good' && now - updated > RULES.maxAge * HOUR) best.status = 'old';
  return { ...best, ...rate(best, (Date.parse(game.start) - now) / HOUR) };
}
