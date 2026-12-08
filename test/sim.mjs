import { createGame, applyAction, netWorth, passiveIncome, totalExpenses } from '../src/engine.js';
import { aiAction } from '../src/ai.js';
const N = +process.argv[2] || 200, mode = process.argv[3] || 'freedom', lvls = (process.argv[4]||'normal,normal,normal,normal').split(',');
let rounds = [], wins = {}, profWins = {}, errs = 0, bankr = 0, stuck = 0;
for (let g = 0; g < N; g++) {
  const s = createGame({ winMode: mode, target: +process.env.T||10000000, freeMult: +process.env.M||0, lapMonths: +process.env.L||1 }, lvls.map((l,i) => ({ name: 'P'+i, ai: l })), g * 7919 + 1, 0);
  let steps = 0;
  while (s.phase !== 'over' && steps < 20000) {
    const a = aiAction(s, s.cur);
    const e = applyAction(s, s.cur, a, 0);
    if (e) { errs++; if (errs < 6) console.log('ERR', e, JSON.stringify(a), s.phase, s.pending?.kind); applyAction(s, s.cur, s.phase==='decide'?{type:'pass'}:{type:'endTurn'},0) && applyAction(s,s.cur,{type:'deal',accept:false},0) && applyAction(s,s.cur,{type:'offer',accept:false},0); }
    steps++;
  }
  if (s.phase !== 'over') { stuck++; continue; }
  rounds.push(s.round);
  const w = s.players[s.winner]; wins[w.ai] = (wins[w.ai]||0)+1; profWins[w.profName]=(profWins[w.profName]||0)+1;
  bankr += s.players.filter(p=>p.out).length;
}
rounds.sort((a,b)=>a-b);
const q = f => rounds[Math.floor(rounds.length*f)];
console.log({ games: N, stuck, errs, bankruptPlayers: bankr, roundsMedian: q(0.5), p10: q(0.1), p90: q(0.9), wins, profWins });
