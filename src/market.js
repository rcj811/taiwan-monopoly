// 全站共用、永遠持續的模擬股市（遊戲虛構行情）
// 股價只由「現在的時間」決定：任何人、任何一局在同一時間看到的都是同一個價格，
// 沒有人玩的時候股市也照樣在走，不需要伺服器保存。
//   每 30 秒是一個「交易時段」，20 個時段（10 分鐘）是一個「市場月」，K 線一根就是一個市場月。
//   股價 = 起始價 × e^(長期趨勢 + 近 36 個月衝擊的加權總和)：衝擊包含大盤、產業、個股本身的波動，
//   以及新聞事件（缺料、罷工、大訂單、地震、戰爭疑慮…），越久以前的影響越小，所以股價會回到合理區間附近。
import { STOCKS, STOCK_BY_ID, SECTORS, COMPANY_EVENTS, SECTOR_EVENTS, MARKET_EVENTS } from './stocks.js';

export const MARKET_EPOCH = Date.UTC(2026, 0, 1);   // 市場開始的時間（固定，大家都一樣）
export const TICK_MS = 30000;                       // 一個交易時段 30 秒
export const TICKS_PER_MONTH = 20;                  // 一個市場月 = 20 個時段 = 10 分鐘
export const MONTH_MS = TICK_MS * TICKS_PER_MONTH;
const MEMORY = 30, DECAY = 0.86;                    // 衝擊記憶 30 個月，每個月影響剩 86%（股價會慢慢回到合理價附近）
const EVENT_CHANCE = 0.13;                          // 每個時段發生新聞事件的機率（平均一個市場月 2～3 則）

// ---------- 可重現的亂數（同樣的輸入永遠得到同樣的結果） ----------
function hash(...xs) {
  let h = 2166136261 >>> 0;
  for (const x of xs) {
    const v = typeof x === 'number' ? (x | 0) : [...String(x)].reduce((a, c) => (Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0), 7);
    h = Math.imul(h ^ (v & 0xffff), 16777619); h = Math.imul(h ^ (v >>> 16), 16777619);
  }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return h >>> 0;
}
const uni = (...xs) => (hash(...xs) + 0.5) / 4294967296;
const gauss = (...xs) => { const u = uni(...xs, 1), v = uni(...xs, 2); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const IDX = Object.fromEntries(STOCKS.map((s, i) => [s.id, i]));
const SECTOR_KEYS = Object.keys(SECTORS);

// ETF 跟哪些產業連動
function etfSectors(st) {
  if (st.style === 'tech') return ['semi', 'elec'];
  if (st.style === 'fin') return ['fin'];
  if (st.style === 'div') return ['fin', 'tele', 'elec', 'food'];
  return null; // 市值型：跟大盤
}

// ---------- 新聞事件 ----------
const evCache = new Map();
export function monthEvents(m) {
  if (evCache.has(m)) return evCache.get(m);
  const list = [];
  const stocks = STOCKS.filter(x => x.kind === 'stock');
  for (let j = 0; j < TICKS_PER_MONTH; j++) {
    if (uni('ev', m, j) >= EVENT_CHANCE) continue;
    const r = uni('evtype', m, j); const pick = (arr, k) => arr[Math.floor(uni('pick', m, j, k) * arr.length)];
    const amt = rg => rg[0] + (rg[1] - rg[0]) * uni('amt', m, j);
    const shift = new Map(); let text, all = false;
    if (r < 0.55) {
      const st = pick(stocks, 1); const e = pick(COMPANY_EVENTS, 2); const pct = amt(e.pct);
      shift.set(IDX[st.id], Math.log(1 + pct)); text = e.text.replace('{n}', st.name);
    } else if (r < 0.88) {
      const e = pick(SECTOR_EVENTS, 3); const pct = amt(e.pct);
      stocks.forEach(x => { if (x.sector === e.sector) shift.set(IDX[x.id], Math.log(1 + pct * (0.7 + 0.6 * uni('sx', m, j, x.id)))); });
      STOCKS.forEach(x => { const ss = x.kind === 'etf' && etfSectors(x); if (ss && ss.includes(e.sector)) shift.set(IDX[x.id], Math.log(1 + pct * 0.5)); });
      text = e.text;
    } else {
      const e = pick(MARKET_EVENTS, 4); const pct = amt(e.pct); all = true;
      STOCKS.forEach(x => shift.set(IDX[x.id], Math.log(1 + pct * (e.hit && x.kind === 'stock' && e.hit.includes(x.sector) ? 1.4 : 1) * (x.kind === 'etf' ? 0.85 : 0.7 + 0.6 * uni('mx', m, j, x.id)))));
      text = e.text;
    }
    list.push({ j, t: MARKET_EPOCH + (m * TICKS_PER_MONTH + j) * TICK_MS, text, shift, all });
  }
  evCache.set(m, list); if (evCache.size > 200) evCache.delete(evCache.keys().next().value);
  return list;
}

// ---------- 每月衝擊與股價水準 ----------
const shockCache = new Map();
function shocks(m) {               // 第 m 個市場月的衝擊（不含事件）
  if (shockCache.has(m)) return shockCache.get(m);
  const mkt = gauss('mkt', m) * 0.04 + 0.004;   // 大盤長期略為向上
  const sec = Object.fromEntries(SECTOR_KEYS.map(k => [k, gauss('sec', m, k) * 0.03]));
  const v = new Float64Array(STOCKS.length);
  STOCKS.forEach((st, i) => {
    if (st.kind === 'etf') {
      const ss = etfSectors(st); const sect = ss ? ss.reduce((t, k) => t + sec[k], 0) / ss.length : 0;
      v[i] = (st.style === 'div' ? 0.7 : 1) * mkt + sect * 0.6 + gauss('id', m, st.id) * (st.type === 'act' ? 0.02 : 0.008);
    } else v[i] = mkt * (st.sector === 'tele' || st.sector === 'food' ? 0.6 : 1.1) + sec[st.sector] + gauss('id', m, st.id) * st.vol * 0.7;
  });
  shockCache.set(m, v); if (shockCache.size > 400) shockCache.delete(shockCache.keys().next().value);
  return v;
}
const evShiftCache = new Map();
function eventShift(m, uptoTick = TICKS_PER_MONTH) {   // 第 m 個月到第 uptoTick 個時段為止的事件影響
  const key = m * 64 + uptoTick; if (evShiftCache.has(key)) return evShiftCache.get(key);
  const v = new Float64Array(STOCKS.length);
  for (const e of monthEvents(m)) if (e.j < uptoTick) for (const [i, d] of e.shift) v[i] += d;
  evShiftCache.set(key, v); if (evShiftCache.size > 3000) evShiftCache.delete(evShiftCache.keys().next().value);
  return v;
}
const levelCache = new Map();
function level(m) {               // 第 m 個月月底的對數股價（相對起始價）
  if (levelCache.has(m)) return levelCache.get(m);
  const v = new Float64Array(STOCKS.length);
  for (let k = 0; k < MEMORY; k++) {
    const w = DECAY ** k; const sh = shocks(m - k); const ev = eventShift(m - k);
    for (let i = 0; i < v.length; i++) v[i] += w * (sh[i] + ev[i]);
  }
  levelCache.set(m, v); if (levelCache.size > 200) levelCache.delete(levelCache.keys().next().value);
  return v;
}
const r2 = x => Math.round(x * 100) / 100;
const fromLog = (i, l) => r2(Math.max(0.5, STOCKS[i].base * Math.exp(l)));

export function marketTime(now) {
  const k = Math.floor((now - MARKET_EPOCH) / TICK_MS);
  const m = Math.floor(k / TICKS_PER_MONTH); return { m, j: k - m * TICKS_PER_MONTH };
}
// 第 m 個月、第 j 個時段結束時的股價（對數）
function tickLevel(m, j, i) {
  const prev = level(m - 1)[i], end = level(m)[i];
  if (j >= TICKS_PER_MONTH - 1) return end;
  const evEnd = eventShift(m)[i]; const evNow = eventShift(m, j + 1)[i];
  const frac = (j + 1) / TICKS_PER_MONTH;
  const st = STOCKS[i]; const noise = gauss('tick', m, j, st.id) * (st.kind === 'etf' ? 0.012 : st.vol * 0.35) * Math.sin(Math.PI * frac);
  return prev + (end - evEnd - prev) * frac + evNow + noise;
}
export function priceAt(id, now) { const i = IDX[id]; const { m, j } = marketTime(now); return fromLog(i, tickLevel(m, j, i)); }
export function pricesAt(now) {
  const { m, j } = marketTime(now); const out = {};
  STOCKS.forEach((st, i) => { out[st.id] = fromLog(i, tickLevel(m, j, i)); });
  return out;
}
// 上個市場月的收盤價（算「比上個月」漲跌用）
export function prevClose(id, now) { const i = IDX[id]; const { m } = marketTime(now); return fromLog(i, level(m - 1)[i]); }
// K 線：最近 n 根（最後一根是這個月，還在走）
export function candles(id, now, n = 24) {
  const i = IDX[id]; const { m, j } = marketTime(now); const out = [];
  for (let mm = m - n + 1; mm <= m; mm++) {
    const last = mm === m ? j : TICKS_PER_MONTH - 1;
    const o = fromLog(i, level(mm - 1)[i]); let h = o, l = o, c = o;
    for (let jj = 0; jj <= last; jj++) { const p = fromLog(i, tickLevel(mm, jj, i)); h = Math.max(h, p); l = Math.min(l, p); c = p; }
    out.push([o, h, l, c]);
  }
  return out;
}
// 最近 n 個月的月收盤（最後一個是現價），畫小走勢圖用，比 K 線快很多
export function closes(id, now, n = 12) {
  const i = IDX[id]; const { m, j } = marketTime(now); const out = [];
  for (let mm = m - n + 1; mm < m; mm++) out.push(fromLog(i, level(mm)[i]));
  out.push(fromLog(i, tickLevel(m, j, i))); return out;
}
// 最近的新聞（新的在前）
export function newsAt(now, n = 10) {
  const { m, j } = marketTime(now); const out = [];
  for (let mm = m; mm > m - 12 && out.length < n; mm--) {
    const evs = monthEvents(mm).filter(e => mm < m || e.j <= j).slice().reverse();
    for (const e of evs) {
      if (out.length >= n) break;
      const moves = [...e.shift.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, e.all ? 2 : 4).map(([i, d]) => [STOCKS[i].id, Math.exp(d) - 1]);
      if (e.all) { const a = STOCK_BY_ID['2330'], b = STOCK_BY_ID['0050']; if (a && b) moves.splice(0, moves.length, [a.id, Math.exp(e.shift.get(IDX[a.id]) || 0) - 1], [b.id, Math.exp(e.shift.get(IDX[b.id]) || 0) - 1]); }
      out.push({ t: e.t, text: e.text, moves, all: e.all });
    }
  }
  return out;
}
// 下一次價格更新還有幾毫秒
export const msToNextTick = now => TICK_MS - ((now - MARKET_EPOCH) % TICK_MS);
