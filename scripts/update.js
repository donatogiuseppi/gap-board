// Pulls both sets of odds, builds the board, and saves it. Run by GitHub on a schedule.
import { readFile, writeFile } from 'node:fs/promises';
import { readBook } from '../js/math.js';
import { findMarket, buildGame, bestSide } from '../js/match.js';
import { settled } from '../js/record.js';

const KEY = process.env.ODDS_API_KEY;
if (!KEY) { console.error('ODDS_API_KEY is missing. Add it under Settings > Secrets and variables > Actions.'); process.exit(1); }

const SPORTS = [
  { id: 'nfl', odds: 'americanfootball_nfl', tag: 450 },
  { id: 'nba', odds: 'basketball_nba', tag: 745 },
];
const DAYS_AHEAD = 8;
const now = Date.now();

// The label is used in errors in place of the address, which can hold the key.
async function get(url, label) {
  for (let tryNo = 1; ; tryNo++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (r.ok) return { data: await r.json(), headers: r.headers };
      if (tryNo === 3 || (r.status < 500 && r.status !== 429)) throw Object.assign(new Error(`${label} answered ${r.status}`), { final: true });
    } catch (e) {
      if (e.final) throw e;
      if (tryNo === 3) throw new Error(`${label} could not be reached`);
    }
    await new Promise((s) => setTimeout(s, 1500 * tryNo));
  }
}

async function marketsFor(tag) {
  const all = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const { data } = await get(`https://gamma-api.polymarket.com/markets?tag_id=${tag}&sports_market_types=moneyline&closed=false&limit=100&offset=${offset}`, 'Polymarket markets');
    all.push(...data);
    if (data.length < 100) break;
  }
  return all;
}

const games = [], unmatched = [];
let creditsLeft = null;

for (const sport of SPORTS) {
  const { data, headers } = await get(`https://api.the-odds-api.com/v4/sports/${sport.odds}/odds/?regions=us&markets=h2h&oddsFormat=decimal&apiKey=${KEY}`, `The Odds API (${sport.id})`);
  creditsLeft = Number(headers.get('x-requests-remaining')) || creditsLeft;
  const soon = data.filter((g) => { const t = Date.parse(g.commence_time); return t > now && t < now + DAYS_AHEAD * 864e5; });
  if (!soon.length) continue;
  const markets = await marketsFor(sport.tag);
  for (const g of soon) {
    const m = findMarket(g, markets, sport.id);
    if (!m) { unmatched.push(`${g.away_team} at ${g.home_team}`); continue; }
    const quotes = {};
    for (const token of typeof m.clobTokenIds === 'string' ? JSON.parse(m.clobTokenIds) : m.clobTokenIds) {
      try { quotes[token] = readBook((await get(`https://clob.polymarket.com/book?token_id=${token}`, 'Polymarket prices')).data); }
      catch (e) { console.warn(`${g.away_team} at ${g.home_team}: ${e.message}`); }
    }
    const row = buildGame(g, m, quotes, sport.id);
    if (row) games.push(row);
  }
}

const updated = new Date().toISOString();
await writeFile('data/board.json', JSON.stringify({ sample: false, updated, games }));

// Keep a record of every flagged gap, and the last Vegas number seen before the
// game started. The track record page reads this.
let log = [];
try { log = JSON.parse(await readFile('data/log.json', 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
for (const g of games) {
  for (const old of log) if (old.game === g.id) { const s = g.sides.find((x) => x.team === old.team); if (s) { old.lastFair = s.fair; old.lastSeen = updated; old.start = g.start; old.token ??= s.token; old.feeRate ??= s.feeRate; } }
  const b = bestSide(g);
  if (b.status === 'good' && !log.some((x) => x.game === g.id && x.team === b.team))
    log.push({ game: g.id, sport: g.sport, start: g.start, team: b.team, opponent: g.sides.find((s) => s.team !== b.team).team, token: b.token, feeRate: b.feeRate, flagged: updated, price: b.ask, fair: b.fair, stars: b.stars, return: Math.round(b.ret * 1e4) / 1e4, lastFair: b.fair, lastSeen: updated });
}

// Fill in who won. This uses Polymarket's own result, so it costs no odds credits.
// A game that can't be checked now is tried again at the next update.
for (const x of log) {
  if (x.paid != null || !x.token || Date.parse(x.start) > now) continue;
  try {
    const { data } = await get(`https://gamma-api.polymarket.com/markets?closed=true&clob_token_ids=${x.token}`, 'Polymarket results');
    const paid = settled(data[0], x.token);
    if (paid != null) x.paid = paid;
  } catch (e) { console.warn(`${x.team}: ${e.message}`); }
}
await writeFile('data/log.json', JSON.stringify(log, null, 1));

console.log(`${games.length} games compared, ${games.filter((g) => bestSide(g).status === 'good').length} worth a look. Odds API credits left: ${creditsLeft ?? 'unknown'}`);
if (unmatched.length) console.log('No Polymarket match for: ' + unmatched.join('; '));
