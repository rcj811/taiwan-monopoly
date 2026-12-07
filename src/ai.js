// 電腦玩家：依難度決定下一個動作（每次只回傳一個動作）
import { BOARD, STOCKS, LOT, REGION_TILES, CITY_LOAN_DOWN, LOAN_RATE } from './data.js';
import {
  assetSaleValue, citySaleValue, cashflow, totalExpenses, loanCapacity, ownedCities, ownsRegion, buildCost, STOCK_BY_ID, cityRent,
} from './engine.js';

// 簡單的可重現亂數（不影響遊戲亂數）
function chance(s, pi, salt) {
  const x = Math.sin((s.seq + 1) * 9301 + pi * 49297 + salt * 233) * 43758.5453;
  return x - Math.floor(x);
}

export function aiAction(s, pi) {
  const p = s.players[pi];
  const lv = p.ai || 'normal';
  const reserve = totalExpenses(s, pi) * (lv === 'hard' ? 1 : 1.5);
  const cap = loanCapacity(s, pi);
  const cf = cashflow(s, pi);

  if (s.phase === 'role') return { type: 'drawRole' };
  if (s.phase === 'card') return { type: 'ack' };
  if (s.phase === 'decide') {
    const pd = s.pending;
    switch (pd.kind) {
      case 'buyCity': {
        const t = BOARD[pd.tile];
        const down = Math.round(t.price * CITY_LOAN_DOWN);
        const loanPay = (t.price - down) * LOAN_RATE;
        if (lv === 'easy') {
          if (p.cash >= t.price + reserve && chance(s, pi, 1) < 0.7) return { type: 'buyCity', mode: 'cash' };
          return { type: 'pass' };
        }
        // 能湊齊區域的城市更值得買
        const mineInRegion = REGION_TILES[t.region].filter(i => s.cities[i] && s.cities[i].owner === pi).length;
        const bonus = lv === 'hard' ? mineInRegion * 0.3 : 0;
        if (p.cash - t.price >= reserve * 0.4 * (1 - bonus)) return { type: 'buyCity', mode: 'cash' };
        if (p.cash - down >= reserve * 0.25 * (1 - bonus) && cf - loanPay + t.rent > 0) return { type: 'buyCity', mode: 'loan' };
        if (lv === 'hard' && mineInRegion >= 2 && p.cash + cap - down > 0) return { type: 'buyCity', mode: 'loan' };
        return { type: 'pass' };
      }
      case 'build': {
        const cost = buildCost(pd.tile);
        if (lv === 'easy') return { type: 'buildHere', accept: p.cash - cost > reserve && chance(s, pi, 6) < 0.6 };
        return { type: 'buildHere', accept: p.cash - cost >= reserve * (lv === 'hard' ? 0.6 : 0.9) };
      }
      case 'dealSize': {
        const big = lv !== 'easy' && p.cash + Math.min(cap, cf * 60) >= 1500000;
        return { type: 'dealSize', size: big ? 'big' : 'small' };
      }
      case 'deal': {
        const c = pd.card;
        if (c.kind === 'stock') {
          const st = STOCK_BY_ID[c.stock];
          const cheap = c.price <= st.base * (lv === 'hard' ? 0.75 : 0.65);
          const budget = p.cash - reserve;
          const lots = Math.min(lv === 'hard' ? 20 : 8, Math.floor(budget / (c.price * LOT)));
          if ((cheap || (lv === 'easy' && chance(s, pi, 2) < 0.3)) && lots >= 1) return { type: 'deal', accept: true, lots };
          return { type: 'deal', accept: false };
        }
        const roi = c.cashflow * 12 / c.down;
        const need = Math.max(0, c.down - (p.cash - reserve * 0.5));
        const loanOk = need <= cap && (need * LOAN_RATE) < c.cashflow;
        const minRoi = lv === 'hard' ? 0.13 : lv === 'normal' ? 0.15 : 0;
        if (lv === 'easy') return { type: 'deal', accept: p.cash - c.down >= reserve && chance(s, pi, 3) < 0.6 };
        return { type: 'deal', accept: roi >= minRoi && (need === 0 || loanOk) };
      }
      case 'doodad':
        return { type: 'doodad', mode: (lv === 'hard' || p.cash >= pd.card.cost + reserve) ? 'cash' : 'installment' };
      case 'charity':
        return { type: 'charity', accept: lv === 'easy' ? chance(s, pi, 4) < 0.3 : p.cash - pd.amount > reserve * 2 };
      case 'offer': {
        const list = p.assets.filter(a => a.tag === pd.card.tag);
        const profit = list.reduce((t, a) => t + (pd.card.price || a.cost * pd.card.priceMult) - a.cost, 0);
        const lostCf = list.reduce((t, a) => t + a.cashflow, 0);
        // 獲利夠多才賣（困難：獲利要超過 3 年的現金流）
        const yrs = lv === 'hard' ? 3 : 1.5;
        return { type: 'offer', accept: profit > lostCf * 12 * yrs || (lv === 'easy' && profit > 0) };
      }
      case 'cityOffer':
        return { type: 'offer', accept: lv === 'hard' ? p.cash < reserve : chance(s, pi, 5) < 0.4 };
    }
  }

  if ((s.phase === 'roll' || s.phase === 'action') && p.cash < 0) {
    const debt = -p.cash;
    if (cap >= debt) return { type: 'loan', amount: Math.ceil(debt / 10000) * 10000 };
    for (const st of STOCKS) if ((p.stocks[st.id] || 0) >= LOT) return { type: 'sellStock', id: st.id, lots: p.stocks[st.id] / LOT };
    const best = p.assets.map(a => ({ a, v: assetSaleValue(s, pi, a) })).filter(x => x.v > 0).sort((x, y) => x.a.cashflow / x.v - y.a.cashflow / y.v)[0];
    if (best) return { type: 'sellAsset', id: best.a.id };
    const city = ownedCities(s, pi).find(i => citySaleValue(s, i) > 0);
    if (city != null) return { type: 'sellCity', tile: city };
    if (cap > 0) return { type: 'loan', amount: cap };
    return { type: 'bankrupt' };
  }
  if (s.phase === 'roll' || s.phase === 'action') {
    if (s.turnActs < 8 && lv !== 'easy') {
      // 賣掉漲多的股票
      for (const st of STOCKS) {
        const sh = p.stocks[st.id] || 0;
        if (sh >= LOT && s.stocks[st.id] >= st.base * (lv === 'hard' ? 1.4 : 1.25)) return { type: 'sellStock', id: st.id, lots: sh / LOT };
      }
      if (s.phase === 'action') {
        // 蓋房子
        for (const i of ownedCities(s, pi)) {
          const c = s.cities[i];
          if (c.level < 5 && ownsRegion(s, pi, BOARD[i].region) && p.cash - buildCost(i) > reserve * 1.5) return { type: 'build', tile: i };
        }
        // 還銀行借款
        if (p.bankLoan > 0 && p.cash > reserve * 2 + 10000) {
          return { type: 'repay', target: 'bank', amount: Math.min(p.bankLoan, Math.floor((p.cash - reserve * 2) / 10000) * 10000) };
        }
        if (lv === 'hard') {
          if (p.cardDebt > 0 && p.cash - p.cardDebt > reserve * 2) return { type: 'repay', target: 'card', amount: p.cardDebt };
          for (const i of ownedCities(s, pi)) {
            const c = s.cities[i];
            if (c.loan && p.cash - c.loan > reserve * 3) return { type: 'repay', target: 'city:' + i };
          }
        }
        // 低價買配息股
        if (lv === 'hard') {
          for (const st of STOCKS) {
            const pr = s.stocks[st.id];
            if (pr <= st.base * 0.8 && p.cash - pr * LOT * 3 > reserve * 3) return { type: 'buyStock', id: st.id, lots: 3 };
          }
        }
      }
    }
    if (s.phase === 'roll') return { type: 'roll', dice: p.charity > 0 ? 3 : 2 };
    return { type: 'endTurn' };
  }
  return null;
}

// 給教學提示：用目前狀態評估一個交易（人類玩家看）
export function dealHint(s, pi, card) {
  if (!card) return '';
  if (card.kind === 'stock') {
    const st = STOCK_BY_ID[card.stock];
    const r = card.price / st.base;
    return r < 0.7 ? `目前價格只有平常的 ${Math.round(r * 100)}%，是相對便宜的時機，但股價可能還會再跌。` : '價格沒有特別便宜，買進後要等漲回才賺得到。';
  }
  const roi = card.cashflow * 12 / card.down;
  return `投入 ${Math.round(card.down / 10000)} 萬，一年帶來 ${Math.round(card.cashflow * 12 / 10000 * 10) / 10} 萬被動收入，年報酬率約 ${Math.round(roi * 100)}%。` +
    (roi > 0.12 ? '高於銀行借款利率 12%，借錢來買也划算。' : '低於銀行借款利率 12%，借錢買不划算。');
}
export { cityRent };
