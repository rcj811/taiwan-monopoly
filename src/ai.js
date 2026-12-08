// 電腦玩家：依難度決定下一個動作（每次只回傳一個動作）
import { BOARD, STOCKS, LOT, REGION_TILES, MAX_LEVEL, BAIL, MORTGAGE_RATE, UNMORTGAGE_RATE, WAN, MORT_LOAN_RATE } from './data.js';
import {
  cashflow, loanCapacity, ownedCities, ownsRegion, buildCost, STOCK_BY_ID, cityRent, citySaleValue, paymentRoom, assetLoanRate, assetSaleValue, stockValue, cityValue,
} from './engine.js';

// 簡單的可重現亂數（不影響遊戲亂數）
function chance(s, pi, salt) {
  const x = Math.sin((s.seq + 1) * 9301 + pi * 49297 + salt * 233) * 43758.5453;
  return x - Math.floor(x);
}

// 投資的期望值：五年內拿回的錢（現金流＋一次拿回＋五年後資產還值多少）÷ 投入
export function investEV(card) {
  const residual = card.asset === 're' ? 0.9 : card.asset === 'paper' ? 0.5 : 0.3;
  const o = r => (r.payout || 0) + (r.cashflow || 0) * 60 + (r.extra || 0) + (r.cashflow ? card.cost * residual : 0);
  return (card.p * o(card.win) + (1 - card.p) * o(card.lose)) / card.cost;
}

export function aiAction(s, pi) {
  const p = s.players[pi];
  const lv = p.ai || 'normal';
  const cap = loanCapacity(s, pi);
  // 手邊要留的現金：簡單最保守，困難最敢衝
  const keep = (lv === 'easy' ? 40 : lv === 'hard' ? 12 : 20) * WAN;

  if (s.phase === 'role') return { type: 'drawRole' };
  if (s.phase === 'card') return { type: 'ack' };
  // 現金不夠但有股票：先賣股票湊錢（股票隨時都能賣），湊得到才回傳賣股動作
  const stockCash = STOCKS.reduce((t, st) => t + (p.stocks[st.id] || 0) * s.stocks[st.id], 0);
  const raise = need => {
    if (p.cash >= need || p.cash + stockCash * 0.98 < need) return null;
    const held = STOCKS.filter(st => (p.stocks[st.id] || 0) >= LOT).sort((a, b) => p.stocks[b.id] * s.stocks[b.id] - p.stocks[a.id] * s.stocks[a.id]);
    const st = held[0]; if (!st) return null;
    const lotV = LOT * s.stocks[st.id]; const lots = Math.min(p.stocks[st.id] / LOT, Math.ceil((need - p.cash) / lotV));
    return { type: 'sellStock', id: st.id, lots };
  };

  if (s.phase === 'decide') {
    const pd = s.pending;
    switch (pd.kind) {
      case 'buyCity': {
        const t = BOARD[pd.tile];
        if (lv === 'easy') return p.cash - t.price >= keep && chance(s, pi, 1) < 0.75 ? { type: 'buyCity', mode: 'cash' } : { type: 'pass' };
        // 會用槓桿：租金報酬率高於房貸利率，手上現金不多時寧可貸款買、把現金留著買更多
        const loanOK = t.price * 0.7 * MORT_LOAN_RATE <= paymentRoom(s, pi);
        if (lv !== 'easy' && loanOK && p.cash - t.price < keep * 4 && p.cash - t.price * 0.3 >= keep) return { type: 'buyCity', mode: 'loan' };
        if (p.cash - t.price >= keep) return { type: 'buyCity', mode: 'cash' };
        { const r = raise(t.price + keep); if (r) return r; }
        // 現金不夠全額：頭期 30% 付得起、每月現金流也撐得住，就貸款買
        const loan = t.price * 0.7;
        if (lv !== 'easy' && p.cash - t.price * 0.3 >= keep && loan * MORT_LOAN_RATE <= paymentRoom(s, pi)) return { type: 'buyCity', mode: 'loan' };
        // 能湊齊同色區的地，困難電腦願意借錢買
        const group = t.type === 'city' ? REGION_TILES[t.region] : [];
        const mine = group.filter(i => s.cities[i] && s.cities[i].owner === pi).length;
        if (lv === 'hard' && group.length && mine >= group.length - 1 && p.cash + cap - t.price >= keep / 2) return { type: 'buyCity', mode: 'cash' };
        return { type: 'pass' };
      }
      case 'build': {
        const cost = buildCost(pd.tile);
        if (lv === 'easy') return { type: 'buildHere', accept: p.cash - cost > keep && chance(s, pi, 6) < 0.6 };
        const need = cost + keep * (lv === 'hard' ? 1 : 1.5);
        { const r = raise(need); if (r) return r; }
        return { type: 'buildHere', accept: p.cash >= need };
      }
      case 'invest': {
        const c = pd.card;
        if (lv === 'easy') return { type: 'invest', accept: p.cash - c.cost >= keep && chance(s, pi, 7) < 0.5 };
        if (c.scam) return { type: 'invest', accept: false };
        const ev = investEV(c);
        if (ev < (lv === 'hard' ? 1.2 : 1.3)) return { type: 'invest', accept: false };
        if (p.cash - c.cost >= keep) return { type: 'invest', accept: true, mode: 'cash' };
        { const r = raise(c.cost + keep); if (r) return r; }
        if (p.cash - c.cost * 0.3 >= keep && c.cost * 0.7 * assetLoanRate({ kind: c.asset === 're' ? 're' : 'biz' }) <= paymentRoom(s, pi)) return { type: 'invest', accept: true, mode: 'loan' };
        return { type: 'invest', accept: false };
      }
      case 'doodad': return { type: 'doodad', mode: p.cash >= pd.card.cost + keep ? 'cash' : 'installment' };
      case 'charity': return { type: 'charity', accept: false };
      case 'dealSize': return { type: 'dealSize', size: 'small' };
      case 'deal': return { type: 'deal', accept: false };
      case 'offer': case 'cityOffer': return { type: 'offer', accept: false };
    }
  }

  if (s.phase === 'roll' || s.phase === 'action') {
    // 欠款：借錢 → 賣股票 → 賣房子 → 抵押 → 破產
    if (p.cash < 0) {
      const debt = -p.cash;
      if (cap >= debt) return { type: 'loan', amount: Math.ceil(debt / 10000) * 10000 };
      for (const st of STOCKS) if ((p.stocks[st.id] || 0) >= LOT) return { type: 'sellStock', id: st.id, lots: p.stocks[st.id] / LOT };
      const mine = ownedCities(s, pi);
      const built = mine.filter(i => s.cities[i].level).sort((a, b) => cityRent(s, a) - cityRent(s, b))[0];
      if (built != null) return { type: 'sellHouse', tile: built };
      // 只能抵押沒有房貸的空地；有房貸的地改成賣回銀行（扣掉房貸後還拿得回錢才賣）
      const free = mine.filter(i => !s.cities[i].mortgaged && !s.cities[i].loan && !s.cities[i].level).sort((a, b) => cityRent(s, a) - cityRent(s, b))[0];
      if (free != null) return { type: 'mortgage', tile: free };
      const sellable = mine.filter(i => citySaleValue(s, i) > 0).sort((a, b) => cityRent(s, a) - cityRent(s, b))[0];
      if (sellable != null) return { type: 'sellCity', tile: sellable };
      const asset = p.assets.find(a => assetSaleValue(s, pi, a) > 0);   // 跟規則用同一個算法，賣了要倒貼的不賣
      if (asset) return { type: 'sellAsset', id: asset.id };
      if (cap > 0) return { type: 'loan', amount: cap };
      return { type: 'bankrupt' };
    }
    // 全體卡牌：擲骰前看看用了對自己有沒有利
    if (s.phase === 'roll' && p.cash >= 0 && (p.hand || []).length && (s.turnActs || 0) < 6) {
      const others = s.players.map((q, i) => i).filter(i => i !== pi && !s.players[i].out);
      const avg = f => others.length ? others.reduce((t, i) => t + f(i), 0) / others.length : 0;
      const cashOf = i => s.players[i].cash; const stockOf = i => stockValue(s, i);
      const propOf = i => ownedCities(s, i).reduce((v, k) => v + cityValue(s, k), 0);
      const good = {
        equalRich: () => p.cash < Math.max(...others.map(cashOf)) * 0.8,
        equalPoor: () => p.cash <= Math.min(...others.map(cashOf).filter(v => v >= 0), Infinity) * 1.1,
        crash: () => stockOf(pi) < avg(stockOf) * 0.5,
        bull: () => stockOf(pi) > avg(stockOf) && stockOf(pi) > 0,
        disaster: () => propOf(pi) < avg(propOf) * 0.6,
        infra: () => true, raise: () => true,
        inflation: () => (p.otherExp || 0) <= Math.min(...others.map(i => s.players[i].otherExp || 0)),
      };
      const id = p.hand.find(g => good[g] && good[g]());
      if (id) return { type: 'playCard', id };
    }
    if (s.phase === 'roll' && p.jail) {
      if (p.jailFree) return { type: 'useJailCard' };
      if (p.cash - BAIL > keep * 2 && (lv === 'hard' ? s.round < 25 : true)) return { type: 'payBail' };
      return { type: 'roll' };
    }
    if (s.turnActs < 8 && lv !== 'easy') {
      // 賣掉漲多的股票
      for (const st of STOCKS) {
        const sh = p.stocks[st.id] || 0;
        if (sh >= LOT && st.kind === 'stock' && s.stocks[st.id] >= st.base * (lv === 'hard' ? 1.5 : 1.35)) return { type: 'sellStock', id: st.id, lots: sh / LOT };
      }
      if (s.phase === 'action') {
        const mine = ownedCities(s, pi);
        // 贖回抵押的地
        for (const i of mine) if (s.cities[i].mortgaged && p.cash - BOARD[i].price * UNMORTGAGE_RATE > keep * 3) return { type: 'unmortgage', tile: i };
        // 買齊同色區就加蓋
        for (const i of mine) {
          const c = s.cities[i];
          if (BOARD[i].type === 'city' && !c.mortgaged && c.level < MAX_LEVEL && ownsRegion(s, pi, BOARD[i].region) && p.cash - buildCost(i) > keep * 2) return { type: 'build', tile: i };
        }
        // 還銀行借款
        if (p.bankLoan > 0 && p.cash > keep * 3 + 10000) return { type: 'repay', target: 'bank', amount: Math.min(p.bankLoan, Math.floor((p.cash - keep * 3) / 10000) * 10000) };
        if (lv === 'hard' && p.cardDebt > 0 && p.cash - p.cardDebt > keep * 3) return { type: 'repay', target: 'card', amount: p.cardDebt };
        // 閒錢買高股息 ETF 存股（被動收入）
        if (p.cash > keep * (lv === 'hard' ? 8 : 12)) {
          const etfs = STOCKS.filter(st => st.kind === 'etf' && st.yld >= 6).sort((a, b) => (b.yld / s.stocks[b.id]) * st0(b) - (a.yld / s.stocks[a.id]) * st0(a));
          const st = etfs[Math.floor(chance(s, pi, 9) * Math.min(4, etfs.length))];
          const lots = Math.floor((p.cash - keep * 6) / (s.stocks[st.id] * LOT) * 0.5);
          if (lots >= 1) return { type: 'buyStock', id: st.id, lots: Math.min(lots, 200) };
        }
      }
    }
    if (s.phase === 'roll') return { type: 'roll' };
    return { type: 'endTurn' };
  }
  return null;
}

const st0 = st => st.base;
// 教學提示：評估一個交易
export function dealHint(s, pi, card) {
  if (!card) return '';
  if (card.kind === 'stock') {
    const st = STOCK_BY_ID[card.stock];
    const r = card.price / st.base; void r;
    return r < 0.7 ? `目前價格只有平常的 ${Math.round(r * 100)}%，是相對便宜的時機，但股價可能還會再跌。` : '價格沒有特別便宜，買進後要等漲回才賺得到。';
  }
  const roi = card.cashflow * 12 / card.down;
  return `投入 ${Math.round(card.down / 10000)} 萬，一年帶來 ${Math.round(card.cashflow * 12 / 10000 * 10) / 10} 萬被動收入，年報酬率約 ${Math.round(roi * 100)}%。` +
    (roi > 0.12 ? '高於銀行借款利率 12%，借錢來買也划算。' : '低於銀行借款利率 12%，借錢買不划算。');
}
export { cityRent, cashflow, MORTGAGE_RATE };
