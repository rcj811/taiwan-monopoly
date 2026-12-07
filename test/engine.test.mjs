// 規則引擎單元測試
import assert from 'node:assert/strict';
import { createGame, applyAction, cashflow, passiveIncome, totalExpenses, netWorth, balanceSheet, loanCapacity, cityToll } from '../src/engine.js';
import { BOARD } from '../src/data.js';
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓', name); };
const g = () => createGame({ winMode: 'freedom' }, [{ name: 'A', prof: 'eng' }, { name: 'B', prof: 'nurse' }], 42, 0);

t('開局：現金 = 存款 + 第一個月現金流', () => {
  const s = g(); assert.equal(s.players[0].cash, 150000 + cashflow(s, 0)); assert.equal(cashflow(s, 0), 85000 - 65000);
});
t('不是自己的回合不能動作', () => { const s = g(); assert.ok(applyAction(s, 1, { type: 'roll' }, 0)); });
t('擲骰子會前進並觸發格子', () => {
  const s = g(); assert.equal(applyAction(s, 0, { type: 'roll', dice: 2 }, 0), null);
  const roll = s.fx.find(e => e.t === 'roll'); assert.equal(roll.dice.length, 2);
  assert.equal(s.players[0].pos, roll.dice[0] + roll.dice[1]);
});
t('現金買城市、別人付過路費', () => {
  const s = g(); s.players[0].cash = 1000000; s.players[0].pos = 1; s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: 1 };
  const c0 = s.players[0].cash;
  assert.equal(applyAction(s, 0, { type: 'buyCity', mode: 'cash' }, 0), null);
  assert.equal(s.players[0].cash, c0 - BOARD[1].price); assert.equal(s.cities[1].owner, 0);
  assert.equal(passiveIncome(s, 0), BOARD[1].rent);
  // B 停在基隆
  s.cur = 1; s.phase = 'roll'; s.players[1].pos = 31; s.rng = 0;
  const b0 = s.players[1].cash, a0 = s.players[0].cash;
  for (let seed = 0; seed < 10000; seed++) {
    const x = JSON.parse(JSON.stringify(s)); x.rng = seed; applyAction(x, 1, { type: 'roll', dice: 2 }, 0);
    if (x.players[1].pos === 1) { const toll = cityToll(x, 1); assert.equal(x.players[0].cash, a0 + toll); assert.ok(x.players[1].cash < b0 + 100000); return; }
  }
  assert.fail('找不到停在基隆的骰子');
});
t('貸款買城市：頭期 30%、房貸列入支出', () => {
  const s = g(); s.players[0].cash = 1000000; s.phase = 'decide'; s.pending = { kind: 'buyCity', tile: 3 };
  const e0 = totalExpenses(s, 0);
  assert.equal(applyAction(s, 0, { type: 'buyCity', mode: 'loan' }, 0), null);
  assert.equal(s.cities[3].loan, Math.round(BOARD[3].price * 0.7));
  assert.equal(totalExpenses(s, 0), e0 + Math.round(BOARD[3].price * 0.7 * 0.01));
});
t('借款上限：借完現金流不能變負', () => {
  const s = g(); const cap = loanCapacity(s, 0);
  assert.equal(cap, Math.floor(cashflow(s, 0) / 0.01 / 10000) * 10000);
  assert.ok(applyAction(s, 0, { type: 'loan', amount: cap + 10000 }, 0));
  assert.equal(applyAction(s, 0, { type: 'loan', amount: cap }, 0), null);
  assert.ok(cashflow(s, 0) >= 0);
});
t('欠款時不能擲骰子，賣資產後可以繼續', () => {
  const s = g(); s.players[0].cash = -50000; s.players[0].stocks = { FMS: 1000 };
  s.players[0].bankLoan = 0; s.players[0].salary = 0; // 借不到錢
  assert.match(applyAction(s, 0, { type: 'roll' }, 0), /欠/);
  assert.equal(applyAction(s, 0, { type: 'sellStock', id: 'FMS', lots: 1 }, 0), null);
  assert.ok(s.players[0].cash > 0);
  assert.equal(applyAction(s, 0, { type: 'roll', dice: 2 }, 0), null);
});
t('還不出來可以宣告破產，剩一人獲勝', () => {
  const s = g(); s.players[0].cash = -50000; s.players[0].salary = 0;
  assert.equal(applyAction(s, 0, { type: 'bankrupt' }, 0), null);
  assert.equal(s.players[0].out, true); assert.equal(s.phase, 'over'); assert.equal(s.winner, 1);
});
t('急售投資房地產：九折扣掉貸款', () => {
  const s = g(); s.players[0].assets.push({ id: 9, kind: 're', tag: 'house', name: '透天', cost: 8000000, down: 1200000, mortgage: 6800000, cashflow: 25000 });
  const c0 = s.players[0].cash;
  assert.equal(applyAction(s, 0, { type: 'sellAsset', id: 9 }, 0), null);
  assert.equal(s.players[0].cash, c0 + 8000000 * 0.9 - 6800000);
});
t('財務自由模式：被動收入超過支出就獲勝', () => {
  const s = g(); s.players[0].assets.push({ id: 1, kind: 'biz', name: 'x', cost: 1, down: 1, mortgage: 0, cashflow: 70000 });
  applyAction(s, 0, { type: 'loan', amount: 10000 }, 0);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 0); assert.ok(s.players[0].free);
});
t('資產負債表：淨資產 = 資產 − 負債', () => {
  const s = g(); s.cities[1] = { owner: 0, level: 2, loan: 100000 };
  const b = balanceSheet(s, 0);
  assert.equal(b.net, b.assetTotal - b.liabTotal); assert.equal(b.net, netWorth(s, 0)); assert.equal(b.houses, 2);
});
t('限時模式：時間到在新一輪結算', () => {
  const s = createGame({ winMode: 'time', minutes: 1 }, [{ name: 'A' }, { name: 'B' }], 1, 0);
  s.phase = 'action'; applyAction(s, 0, { type: 'endTurn' }, 30000); assert.notEqual(s.phase, 'over');
  s.phase = 'action'; applyAction(s, 1, { type: 'endTurn' }, 61000); assert.equal(s.phase, 'over');
});
console.log(`全部 ${n} 項通過`);
