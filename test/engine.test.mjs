// 規則引擎單元測試（大富翁規則 + 富爸爸財務）
import assert from 'node:assert/strict';
import {
  createGame, applyAction, cashflow, passiveIncome, netWorth, totalExpenses, balanceSheet, loanCapacity, cityToll, CHANCE_DECK,
} from '../src/engine.js';
import { BOARD, START_CASH, BAIL, JAIL, STATION_TOLLS, UTILITY_MULT, MAX_LEVEL, INVESTMENTS } from '../src/data.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
const g = () => createGame({ winMode: 'freedom' }, [{ name: 'A', prof: 'eng' }, { name: 'B', prof: 'nurse' }], 42, 0);
const clone = o => JSON.parse(JSON.stringify(o));
// 找一個讓玩家擲出指定點數的亂數種子
function rollTo(s, pi, wantSum, wantDouble = null) {
  for (let seed = 0; seed < 50000; seed++) {
    const x = clone(s); x.rng = seed;
    applyAction(x, pi, { type: 'roll' }, 0);
    const r = x.fx.find(e => e.t === 'roll');
    if (r && (wantSum == null || r.dice[0] + r.dice[1] === wantSum) && (wantDouble == null || (r.dice[0] === r.dice[1]) === wantDouble)) return x;
  }
  throw new Error('找不到符合的骰子');
}

t('開局：現金 = 起始資金 + 職業存款', () => { const s = g(); assert.equal(s.players[0].cash, START_CASH + 150000); });
t('不是自己的回合不能動作', () => { const s = g(); assert.ok(applyAction(s, 1, { type: 'roll' }, 0)); });
t('擲兩顆骰子並前進', () => {
  const s = g(); applyAction(s, 0, { type: 'roll' }, 0);
  const r = s.fx.find(e => e.t === 'roll'); assert.equal(r.dice.length, 2); assert.equal(s.players[0].pos, r.dice[0] + r.dice[1]);
});
t('買地只能付現，別人停留要付過路費', () => {
  const s = g(); s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: 39 };
  const c0 = s.players[0].cash;
  assert.equal(applyAction(s, 0, { type: 'buyCity', mode: 'cash' }, 0), null);
  assert.equal(s.players[0].cash, c0 - BOARD[39].price); assert.equal(s.cities[39].owner, 0);
  s.cur = 1; s.phase = 'roll'; s.players[1].pos = 37;
  const a0 = s.players[0].cash;
  const x = rollTo(s, 1, 2);
  assert.equal(x.players[1].pos, 39); assert.equal(x.players[0].cash, a0 + BOARD[39].tolls[0]);
});
t('同色區買齊，空地過路費兩倍', () => {
  const s = g(); s.cities[37] = { owner: 0, level: 0 }; s.cities[39] = { owner: 0, level: 0 };
  assert.equal(cityToll(s, 39), BOARD[39].tolls[0] * 2);
});
t('經過起點 = 一個月，領這個月的現金流', () => {
  const s = g(); s.players[0].pos = 38; const c0 = s.players[0].cash; const cf = cashflow(s, 0);
  const x = rollTo(s, 0, 3); // 停在第 1 格（馬祖），會進入買地決定
  assert.equal(x.players[0].cash, c0 + cf);
});
t('走到「入獄」直接進監獄，付保釋金出獄', () => {
  const s = g(); s.players[0].pos = 28;
  const x = rollTo(s, 0, 2); // 30 入獄
  assert.equal(x.players[0].pos, JAIL); assert.equal(x.players[0].jail, 1);
  x.cur = 0; x.phase = 'roll'; const c0 = x.players[0].cash;
  assert.equal(applyAction(x, 0, { type: 'payBail' }, 0), null);
  assert.equal(x.players[0].jail, 0); assert.equal(x.players[0].cash, c0 - BAIL);
});
t('在監獄擲出相同點數就出獄並前進', () => {
  const s = g(); s.players[0].pos = JAIL; s.players[0].jail = 1;
  const x = rollTo(s, 0, null, true); assert.equal(x.players[0].jail, 0); assert.notEqual(x.players[0].pos, JAIL);
  const y = rollTo(s, 0, null, false); assert.equal(y.players[0].jail, 2); assert.equal(y.players[0].pos, JAIL);
});
t('車站過路費依擁有數量增加', () => {
  const s = g(); s.cities[5] = { owner: 0, level: 0 };
  assert.equal(cityToll(s, 5), STATION_TOLLS[0]);
  s.cities[15] = { owner: 0, level: 0 }; s.cities[25] = { owner: 0, level: 0 };
  assert.equal(cityToll(s, 5), STATION_TOLLS[2]);
});
t('公用事業過路費 = 骰子點數 × 倍率', () => {
  const s = g(); s.cities[12] = { owner: 0, level: 0 };
  assert.equal(cityToll(s, 12, 8), 8 * UTILITY_MULT[0]);
  s.cities[28] = { owner: 0, level: 0 }; assert.equal(cityToll(s, 12, 8), 8 * UTILITY_MULT[1]);
});
t('抵押拿回半價，抵押中不收過路費也沒有租金，贖回付 55%', () => {
  const s = g(); s.cities[39] = { owner: 0, level: 0 }; const c0 = s.players[0].cash;
  assert.equal(applyAction(s, 0, { type: 'mortgage', tile: 39 }, 0), null);
  assert.equal(s.players[0].cash, c0 + BOARD[39].price * 0.5);
  assert.equal(cityToll(s, 39), 0); assert.equal(passiveIncome(s, 0), 0);
  assert.equal(applyAction(s, 0, { type: 'unmortgage', tile: 39 }, 0), null);
  assert.equal(s.players[0].cash, c0 + BOARD[39].price * 0.5 - BOARD[39].price * 0.55);
});
t('走到自己的城市可以加蓋，第 5 次蓋成旅館，不能再蓋', () => {
  const s = g(); s.players[0].cash = 9e6; s.cities[39] = { owner: 0, level: 0 };
  for (let k = 1; k <= MAX_LEVEL; k++) {
    s.phase = 'decide'; s.pending = { kind: 'build', tile: 39 };
    assert.equal(applyAction(s, 0, { type: 'buildHere', accept: true }, 0), null); assert.equal(s.cities[39].level, k);
  }
  assert.ok(s.log.some(l => l.t.includes('蓋了旅館'))); assert.equal(cityToll(s, 39), BOARD[39].tolls[5]);
  s.phase = 'decide'; s.pending = { kind: 'build', tile: 39 };
  assert.ok(applyAction(s, 0, { type: 'buildHere', accept: true }, 0)); assert.equal(s.cities[39].level, MAX_LEVEL);
});
t('借款上限：借完每月現金流不能變負', () => {
  const s = g(); const cap = loanCapacity(s, 0);
  assert.ok(applyAction(s, 0, { type: 'loan', amount: cap + 10000 }, 0));
  assert.equal(applyAction(s, 0, { type: 'loan', amount: cap }, 0), null); assert.ok(cashflow(s, 0) >= 0);
});
t('欠款時不能擲骰子；賣房子、抵押後可以繼續', () => {
  const s = g(); s.players[0].cash = -100000; s.players[0].salary = 0;
  s.cities[39] = { owner: 0, level: 1 };
  assert.match(applyAction(s, 0, { type: 'roll' }, 0), /欠/);
  assert.equal(applyAction(s, 0, { type: 'sellHouse', tile: 39 }, 0), null);
  assert.equal(applyAction(s, 0, { type: 'mortgage', tile: 39 }, 0), null);
  assert.ok(s.players[0].cash >= 0); assert.equal(applyAction(s, 0, { type: 'roll' }, 0), null);
});
t('還不出來可以宣告破產，剩一人獲勝', () => {
  const s = g(); s.players[0].cash = -50000; s.players[0].salary = 0;
  assert.equal(applyAction(s, 0, { type: 'bankrupt' }, 0), null);
  assert.equal(s.players[0].out, true); assert.equal(s.phase, 'over'); assert.equal(s.winner, 1);
});
t('投資機會：可以拒絕；接受後成功變被動收入、失敗拿回部分或歸零', () => {
  assert.ok(CHANCE_DECK.filter(c => c.kind === 'invest').length >= 15);
  const card = { ...INVESTMENTS.find(c => c.name === '自助洗衣店'), kind: 'invest' };
  let win = 0, lose = 0;
  for (let seed = 0; seed < 60; seed++) {
    const s = g(); s.rng = seed; s.players[0].cash = 9e6; s.phase = 'decide'; s.pending = { kind: 'invest', card };
    assert.equal(applyAction(s, 0, { type: 'invest', accept: true }, 0), null);
    assert.equal(s.phase, 'card'); assert.equal(s.pending.kind, 'investResult');
    const a = s.players[0].assets[0];
    if (s.pending.ok) { win++; assert.equal(a.cashflow, card.win.cashflow); } else { lose++; assert.equal(a.cashflow, card.lose.cashflow); }
    assert.equal(applyAction(s, 0, { type: 'ack' }, 0), null);
  }
  assert.ok(win > 25 && lose > 8, `成功 ${win} 失敗 ${lose}`);
  const s = g(); s.phase = 'decide'; s.pending = { kind: 'invest', card }; const c0 = s.players[0].cash;
  assert.equal(applyAction(s, 0, { type: 'invest', accept: false }, 0), null); assert.equal(s.players[0].cash, c0);
  const scam = { ...INVESTMENTS.find(c => c.scam), kind: 'invest' };
  const x = g(); x.players[0].cash = 9e6; x.phase = 'decide'; x.pending = { kind: 'invest', card: scam };
  applyAction(x, 0, { type: 'invest', accept: true }, 0); assert.equal(x.pending.ok, false); assert.equal(x.players[0].cash, 9e6 - scam.cost);
});
t('開局抽職業：每人輪流抽，確認後才換下一位，職業不重複', () => {
  const s = createGame({}, [{ name: 'A' }, { name: 'B' }, { name: 'C' }], 7, 0);
  assert.equal(s.phase, 'role');
  for (let i = 0; i < 3; i++) {
    assert.equal(s.cur, i); assert.equal(applyAction(s, i, { type: 'drawRole' }, 0), null);
    assert.equal(s.phase, 'card'); assert.equal(applyAction(s, i, { type: 'ack' }, 0), null);
  }
  assert.equal(s.phase, 'roll'); assert.equal(new Set(s.players.map(p => p.prof)).size, 3);
});
t('機會／命運卡：確認前不生效、不能結束回合', () => {
  const s = g(); s.players[0].pos = 5;
  const x = rollTo(s, 0, 2); // 第 7 格是機會
  assert.equal(x.phase, 'card'); assert.equal(x.pending.kind, 'chance');
  assert.ok(applyAction(x, 0, { type: 'endTurn' }, 0));
  assert.equal(applyAction(x, 0, { type: 'ack' }, 0), null); assert.notEqual(x.phase, 'card');
});
t('貸款買地：頭期 30%，房貸年利率 2.4%（每月 0.2%）列入支出', () => {
  const s = g(); s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: 39 };
  const c0 = s.players[0].cash; const e0 = totalExpenses(s, 0);
  assert.equal(applyAction(s, 0, { type: 'buyCity', mode: 'loan' }, 0), null);
  assert.equal(s.players[0].cash, c0 - BOARD[39].price * 0.3); assert.equal(s.cities[39].loan, BOARD[39].price * 0.7);
  assert.equal(totalExpenses(s, 0), e0 + BOARD[39].price * 0.7 * 0.002);
});
t('貸款投資失敗：生意收掉了，貸款還要繼續還', () => {
  const card = { ...INVESTMENTS.find(c => c.name === '朋友的新創公司'), kind: 'invest' };
  for (let seed = 0; seed < 200; seed++) {
    const s = g(); s.rng = seed; s.phase = 'decide'; s.pending = { kind: 'invest', card };
    const c0 = s.players[0].cash;
    assert.equal(applyAction(s, 0, { type: 'invest', accept: true, mode: 'loan' }, 0), null);
    if (s.pending.ok) continue;
    assert.equal(s.players[0].cash, c0 - card.cost * 0.3); assert.equal(s.players[0].bankLoan, card.cost * 0.7);
    return;
  }
  assert.fail('沒有出現失敗的情況');
});
t('股票隨時可以買賣（不用輪到自己），買股票不能自動借錢', () => {
  const s = g(); s.cur = 0; const c1 = s.players[1].cash;
  assert.equal(applyAction(s, 1, { type: 'buyStock', id: '0056', lots: 2 }, 0), null);
  assert.equal(s.players[1].stocks['0056'], 2000); assert.equal(s.players[1].cash, c1 - 2000 * s.stocks['0056']);
  assert.equal(s.cur, 0);
  assert.equal(applyAction(s, 1, { type: 'sellStock', id: '0056', lots: 1 }, 0), null);
  assert.match(applyAction(s, 1, { type: 'buyStock', id: '2330', lots: 999 }, 0), /現金不夠/);
});
t('配息依頻率發放：月配每個月、季配每三個月', () => {
  const s = g(); s.players[0].cash = 9e7;
  applyAction(s, 0, { type: 'buyStock', id: '00929', lots: 100 }, 0);   // 月配
  applyAction(s, 0, { type: 'buyStock', id: '0056', lots: 100 }, 0);    // 季配
  let months = [];
  for (let m = 1; m <= 6; m++) {
    s.players[0].pos = 38; const x = rollTo(s, 0, 3);
    const d = x.fx.find(e => e.t === 'dividend'); months.push(d ? d.amount : 0);
    Object.assign(s, x); s.cur = 0; s.phase = 'roll'; s.pending = null;
  }
  assert.ok(months.every(v => v > 0), '月配每個月都有');
  assert.ok(months[2] > months[0] && months[5] > months[3], '第 3、6 個月多了季配');
});
t('勝利：被動月收入先達 100 萬', () => {
  const s = g(); s.players[0].assets.push({ id: 1, kind: 'biz', name: 'x', cost: 1, down: 1, mortgage: 0, cashflow: 1000000 });
  applyAction(s, 0, { type: 'loan', amount: 10000 }, 0);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 0);
});
t('資產負債表：淨資產 = 資產 − 負債', () => {
  const s = g(); s.cities[39] = { owner: 0, level: 2 }; s.cities[5] = { owner: 0, level: 0, mortgaged: true };
  const b = balanceSheet(s, 0);
  assert.equal(b.net, b.assetTotal - b.liabTotal); assert.equal(b.net, netWorth(s, 0)); assert.equal(b.houses, 2);
});
t('限時模式：時間到在新一輪結算', () => {
  const s = createGame({ winMode: 'time', minutes: 1 }, [{ name: 'A', prof: 'eng' }, { name: 'B', prof: 'chef' }], 1, 0);
  s.phase = 'action'; applyAction(s, 0, { type: 'endTurn' }, 30000); assert.notEqual(s.phase, 'over');
  s.phase = 'action'; applyAction(s, 1, { type: 'endTurn' }, 61000); assert.equal(s.phase, 'over');
});
console.log(`全部 ${n} 項通過`);
