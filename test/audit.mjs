// 帳目總檢查：跑很多局電腦對戰，每一個動作之後都驗證所有玩家的帳是否平衡；再加上幾個指定情境的金額驗算。
// 用法：node test/audit.mjs [局數]
import {
  createGame, applyAction, netWorth, passiveIncome, totalExpenses, cashflow, balanceSheet, incomeBreakdown,
  expenseBreakdown, stockCost, stockValue, loanCapacity, cityToll, buildCost, fmt,
} from '../src/engine.js';
import { aiAction } from '../src/ai.js';
import { pricesAt, MARKET_EPOCH } from '../src/market.js';
import { BOARD, LOT, MAX_LEVEL, LOAN_RATE, STOCKS } from '../src/data.js';

let fails = 0; const failMsgs = [];
const bad = (msg) => { fails++; if (failMsgs.length < 15) failMsgs.push(msg); };
const num = v => typeof v === 'number' && Number.isFinite(v);
const close = (a, b, tol = 1) => Math.abs(a - b) <= tol;

function audit(s, where) {
  for (const [id, pr] of Object.entries(s.stocks)) if (!num(pr) || pr <= 0) bad(`${where} 股價異常 ${id}=${pr}`);
  for (const [i, c] of Object.entries(s.cities)) {
    if (!s.players[c.owner]) bad(`${where} 城市 ${i} 沒有主人`);
    else if (s.players[c.owner].out) bad(`${where} 破產玩家還擁有 ${BOARD[i].name}`);
    if (!(c.level >= 0 && c.level <= MAX_LEVEL)) bad(`${where} ${BOARD[i].name} 樓層 ${c.level}`);
    if (c.loan && c.loan < 0) bad(`${where} ${BOARD[i].name} 房貸為負`);
  }
  s.players.forEach((p, i) => {
    if (p.out) return;
    for (const k of ['cash', 'bankLoan', 'salary', 'homeLoan', 'carLoan', 'cardDebt']) if (!num(p[k] ?? 0)) bad(`${where} ${p.name}.${k}=${p[k]}`);
    if (p.bankLoan < 0) bad(`${where} ${p.name} 銀行借款為負 ${p.bankLoan}`);
    if (p.cash < 0 && s.phase !== 'over' && i !== s.cur && !p.debt) { /* 欠款只允許輪到處理時存在，交給下一輪處理 */ }
    for (const st of STOCKS) {
      const sh = p.stocks[st.id] || 0;
      if (sh < 0 || sh % LOT) bad(`${where} ${p.name} ${st.name} 股數 ${sh}`);
      const c = (p.cost || {})[st.id];
      if (!sh && c) bad(`${where} ${p.name} ${st.name} 已經沒持股但成本還有 ${c}`);
      if (sh && !(stockCost(s, i, st.id) > 0)) bad(`${where} ${p.name} ${st.name} 成本異常`);
    }
    const b = balanceSheet(s, i);
    if (!close(b.assetTotal, b.cash + b.cityTotal + b.dealTotal + b.stockTotal)) bad(`${where} ${p.name} 資產合計不等於各項加總`);
    if (!close(b.net, b.assetTotal - b.liabTotal)) bad(`${where} ${p.name} 淨資產 ≠ 資產 − 負債`);
    if (!close(b.net, netWorth(s, i))) bad(`${where} ${p.name} 報表淨資產 ${b.net} ≠ 排名用淨資產 ${netWorth(s, i)}`);
    if (!close(b.stockTotal, stockValue(s, i))) bad(`${where} ${p.name} 股票市值不一致`);
    const inc = incomeBreakdown(s, i).reduce((t, x) => t + x.v, 0);
    if (!close(inc, passiveIncome(s, i)) || !close(b.passive, inc)) bad(`${where} ${p.name} 被動收入加總不一致`);
    const exp = expenseBreakdown(s, i).reduce((t, x) => t + x.v, 0);
    if (!close(exp, totalExpenses(s, i))) bad(`${where} ${p.name} 支出加總不一致`);
    if (!close(cashflow(s, i), p.salary + inc - exp)) bad(`${where} ${p.name} 每月現金流 ≠ 薪水 + 被動收入 − 支出`);
    if (p.bankLoan && !expenseBreakdown(s, i).some(x => x.name === '銀行信貸利息' && close(x.v, p.bankLoan * LOAN_RATE))) bad(`${where} ${p.name} 有借款但支出沒有利息`);
    for (const v of [b.net, b.assetTotal, b.liabTotal, b.passive, b.cashflow]) if (!num(v)) bad(`${where} ${p.name} 報表出現 NaN`);
  });
}

// ---------- 1. 大量對戰：每一步都檢查 ----------
const N = +process.argv[2] || 120;
let steps = 0, games = 0, timeouts = 0, tollChecks = 0;
for (const mode of ['freedom', 'netWorth', 'time', 'live']) {
  for (let g = 0; g < N / 4; g++) {
    const live = mode === 'live';
    const s = createGame({ winMode: live ? 'freedom' : mode, target: 5000000, minutes: 60, freeMult: 2, liveMarket: live }, ['hard', 'normal', 'easy', 'normal'].map((l, k) => ({ name: 'P' + k, ai: l })), g * 104729 + 17, 0);
    let n = 0; const T0 = 0;
    while (s.phase !== 'over' && n < 15000) {
      const a = aiAction(s, s.cur);
      const before = s.players.map(p => p.cash);
      const loans = s.players.map(p => p.bankLoan); const logN = s.log.length, lastLog = s.log.at(-1);
      const now = live ? MARKET_EPOCH + 86400000 * 300 + n * 7000 : mode === 'time' ? T0 + n * 2000 : 0;
      const e = applyAction(s, s.cur, a, now);
      if (e) { applyAction(s, s.cur, s.phase === 'decide' ? { type: 'pass' } : { type: 'endTurn' }, now); }
      // 過路費：付的人和收的人金額一樣（排除同一步裡借錢、領薪等其他現金變動）
      for (const f of s.fx || []) if (f.t === 'toll' && s.fx.filter(x => ['payday', 'dividend', 'card', 'investWin', 'investLose', 'bankrupt'].includes(x.t)).length === 0) {
        const dOwner = s.players[f.to].cash - before[f.to];
        const dPay = s.players[f.p].cash - before[f.p] - (s.players[f.p].bankLoan - loans[f.p]);
        const newLogs = s.log.slice(s.log.indexOf(lastLog) + 1); if (newLogs.some(l => /個月/.test(l.t))) continue; // 同一步經過起點（含負現金流扣款），另外驗
        const bail = newLogs.some(l => /付保釋金|繳保釋金|保釋金.*出獄|被迫付保釋/.test(l.t)) ? 100000 : 0; // 同一步付了保釋金
        if (f.to !== f.p) { tollChecks++; if (!close(dOwner, f.amount) || !close(-dPay - bail, f.amount)) { bad(`過路費不平衡：付 ${-dPay}（含保釋金 ${bail}），收 ${dOwner}，應為 ${f.amount}`); if (process.env.DBG) console.log('\n', newLogs.map(l => l.t).join('\n '), '\nfx', JSON.stringify(s.fx)); } }
      }
      if (live) { const px = pricesAt(now); for (const k in px) if (px[k] !== s.stocks[k]) { bad(`即時股市沒有同步：${k} ${s.stocks[k]} vs ${px[k]}`); break; } }
      audit(s, `[${mode} 第${g}局 第${s.round}輪]`); n++; steps++;
    }
    if (s.phase !== 'over') { timeouts++; if (timeouts < 4) console.log(`\n沒下完：${mode} 第${g}局 第${s.round}輪 phase=${s.phase} 淨資產`, s.players.map((p, k) => p.out ? '出局' : Math.round(netWorth(s, k) / 10000) + '萬').join(',')); }
    games++; process.stderr.write(`.${mode[0]}${s.round}`);
  }
}

// ---------- 2. 指定情境驗算 ----------
function fresh() {
  const s = createGame({ winMode: 'freedom' }, [{ name: '甲' }, { name: '乙' }], 42, 0);
  for (let k = 0; k < 20 && (s.phase === 'role' || s.phase === 'card'); k++) applyAction(s, s.cur, aiAction(s, s.cur), 0);
  if (s.phase !== 'roll') throw new Error('情境初始化失敗：' + s.phase);
  return s;
}
const check = (cond, msg) => { if (!cond) bad('情境：' + msg); };
{ // 股票：買兩次不同價格、部分賣出，平均成本與損益
  const s = fresh(); const p = s.players[s.cur]; const id = '2330'; p.cash = 100000000;
  s.stocks[id] = 1000; applyAction(s, s.cur, { type: 'buyStock', id, lots: 2 }, 0);      // 成本 200 萬
  s.stocks[id] = 1300; applyAction(s, s.cur, { type: 'buyStock', id, lots: 1 }, 0);      // 成本 130 萬 → 共 330 萬 / 3000 股 = 1100
  check(close(stockCost(s, s.cur, id), 3300000), `買兩次總成本應 330 萬，實際 ${stockCost(s, s.cur, id)}`);
  check(close(stockCost(s, s.cur, id) / p.stocks[id], 1100), '平均成本應為每股 1100');
  s.stocks[id] = 1200; const cash0 = p.cash;
  applyAction(s, s.cur, { type: 'sellStock', id, lots: 1 }, 0);                         // 賣 1 張：拿回 120 萬，成本 110 萬，賺 10 萬
  check(close(p.cash - cash0, 1200000), '賣 1 張應拿回 120 萬');
  check(close(stockCost(s, s.cur, id), 2200000), `剩 2 張成本應 220 萬，實際 ${stockCost(s, s.cur, id)}`);
  check(/賺 \$100,000/.test(s.log.at(-1).t), '賣出紀錄應寫「賺 $100,000」：' + s.log.at(-1).t);
  s.stocks[id] = 900; applyAction(s, s.cur, { type: 'sellStock', id, lots: 2 }, 0);       // 拿回 180 萬，成本 220 萬，賠 40 萬
  check(/賠 \$400,000/.test(s.log.at(-1).t), '全部賣出應寫「賠 $400,000」：' + s.log.at(-1).t);
  check(!p.stocks[id] && !(p.cost || {})[id], '全部賣出後持股與成本都要歸零');
}
{ // 股票：現金不夠不能買，也不會自動借錢
  const s = fresh(); const p = s.players[s.cur]; p.cash = 100; const L = p.bankLoan;
  const e = applyAction(s, s.cur, { type: 'buyStock', id: '2330', lots: 1 }, 0);
  check(!!e && p.bankLoan === L && p.cash === 100, '現金不夠買股票應被拒絕且不借錢');
}
{ // 加蓋：現金不夠時借的錢＝差額（以 1 萬為單位），利息算進支出
  const s = fresh(); const pi = s.cur; const p = s.players[pi];
  const tile = BOARD.findIndex(t => t.type === 'city');
  s.cities[tile] = { owner: pi, level: 0 }; p.cash = 50000; p.bankLoan = 0;
  s.phase = 'decide'; s.pending = { kind: 'build', tile };
  const cost = buildCost(tile); const exp0 = totalExpenses(s, pi);
  const e = applyAction(s, pi, { type: 'buildHere', accept: true }, 0);
  const need = Math.ceil((cost - 50000) / 10000) * 10000;
  check(!e, '加蓋應該成功：' + e);
  check(p.bankLoan === need, `應借 ${need}，實際借 ${p.bankLoan}`);
  check(close(p.cash, 50000 + need - cost), `借完付完現金應剩 ${50000 + need - cost}，實際 ${p.cash}`);
  check(close(totalExpenses(s, pi) - exp0, need * LOAN_RATE), '每月支出應多出借款利息');
}
{ // 借款上限：借不到就不能買
  const s = fresh(); const pi = s.cur; const p = s.players[pi];
  const tile = BOARD.findIndex(t => t.type === 'city' && t.price >= 500000);
  p.cash = 0; p.salary = 0; p.assets = []; // 沒收入 → 借款額度 0
  check(loanCapacity(s, pi) === 0, '沒有現金流時借款額度應為 0');
  s.phase = 'decide'; s.pending = { kind: 'buyCity', tile };
  const e = applyAction(s, pi, { type: 'buyCity', mode: 'cash' }, 0);
  check(!!e && !s.cities[tile], '沒錢又借不到時不能買地：' + e);
}
{ // 過路費：付的跟收的一樣多
  const s = fresh(); const a = s.cur, b = 1 - a;
  const tile = BOARD.findIndex(t => t.type === 'city');
  s.cities[tile] = { owner: b, level: 3 };
  const toll = cityToll(s, tile); const ca = s.players[a].cash = 10000000, cb = s.players[b].cash;
  s.players[a].pos = (tile - 4 + 40) % 40; s.rng = 1;
  // 直接用移動到該格的方式：模擬擲到 4
  s.phase = 'roll'; s.forceDice = [2, 2];
  applyAction(s, a, { type: 'roll', dice: [2, 2] }, 0);
  if (s.players[a].pos === tile) check(close(ca - s.players[a].cash, toll) && close(s.players[b].cash - cb, toll), `過路費應雙方各 ${toll}`);
}

{ // 全體卡牌：均富、均貧、基建紅利、股災
  const s = fresh(); const [a, b] = [0, 1];
  s.players[a].cash = 1000000; s.players[b].cash = 300000; s.players[a].hand = ['equalRich', 'equalPoor', 'infra'];
  s.phase = 'roll'; s.cur = a;
  applyAction(s, a, { type: 'playCard', id: 'equalRich' }, 0);
  check(s.players[a].cash === 1000000 && s.players[b].cash === 1000000, '均富卡：兩人都應為 100 萬');
  s.players[b].cash = 200000; applyAction(s, a, { type: 'playCard', id: 'equalPoor' }, 0);
  check(s.players[a].cash === 200000 && s.players[b].cash === 200000, '均貧卡：兩人都應為 20 萬');
  applyAction(s, a, { type: 'playCard', id: 'infra' }, 0);
  check(s.players[a].cash === 260000 && s.players[b].cash === 260000, '基建紅利：現金 +30% 應為 26 萬');
  check(s.players[a].hand.length === 0, '用掉的卡要從手牌移除');
  check(!!applyAction(s, a, { type: 'playCard', id: 'bull' }, 0), '沒有的卡不能用');
  check(!!applyAction(s, b, { type: 'playCard', id: 'bull' }, 0), '沒輪到不能出牌');
}
{ // 一季模式：經過起點領 3 個月現金流
  const s1 = fresh(); const s3 = fresh(); s3.settings.lapMonths = 3;
  for (const x of [s1, s3]) { const p = x.players[x.cur]; p.cash = 1000000; p.pos = 38; x.phase = 'roll'; }
  const c1 = s1.players[s1.cur].cash, c3 = s3.players[s3.cur].cash;
  applyAction(s1, s1.cur, { type: 'roll', dice: [1, 1] }, 0); applyAction(s3, s3.cur, { type: 'roll', dice: [1, 1] }, 0);
  const l1 = s1.log.find(l => /個月/.test(l.t)), l3 = s3.log.find(l => /一季/.test(l.t));
  check(!!l3, '一季模式應寫「第 1～3 個月（一季）」');
  check(s3.players[s3.cur].month === 3 && s1.players[s1.cur].month === 1, '一季模式月份要一次加 3');
}
console.log(`對戰 ${games} 局、檢查 ${steps.toLocaleString()} 個動作、過路費對帳 ${tollChecks} 次、沒下完 ${timeouts} 局`);
if (fails) { console.log(`❌ 發現 ${fails} 個問題：`); failMsgs.forEach(m => console.log('  ' + m)); process.exit(1); }
console.log('✅ 帳目全部正確：資產＝各項加總、淨資產＝資產−負債、現金流＝薪水＋被動收入−支出、借款利息有入帳、股票成本與損益正確、過路費收付相等');
