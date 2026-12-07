// 遊戲規則引擎：純邏輯，不碰畫面與網路。房主（或單機）呼叫 applyAction 推進遊戲。
import {
  BOARD, REGIONS, REGION_TILES, PROFESSIONS, STOCKS, LOT, SMALL_DEALS, BIG_DEALS, DOODADS, MARKETS, FATES,
  BUILD_COST_RATE, TOLL_MULT, RENT_MULT, MAX_LEVEL, CITY_LOAN_DOWN, LOAN_RATE, LOAN_UNIT,
} from './data.js';

export const PLAYER_COLORS = ['#d23b3b', '#2b6cb0', '#2f9e55', '#e0a21e', '#8a4fc9', '#e0607e'];
export const STOCK_BY_ID = Object.fromEntries(STOCKS.map(s => [s.id, s]));
const MAX_ROUNDS = 150;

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
  return REGION_TILES[region].every(t => s.cities[t] && s.cities[t].owner === pi);
}
export function cityRent(s, i) {
  const c = s.cities[i]; return Math.round(BOARD[i].rent * RENT_MULT[c ? c.level : 0]);
}
export function cityToll(s, i) {
  const c = s.cities[i]; if (!c) return BOARD[i].toll;
  const mult = c.level === 0 ? (ownsRegion(s, c.owner, BOARD[i].region) ? 2 : 1) : TOLL_MULT[c.level];
  return Math.round(BOARD[i].toll * mult);
}
export const buildCost = i => Math.round(BOARD[i].price * BUILD_COST_RATE);
export function cityValue(s, i) { const c = s.cities[i]; return BOARD[i].price + (c ? c.level * buildCost(i) : 0); }
export const ownedCities = (s, pi) => Object.keys(s.cities).map(Number).filter(i => s.cities[i].owner === pi);

export function incomeBreakdown(s, pi) {
  const p = s.players[pi];
  const items = [];
  for (const i of ownedCities(s, pi)) items.push({ name: BOARD[i].name + '（城市租金）', v: cityRent(s, i) });
  for (const a of p.assets) items.push({ name: a.name, v: a.cashflow });
  for (const st of STOCKS) {
    const sh = p.stocks[st.id] || 0;
    if (sh && st.div) items.push({ name: st.name + ' 股利', v: Math.round(sh * st.div) });
  }
  return items;
}
export function expenseBreakdown(s, pi) {
  const p = s.players[pi];
  const items = [{ name: '稅金', v: p.tax }];
  if (p.homeLoan > 0) items.push({ name: '房貸', v: p.homeLoanPay });
  if (p.carLoan > 0) items.push({ name: '車貸', v: p.carPay });
  if (p.cardDebt > 0) items.push({ name: '信用卡', v: p.cardPay });
  items.push({ name: '生活費', v: p.otherExp });
  if (p.children) items.push({ name: `小孩 ×${p.children}`, v: p.children * p.childExp });
  if (p.bankLoan) items.push({ name: '銀行借款利息', v: Math.round(p.bankLoan * LOAN_RATE) });
  for (const i of ownedCities(s, pi)) {
    const c = s.cities[i]; if (c.loan) items.push({ name: BOARD[i].name + ' 房貸', v: Math.round(c.loan * LOAN_RATE) });
  }
  return items;
}
const sum = a => a.reduce((t, x) => t + x.v, 0);
export const passiveIncome = (s, pi) => sum(incomeBreakdown(s, pi));
export const totalExpenses = (s, pi) => sum(expenseBreakdown(s, pi));
export const cashflow = (s, pi) => s.players[pi].salary + passiveIncome(s, pi) - totalExpenses(s, pi);
export const stockValue = (s, pi) => STOCKS.reduce((t, st) => t + (s.players[pi].stocks[st.id] || 0) * s.stocks[st.id], 0);

export function liabilities(s, pi) {
  const p = s.players[pi];
  const items = [];
  if (p.homeLoan) items.push({ key: 'home', name: '自住房貸', v: p.homeLoan });
  if (p.carLoan) items.push({ key: 'car', name: '車貸', v: p.carLoan });
  if (p.cardDebt) items.push({ key: 'card', name: '信用卡債', v: p.cardDebt });
  if (p.bankLoan) items.push({ key: 'bank', name: '銀行借款', v: p.bankLoan });
  for (const i of ownedCities(s, pi)) { const c = s.cities[i]; if (c.loan) items.push({ key: 'city:' + i, name: BOARD[i].name + ' 房貸', v: c.loan }); }
  for (const a of p.assets) if (a.mortgage) items.push({ key: 'asset:' + a.id, name: a.name + ' 貸款', v: a.mortgage, noRepay: true });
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
    return { tile: i, name: BOARD[i].name, region: BOARD[i].region, level: c.level, value: cityValue(s, i), loan: c.loan, rent: cityRent(s, i), toll: cityToll(s, i) };
  });
  const houses = cities.reduce((t, c) => t + (c.level < MAX_LEVEL ? c.level : 0), 0);
  const hotels = cities.filter(c => c.level >= MAX_LEVEL).length;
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
    cash: p.cash, cities, houses, hotels, cityTotal, deals, dealTotal, stocks, stockTotal, assetTotal,
    liabilities: investLiab, liabTotal, net: assetTotal - liabTotal, personal,
    income: [{ name: '薪水', v: p.salary }, ...incomeBreakdown(s, pi)], passive: passiveIncome(s, pi),
    expenses: expenseBreakdown(s, pi), expenseTotal: totalExpenses(s, pi), cashflow: cashflow(s, pi),
  };
}
export const loanCapacity = (s, pi) => Math.max(0, Math.floor(cashflow(s, pi) / LOAN_RATE / LOAN_UNIT) * LOAN_UNIT);

// ---------- 建立遊戲 ----------
// seats: [{name, ai:false|'easy'|'normal'|'hard', uid}]
export function createGame(settings, seats, seed = Date.now(), now = Date.now()) {
  const s = {
    v: 1, rng: seed | 0, settings: { winMode: 'freedom', target: 10000000, minutes: 60, ...settings },
    players: [], cities: {}, stocks: {}, decks: {}, cur: 0, phase: 'roll', pending: null,
    round: 1, turnActs: 0, seq: 0, fx: [], log: [], winner: null, startedAt: now,
  };
  for (const st of STOCKS) s.stocks[st.id] = st.base;
  s.decks.small = { order: shuffle(s, SMALL_DEALS.length), i: 0 };
  s.decks.big = { order: shuffle(s, BIG_DEALS.length), i: 0 };
  s.decks.doodad = { order: shuffle(s, DOODADS.length), i: 0 };
  s.decks.market = { order: shuffle(s, MARKETS.length), i: 0 };
  s.decks.fate = { order: shuffle(s, FATES.length), i: 0 };
  s.decks.role = { order: shuffle(s, PROFESSIONS.length), i: 0 };
  seats.forEach((seat, idx) => {
    s.players.push({
      name: seat.name, uid: seat.uid || null, ai: seat.ai || false, color: PLAYER_COLORS[idx],
      prof: null, profName: '尚未抽職業', salary: 0, tax: 0, homeLoanPay: 0, carPay: 0, cardPay: 0, otherExp: 0, childExp: 0,
      homeLoan: 0, carLoan: 0, cardDebt: 0, bankLoan: 0, children: 0, cash: 0, pos: 0, skip: 0, charity: 0,
      assets: [], stocks: {}, out: false, free: false, nextAsset: 1, homeValue: 0, carValue: 0,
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
  p.cash = pr.savings + cashflow(s, pi);
}
function startPlay(s, now) {
  s.phase = 'roll'; s.cur = 0; s.pending = null; s.startedAt = now;
  log(s, '遊戲開始！每個人都領到了第一個月的薪水。');
}

function log(s, text, p = null) { s.log.push({ t: text, p, r: s.round }); if (s.log.length > 80) s.log.shift(); }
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
  return a.kind === 're' ? Math.round(a.cost * 0.9) - a.mortgage : Math.round(a.cost * 0.6);
}
export const citySaleValue = (s, i) => Math.round(cityValue(s, i) * 0.7) - s.cities[i].loan;
export function maxRaise(s, pi) {
  const p = s.players[pi];
  let v = stockValue(s, pi) + loanCapacity(s, pi);
  for (const a of p.assets) v += Math.max(0, assetSaleValue(s, pi, a));
  for (const i of ownedCities(s, pi)) v += Math.max(0, citySaleValue(s, i));
  return v;
}
function liquidateOne(s, pi) {
  const p = s.players[pi];
  for (const st of STOCKS) {
    const sh = p.stocks[st.id];
    if (sh) { const v = sh * s.stocks[st.id]; p.cash += v; p.stocks[st.id] = 0; log(s, `${p.name}：被迫賣掉 ${st.name} 股票，拿回 ${fmt(v)}`, pi); return true; }
  }
  if (p.assets.length) {
    const a = p.assets.shift(); const v = Math.round(a.down * 0.5);
    p.cash += v; log(s, `${p.name}：被迫把「${a.name}」賤賣給銀行，拿回 ${fmt(v)}`, pi); return true;
  }
  const cs = ownedCities(s, pi);
  if (cs.length) { sellCityToBank(s, pi, cs[0], true); return true; }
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
  p.assets = []; p.stocks = {};
  log(s, `💸 ${p.name}：破產出局了！`, pi);
  fx(s, { t: 'bankrupt', p: pi });
}

// ---------- 發薪日、股價 ----------
function payday(s, pi) {
  const cf = cashflow(s, pi);
  const p = s.players[pi];
  if (cf >= 0) { p.cash += cf; fx(s, { t: 'cash', p: pi, d: cf }); log(s, `💰 ${p.name}：發薪日，現金流入 ${fmt(cf)}`, pi); }
  else { log(s, `⚠️ ${p.name}：發薪日，現金流是負的 ${fmt(cf)}`, pi); forcePay(s, pi, -cf); }
}
function driftStocks(s) {
  for (const st of STOCKS) {
    const pr = s.stocks[st.id];
    const change = (rand(s) * 2 - 1) * st.vol + 0.15 * (st.base - pr) / st.base;
    s.stocks[st.id] = Math.max(1, Math.round(pr * (1 + change)));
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
    if (!p.out && !p.free && passiveIncome(s, i) > totalExpenses(s, i)) {
      p.free = true; log(s, `🎉 ${p.name}：被動收入超過總支出，達成財務自由！`, i); fx(s, { t: 'free', p: i });
    }
  });
  const act = actives(s);
  if (act.length === 1 && s.players.length > 1) return setWinner(s, act[0], '其他玩家都破產了。');
  if (act.length === 0) return setWinner(s, 0, '');
  const st = s.settings;
  if (st.winMode === 'freedom') {
    const f = act.find(i => s.players[i].free);
    if (f != null) return setWinner(s, f, '最先擺脫老鼠賽跑，達成財務自由！');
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
  driftStocks(s);
  const st = s.settings;
  if (st.winMode === 'time' && now - s.startedAt >= st.minutes * 60000) {
    const w = richest(s); return setWinner(s, w, `時間到！總資產最高（${wan(netWorth(s, w))}）。`);
  }
  if (s.round > MAX_ROUNDS) { const w = richest(s); setWinner(s, w, `已達 ${MAX_ROUNDS} 回合上限，總資產最高。`); }
}

function land(s, pi) {
  const p = s.players[pi]; const t = BOARD[p.pos];
  s.phase = 'action';
  switch (t.type) {
    case 'city': {
      const c = s.cities[t.i];
      if (!c) { s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: t.i }; }
      else if (c.owner !== pi) {
        const toll = cityToll(s, t.i);
        log(s, `🚶 ${p.name}：走到 ${name(s, c.owner)} 的${t.name}，付過路費 ${fmt(toll)} 給 ${name(s, c.owner)}`, pi);
        forcePay(s, pi, toll, c.owner);
      } else if (c.level < MAX_LEVEL) {
        s.phase = 'decide'; s.pending = { kind: 'build', tile: t.i };
      } else log(s, `${p.name}：回到自己的${t.name}旅館`, pi);
      break;
    }
    case 'deal': s.phase = 'decide'; s.pending = { kind: 'dealSize' }; break;
    case 'doodad': {
      let card = draw(s, 'doodad', DOODADS);
      if (card.needChild && !p.children) card = DOODADS[0];
      log(s, `🛍️ ${p.name}：抽到消費誘惑「${card.name}」${fmt(card.cost)}`, pi);
      fx(s, { t: 'card', deck: 'doodad', text: card.name });
      if (card.installment) { s.phase = 'decide'; s.pending = { kind: 'doodad', card }; }
      else { s.phase = 'card'; s.pending = { kind: 'doodad', card }; }
      break;
    }
    case 'market': {
      const card = { ...draw(s, 'market', MARKETS) };
      if (card.kind === 'cityOffer') { card.region = randInt(s, 0, 3); card.text = card.text.replace('{region}', REGIONS[card.region].name); }
      log(s, `📰 ${p.name}：抽到市場消息「${card.text}」`, pi);
      fx(s, { t: 'card', deck: 'market', text: card.text });
      s.phase = 'card'; s.pending = { kind: 'market', card }; break;
    }
    case 'fate': {
      const card = draw(s, 'fate', FATES);
      log(s, `🎴 ${p.name}：抽到命運「${card.text}」`, pi);
      fx(s, { t: 'card', deck: 'fate', text: card.text });
      s.phase = 'card'; s.pending = { kind: 'fate', card }; break;
    }
    case 'charity': s.phase = 'decide'; s.pending = { kind: 'charity', amount: Math.round((p.salary + passiveIncome(s, pi)) * 0.1) }; break;
    case 'child':
      if (p.children < 3) { p.children++; log(s, `👶 ${p.name}：家裡多了一個寶寶！每月支出增加 ${fmt(p.childExp)}`, pi); }
      else log(s, `${p.name}：已經有三個小孩了，沒有變化`, pi);
      break;
    case 'downsize': {
      const e = totalExpenses(s, pi);
      log(s, `📉 ${p.name}：被公司裁員！先付一個月支出 ${fmt(e)}，暫停 2 回合`, pi);
      p.skip = 2; forcePay(s, pi, e); break;
    }
    case 'nightmarket': {
      const c = randInt(s, 3, 30) * 100;
      log(s, `🍢 ${p.name}：逛夜市吃吃喝喝，花了 ${fmt(c)}`, pi); forcePay(s, pi, c); break;
    }
    case 'invoice': {
      const r = rand(s);
      const prize = r < 0.001 ? 2000000 : r < 0.01 ? 200000 : r < 0.05 ? 10000 : r < 0.15 ? 1000 : r < 0.4 ? 200 : 0;
      if (prize) { p.cash += prize; fx(s, { t: 'cash', p: pi, d: prize }); }
      log(s, prize ? `🧾 ${p.name} 對中統一發票 ${fmt(prize)}！` : `🧾 ${p.name} 對了發票，可惜沒中`, pi);
      break;
    }
    case 'payday': break; // 已在移動時發放
  }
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
      for (const id of ids) s.stocks[id] = Math.max(1, Math.round(s.stocks[id] * (1 + card.pct)));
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
export function applyAction(s, pi, a, now = Date.now()) {
  if (s.phase === 'over') return '遊戲已結束';
  if (pi !== s.cur) return '還沒輪到你';
  const p = s.players[pi];
  s.fx = [];
  const err = doAction(s, pi, p, a, now);
  if (err) return err;
  s.seq++;
  checkWin(s);
  return null;
}

const OPTIONAL = new Set(['buyStock', 'sellStock', 'loan', 'repay', 'build', 'sellCity', 'sellAsset']);

function doAction(s, pi, p, a, now) {
  if (OPTIONAL.has(a.type)) {
    if (s.phase !== 'roll' && s.phase !== 'action') return '現在不能做這件事';
    s.turnActs++;
    return optional(s, pi, p, a);
  }
  switch (a.type) {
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
      } else if (pd.kind === 'fate') fate(s, pi, pd.card);
      else if (pd.kind === 'market') market(s, pi, pd.card);
      else if (pd.kind === 'doodad') { log(s, `🛍️ ${p.name}：付了 ${fmt(pd.card.cost)} ${pd.card.name}`, pi); forcePay(s, pi, pd.card.cost); }
      return null;
    }
    case 'bankrupt':
      if (p.cash >= 0) return '你沒有欠款';
      if (s.phase === 'decide') return '請先做完決定';
      bankrupt(s, pi); nextTurn(s, now); return null;
    case 'roll': {
      if (s.phase !== 'roll') return '現在不能擲骰子';
      if (p.cash < 0) return `你還欠 ${fmt(-p.cash)}，請先賣資產或借錢還清`;
      const n = a.dice === 3 && p.charity > 0 ? 3 : 2;
      if (p.charity > 0) p.charity--;
      const dice = Array.from({ length: n }, () => randInt(s, 1, 6));
      const steps = dice.reduce((x, y) => x + y, 0);
      const from = p.pos;
      fx(s, { t: 'roll', p: pi, dice, from });
      log(s, `🎲 ${p.name}：擲出 ${dice.join(' + ')}${' = ' + steps}`, pi);
      for (let k = 0; k < steps; k++) {
        p.pos = (p.pos + 1) % BOARD.length;
        if (BOARD[p.pos].type === 'payday') payday(s, pi);
        if (p.out) break;
      }
      fx(s, { t: 'move', p: pi, from, to: p.pos, steps });
      if (p.out) { nextTurn(s, now); return null; }
      land(s, pi);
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
        const down = Math.round(t.price * CITY_LOAN_DOWN);
        if (!spend(s, pi, down)) return '頭期款不夠，借款額度也不足';
        s.cities[t.i] = { owner: pi, level: 0, loan: t.price - down };
        log(s, `🏠 ${p.name}：貸款買下${t.name}（頭期 ${fmt(down)}，房貸 ${fmt(t.price - down)}）`, pi);
      } else {
        if (!spend(s, pi, t.price)) return '現金不夠，借款額度也不足';
        s.cities[t.i] = { owner: pi, level: 0, loan: 0 };
        log(s, `🏠 ${p.name}：用 ${fmt(t.price)} 買下${t.name}`, pi);
      }
      fx(s, { t: 'buy', p: pi, tile: t.i });
      return done();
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
        s.stocks[c.stock] = c.price;
        const cost = lots * LOT * c.price;
        if (!spend(s, pi, cost)) { s.turnActs = s.turnActs; return '錢不夠買這麼多張'; }
        p.stocks[c.stock] = (p.stocks[c.stock] || 0) + lots * LOT;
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
      const cost = lots * LOT * s.stocks[a.id];
      if (!spend(s, pi, cost)) return '錢不夠';
      p.stocks[a.id] = (p.stocks[a.id] || 0) + lots * LOT;
      log(s, `📈 ${p.name}：買進 ${st.name} ${lots} 張，每股 ${fmt(s.stocks[a.id])}`, pi); return null;
    }
    case 'sellStock': {
      const st = STOCK_BY_ID[a.id]; const lots = Math.floor(a.lots);
      if (!st || !(lots > 0) || (p.stocks[a.id] || 0) < lots * LOT) return '持股不夠';
      const get = lots * LOT * s.stocks[a.id];
      p.stocks[a.id] -= lots * LOT; p.cash += get; fx(s, { t: 'cash', p: pi, d: get });
      log(s, `📉 ${p.name}：賣出 ${st.name} ${lots} 張，拿回 ${fmt(get)}`, pi); return null;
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
      } else return '找不到這筆貸款';
      if (!(bal > 0)) return '這筆已經還清';
      if (p.cash < bal) return `要一次還清 ${fmt(bal)}，現金不夠`;
      p.cash -= bal; clear(); fx(s, { t: 'cash', p: pi, d: -bal });
      log(s, `✅ ${p.name}：一次還清 ${fmt(bal)} 的貸款`, pi); return null;
    }
    case 'build': {
      const i = a.tile; const c = s.cities[i];
      if (!c || c.owner !== pi) return '這不是你的城市';
      if (!ownsRegion(s, pi, BOARD[i].region)) return `要先買齊${REGIONS[BOARD[i].region].name}的四座城市才能蓋房子`;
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
