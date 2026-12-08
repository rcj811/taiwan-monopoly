// 遊戲規則引擎：純邏輯，不碰畫面與網路。房主（或單機）呼叫 applyAction 推進遊戲。
import {
  BOARD, REGIONS, REGION_TILES, PROFESSIONS, STOCKS, LOT, SMALL_DEALS, BIG_DEALS, DOODADS, MARKETS, FATES, CHANCES, INVESTMENTS,
  BUILD_COST_RATE, MAX_LEVEL, LOAN_RATE, LOAN_UNIT, STATION_TILES, UTILITY_TILES, STATION_TOLLS, UTILITY_MULT,
  GLOBAL_CARDS, GLOBAL_BY_ID, GLOBAL_CARD_CHANCE, HAND_MAX,
  RENT_YIELD, REGION_RENT_BONUS, START_CASH, BAIL, PASSIVE_GOAL, MORTGAGE_RATE, UNMORTGAGE_RATE, JAIL, WAN, CITY_LOAN_DOWN,
  MORT_LOAN_RATE, BIZ_LOAN_RATE, CREDIT_MULT, DSR_MAX,
} from './data.js';
import { pricesAt } from './market.js';
import { STOCK_BY_ID as SBI, FREQ, SECTORS, COMPANY_EVENTS, SECTOR_EVENTS, MARKET_EVENTS } from './stocks.js';

// 機會牌 = 大富翁事件 + 投資機會（約一半）
export const CHANCE_DECK = [...CHANCES, ...INVESTMENTS.map(x => ({ ...x, kind: 'invest' })), ...INVESTMENTS.map(x => ({ ...x, kind: 'invest' }))];
export const PLAYER_COLORS = ['#d23b3b', '#2b6cb0', '#2f9e55', '#e0a21e', '#8a4fc9', '#e0607e'];
export const STOCK_BY_ID = SBI;
const ROUNDS_PER_MONTH = 6;   // 約走完一圈 = 一個月
const MAX_ROUNDS = 200;

// ---------- 亂數（存在 state 裡，房主與重播一致） ----------
function rand(s) {
  let t = (s.rng = (s.rng + 0x6D2B79F5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (s, a, b) => a + Math.floor(rand(s) * (b - a + 1));
function shuffle(s, n) {
  const a = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function draw(s, name, list) {
  const d = s.decks[name];
  if (d.i >= d.order.length) { d.order = shuffle(s, list.length); d.i = 0; }
  return list[d.order[d.i++]];
}

// ---------- 財務計算 ----------
export const fmt = n => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
export const wan = n => { const v = n / 10000; return (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + ' 萬'; };

export function ownsRegion(s, pi, region) {
  return region != null && REGION_TILES[region].every(t => s.cities[t] && s.cities[t].owner === pi);
}
const ownerCount = (s, tiles, owner) => tiles.filter(t => s.cities[t] && s.cities[t].owner === owner).length;
// 過路費（每次停留）；dice 只有公用事業需要
export function cityToll(s, i, dice = 7) {
  const t = BOARD[i]; const c = s.cities[i];
  if (c && c.mortgaged) return 0;
  if (t.type === 'station') return STATION_TOLLS[Math.max(0, ownerCount(s, STATION_TILES, c ? c.owner : -1) - 1)];
  if (t.type === 'utility') return dice * UTILITY_MULT[Math.max(0, ownerCount(s, UTILITY_TILES, c ? c.owner : -1) - 1)];
  const lv = c ? c.level : 0;
  return lv === 0 && c && ownsRegion(s, c.owner, t.region) ? t.tolls[0] * 2 : t.tolls[lv];
}
// 每月租金（被動收入）= 地產價值 × 月租金報酬率；買齊同一區加成，車站擁有越多座越好租
export function rentYield(s, i, level) {
  const t = BOARD[i]; const c = s.cities[i];
  let y = RENT_YIELD[t.type === 'city' ? (level ?? (c ? c.level : 0)) : 0];
  if (t.type === 'city' && c && ownsRegion(s, c.owner, t.region)) y *= REGION_RENT_BONUS;
  if (t.type === 'station' && c) y *= 1 + 0.25 * (ownerCount(s, STATION_TILES, c.owner) - 1);
  return y;
}
export function cityRent(s, i) {
  const c = s.cities[i]; if (!c || c.mortgaged) return 0;
  return Math.round(cityValue(s, i) * rentYield(s, i) / 100) * 100;
}
export function taxDue(s, pi, t) {
  if (t.tax === 'income') return Math.round(monthlyIncome(s, pi) * 12 * 0.05 / 100) * 100;
  if (t.tax === 'property') return Math.max(5000, Math.round(ownedCities(s, pi).reduce((v, i) => v + cityValue(s, i), 0) * 0.005 / 100) * 100);
  return t.amount || 0;
}
// 每個人的被動收入目標：有設定固定金額就用那個，否則是「超過自己每月總支出」
// 財富自由的目標：每月被動收入 ≥ 自己薪水 × N 倍（freeMult，2～5）；舊設定沿用固定金額或「超過支出」
export const passiveTarget = (s, pi) => { const st = s.settings; if (st.freeMult > 0) return s.players[pi].salary * st.freeMult; return st.passiveGoal > 0 ? st.passiveGoal : totalExpenses(s, pi); };
export const assetLoanRate = a => (a.kind === 're' ? MORT_LOAN_RATE : BIZ_LOAN_RATE);
export const buildCost = i => Math.round(BOARD[i].price * BUILD_COST_RATE);
export function cityValue(s, i) { const c = s.cities[i]; if (c && c.mortgaged) return Math.round(BOARD[i].price * MORTGAGE_RATE); return BOARD[i].price + (c ? c.level * buildCost(i) : 0); }
export const ownedCities = (s, pi) => Object.keys(s.cities).map(Number).filter(i => s.cities[i].owner === pi);

export function incomeBreakdown(s, pi) {
  const p = s.players[pi];
  const items = [];
  for (const i of ownedCities(s, pi)) { const r = cityRent(s, i); if (r) items.push({ name: BOARD[i].name + '（租金）', v: r }); }
  for (const a of p.assets) items.push({ name: a.name, v: a.cashflow });
  let div = 0;
  for (const st of STOCKS) { const sh = p.stocks[st.id] || 0; if (sh && st.yld) div += sh * s.stocks[st.id] * st.yld / 100 / 12; }
  if (div) items.push({ name: '股票／ETF 股利（每月平均）', v: Math.round(div) });
  return items;
}
export function expenseBreakdown(s, pi) {
  const p = s.players[pi];
  const items = [{ name: '稅金', v: p.tax }];
  if (p.homeLoan > 0) items.push({ name: '房貸', v: p.homeLoanPay, debt: true });
  if (p.carLoan > 0) items.push({ name: '車貸', v: p.carPay, debt: true });
  if (p.cardDebt > 0) items.push({ name: '信用卡', v: p.cardPay, debt: true });
  items.push({ name: '生活費', v: p.otherExp });
  if (p.children) items.push({ name: `小孩 ×${p.children}`, v: p.children * p.childExp });
  if (p.bankLoan) items.push({ name: '銀行信貸利息', v: Math.round(p.bankLoan * LOAN_RATE), debt: true });
  for (const i of ownedCities(s, pi)) {
    const c = s.cities[i]; if (c.loan) items.push({ name: BOARD[i].name + ' 房貸', v: Math.round(c.loan * MORT_LOAN_RATE), debt: true });
  }
  for (const a of p.assets) if (a.loanPay && a.mortgage) items.push({ name: a.name + ' 貸款', v: Math.round(a.mortgage * assetLoanRate(a)), debt: true });
  return items;
}
const sum = a => a.reduce((t, x) => t + x.v, 0);
export const passiveIncome = (s, pi) => sum(incomeBreakdown(s, pi));
export const totalExpenses = (s, pi) => sum(expenseBreakdown(s, pi));
export const cashflow = (s, pi) => s.players[pi].salary + passiveIncome(s, pi) - totalExpenses(s, pi);
// 持股成本（平均成本法）：p.cost[代號] = 目前持股的總買進成本
export function stockCost(s, pi, id) {
  const p = s.players[pi]; const sh = p.stocks[id] || 0; if (!sh) return 0;
  const c = p.cost && p.cost[id]; return c > 0 ? c : Math.round(sh * s.stocks[id]); // 舊存檔沒有成本紀錄：以現價當成本
}
function addCost(p, id, amt) { p.cost = p.cost || {}; p.cost[id] = (p.cost[id] || 0) + amt; }
// 賣出 shares 股，回傳這些股票的成本（依平均成本），並從總成本中扣掉
function takeCost(s, pi, id, shares) {
  const p = s.players[pi]; const have = p.stocks[id] || 0; if (!have) return 0;
  const total = stockCost(s, pi, id); const part = shares >= have ? total : Math.round(total * shares / have);
  p.cost = p.cost || {}; p.cost[id] = total - part; if (shares >= have) delete p.cost[id];
  return part;
}
const pnlTxt = v => (v >= 0 ? `賺 ${fmt(v)}` : `賠 ${fmt(-v)}`);
export const stockValue = (s, pi) => STOCKS.reduce((t, st) => t + (s.players[pi].stocks[st.id] || 0) * s.stocks[st.id], 0);

export function liabilities(s, pi) {
  const p = s.players[pi];
  const items = [];
  if (p.homeLoan) items.push({ key: 'home', name: '自住房貸', v: p.homeLoan });
  if (p.carLoan) items.push({ key: 'car', name: '車貸', v: p.carLoan });
  if (p.cardDebt) items.push({ key: 'card', name: '信用卡債', v: p.cardDebt });
  if (p.bankLoan) items.push({ key: 'bank', name: '銀行借款', v: p.bankLoan });
  for (const i of ownedCities(s, pi)) { const c = s.cities[i]; if (c.loan) items.push({ key: 'city:' + i, name: BOARD[i].name + ' 房貸', v: c.loan }); }
  for (const a of p.assets) if (a.mortgage) items.push({ key: 'asset:' + a.id, name: a.name + ' 貸款', v: a.mortgage, noRepay: !a.loanPay });
  return items;
}
export function netWorth(s, pi) {
  const p = s.players[pi];
  let v = p.cash + stockValue(s, pi);
  for (const i of ownedCities(s, pi)) v += cityValue(s, i);
  for (const a of p.assets) v += a.cost;
  // 自住房與車子的價值與貸款大致相抵，只扣卡債與其他負債
  return v - sum(liabilities(s, pi).filter(l => l.key !== 'home' && l.key !== 'car'));
}
// 完整資產負債表（給報表畫面用）
export function balanceSheet(s, pi) {
  const p = s.players[pi];
  const cities = ownedCities(s, pi).map(i => {
    const c = s.cities[i];
    return { tile: i, type: BOARD[i].type, name: BOARD[i].name, region: BOARD[i].region, level: c.level, mortgaged: !!c.mortgaged, value: cityValue(s, i), loan: c.loan || 0, rent: cityRent(s, i), toll: cityToll(s, i) };
  });
  const houses = cities.reduce((t, c) => t + (c.level < MAX_LEVEL ? c.level : 0), 0);
  const hotels = cities.filter(c => c.level >= MAX_LEVEL).length;
  const mortgages = cities.filter(c => c.mortgaged).reduce((t, c) => t + Math.round(BOARD[c.tile].price * MORTGAGE_RATE), 0);
  const cityTotal = cities.reduce((t, c) => t + c.value, 0);
  const deals = p.assets.map(a => ({ ...a }));
  const dealTotal = deals.reduce((t, a) => t + a.cost, 0);
  const stocks = STOCKS.filter(st => p.stocks[st.id]).map(st => ({ id: st.id, name: st.name, lots: p.stocks[st.id] / LOT, price: s.stocks[st.id], value: p.stocks[st.id] * s.stocks[st.id] }));
  const stockTotal = stocks.reduce((t, x) => t + x.value, 0);
  const assetTotal = p.cash + cityTotal + dealTotal + stockTotal;
  const liab = liabilities(s, pi);
  const investLiab = liab.filter(l => l.key !== 'home' && l.key !== 'car');
  const liabTotal = investLiab.reduce((t, l) => t + l.v, 0);
  const personal = [
    { name: '自住房', value: p.homeLoan ? p.homeValue : p.homeValue, loan: p.homeLoan },
    { name: '汽車', value: p.carValue, loan: p.carLoan },
  ];
  return {
    cash: p.cash, cities, houses, hotels, cityTotal, mortgages, deals, dealTotal, stocks, stockTotal, assetTotal,
    liabilities: investLiab, liabTotal, net: assetTotal - liabTotal, personal,
    income: [{ name: '薪水', v: p.salary }, ...incomeBreakdown(s, pi)], passive: passiveIncome(s, pi),
    expenses: expenseBreakdown(s, pi), expenseTotal: totalExpenses(s, pi), cashflow: cashflow(s, pi),
  };
}
// ---------- 銀行審核 ----------
export const monthlyIncome = (s, pi) => s.players[pi].salary + passiveIncome(s, pi);
export const debtPayments = (s, pi) => expenseBreakdown(s, pi).filter(x => x.debt).reduce((t, x) => t + x.v, 0);
// 每月還能多負擔多少還款：貸款月付總額不超過收入 60%，而且現金流不能變負
export const paymentRoom = (s, pi) => Math.max(0, Math.min(DSR_MAX * monthlyIncome(s, pi) - debtPayments(s, pi), cashflow(s, pi)));
// 信用貸款還能借多少：月收入 22 倍上限（扣掉已借的）與還款能力，取比較小的
export const creditLimit = (s, pi) => Math.max(0, CREDIT_MULT * monthlyIncome(s, pi) - s.players[pi].bankLoan);
export const loanCapacity = (s, pi) => Math.max(0, Math.floor(Math.min(creditLimit(s, pi), paymentRoom(s, pi) / LOAN_RATE) / LOAN_UNIT) * LOAN_UNIT);

// ---------- 建立遊戲 ----------
// seats: [{name, ai:false|'easy'|'normal'|'hard', uid}]
export function createGame(settings, seats, seed = Date.now(), now = Date.now()) {
  const s = {
    v: 2, rng: seed | 0, settings: { winMode: 'freedom', target: 5000000, minutes: 60, passiveGoal: PASSIVE_GOAL, ...settings },
    players: [], cities: {}, stocks: {}, decks: {}, cur: 0, phase: 'roll', pending: null,
    round: 1, turnActs: 0, seq: 0, fx: [], log: [], winner: null, startedAt: now, gameId: `${now}-${seed >>> 0}`,  // gameId 整局固定不變
  };
  for (const st of STOCKS) s.stocks[st.id] = st.base;
  s.hist = Object.fromEntries(STOCKS.map(st => [st.id, [[st.base, st.base, st.base, st.base]]])); s.news = []; s.month = 1;
  s.decks.small = { order: shuffle(s, SMALL_DEALS.length), i: 0 };
  s.decks.big = { order: shuffle(s, BIG_DEALS.length), i: 0 };
  s.decks.doodad = { order: shuffle(s, DOODADS.length), i: 0 };
  s.decks.market = { order: shuffle(s, MARKETS.length), i: 0 };
  s.decks.fate = { order: shuffle(s, FATES.length), i: 0 };
  s.decks.chance = { order: shuffle(s, CHANCE_DECK.length), i: 0 };
  s.decks.role = { order: shuffle(s, PROFESSIONS.length), i: 0 };
  seats.forEach((seat, idx) => {
    s.players.push({
      name: seat.name, uid: seat.uid || null, ai: seat.ai || false, color: PLAYER_COLORS[idx],
      prof: null, profName: '尚未抽職業', salary: 0, tax: 0, homeLoanPay: 0, carPay: 0, cardPay: 0, otherExp: 0, childExp: 0,
      homeLoan: 0, carLoan: 0, cardDebt: 0, bankLoan: 0, children: 0, cash: 0, pos: 0, skip: 0, charity: 0,
      assets: [], stocks: {}, cost: {}, hand: [], out: false, free: false, nextAsset: 1, homeValue: 0, carValue: 0, jail: 0, jailFree: 0, month: 0,
    });
  });
  if (seats.every(x => x.prof)) {
    seats.forEach((seat, i) => assignProf(s, i, PROFESSIONS.find(x => x.id === seat.prof)));
    startPlay(s, now);
  } else {
    s.phase = 'role';
    log(s, '請每位玩家依序抽出自己的職業。');
  }
  return s;
}
function assignProf(s, pi, pr) {
  const p = s.players[pi];
  Object.assign(p, {
    prof: pr.id, profName: pr.name, salary: pr.salary, tax: pr.tax, homeLoanPay: pr.homeLoanPay, carPay: pr.carPay,
    cardPay: pr.cardPay, otherExp: pr.otherExp, childExp: pr.childExp, homeLoan: pr.homeLoan, carLoan: pr.carLoan,
    cardDebt: pr.cardDebt, homeValue: Math.round(pr.homeLoan * 1.25), carValue: Math.round(pr.carLoan * 1.1),
  });
  p.cash = START_CASH + pr.savings;
}
function startPlay(s, now) {
  s.phase = 'roll'; s.cur = 0; s.pending = null; s.startedAt = now;
  log(s, `遊戲開始！每個人都有起始資金 ${wan(START_CASH)} 加上自己的存款。`);
}

function log(s, text, p = null) { s.logN = (s.logN || 0) + 1; s.log.push({ t: text, p, r: s.round, n: s.logN }); if (s.log.length > 80) s.log.shift(); }   // n：紀錄編號，只會增加
function fx(s, e) { s.fx.push(e); }
const name = (s, pi) => s.players[pi].name;

// ---------- 付錢、借錢、破產 ----------
function takeLoan(s, pi, amount) {
  amount = Math.ceil(amount / LOAN_UNIT) * LOAN_UNIT;
  s.players[pi].bankLoan += amount; s.players[pi].cash += amount;
  log(s, `${name(s, pi)}：向銀行借了 ${fmt(amount)}`, pi);
}
// 主動花錢：現金不足時自動借款，借不到就失敗
function spend(s, pi, amount) {
  const p = s.players[pi];
  if (p.cash < amount) {
    const need = Math.ceil((amount - p.cash) / LOAN_UNIT) * LOAN_UNIT;
    if (need > loanCapacity(s, pi)) return false;
    takeLoan(s, pi, need);
  }
  p.cash -= amount; fx(s, { t: 'cash', p: pi, d: -amount });
  return true;
}
// 被迫付錢：先嘗試自動向銀行借款，還不夠就變成欠款（現金為負），輪到自己時要處理
function forcePay(s, pi, amount, toPi = null) {
  const p = s.players[pi];
  if (p.cash < amount) {
    const need = Math.ceil((amount - Math.max(0, p.cash)) / LOAN_UNIT) * LOAN_UNIT;
    if (need <= loanCapacity(s, pi)) takeLoan(s, pi, need);
  }
  p.cash -= amount; fx(s, { t: 'cash', p: pi, d: -amount });
  if (toPi != null) { s.players[toPi].cash += amount; fx(s, { t: 'cash', p: toPi, d: amount }); }
  if (p.cash < 0) log(s, `⚠️ ${p.name}：現金不夠，目前欠款 ${fmt(-p.cash)}，要賣資產或借錢來還`, pi);
  return amount;
}
// 變賣資產最多可以拿回多少（用來判斷會不會破產）
export function assetSaleValue(s, pi, a) {
  return (a.kind === 're' ? Math.round(a.cost * 0.9) : Math.round(a.cost * 0.6)) - (a.mortgage || 0);
}
export const citySaleValue = (s, i) => Math.round(cityValue(s, i) * 0.7) - s.cities[i].loan;
export function maxRaise(s, pi) {
  const p = s.players[pi];
  let v = stockValue(s, pi) + loanCapacity(s, pi);
  for (const a of p.assets) v += Math.max(0, assetSaleValue(s, pi, a));
  for (const i of ownedCities(s, pi)) { const c = s.cities[i]; v += c.level * Math.round(buildCost(i) / 2) + (c.mortgaged ? 0 : c.loan ? Math.max(0, Math.round(BOARD[i].price * 0.7) - c.loan) : Math.round(BOARD[i].price * MORTGAGE_RATE)); }
  return v;
}
function liquidateOne(s, pi) {
  const p = s.players[pi];
  for (const st of STOCKS) {
    const sh = p.stocks[st.id];
    if (sh) { const v = Math.round(sh * s.stocks[st.id]); const pnl = v - takeCost(s, pi, st.id, sh); p.cash += v; p.stocks[st.id] = 0; log(s, `${p.name}：被迫賣掉 ${st.name} 股票，拿回 ${fmt(v)}（${pnlTxt(pnl)}）`, pi); return true; }
  }
  if (p.assets.length) {
    const a = p.assets.shift(); const v = Math.round(a.down * 0.5) - (a.loanPay ? a.mortgage : 0);
    p.cash += v; log(s, `${p.name}：被迫把「${a.name}」賤賣給銀行，拿回 ${fmt(v)}`, pi); return true;
  }
  const cs = ownedCities(s, pi);
  const built = cs.find(i => s.cities[i].level);
  if (built != null) { const c = s.cities[built]; const v = Math.round(buildCost(built) / 2); c.level--; p.cash += v; log(s, `${p.name}：被迫賣掉${BOARD[built].name}的一棟房子，拿回 ${fmt(v)}`, pi); return true; }
  const free = cs.find(i => !s.cities[i].mortgaged);
  if (free != null) { s.cities[free].mortgaged = true; const v = Math.round(BOARD[free].price * MORTGAGE_RATE); p.cash += v; log(s, `${p.name}：被迫抵押${BOARD[free].name}，拿到 ${fmt(v)}`, pi); return true; }
  return false;
}
function sellCityToBank(s, pi, i, forced) {
  const v = citySaleValue(s, i);
  delete s.cities[i];
  s.players[pi].cash += v; fx(s, { t: 'cash', p: pi, d: v });
  log(s, `${name(s, pi)}：${forced ? '被迫' : ''}把 ${BOARD[i].name} 賣回銀行，${v >= 0 ? '拿回' : '倒貼'} ${fmt(Math.abs(v))}`, pi);
}
function bankrupt(s, pi) {
  const p = s.players[pi];
  p.out = true; p.cash = 0;
  for (const i of ownedCities(s, pi)) delete s.cities[i];
  p.assets = []; p.stocks = {}; p.cost = {};
  log(s, `💸 ${p.name}：破產出局了！`, pi);
  fx(s, { t: 'bankrupt', p: pi });
}

// ---------- 發薪日、股價 ----------
// 經過起點 = 過了一個月：領這個月的現金流（股利另外依配息頻率發放）
// 經過起點：領這段期間的現金流。一圈＝一個月（lapMonths 1）或一季（3 個月）
function payday(s, pi) {
  const p = s.players[pi]; const n = s.settings.lapMonths || 1; const from = (p.month || 0) + 1; p.month = (p.month || 0) + n;
  const when = n > 1 ? `第 ${from}～${p.month} 個月（一季）` : `第 ${p.month} 個月`;
  const stockDiv = incomeBreakdown(s, pi).filter(x => x.name.startsWith('股票')).reduce((t, x) => t + x.v, 0);
  const cf = (cashflow(s, pi) - stockDiv) * n;   // 股利改成依實際配息月份發放
  if (cf >= 0) { p.cash += cf; fx(s, { t: 'cash', p: pi, d: cf }); fx(s, { t: 'payday', p: pi, amount: cf }); log(s, `💰 ${p.name}：${when}，領到${n > 1 ? '這一季' : '這個月'}的現金流 ${fmt(cf)}`, pi); }
  else { log(s, `⚠️ ${p.name}：${when}，現金流是負的 ${fmt(cf)}`, pi); forcePay(s, pi, -cf); }
  // 配息：這段期間的每個月都檢查一次
  let div = 0; const names = [];
  for (let m = from; m <= p.month; m++) for (const st of STOCKS) {
    const sh = p.stocks[st.id] || 0; if (!sh || !st.yld) continue;
    const every = FREQ[st.freq].every; if (m % every) continue;
    const v = Math.round(sh * s.stocks[st.id] * st.yld / 100 * every / 12); div += v; if (!names.includes(st.name)) names.push(st.name);
  }
  if (div) { p.cash += div; fx(s, { t: 'cash', p: pi, d: div }); fx(s, { t: 'dividend', p: pi, amount: div }); log(s, `🪙 ${p.name}：領到股利 ${fmt(div)}（${names.slice(0, 3).join('、')}${names.length > 3 ? ' 等' : ''}）`, pi); }
}
// ---------- 全體卡牌的效果（作用在所有還沒出局的人） ----------
export function playGlobal(s, pi, gid) {
  const g = GLOBAL_BY_ID[gid]; const p = s.players[pi]; if (!g) return;
  const act = s.players.map((q, i) => i).filter(i => !s.players[i].out);
  const pay = (i, amt) => { const q = s.players[i]; const v = Math.min(Math.max(0, Math.round(amt)), Math.max(0, q.cash)); q.cash -= v; if (v) fx(s, { t: 'cash', p: i, d: -v }); return v; };
  const get = (i, amt) => { const v = Math.max(0, Math.round(amt)); s.players[i].cash += v; if (v) fx(s, { t: 'cash', p: i, d: v }); return v; };
  let sum = '';
  if (gid === 'equalRich') { const mx = Math.max(...act.map(i => s.players[i].cash)); act.forEach(i => get(i, mx - s.players[i].cash)); sum = `每個人的現金都變成 ${fmt(mx)}`; }
  if (gid === 'equalPoor') { const ok = act.filter(i => s.players[i].cash >= 0); const mn = Math.min(...ok.map(i => s.players[i].cash)); ok.forEach(i => pay(i, s.players[i].cash - mn)); sum = `每個人的現金都變成 ${fmt(mn)}`; }
  if (gid === 'crash') { const t = act.reduce((x, i) => x + pay(i, stockValue(s, i) * 0.3), 0); sum = `大家合計賠掉 ${fmt(t)}`; }
  if (gid === 'bull') { const t = act.reduce((x, i) => x + get(i, stockValue(s, i) * 0.3), 0); sum = `大家合計拿到 ${fmt(t)}`; }
  if (gid === 'disaster') { const t = act.reduce((x, i) => x + pay(i, ownedCities(s, i).reduce((v, k) => v + cityValue(s, k), 0) * 0.05), 0); sum = `大家合計付了 ${fmt(t)} 修繕費`; }
  if (gid === 'infra') { const t = act.reduce((x, i) => x + get(i, Math.max(0, s.players[i].cash) * 0.3), 0); sum = `大家合計多了 ${fmt(t)}`; }
  if (gid === 'raise') { act.forEach(i => { const q = s.players[i]; q.salary = Math.round(q.salary * 1.1 / 100) * 100; }); sum = '每個人的薪水都增加 10%'; }
  if (gid === 'inflation') { act.forEach(i => { const q = s.players[i]; q.otherExp = Math.round((q.otherExp || 0) * 1.1 / 100) * 100; }); sum = '每個人的生活費都增加 10%'; }
  log(s, `🃏 ${p.name}：使用「${g.icon} ${g.name}」——${g.text}（${sum}）`, pi);
  fx(s, { t: 'global', p: pi, gid, sum });
}
// ---------- 股市：每月行情 + 隨機事件 ----------
const between = (s, [a, b]) => a + rand(s) * (b - a);
function movePrice(s, id, pct) { s.stocks[id] = Math.max(1, Math.round(s.stocks[id] * (1 + pct) * 100) / 100); }
function etfReturn(st, ret, mkt) {
  // ETF 跟著它追蹤的族群走；主動型多一點經理人的超額表現
  const parts = st.style === 'div' ? ['fin', 'tele', 'elec', 'food'] : st.style === 'tech' ? ['semi', 'elec'] : st.style === 'semi' ? ['semi'] : null;
  return parts ? parts.reduce((t, k) => t + (ret[k] ?? mkt), 0) / parts.length : mkt;
}
function pushNews(s, n) { s.news.push(n); if (s.news.length > 10) s.news.shift(); }
function marketEvent(s) {
  const r = rand(s);
  const stocks = STOCKS.filter(x => x.kind === 'stock');
  if (r < 0.55) {            // 公司事件
    const st = stocks[Math.floor(rand(s) * stocks.length)]; const e = COMPANY_EVENTS[Math.floor(rand(s) * COMPANY_EVENTS.length)];
    const pct = between(s, e.pct); movePrice(s, st.id, pct);
    pushNews(s, { m: s.month, text: e.text.replace('{n}', st.name), moves: [[st.id, pct]] });
  } else if (r < 0.88) {     // 產業事件
    const e = SECTOR_EVENTS[Math.floor(rand(s) * SECTOR_EVENTS.length)]; const pct = between(s, e.pct);
    const hit = stocks.filter(x => x.sector === e.sector);
    for (const st of hit) movePrice(s, st.id, pct * (0.7 + rand(s) * 0.6));
    for (const st of STOCKS.filter(x => x.kind === 'etf' && (x.style === e.sector || (x.style === 'tech' && (e.sector === 'semi' || e.sector === 'elec'))))) movePrice(s, st.id, pct * 0.5);
    pushNews(s, { m: s.month, text: e.text, moves: hit.slice(0, 4).map(x => [x.id, pct]) });
  } else {                   // 全市場
    const e = MARKET_EVENTS[Math.floor(rand(s) * MARKET_EVENTS.length)]; const pct = between(s, e.pct);
    for (const st of STOCKS) movePrice(s, st.id, pct * (e.hit && st.kind === 'stock' && e.hit.includes(st.sector) ? 1.4 : 1) * (st.kind === 'etf' ? 0.85 : 0.7 + rand(s) * 0.6));
    pushNews(s, { m: s.month, text: e.text, moves: [['2330', pct], ['0050', pct * 0.85]], all: true });
  }
}
function monthlyMarket(s) {
  const mkt = (rand(s) - 0.47) * 0.06;   // 大盤（略為向上）
  const ret = Object.fromEntries(Object.keys(SECTORS).map(k => [k, mkt + (rand(s) - 0.5) * 0.06]));
  for (const st of STOCKS) {
    let pct;
    if (st.kind === 'etf') pct = etfReturn(st, ret, mkt) * (st.style === 'div' ? 0.7 : 1) + (rand(s) - 0.5) * (st.type === 'act' ? 0.03 : 0.01);
    else pct = ret[st.sector] + (rand(s) - 0.5) * st.vol * 1.4 + 0.12 * (st.base - s.stocks[st.id]) / st.base * 0.2;
    movePrice(s, st.id, pct);
  }
  if (!s.hist) s.hist = {};
  for (const st of STOCKS) {
    const h = (s.hist[st.id] = s.hist[st.id] || []);
    const last = h[h.length - 1]; const o = last ? (Array.isArray(last) ? last[3] : last) : st.base; const c = s.stocks[st.id];
    const hi = Math.max(o, c) * (1 + rand(s) * st.vol * 0.6), lo = Math.min(o, c) * (1 - rand(s) * st.vol * 0.6);
    const r2 = v => Math.round(v * 100) / 100;
    h.push([r2(o), r2(hi), r2(lo), r2(c)]); if (h.length > 36) h.shift();
  }
}

// ---------- 勝負 ----------
const actives = s => s.players.map((p, i) => i).filter(i => !s.players[i].out);
function richest(s) { return actives(s).sort((a, b) => netWorth(s, b) - netWorth(s, a))[0]; }
function setWinner(s, pi, reason) {
  s.phase = 'over'; s.pending = null; s.winner = pi; s.winReason = reason;
  log(s, `🏆 ${name(s, pi)}：獲勝！${reason}`, pi); fx(s, { t: 'win', p: pi });
}
function checkWin(s) {
  if (s.phase === 'over') return;
  s.players.forEach((p, i) => {
    if (!p.out && p.prof && !p.free && passiveIncome(s, i) > totalExpenses(s, i)) {
      p.free = true; log(s, `🎉 ${p.name}：被動收入超過每月總支出，不用工作也過得下去了！`, i); fx(s, { t: 'free', p: i });
    }
  });
  const act = actives(s);
  if (act.length === 1 && s.players.length > 1) return setWinner(s, act[0], '其他玩家都破產了。');
  if (act.length === 0) return setWinner(s, 0, '');
  const st = s.settings;
  if (st.winMode === 'freedom') {
    const f = act.find(i => s.players[i].prof && passiveTarget(s, i) > 0 && passiveIncome(s, i) >= passiveTarget(s, i));
    if (f != null) return setWinner(s, f, st.freeMult > 0 ? `每月被動收入 ${wan(passiveIncome(s, f))}，達到薪水 ${wan(s.players[f].salary)} 的 ${st.freeMult} 倍，最先財富自由！` : st.passiveGoal > 0 ? `被動月收入最先達到 ${wan(st.passiveGoal)}，財富自由！` : `被動收入 ${wan(passiveIncome(s, f))} 超過每月總支出 ${wan(totalExpenses(s, f))}，最先財富自由！`);
  }
  if (st.winMode === 'netWorth') {
    const w = act.find(i => netWorth(s, i) >= st.target);
    if (w != null) return setWinner(s, w, `總資產最先達到 ${wan(st.target)}！`);
  }
}

// ---------- 回合流程 ----------
export const isMyTurn = (s, pi) => s.phase !== 'over' && s.cur === pi;

function nextTurn(s, now) {
  const n = s.players.length;
  let i = s.cur; let wrapped = false;
  for (let guard = 0; guard < n * 4; guard++) {
    i = (i + 1) % n;
    if (i <= s.cur && !wrapped) { wrapped = true; onNewRound(s, now); if (s.phase === 'over') return; }
    const p = s.players[i];
    if (p.out) continue;
    if (p.skip > 0) { p.skip--; log(s, `${p.name}：還在找工作，這回合暫停（剩 ${p.skip} 回合）`, i); continue; }
    break;
  }
  s.cur = i; s.phase = 'roll'; s.pending = null; s.turnActs = 0;
}
function onNewRound(s, now) {
  s.round++;
  const live = s.settings.liveMarket;   // 即時股市由時間決定，這裡不再自己變動股價
  if (!live && rand(s) < 0.6) marketEvent(s);
  if ((s.round - 1) % ROUNDS_PER_MONTH === 0) { s.month++; if (!live) monthlyMarket(s); }
  const st = s.settings;
  if (st.winMode === 'time' && now - s.startedAt >= st.minutes * 60000) {
    const w = richest(s); return setWinner(s, w, `時間到！總資產最高（${wan(netWorth(s, w))}）。`);
  }
  if (s.round > MAX_ROUNDS) { const w = richest(s); setWinner(s, w, `已達 ${MAX_ROUNDS} 回合上限，總資產最高。`); }
}

function goToJail(s, pi) {
  const p = s.players[pi];
  fx(s, { t: 'move', p: pi, from: p.pos, to: JAIL, steps: 0, jump: true });
  p.pos = JAIL; p.jail = 1; s.phase = 'action'; s.pending = null; fx(s, { t: 'jail', p: pi });
  log(s, `🚔 ${p.name}：入獄！下回合可以付保釋金 ${fmt(BAIL)}、用出獄許可證，或擲出相同點數出獄`, pi);
}
function land(s, pi, dice = 7, tollMult = 1) {
  const p = s.players[pi]; const t = BOARD[p.pos];
  s.phase = 'action';
  switch (t.type) {
    case 'city': case 'station': case 'utility': {
      const c = s.cities[t.i];
      if (!c) { s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: t.i }; }
      else if (c.owner !== pi) {
        if (c.mortgaged) { log(s, `${p.name}：走到 ${name(s, c.owner)} 抵押中的${t.name}，不用付過路費`, pi); break; }
        const toll = cityToll(s, t.i, dice) * tollMult;
        log(s, `🚶 ${p.name}：走到 ${name(s, c.owner)} 的${t.name}，付過路費 ${fmt(toll)} 給 ${name(s, c.owner)}`, pi);
        fx(s, { t: 'toll', p: pi, to: c.owner, amount: toll, tile: t.i });
        forcePay(s, pi, toll, c.owner);
      } else if (t.type === 'city' && !c.mortgaged && c.level < MAX_LEVEL) {
        s.phase = 'decide'; s.pending = { kind: 'build', tile: t.i };
      } else log(s, `${p.name}：回到自己的${t.name}`, pi);
      break;
    }
    case 'tax': {
      // 所得稅：年度結算補繳＝年收入（薪水＋被動收入）× 5%；房屋稅：地產價值 × 0.5%（最少 5,000）
      const amt = taxDue(s, pi, t);
      log(s, `🧾 ${p.name}：繳${t.name} ${fmt(amt)}（${t.tax === 'income' ? '年收入的 5%' : '地產價值的 0.5%'}）`, pi);
      fx(s, { t: 'tax', p: pi, amount: amt, name: t.name }); forcePay(s, pi, amt); break;
    }
    case 'chance': case 'fate': {
      const deck = t.type === 'chance' ? CHANCE_DECK : FATES;
      let card = { ...draw(s, t.type, deck) };
      if (rand(s) < GLOBAL_CARD_CHANCE) { const g = GLOBAL_CARDS[Math.floor(rand(s) * GLOBAL_CARDS.length)]; card = { kind: 'hold', gid: g.id, text: `抽到全體卡牌【${g.icon} ${g.name}】：${g.text}` }; }
      // 即時股市是大家共用的，一局遊戲的卡片不能改變股價：抽到股價卡就換一張
      for (let k = 0; k < 8 && s.settings.liveMarket && card.kind === 'stockMove'; k++) card = { ...draw(s, t.type, deck) };
      log(s, card.kind === 'invest' ? `💡 ${p.name}：抽到投資機會「${card.name}」，要投入 ${fmt(card.cost)}` : `${t.type === 'chance' ? '❓' : '🎴'} ${p.name}：抽到${t.name}「${card.text}」`, pi);
      fx(s, { t: 'card', deck: t.type, text: card.text });
      // 投資機會直接進入「要不要投資」，不用先確認一次卡片（避免同一張卡彈出兩次）
      if (card.kind === 'invest') { s.phase = 'decide'; s.pending = { kind: 'invest', card }; break; }
      s.phase = 'card'; s.pending = { kind: t.type, card }; break;
    }
    case 'gotojail': goToJail(s, pi); break;
    case 'jail': log(s, `${p.name}：到監獄探監`, pi); break;
    case 'parking': log(s, `🍢 ${p.name}：逛夜市休息一下`, pi); break;
    case 'go': break;
  }
}

function moveForward(s, pi, steps) {
  const p = s.players[pi]; const from = p.pos;
  for (let k = 0; k < steps; k++) { p.pos = (p.pos + 1) % BOARD.length; if (p.pos === 0) payday(s, pi); }
  fx(s, { t: 'move', p: pi, from, to: p.pos, steps });
}

function applyCard(s, pi, card) {
  const p = s.players[pi];
  const gain = v => { if (v >= 0) { p.cash += v; fx(s, { t: 'cash', p: pi, d: v }); } else forcePay(s, pi, -v); };
  switch (card.kind) {
    case 'invest': s.phase = 'decide'; s.pending = { kind: 'invest', card }; return;
    case 'jailFree': p.jailFree++; return;
    case 'hold': {   // 全體卡牌：放進手牌；手牌滿了就直接使用
      p.hand = p.hand || [];
      if (p.hand.length < HAND_MAX) { p.hand.push(card.gid); log(s, `🃏 ${p.name}：把「${GLOBAL_BY_ID[card.gid].name}」放進手牌（共 ${p.hand.length} 張）`, pi); }
      else { log(s, `🃏 ${p.name}：手牌已滿 ${HAND_MAX} 張，「${GLOBAL_BY_ID[card.gid].name}」直接使用`, pi); playGlobal(s, pi, card.gid); }
      return;
    }
    case 'goJail': goToJail(s, pi); return;
    case 'back': {
      const from = p.pos; p.pos = (p.pos - card.steps + BOARD.length) % BOARD.length;
      fx(s, { t: 'move', p: pi, from, to: p.pos, steps: 0, jump: true }); land(s, pi); return;
    }
    case 'moveTo': {
      const steps = (card.tile - p.pos + BOARD.length) % BOARD.length || BOARD.length;
      moveForward(s, pi, steps); s.fx[s.fx.length - 1].jump = true; land(s, pi); return;
    }
    case 'nearestStation': {
      let k = 1; while (BOARD[(p.pos + k) % BOARD.length].type !== 'station') k++;
      moveForward(s, pi, k); s.fx[s.fx.length - 1].jump = true; land(s, pi, 7, 2); return;
    }
    case 'repairs': {
      let n = 0, h = 0; for (const i of ownedCities(s, pi)) { const c = s.cities[i]; if (c.level >= MAX_LEVEL) h++; else n += c.level; }
      const cost = n * card.house + h * card.hotel;
      log(s, cost ? `🔧 ${p.name}：${n} 棟房子、${h} 間旅館，共付 ${fmt(cost)}` : `${p.name}：沒有房子，不用付`, pi);
      if (cost) forcePay(s, pi, cost); return;
    }
    case 'payEach': s.players.forEach((q, qi) => { if (qi !== pi && !q.out) forcePay(s, pi, card.amount, qi); }); return;
    case 'collectEach': s.players.forEach((q, qi) => { if (qi !== pi && !q.out) forcePay(s, qi, card.amount, pi); }); return;
    case 'stockMove': {
      const ids = card.sector ? STOCKS.filter(x => x.sector === card.sector).map(x => x.id) : card.stock === 'all' ? STOCKS.map(x => x.id) : [card.stock];
      for (const id of ids) movePrice(s, id, card.pct);
      pushNews(s, { m: s.month, text: card.text, moves: ids.slice(0, 4).map(id => [id, card.pct]), all: card.stock === 'all' });
      return;
    }
    case 'typhoon': s.players.forEach((q, qi) => { const n = ownedCities(s, qi).length; if (!q.out && n) forcePay(s, qi, n * card.cost); }); return;
    case 'perProperty': { const n = ownedCities(s, pi).length; if (n) gain(card.amount * n); else log(s, `${p.name}：沒有地產，不用繳`, pi); return; }
  }
  fate(s, pi, card);
}

function fate(s, pi, card) {
  const p = s.players[pi];
  const gain = v => { if (v >= 0) { p.cash += v; fx(s, { t: 'cash', p: pi, d: v }); } else forcePay(s, pi, -v); };
  switch (card.kind) {
    case 'cash': gain(card.amount); break;
    case 'salaryMonths': gain(p.salary * card.months); break;
    case 'raise': { const inc = card.pct ? Math.round(p.salary * card.pct / 100) * 100 : card.amount; p.salary += inc; log(s, `${p.name}：月薪變成 ${fmt(p.salary)}`, pi); break; }
    case 'expense': p.otherExp = Math.max(5000, p.otherExp + card.amount); break;
    case 'perProperty': { const n = p.assets.filter(a => a.kind === 're').length + ownedCities(s, pi).length; if (n) gain(card.amount * n); else log(s, `${p.name}：沒有房地產，不用繳`, pi); break; }
    case 'scam': { const v = Math.min(card.max, Math.round(Math.max(0, p.cash) * card.pct)); if (v) gain(-v); break; }
    case 'skip': p.skip += card.turns; break;
    case 'allExpense': s.players.forEach(q => { if (!q.out) q.otherExp += card.amount; }); break;
    case 'allCash': s.players.forEach((q, qi) => { if (!q.out) { q.cash += card.amount; fx(s, { t: 'cash', p: qi, d: card.amount }); } }); break;
    case 'moveTo': {
      const from = p.pos; let steps = 0;
      while (p.pos !== card.tile) { p.pos = (p.pos + 1) % BOARD.length; steps++; if (BOARD[p.pos].type === 'payday') payday(s, pi); }
      fx(s, { t: 'move', p: pi, from, to: p.pos, steps, jump: true });
      land(s, pi); return;
    }
  }
}

function market(s, pi, card) {
  const p = s.players[pi];
  switch (card.kind) {
    case 'offer': {
      const has = p.assets.filter(a => a.tag === card.tag);
      if (has.length) { s.phase = 'decide'; s.pending = { kind: 'offer', card }; }
      else log(s, `${p.name}：沒有符合的資產`, pi);
      break;
    }
    case 'cityOffer': {
      const region = card.region;
      const mine = ownedCities(s, pi).filter(i => BOARD[i].region === region);
      if (mine.length) { s.phase = 'decide'; s.pending = { kind: 'cityOffer', card, region }; }
      else log(s, `${p.name}：在${REGIONS[region].name}沒有城市`, pi);
      break;
    }
    case 'stockMove': {
      const ids = card.stock === 'all' ? STOCKS.map(x => x.id) : [card.stock];
      for (const id of ids) movePrice(s, id, card.pct);
      break;
    }
    case 'typhoon':
      s.players.forEach((q, qi) => { const n = ownedCities(s, qi).length; if (!q.out && n) forcePay(s, qi, n * card.cost); });
      break;
    case 'boom':
      s.players.forEach((q, qi) => { const r = ownedCities(s, qi).reduce((t, i) => t + cityRent(s, i), 0); if (r) { q.cash += r; fx(s, { t: 'cash', p: qi, d: r }); } });
      break;
    case 'rate':
      s.players.forEach((q, qi) => { if (!q.out && q.bankLoan) forcePay(s, qi, Math.round(q.bankLoan * card.pct)); });
      break;
    case 'repair': {
      const n = p.assets.filter(a => a.kind === 're').length + ownedCities(s, pi).length;
      log(s, n ? `🔧 ${p.name}：${n} 間房地產維修，付 ${fmt(n * card.cost)}` : `${p.name}：沒有房地產，不用付維修費`, pi);
      if (n) forcePay(s, pi, n * card.cost);
      break;
    }
  }
}

// ---------- 套用動作 ----------
// 回傳 null 表示成功，否則是錯誤訊息
// 股票、銀行（借款還款）、城市（加蓋、賣房、抵押、贖回、賣地）、賣投資：隨時都能做，不用等輪到自己
export const ANYTIME = new Set(['buyStock', 'sellStock', 'loan', 'repay', 'build', 'sellCity', 'sellAsset', 'mortgage', 'unmortgage', 'sellHouse']);
export function applyAction(s, pi, a, now = Date.now()) {
  if (s.phase === 'over') return '遊戲已結束';
  if (s.settings.liveMarket) s.stocks = pricesAt(now);   // 全站共用的即時股市
  if (ANYTIME.has(a.type)) {
    const p = s.players[pi]; if (!p || p.out) return '你已經出局了';
    if (s.phase === 'role') return '還沒開始';
    s.fx = []; const err = optional(s, pi, p, a); if (err) return err;
    s.seq++; checkWin(s); return null;
  }
  if (pi !== s.cur) return '還沒輪到你';
  const p = s.players[pi];
  s.fx = [];
  const err = doAction(s, pi, p, a, now);
  if (err) return err;
  s.seq++;
  checkWin(s);
  return null;
}

const OPTIONAL = new Set(['buyStock', 'sellStock', 'loan', 'repay', 'build', 'sellCity', 'sellAsset', 'mortgage', 'unmortgage', 'sellHouse']);

function doAction(s, pi, p, a, now) {
  if (OPTIONAL.has(a.type)) {
    if (s.phase !== 'roll' && s.phase !== 'action') return '現在不能做這件事';
    s.turnActs++;
    return optional(s, pi, p, a);
  }
  switch (a.type) {
    case 'playCard': {   // 使用手牌：輪到自己、擲骰前或走完後都可以
      if (s.phase !== 'roll' && s.phase !== 'action') return '現在不能使用卡牌';
      const hand = p.hand || []; const k = hand.indexOf(a.id); if (k < 0) return '你沒有這張卡';
      hand.splice(k, 1); playGlobal(s, pi, a.id); return null;
    }
    case 'drawRole': {
      if (s.phase !== 'role') return '現在不是抽職業的時候';
      const pr = draw(s, 'role', PROFESSIONS);
      assignProf(s, pi, pr);
      log(s, `🎭 ${p.name}：抽到職業「${pr.name}」，月薪 ${fmt(pr.salary)}，每月現金流 ${fmt(cashflow(s, pi))}`, pi);
      fx(s, { t: 'role', p: pi, prof: pr.id });
      s.phase = 'card'; s.pending = { kind: 'role', prof: pr.id };
      return null;
    }
    case 'ack': {
      if (s.phase !== 'card') return '沒有要確認的卡片';
      const pd = s.pending; s.pending = null; s.phase = 'action';
      if (pd.kind === 'role') {
        if (pi + 1 < s.players.length) { s.cur = pi + 1; s.phase = 'role'; } else startPlay(s, now);
      } else if (pd.kind === 'fate' || pd.kind === 'chance') applyCard(s, pi, pd.card);
      else if (pd.kind === 'market') market(s, pi, pd.card);
      else if (pd.kind === 'investResult') { /* 已生效 */ }
      else if (pd.kind === 'doodad') { log(s, `🛍️ ${p.name}：付了 ${fmt(pd.card.cost)} ${pd.card.name}`, pi); forcePay(s, pi, pd.card.cost); }
      return null;
    }
    case 'bankrupt':
      if (p.cash >= 0) return '你沒有欠款';
      if (s.phase === 'decide') return '請先做完決定';
      bankrupt(s, pi); nextTurn(s, now); return null;
    case 'payBail': case 'useJailCard': {
      if (s.phase !== 'roll' || !p.jail) return '你不在監獄裡';
      if (a.type === 'useJailCard') { if (!p.jailFree) return '你沒有出獄許可證'; p.jailFree--; log(s, `🔓 ${p.name}：使用出獄許可證出獄`, pi); }
      else { if (!spend(s, pi, BAIL)) return '錢不夠付保釋金'; log(s, `🔓 ${p.name}：付保釋金 ${fmt(BAIL)} 出獄`, pi); }
      p.jail = 0; return null;
    }
    case 'roll': {
      if (s.phase !== 'roll') return '現在不能擲骰子';
      if (p.cash < 0) return `你還欠 ${fmt(-p.cash)}，請先處理欠款`;
      const dice = [randInt(s, 1, 6), randInt(s, 1, 6)];
      const steps = dice[0] + dice[1];
      fx(s, { t: 'roll', p: pi, dice, from: p.pos });
      if (p.jail) {
        if (dice[0] === dice[1]) { p.jail = 0; log(s, `🎲 ${p.name}：擲出 ${dice[0]} + ${dice[1]}，相同點數，出獄！`, pi); }
        else if (p.jail >= 3) { log(s, `🎲 ${p.name}：擲出 ${dice[0]} + ${dice[1]}，第三次沒擲出相同點數，付保釋金 ${fmt(BAIL)} 出獄`, pi); forcePay(s, pi, BAIL); p.jail = 0; }
        else { p.jail++; log(s, `🎲 ${p.name}：擲出 ${dice[0]} + ${dice[1]}，沒有相同點數，繼續待在監獄`, pi); s.phase = 'action'; return null; }
      } else log(s, `🎲 ${p.name}：擲出 ${dice[0]} + ${dice[1]} = ${steps}`, pi);
      moveForward(s, pi, steps);
      if (p.out) { nextTurn(s, now); return null; }
      land(s, pi, steps);
      return null;
    }
    case 'endTurn':
      if (s.phase !== 'action') return '現在不能結束回合';
      if (p.cash < 0) return `你還欠 ${fmt(-p.cash)}，請先賣資產或借錢還清`;
      nextTurn(s, now); return null;
    default:
      if (s.phase !== 'decide') return '現在不需要做決定';
      return decide(s, pi, p, a);
  }
}

function addAsset(p, card) {
  p.assets.push({ id: p.nextAsset++, kind: card.kind, tag: card.tag, name: card.name, cost: card.cost, down: card.down, mortgage: card.cost - card.down, cashflow: card.cashflow });
}

function decide(s, pi, p, a) {
  const pd = s.pending;
  const done = () => { s.pending = null; s.phase = 'action'; return null; };
  switch (pd.kind) {
    case 'buyCity': {
      if (a.type === 'pass') { log(s, `${p.name}：決定不買${BOARD[pd.tile].name}`, pi); return done(); }
      if (a.type !== 'buyCity') return '請選擇要不要買';
      const t = BOARD[pd.tile];
      if (a.mode === 'loan') {
        const down = Math.round(t.price * CITY_LOAN_DOWN); const loan = t.price - down;
        if (loan * MORT_LOAN_RATE > paymentRoom(s, pi)) return '銀行審核沒通過：每月還款能力不夠（貸款月付不能超過收入 60%，現金流也不能變負）';
        if (!spend(s, pi, down)) return '頭期款不夠，借款額度也不足';
        s.cities[t.i] = { owner: pi, level: 0, loan, mortgaged: false };
        log(s, `🏠 ${p.name}：貸款買下${t.name}（頭期 ${fmt(down)}，房貸 ${fmt(loan)}，年利率 2.4%，每月付 ${fmt(loan * MORT_LOAN_RATE)}）`, pi);
      } else {
        if (!spend(s, pi, t.price)) return '現金不夠，借款額度也不足';
        s.cities[t.i] = { owner: pi, level: 0, loan: 0, mortgaged: false };
        log(s, `🏠 ${p.name}：用 ${fmt(t.price)} 買下${t.name}`, pi);
      }
      fx(s, { t: 'buy', p: pi, tile: t.i });
      return done();
    }
    case 'invest': {
      if (a.type !== 'invest') return '請選擇要不要投資';
      const c = pd.card;
      if (!a.accept) { log(s, `${p.name}：決定不投資「${c.name}」`, pi); return done(); }
      // 全額投資，或貸款投資（頭期 30%，其餘向銀行貸款，每月付 1%）
      const useLoan = a.mode === 'loan';
      const loan = useLoan ? Math.round(c.cost * (1 - CITY_LOAN_DOWN) / 10000) * 10000 : 0;
      if (useLoan && loan * assetLoanRate({ kind: c.asset === 're' ? 're' : 'biz' }) > paymentRoom(s, pi)) return '銀行審核沒通過：每月還款能力不夠，不能貸款投資';
      if (!spend(s, pi, c.cost - loan)) return '錢不夠，借款額度也不足';
      const ok = rand(s) < c.p; const r = ok ? c.win : c.lose;
      if (r.extra) forcePay(s, pi, -r.extra);
      if (r.payout) { p.cash += r.payout; fx(s, { t: 'cash', p: pi, d: r.payout }); }
      if (r.cashflow) p.assets.push({ id: p.nextAsset++, kind: c.asset === 're' ? 're' : 'biz', tag: 'invest', name: c.name, cost: ok ? c.cost : Math.round(c.cost * 0.6), down: c.cost - loan, mortgage: loan, loanPay: true, cashflow: r.cashflow });
      else if (loan) p.bankLoan += loan; // 生意收掉了，貸款還是要還
      log(s, `${ok ? '✅' : '❌'} ${p.name}：${useLoan ? '貸款' : ''}投資「${c.name}」${ok ? '成功' : '失敗'}！${r.text}${loan && !ok && !r.cashflow ? `（${fmt(loan)} 貸款還要繼續還）` : ''}`, pi);
      fx(s, { t: ok ? 'investWin' : 'investLose', p: pi, name: c.name, cashflow: r.cashflow || 0, payout: r.payout || 0, loan });
      s.phase = 'card'; s.pending = { kind: 'investResult', card: c, ok, loan };
      return null;
    }
    case 'build': {
      if (a.type !== 'buildHere') return '請選擇要不要加蓋';
      if (!a.accept) { log(s, `${p.name}：這次不在${BOARD[pd.tile].name}加蓋`, pi); return done(); }
      const c = s.cities[pd.tile];
      if (!c || c.owner !== pi || c.level >= MAX_LEVEL) return '這裡不能再加蓋了';
      if (!spend(s, pi, buildCost(pd.tile))) return '錢不夠，借款額度也不足';
      c.level++;
      log(s, `🏗️ ${p.name}：在${BOARD[pd.tile].name}${c.level === MAX_LEVEL ? '蓋了旅館' : '蓋了第 ' + c.level + ' 棟房子'}，花了 ${fmt(buildCost(pd.tile))}`, pi);
      fx(s, { t: 'build', p: pi, tile: pd.tile });
      return done();
    }
    case 'dealSize': {
      if (a.type !== 'dealSize') return '請選擇小交易或大交易';
      const big = a.size === 'big';
      const card = draw(s, big ? 'big' : 'small', big ? BIG_DEALS : SMALL_DEALS);
      const c = { ...card, big };
      if (card.kind === 'stock') c.price = Math.max(1, Math.round(s.stocks[card.stock] * card.factor));
      s.pending = { kind: 'deal', card: c };
      fx(s, { t: 'card', deck: big ? 'big' : 'small', text: card.text });
      log(s, `🃏 ${p.name}：抽到機會（${big ? '大' : '小'}交易）「${card.kind === 'stock' ? STOCK_BY_ID[card.stock].name + ' 特價 ' + fmt(c.price) : card.name}」`, pi);
      return null;
    }
    case 'deal': {
      if (a.type !== 'deal') return '請選擇要不要投資';
      const c = pd.card;
      if (!a.accept) { log(s, `${p.name}：放棄這個投資機會`, pi); return done(); }
      if (c.kind === 'stock') {
        const lots = Math.max(1, Math.floor(a.lots || 1));
        if (!s.settings.liveMarket) s.stocks[c.stock] = c.price;
        const cost = lots * LOT * c.price;
        if (!spend(s, pi, cost)) { s.turnActs = s.turnActs; return '錢不夠買這麼多張'; }
        p.stocks[c.stock] = (p.stocks[c.stock] || 0) + lots * LOT; addCost(p, c.stock, cost);
        log(s, `📈 ${p.name}：以 ${fmt(c.price)} 買進 ${STOCK_BY_ID[c.stock].name} ${lots} 張`, pi);
        return done();
      }
      if (!spend(s, pi, c.down)) return '頭期款不夠，借款額度也不足';
      addAsset(p, c);
      log(s, `🏢 ${p.name}：投資「${c.name}」，付出 ${fmt(c.down)}，每月淨收入 +${fmt(c.cashflow)}`, pi);
      return done();
    }
    case 'doodad': {
      if (a.type !== 'doodad') return '請選擇付款方式';
      const c = pd.card;
      if (a.mode === 'installment') {
        p.cardDebt += c.cost; p.cardPay += Math.round(c.cost / 20);
        log(s, `💳 ${p.name}：刷卡分期買了${c.name}（卡債 +${fmt(c.cost)}，每月多付 ${fmt(Math.round(c.cost / 20))}）`, pi);
      } else {
        log(s, `🛍️ ${p.name}：現金買了${c.name}，花了 ${fmt(c.cost)}`, pi);
        forcePay(s, pi, c.cost);
      }
      return done();
    }
    case 'charity': {
      if (a.type !== 'charity') return '請選擇要不要捐款';
      if (a.accept) {
        if (!spend(s, pi, pd.amount)) return '現金不夠捐款';
        p.charity = 3; log(s, `❤️ ${p.name}：捐出 ${fmt(pd.amount)}，接下來 3 回合可以選擇擲三顆骰子`, pi);
      } else log(s, `${p.name}：這次沒有捐款`, pi);
      return done();
    }
    case 'offer': {
      if (a.type !== 'offer') return '請選擇要不要賣';
      if (a.accept) {
        const list = p.assets.filter(x => x.tag === pd.card.tag);
        for (const x of list) {
          const price = pd.card.price || Math.round(x.cost * pd.card.priceMult);
          const get = price - x.mortgage;
          p.cash += get; fx(s, { t: 'cash', p: pi, d: get });
          log(s, `🤝 ${p.name}：以 ${fmt(price)} 賣掉「${x.name}」，還清貸款後拿回 ${fmt(get)}`, pi);
        }
        p.assets = p.assets.filter(x => x.tag !== pd.card.tag);
      } else log(s, `${p.name}：不賣`, pi);
      return done();
    }
    case 'cityOffer': {
      if (a.type !== 'offer') return '請選擇要不要賣';
      if (a.accept) {
        for (const i of ownedCities(s, pi).filter(i => BOARD[i].region === pd.region)) {
          const price = Math.round(cityValue(s, i) * pd.card.mult); const get = price - s.cities[i].loan;
          delete s.cities[i]; p.cash += get; fx(s, { t: 'cash', p: pi, d: get });
          log(s, `🤝 ${p.name}：以 ${fmt(price)} 把 ${BOARD[i].name} 賣給建商，拿回 ${fmt(get)}`, pi);
        }
      } else log(s, `${p.name}：不賣`, pi);
      return done();
    }
  }
  return '未知的動作';
}

function optional(s, pi, p, a) {
  switch (a.type) {
    case 'buyStock': {
      const st = STOCK_BY_ID[a.id]; const lots = Math.floor(a.lots);
      if (!st || !(lots > 0)) return '數量不正確';
      const cost = Math.round(lots * LOT * s.stocks[a.id]);
      if (p.cash < cost) return '現金不夠（買股票不能自動借錢）';
      p.cash -= cost; fx(s, { t: 'cash', p: pi, d: -cost });
      p.stocks[a.id] = (p.stocks[a.id] || 0) + lots * LOT; addCost(p, a.id, cost);
      const avg = stockCost(s, pi, a.id) / p.stocks[a.id];
      log(s, `📈 ${p.name}：買進 ${st.name}（${st.id}）${lots} 張，每股 $${s.stocks[a.id]}，共 ${fmt(cost)}（平均成本每股 $${avg.toFixed(2)}）`, pi); return null;
    }
    case 'sellStock': {
      const st = STOCK_BY_ID[a.id]; const lots = Math.floor(a.lots);
      if (!st || !(lots > 0) || (p.stocks[a.id] || 0) < lots * LOT) return '持股不夠';
      const get = Math.round(lots * LOT * s.stocks[a.id]);
      const basis = takeCost(s, pi, a.id, lots * LOT); const pnl = get - basis;
      p.stocks[a.id] -= lots * LOT; p.cash += get; fx(s, { t: 'cash', p: pi, d: get });
      log(s, `📉 ${p.name}：賣出 ${st.name}（${st.id}）${lots} 張，每股 $${s.stocks[a.id]}，拿回 ${fmt(get)}，成本 ${fmt(basis)}，${pnlTxt(pnl)}（${basis ? (pnl / basis * 100).toFixed(1) : '0.0'}%）`, pi); return null;
    }
    case 'loan': {
      const amt = Math.floor(a.amount / LOAN_UNIT) * LOAN_UNIT;
      if (amt <= 0) return '金額不正確';
      if (amt > loanCapacity(s, pi)) return `最多只能借 ${fmt(loanCapacity(s, pi))}`;
      takeLoan(s, pi, amt); fx(s, { t: 'cash', p: pi, d: amt }); return null;
    }
    case 'repay': {
      const t = a.target;
      if (t === 'bank') {
        const amt = Math.min(Math.floor(a.amount / LOAN_UNIT) * LOAN_UNIT, p.bankLoan);
        if (amt <= 0 || p.cash < amt) return '現金不夠或金額不正確';
        p.bankLoan -= amt; p.cash -= amt; fx(s, { t: 'cash', p: pi, d: -amt });
        log(s, `${p.name}：還銀行 ${fmt(amt)}`, pi); return null;
      }
      const map = { home: 'homeLoan', car: 'carLoan', card: 'cardDebt' };
      let bal, clear;
      if (map[t]) { bal = p[map[t]]; clear = () => { p[map[t]] = 0; if (t === 'card') p.cardPay = 0; }; }
      else if (t && t.startsWith('city:')) {
        const i = +t.slice(5); const c = s.cities[i];
        if (!c || c.owner !== pi) return '找不到這筆貸款';
        bal = c.loan; clear = () => { c.loan = 0; };
      } else if (t && t.startsWith('asset:')) {
        const x = p.assets.find(y => y.id === +t.slice(6)); if (!x) return '找不到這筆貸款';
        bal = x.mortgage; clear = () => { x.mortgage = 0; };
      } else return '找不到這筆貸款';
      if (!(bal > 0)) return '這筆已經還清';
      if (p.cash < bal) return `要一次還清 ${fmt(bal)}，現金不夠`;
      p.cash -= bal; clear(); fx(s, { t: 'cash', p: pi, d: -bal });
      log(s, `✅ ${p.name}：一次還清 ${fmt(bal)} 的貸款`, pi); return null;
    }
    case 'build': {
      const i = a.tile; const c = s.cities[i];
      if (!c || c.owner !== pi) return '這不是你的城市';
      if (BOARD[i].type !== 'city') return '這裡不能蓋房子';
      if (c.mortgaged) return '抵押中不能蓋房子';
      if (!ownsRegion(s, pi, BOARD[i].region)) return `要先買齊${REGIONS[BOARD[i].region].name}區的城市，才能隨時加蓋（或走到這裡時加蓋）`;
      if (c.level >= MAX_LEVEL) return '已經蓋到旅館了';
      if (!spend(s, pi, buildCost(i))) return '錢不夠';
      c.level++;
      log(s, `🏗️ ${p.name}：在${BOARD[i].name}${c.level === MAX_LEVEL ? '蓋了旅館' : '蓋了第 ' + c.level + ' 棟房子'}`, pi);
      fx(s, { t: 'build', p: pi, tile: i }); return null;
    }
    case 'sellCity': {
      const c = s.cities[a.tile];
      if (!c || c.owner !== pi) return '這不是你的城市';
      sellCityToBank(s, pi, a.tile, false); return null;
    }
    case 'mortgage': {
      const c = s.cities[a.tile]; if (!c || c.owner !== pi) return '這不是你的地';
      if (c.mortgaged) return '已經抵押了'; if (c.level) return '要先把房子賣掉才能抵押'; if (c.loan) return '這塊地還有房貸，要先還清才能抵押';
      const v = Math.round(BOARD[a.tile].price * MORTGAGE_RATE); c.mortgaged = true; p.cash += v; fx(s, { t: 'cash', p: pi, d: v });
      log(s, `🏦 ${p.name}：把${BOARD[a.tile].name}抵押給銀行，拿到 ${fmt(v)}`, pi); return null;
    }
    case 'unmortgage': {
      const c = s.cities[a.tile]; if (!c || c.owner !== pi || !c.mortgaged) return '這塊地沒有抵押';
      const v = Math.round(BOARD[a.tile].price * UNMORTGAGE_RATE); if (p.cash < v) return `贖回要 ${fmt(v)}，現金不夠`;
      p.cash -= v; c.mortgaged = false; fx(s, { t: 'cash', p: pi, d: -v });
      log(s, `🔑 ${p.name}：付 ${fmt(v)} 贖回${BOARD[a.tile].name}`, pi); return null;
    }
    case 'sellHouse': {
      const c = s.cities[a.tile]; if (!c || c.owner !== pi || !c.level) return '這裡沒有房子可以賣';
      const v = Math.round(buildCost(a.tile) / 2); c.level--; p.cash += v; fx(s, { t: 'cash', p: pi, d: v });
      log(s, `🏚️ ${p.name}：把${BOARD[a.tile].name}的${c.level + 1 === MAX_LEVEL ? '旅館' : '一棟房子'}賣回銀行，拿回 ${fmt(v)}`, pi); fx(s, { t: 'build', p: pi, tile: a.tile }); return null;
    }
    case 'sellAsset': {
      const k = p.assets.findIndex(x => x.id === a.id);
      if (k < 0) return '找不到這筆資產';
      const x = p.assets[k]; const get = assetSaleValue(s, pi, x);
      if (get <= 0) return '現在賣掉還要倒貼，不如等市場有人出高價';
      p.assets.splice(k, 1); p.cash += get; fx(s, { t: 'cash', p: pi, d: get });
      log(s, `🏷️ ${p.name}：急售「${x.name}」${x.kind === 're' ? '（市價九折）' : '（六折頂讓）'}，${x.mortgage ? '還清貸款後' : ''}拿回 ${fmt(get)}`, pi); return null;
    }
  }
  return '未知的動作';
}
