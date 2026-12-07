// 主程式：畫面切換、遊戲進行、玩家介面、連線
import { Scene3D } from './scene.js';
import {
  createGame, applyAction, fmt, wan, balanceSheet, loanCapacity, cashflow, passiveIncome, totalExpenses,
  netWorth, cityToll, cityRent, buildCost, ownsRegion, STOCK_BY_ID, PLAYER_COLORS,
} from './engine.js';
import { aiAction, dealHint } from './ai.js';
import { assetSaleValue, citySaleValue, maxRaise } from './engine.js';
import { BOARD, REGIONS, REGION_TILES, STOCKS, LOT, CITY_LOAN_DOWN, LOAN_RATE, MAX_LEVEL } from './data.js';
import { Room, firebaseTransport, broadcastTransport } from './net.js';

const $ui = document.getElementById('ui');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('tm_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tm_' + k, JSON.stringify(v)); } catch { /* 無法存取 */ } },
  del(k) { try { localStorage.removeItem('tm_' + k); } catch { /* 無法存取 */ } },
};
const params = new URLSearchParams(location.search);
const LEVEL_NAME = { easy: '簡單', normal: '普通', hard: '困難' };
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));

const G = {
  mode: null, state: null, shown: null, mySeats: new Set(), room: null, queue: [], busy: false,
  sheet: null, view: null, modalHidden: false, tips: store.get('tips', true), aiTimer: null, offlineSince: {},
  transport: null, popup: null,
};
window.__G = G; // 方便測試
window.__enqueue = s => enqueue(s);

let scene;
function boot() {
  scene = new Scene3D(document.getElementById('stage'));
  if (store.get('lowPower', false)) scene.setLowPower(true);
  scene.onTileClick = tile => { if (G.shown && BOARD[tile].type === 'city') { G.popup = tile; renderGame(); } };
  document.getElementById('loading').remove();
  // 首頁背景：放一個示範盤面
  scene.sync(createGame({}, [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], 1, 0));
  if (params.get('room')) showJoin(params.get('room')); else showHome();
}

// ======================= 首頁 =======================
const NICK_A = ['珍奶', '雞排', '芒果冰', '臭豆腐', '滷肉飯', '蚵仔煎', '鳳梨酥', '鹹酥雞', '豆花', '牛肉麵'];
const NICK_B = ['達人', '大王', '小資族', '包租公', '包租婆', '投資客', '存錢王', '少年', '阿姨', '老闆'];
function defaultName() {
  let n = store.get('name', '');
  if (!n) { n = NICK_A[Math.floor(Math.random() * NICK_A.length)] + NICK_B[Math.floor(Math.random() * NICK_B.length)]; store.set('name', n); }
  return n;
}
function showHome() {
  leaveRoom();
  G.mode = null; G.state = null; G.shown = null;
  const name = defaultName();
  const last = store.get('lastRoom', null);
  const hasSave = !!store.get('localSave', null);
  $ui.innerHTML = `<div class="screen"><div class="card stack">
    <div class="title">台灣大富翁</div>
    <div class="sub">現金流 × 買地收租・學會看懂資產負債表</div>
    <div><label for="nm">你的暱稱（可以自己改）</label><input id="nm" maxlength="12" value="${esc(name)}"></div>
    ${hasSave ? '<button class="green" id="resume">繼續上次的本機遊戲</button>' : ''}
    <button class="primary" id="local">本機遊戲（同一台輪流玩／對電腦）</button>
    <div class="row"><button id="create">建立房間</button><button id="join">加入房間</button></div>
    ${last ? `<button class="ghost" id="rejoin">回到上次的房間 ${esc(last.code)}</button>` : ''}
    <div class="err" id="err"></div>
    <div class="small">玩法：被動收入超過每月總支出，就達成財務自由！也可以選擇比總資產或限時模式。</div>
  </div></div>`;
  const nm = () => { const v = document.getElementById('nm').value.trim(); if (!v) { document.getElementById('err').textContent = '請先輸入暱稱'; return null; } store.set('name', v); return v; };
  on('local', () => { if (nm()) showSetup('local'); });
  on('create', () => { if (nm()) showSetup('online'); });
  on('join', () => { if (nm()) showJoin(''); });
  on('resume', () => { const s = store.get('localSave', null); if (s) startLocal(s); });
  on('rejoin', async () => { const n = nm(); if (!n) return; const l = store.get('lastRoom'); await doJoin(l.code, l.password, n); });
}
function on(id, fn) { const el = document.getElementById(id); if (el) el.onclick = fn; }

// ======================= 設定 =======================
const SETUP_DEFAULT = { count: 4, winMode: 'freedom', target: 2000000, minutes: 60 };
function showSetup(kind) {
  const me = store.get('name', '玩家');
  const cfg = { ...SETUP_DEFAULT, ...store.get('setup', {}) };
  const seats = Array.from({ length: 6 }, (_, i) => i === 0 ? { type: 'human', name: me } : (kind === 'local' ? { type: 'normal', name: '' } : { type: 'open', name: '' }));
  const draw = () => {
    $ui.innerHTML = `<div class="screen"><div class="card">
      <h2>${kind === 'local' ? '本機遊戲設定' : '建立房間'}</h2>
      <label>玩家人數</label>
      <div class="seg" id="count">${[2, 3, 4, 5, 6].map(n => `<button data-n="${n}" class="${cfg.count === n ? 'on' : ''}">${n} 人</button>`).join('')}</div>
      <label>座位</label>
      ${seats.slice(0, cfg.count).map((s, i) => `<div class="seat"><span class="dot" style="background:${PLAYER_COLORS[i]}"></span>
        ${i === 0 ? `<b>${esc(me)}（你）</b><span class="small">${kind === 'local' ? '真人' : '房主'}</span>` : `
        <input data-name="${i}" value="${esc(s.name)}" placeholder="${s.type === 'human' ? '玩家' + (i + 1) + ' 名字' : s.type === 'open' ? '等朋友加入' : '電腦' + (i)}" ${s.type !== 'human' ? 'disabled' : ''}>
        <select data-type="${i}">
          ${kind === 'local' ? '<option value="human">真人</option>' : '<option value="open">開放給朋友</option>'}
          <option value="easy">電腦・簡單</option><option value="normal">電腦・普通</option><option value="hard">電腦・困難</option>
        </select>`}</div>`).join('')}
      ${winSettingsHTML(cfg)}
      ${kind === 'online' ? `<label for="pw">房間密碼（4～12 字）</label><input id="pw" maxlength="12" placeholder="朋友要輸入這組密碼才能進來">` : ''}
      <div class="err" id="err"></div>
      <div class="row"><button class="ghost" id="back">返回</button><button class="primary" id="go">${kind === 'local' ? '開始遊戲' : '建立房間'}</button></div>
    </div></div>`;
    document.querySelectorAll('[data-type]').forEach(sel => { sel.value = seats[+sel.dataset.type].type; sel.onchange = () => { seats[+sel.dataset.type].type = sel.value; draw(); }; });
    document.querySelectorAll('[data-name]').forEach(inp => { inp.oninput = () => { seats[+inp.dataset.name].name = inp.value; }; });
    document.querySelectorAll('#count button').forEach(b => { b.onclick = () => { cfg.count = +b.dataset.n; draw(); }; });
    bindWinSettings(cfg, draw);
    on('back', showHome);
    on('go', async () => {
      store.set('setup', { count: cfg.count, winMode: cfg.winMode, target: cfg.target, minutes: cfg.minutes });
      const settings = { winMode: cfg.winMode, target: cfg.target, minutes: cfg.minutes };
      const list = seats.slice(0, cfg.count);
      if (kind === 'local') {
        let ai = 0;
        const players = list.map((s, i) => s.type === 'human' ? { name: (s.name || '').trim() || (i === 0 ? me : '玩家' + (i + 1)) } : { name: '電腦' + (++ai), ai: s.type });
        startLocal(createGame(settings, players, Date.now() & 0x7fffffff));
      } else {
        const pw = document.getElementById('pw').value.trim();
        if (pw.length < 4) { document.getElementById('err').textContent = '密碼至少 4 個字'; return; }
        const btn = document.getElementById('go'); btn.disabled = true; btn.textContent = '建立中…';
        try {
          const t = await transport();
          const room = await Room.create(t, me, pw, settings, list.map(s => s.type === 'open' ? { type: 'open' } : { type: 'ai', level: s.type }));
          store.set('lastRoom', { code: room.code, password: pw });
          G.password = pw; enterRoom(room);
        } catch (e) { console.error(e); document.getElementById('err').textContent = '建立失敗：' + (e.message || e); btn.disabled = false; btn.textContent = '建立房間'; }
      }
    });
  };
  draw();
}

function winSettingsHTML(cfg, disabled = false) {
  const d = disabled ? 'disabled' : '';
  return `<label>勝利條件</label>
    <div class="seg" id="wm">${[['freedom', '財務自由'], ['netWorth', '目標資產'], ['time', '限時']].map(([k, l]) => `<button ${d} data-m="${k}" class="${cfg.winMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${cfg.winMode === 'netWorth' ? `<label>淨資產先達到</label><select id="target" ${d}>${[1000000, 2000000, 3000000, 5000000, 10000000].map(v => `<option value="${v}" ${cfg.target === v ? 'selected' : ''}>${wan(v)}${v === 2000000 ? '（約 40 回合）' : ''}</option>`).join('')}</select>` : ''}
    ${cfg.winMode === 'time' ? `<label>遊戲時間（時間到時淨資產最高的人贏）</label><select id="minutes" ${d}>${[15, 30, 60, 90, 120, 180].map(v => `<option value="${v}" ${cfg.minutes === v ? 'selected' : ''}>${v >= 60 ? v / 60 + ' 小時' : v + ' 分鐘'}</option>`).join('')}</select>` : ''}
    <div class="small">${cfg.winMode === 'freedom' ? '被動收入超過每月總支出就獲勝（約 20～40 回合）。' : cfg.winMode === 'netWorth' ? '淨資產 = 投資資產 − 投資負債，不含自住房和車子。' : '時間到時會把這一輪玩完再結算。'}其他人都破產時，剩下的人直接獲勝。</div>`;
}
function bindWinSettings(cfg, redraw) {
  document.querySelectorAll('#wm button').forEach(b => { b.onclick = () => { cfg.winMode = b.dataset.m; redraw(); }; });
  const t = document.getElementById('target'); if (t) t.onchange = () => { cfg.target = +t.value; };
  const m = document.getElementById('minutes'); if (m) m.onchange = () => { cfg.minutes = +m.value; };
}

// ======================= 加入房間 =======================
function showJoin(code) {
  $ui.innerHTML = `<div class="screen"><div class="card stack">
    <h2>加入房間</h2>
    <div><label for="nm">你的暱稱（可以自己改）</label><input id="nm" maxlength="12" value="${esc(defaultName())}"></div>
    <div><label for="code">房號</label><input id="code" inputmode="numeric" maxlength="6" value="${esc(code)}" placeholder="6 位數字"></div>
    <div><label for="pw">密碼</label><input id="pw" maxlength="12"></div>
    <div class="err" id="err"></div>
    <div class="row"><button class="ghost" id="back">返回</button><button class="primary" id="go">加入</button></div>
  </div></div>`;
  on('back', showHome);
  on('go', async () => {
    const nmEl = document.getElementById('nm');
    if (nmEl) { if (!nmEl.value.trim()) { document.getElementById('err').textContent = '請輸入暱稱'; return; } store.set('name', nmEl.value.trim()); }
    await doJoin(document.getElementById('code').value, document.getElementById('pw').value.trim(), store.get('name'));
  });
}
async function doJoin(code, pw, name) {
  const err = document.getElementById('err');
  try {
    if (err) err.textContent = '連線中…';
    const t = await transport();
    const room = await Room.join(t, code, pw, name);
    store.set('lastRoom', { code: room.code, password: pw });
    G.password = pw; enterRoom(room);
  } catch (e) { console.error(e); if (err) err.textContent = e.message || '加入失敗'; else showHome(); }
}

async function transport() {
  if (G.transport) return G.transport;
  G.transport = params.get('net') === 'local' ? await broadcastTransport() : await firebaseTransport();
  return G.transport;
}

// ======================= 房間大廳 =======================
function enterRoom(room) {
  G.room = room; G.mode = 'online';
  let prevOnline = {};
  room.onChange(what => {
    if (!G.room) return;
    if (what === 'members') {
      for (const [uid, m] of Object.entries(room.members)) {
        if (uid === room.uid) continue;
        if (prevOnline[uid] === true && !m.online) toast(`📴 ${m.name} 離線了${G.mode === 'online-game' ? '，由電腦暫時接手' : ''}`);
        if (prevOnline[uid] === false && m.online) toast(`📶 ${m.name} 重新連線了`);
        prevOnline[uid] = !!m.online;
      }
    }
    if (what === 'conn') { renderConn(); return; }
    if (room.meta && room.meta.status === 'playing' && room.state) {
      if (G.mode !== 'online-game') startOnlineGame();
      else if (what === 'state' && !room.isHost) receiveState(room.state);
      else if (what === 'chat' && G.sheet === 'chat') renderGame();
      else if (what === 'members') renderGame();
    } else if (G.mode !== 'online-game' || (room.meta && room.meta.status === 'lobby')) {
      if (G.mode === 'online-game') { G.mode = 'online'; G.state = null; G.shown = null; }
      renderLobby();
    }
  });
  renderLobby();
}
function renderConn() {
  let el = document.getElementById('connbar');
  const down = G.room && G.room.connected === false;
  if (!down) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'connbar'; el.className = 'connbar'; document.body.appendChild(el); }
  el.textContent = '連線中斷，正在重新連線…（這段時間由電腦代打）';
}
function leaveRoom() { if (G.room) { G.room.leave(); G.room = null; } clearTimeout(G.aiTimer); }

function renderLobby() {
  const r = G.room; if (!r || !r.meta) { $ui.innerHTML = '<div class="screen"><div class="card">連線中…</div></div>'; return; }
  const host = r.isHost; const cfg = { ...r.meta.settings };
  const meSeat = r.seats.findIndex(s => s.uid === r.uid);
  const humans = r.seats.filter(s => s.type === 'human');
  const allReady = humans.every(s => s.uid === r.meta.hostUid || (r.members[s.uid] && r.members[s.uid].ready));
  const url = location.origin + location.pathname;
  $ui.innerHTML = `<div class="screen"><div class="card">
    <div class="small" style="text-align:center">房號</div>
    <div class="code num">${esc(r.code)}</div>
    <div class="row"><button id="copy">複製邀請（含網址、房號${G.password ? '、密碼' : ''}）</button></div>
    <label for="rn">你的暱稱</label><div class="row"><input id="rn" maxlength="12" value="${esc(r.name)}"><button class="mini" id="rnbtn" style="flex:0 0 auto">改名</button></div>
    <label>座位（${r.seats.length} 人）</label>
    ${r.seats.map((s, i) => {
      const m = s.uid && r.members[s.uid];
      const label = s.type === 'human' ? `${esc(s.name)}${s.uid === r.meta.hostUid ? '（房主）' : ''}${s.uid === r.uid ? '（你）' : ''}<span class="online ${m && m.online ? '' : 'offline'}"></span>${m && m.ready && s.uid !== r.meta.hostUid ? ' ✅' : ''}` : s.type === 'open' ? '<span class="small">等待朋友加入…</span>' : `電腦・${LEVEL_NAME[s.level]}`;
      const ctl = host && i > 0 ? `<select data-seat="${i}"><option value="open">開放</option><option value="easy">電腦簡單</option><option value="normal">電腦普通</option><option value="hard">電腦困難</option>${s.type === 'human' ? '<option value="keep" selected>保留</option>' : ''}</select>` : '';
      return `<div class="lobbyseat"><span class="dot" style="background:${PLAYER_COLORS[i]}"></span><div>${label}</div>${ctl}</div>`;
    }).join('')}
    ${host ? `<div class="row" style="margin-top:8px"><button class="mini" id="addseat" ${r.seats.length >= 6 ? 'disabled' : ''}>＋ 座位</button><button class="mini" id="delseat" ${r.seats.length <= 2 ? 'disabled' : ''}>－ 座位</button></div>` : ''}
    ${winSettingsHTML(cfg, !host)}
    <div class="err" id="err"></div>
    <div class="row">
      <button class="ghost" id="leave">離開</button>
      ${host ? `<button class="primary" id="start" ${allReady ? '' : 'disabled'}>${allReady ? '開始遊戲' : '等大家按準備'}</button>`
    : meSeat >= 0 ? `<button class="${r.members[r.uid] && r.members[r.uid].ready ? '' : 'primary'}" id="ready">${r.members[r.uid] && r.members[r.uid].ready ? '取消準備' : '我準備好了'}</button>` : '<span class="small">座位已滿，你可以在這裡觀戰</span>'}
    </div>
    ${host && r.seats.some(s => s.type === 'open') ? '<div class="small">開始時，空的座位會由電腦（普通）代打。</div>' : ''}
  </div></div>`;
  document.querySelectorAll('[data-seat]').forEach(sel => {
    const i = +sel.dataset.seat; const s = r.seats[i];
    if (s.type !== 'human') sel.value = s.type === 'open' ? 'open' : s.level;
    sel.onchange = () => { if (sel.value === 'keep') return; const seats = clone(r.seats); seats[i] = sel.value === 'open' ? { type: 'open' } : { type: 'ai', level: sel.value }; r.setSeats(seats); };
  });
  on('addseat', () => r.setSeats([...clone(r.seats), { type: 'open' }]));
  on('delseat', () => { const seats = clone(r.seats); const i = seats.map(s => s.type !== 'human').lastIndexOf(true); if (i > 0) { seats.splice(i, 1); r.setSeats(seats); } });
  if (host) bindWinSettings(cfg, () => r.setSettings(cfg)), ['target', 'minutes'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('change', () => r.setSettings(cfg)); });
  on('copy', async () => {
    const text = `一起來玩台灣大富翁！\n網址：${url}?room=${r.code}\n房號：${r.code}${G.password ? '\n密碼：' + G.password : ''}`;
    try { await navigator.clipboard.writeText(text); toast('已複製，貼給朋友吧！'); } catch { toast('無法自動複製，請手動告訴朋友房號'); }
  });
  on('rnbtn', async () => { const v = document.getElementById('rn').value.trim(); if (v) { store.set('name', v); await r.rename(v); toast('暱稱已更新'); } });
  on('ready', () => r.setReady(!(r.members[r.uid] && r.members[r.uid].ready)));
  on('leave', () => { store.del('lastRoom'); showHome(); });
  on('start', async () => {
    let ai = 0;
    const players = r.seats.map(s => s.type === 'human' ? { name: s.name, uid: s.uid } : { name: '電腦' + (++ai), ai: s.type === 'ai' ? s.level : 'normal' });
    const st = createGame(r.meta.settings, players, Date.now() & 0x7fffffff);
    await r.writeState(st); await r.setStatus('playing');
  });
}

// ======================= 遊戲控制 =======================
function startLocal(state) {
  G.mode = 'local'; G.room = null; G.state = state; G.shown = null; G.queue = []; G.view = null; G.sheet = null;
  G.mySeats = new Set(state.players.map((p, i) => i).filter(i => !state.players[i].ai));
  present(state, true).then(() => afterIdle());
}
function startOnlineGame() {
  const r = G.room;
  G.mode = 'online-game'; G.state = r.state; G.shown = null; G.queue = []; G.view = null; G.sheet = null;
  G.mySeats = new Set(r.state.players.map((p, i) => i).filter(i => r.state.players[i].uid === r.uid));
  if (r.isHost && !r.listening) {
    r.listening = true;
    r.listenActions((uid, a) => {
      if (G.mode !== 'online-game' || G.room !== r || !G.state) return;
      const seat = G.state.players.findIndex(p => p.uid === uid);
      if (seat >= 0 && seat === G.state.cur) doApply(seat, a);
    });
  }
  present(r.state, true).then(() => afterIdle());
}
const isHostLike = () => G.mode === 'local' || (G.mode === 'online-game' && G.room && G.room.isHost);

function doApply(seat, action) {
  const ns = clone(G.state);
  const err = applyAction(ns, seat, action, Date.now());
  if (err) { if (G.mySeats.has(seat) && !ns.players[seat].ai) toast(err); return false; }
  G.state = ns;
  if (G.mode === 'local') store.set('localSave', ns.phase === 'over' ? null : ns);
  if (G.mode === 'online-game') G.room.writeState(ns);
  enqueue(ns);
  return true;
}
function submit(action) {
  const s = G.state; if (!s || !G.mySeats.has(s.cur)) return;
  if (isHostLike()) doApply(s.cur, action);
  else { G.room.sendAction(action); G.waiting = true; renderGame(); }
}
function receiveState(s) { G.state = s; G.waiting = false; enqueue(s); }
function enqueue(s) { G.queue.push(s); pump(); }
async function pump() {
  if (G.busy) return; G.busy = true;
  while (G.queue.length) {
    const s = G.queue.shift();
    if (G.shown && s.seq <= G.shown.seq && s.seq !== 0) continue;
    await present(s, false);
  }
  G.busy = false; renderGame(); afterIdle();
}

async function present(s, instant) {
  if (!instant && G.shown) {
    const anims = s.fx.filter(e => e.t === 'roll' || e.t === 'move');
    if (anims.length) { G.modalHidden = true; renderGame(true); }
    for (const e of anims) {
      if (e.t === 'roll') { scene.focusOn(e.from); await scene.rollDice(e.dice); await sleep(250); }
      else {
        if (e.jump) { const c = s.fx.find(x => x.t === 'card' && x.deck === 'fate'); if (c) { toast('🎴 ' + c.text); await sleep(900); } }
        scene.sync(G.shown, new Set([e.p]));
        await scene.moveToken(e.p, e.from, e.steps, s.players.length);
        scene.showHighlight(e.to);
      }
    }
  }
  G.shown = s; G.modalHidden = false;
  scene.sync(s);
  if (!instant) {
    const sums = {};
    for (const e of s.fx) if (e.t === 'cash' && e.d) sums[e.p] = (sums[e.p] || 0) + e.d;
    for (const [p, d] of Object.entries(sums)) toast(`${s.players[p].name} ${d > 0 ? '+' : '−'}${fmt(Math.abs(d)).replace('-', '')}`);
    for (const e of s.fx) if (e.t === 'card' && (e.deck === 'fate' || e.deck === 'market') && !s.fx.some(x => x.jump)) toast((e.deck === 'fate' ? '🎴 ' : '📰 ') + e.text);
    if (s.fx.some(e => e.t === 'free')) toast('🎉 財務自由！');
  }
  renderGame();
  if (s.phase !== 'decide' && s.fx.some(e => e.t === 'move')) await sleep(350);
}

function afterIdle() {
  clearTimeout(G.aiTimer); G.aiTimer = null;
  const s = G.state;
  if (!s || s.phase === 'over' || !isHostLike() || G.busy) return;
  const p = s.players[s.cur];
  let auto = !!p.ai;
  // 真人玩家離線：立刻由電腦（普通）代打，重新連線後自動交還
  if (!auto && G.mode === 'online-game' && p.uid && !G.room.isOnline(p.uid)) auto = true;
  if (!auto) return;
  const optional = s.phase === 'action' && s.turnActs > 0;
  G.aiTimer = setTimeout(() => {
    G.aiTimer = null;
    if (G.state !== s || G.busy) return;
    const a = aiAction(p.ai ? s : { ...s, players: s.players.map((q, i) => i === s.cur ? { ...q, ai: 'normal' } : q) }, s.cur) || { type: s.phase === 'roll' ? 'roll' : s.phase === 'action' ? 'endTurn' : 'pass' };
    if (!doApply(s.cur, a)) doApply(s.cur, s.phase === 'decide' ? fallback(s) : { type: 'endTurn' });
  }, s.phase === 'decide' ? 1100 : optional ? 350 : 650);
}
function fallback(s) {
  const k = s.pending && s.pending.kind;
  return k === 'buyCity' ? { type: 'pass' } : k === 'dealSize' ? { type: 'dealSize', size: 'small' } : k === 'deal' ? { type: 'deal', accept: false } :
    k === 'doodad' ? { type: 'doodad', mode: 'installment' } : k === 'charity' ? { type: 'charity', accept: false } : { type: 'offer', accept: false };
}

// ======================= 遊戲畫面 =======================
const canAct = () => { const s = G.shown; return s && G.state && s.seq === G.state.seq && !G.busy && !G.waiting && G.mySeats.has(s.cur) && s.phase !== 'over'; };
const canOptional = () => canAct() && (G.shown.phase === 'roll' || G.shown.phase === 'action');
function viewIdx() {
  const s = G.shown;
  if (G.view != null) return G.view;
  if (G.mySeats.has(s.cur)) return s.cur;
  const mine = [...G.mySeats]; return mine.length ? mine[0] : s.cur;
}

function renderGame(dimmed = false) {
  const s = G.shown; if (!s) return;
  const me = viewIdx();
  const cur = s.players[s.cur];
  const mine = G.mySeats.has(s.cur);
  const last = s.log[s.log.length - 1];
  let msg, acts = '';
  if (s.phase === 'over') msg = `🏆 ${esc(s.players[s.winner].name)} 獲勝！`;
  else if (mine && !cur.ai) {
    msg = `輪到${G.mySeats.size > 1 ? ' ' + esc(cur.name) : '你'}了！`;
    if (canAct() && cur.cash < 0 && s.phase !== 'decide') { msg = `你欠款 ${fmt(-cur.cash)}，請先處理`; acts = '<button class="primary" data-a="reopen">處理欠款</button>'; }
    else if (canAct()) {
      if (s.phase === 'roll') acts = `<button class="primary" data-a="roll2">🎲 擲骰子</button>${cur.charity > 0 ? `<button class="green" data-a="roll3">擲三顆（剩 ${cur.charity} 次）</button>` : ''}`;
      else if (s.phase === 'action') acts = '<button class="primary" data-a="end">結束回合</button>';
      else if (s.phase === 'decide' && G.modalHidden) acts = '<button class="primary" data-a="reopen">做決定</button>';
    }
  } else msg = `等待 ${esc(cur.name)}${cur.ai ? '（電腦）' : ''}…`;
  if (G.waiting) acts = '<span class="small">送出中…</span>';
  const timeMode = s.settings.winMode === 'time' && s.phase !== 'over';
  const tabs = [['report', '📒 財務報表'], ['stock', '📈 股市'], ['bank', '🏦 銀行'], ['city', '🏠 城市'], ['log', '📜 紀錄']];
  if (G.mode === 'online-game') tabs.push(['chat', '💬 聊天']);

  $ui.innerHTML = `
    <div class="players">${s.players.map((p, i) => chipHTML(s, p, i)).join('')}</div>
    <div class="topright">${timeMode ? '<span class="timer num" id="timer"></span>' : ''}<button id="menu">⚙️ 選單</button></div>
    ${G.sheet ? sheetHTML(s, me) : ''}
    <div class="dock">
      <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${G.sheet === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="turnbar"><div class="msg"><div>${msg}</div><div class="small">${last ? esc(last.t) : ''}</div></div><div class="acts">${acts}</div></div>
    </div>
    <div class="toasts" id="toasts"></div>
    ${!dimmed && s.phase === 'decide' && canAct() && !G.modalHidden ? decisionHTML(s) : ''}
    ${!dimmed && s.phase !== 'decide' && canAct() && cur.cash < 0 && !G.modalHidden ? debtHTML(s) : ''}
    ${G.popup != null ? cityPopupHTML(s, G.popup) : ''}
    ${s.phase === 'over' && !G.busy ? winnerHTML(s) : ''}
    ${G.menu ? menuHTML() : ''}`;
  bindGame(s, me);
  tickTimer();
}

function chipHTML(s, p, i) {
  const pas = passiveIncome(s, i), exp = totalExpenses(s, i);
  const pct = Math.min(100, Math.round(pas / Math.max(1, exp) * 100));
  const offline = G.mode === 'online-game' && p.uid && G.room && !G.room.isOnline(p.uid);
  return `<div class="chip ${i === s.cur ? 'cur' : ''} ${p.out ? 'out' : ''}" data-chip="${i}">
    <div class="nm"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b>${G.mySeats.has(i) && G.mode === 'online-game' ? '<span class="tag">你</span>' : ''}${p.ai ? `<span class="tag">電腦</span>` : ''}${offline ? '<span class="tag" style="background:#b23a2b">離線代打</span>' : ''}${p.free ? '<span class="tag" style="background:var(--green)">自由</span>' : ''}${p.skip ? '<span class="tag" style="background:#777">失業</span>' : ''}</div>
    <div class="job">${esc(p.profName)}・淨資產 <span class="num">${wan(netWorth(s, i))}</span></div>
    <div class="cash num">${fmt(p.cash)}</div>
    <div class="bar" title="被動收入 / 總支出"><i style="width:${pct}%"></i></div>
    <div class="job num">被動收入 ${pct}%（${wan(pas)}／${wan(exp)}）</div>
  </div>`;
}

function sheetHTML(s, me) {
  const titles = { report: '財務報表', stock: '股市', bank: '銀行', city: '城市', log: '遊戲紀錄', chat: '聊天' };
  const p = s.players[me];
  const who = ['report', 'bank', 'city'].includes(G.sheet) ? `<select id="who" style="width:auto;min-height:36px">${s.players.map((q, i) => `<option value="${i}" ${i === me ? 'selected' : ''}>${esc(q.name)}</option>`).join('')}</select>` : '';
  let body = '';
  if (G.sheet === 'report') body = reportHTML(s, me);
  if (G.sheet === 'stock') body = stockHTML(s);
  if (G.sheet === 'bank') body = bankHTML(s, me, p);
  if (G.sheet === 'city') body = cityHTML(s, me);
  if (G.sheet === 'log') body = `<div class="log">${s.log.slice().reverse().map(l => `<div><span class="small">第 ${l.r} 輪</span> ${esc(l.t)}</div>`).join('')}</div>`;
  if (G.sheet === 'chat') body = `<div class="log">${G.room.chat.slice().reverse().map(c => `<div><b>${esc(c.name)}</b>：${esc(c.text)}</div>`).join('') || '<div class="small">還沒有訊息</div>'}</div>`;
  return `<div class="sheet"><header><h3>${titles[G.sheet]}</h3>${who}<button id="close">關閉</button></header><div class="body">${body}</div>
    ${G.sheet === 'chat' ? '<form class="chatbox" id="chatf"><input id="chatin" maxlength="200" placeholder="說點什麼…"><button class="primary">送出</button></form>' : ''}</div>`;
}

const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="num">${b}</td></tr>`;
function reportHTML(s, me) {
  const b = balanceSheet(s, me); const p = s.players[me];
  const mine = G.mySeats.has(me) && canOptional() && s.cur === me;
  const pct = Math.min(100, Math.round(b.passive / Math.max(1, b.expenseTotal) * 100));
  return `
    <div class="row" style="align-items:flex-start">
      <div><div class="small">${esc(p.profName)}・現金</div><div class="big num">${fmt(b.cash)}</div></div>
      <div><div class="small">淨資產</div><div class="big num ${b.net < 0 ? 'neg' : ''}">${fmt(b.net)}</div></div>
    </div>
    <div class="small" style="margin-top:6px">被動收入 ${fmt(b.passive)} ／ 總支出 ${fmt(b.expenseTotal)}</div>
    <div class="bar" style="height:12px"><i style="width:${pct}%"></i></div>
    ${G.tips ? `<div class="hint">${b.passive > b.expenseTotal ? '被動收入已經超過支出，你不用工作也能生活了！' : `還差 ${fmt(b.expenseTotal - b.passive)} 的被動收入就能財務自由。被動收入來自城市租金、投資房地產、生意和股利。`}</div>` : ''}
    <table class="ledger"><caption>損益表（每月）</caption>
      ${b.income.map(x => row(esc(x.name), fmt(x.v))).join('')}
      ${row('收入合計', fmt(p.salary + b.passive), 'total')}
      ${b.expenses.map(x => row(esc(x.name), fmt(-x.v))).join('')}
      ${row('支出合計', fmt(-b.expenseTotal), 'total')}
      ${row('每月現金流（發薪日入帳）', `<span class="${b.cashflow < 0 ? 'neg' : 'pos'}">${fmt(b.cashflow)}</span>`, 'total')}
    </table>
    <table class="ledger"><caption>資產（會帶來收入或可以變現）</caption>
      ${row('現金', fmt(b.cash))}
      ${row(`城市房地產 ${b.cities.length} 座・房子 ${b.houses} 棟・飯店 ${b.hotels} 間`, fmt(b.cityTotal))}
      ${b.cities.map(c => row(`　${esc(c.name)}${c.level ? (c.level >= MAX_LEVEL ? '・飯店' : '・房子 ' + c.level + ' 棟') : ''}（租金 ${fmt(c.rent)}／月）`, fmt(c.value))).join('')}
      ${row(`投資房地產與生意 ${b.deals.length} 筆`, fmt(b.dealTotal))}
      ${b.deals.map(a => row(`　${esc(a.name)}（淨收入 ${fmt(a.cashflow)}／月）${mine && assetSaleValue(s, me, a) > 0 ? ` <button class="mini" data-sellasset="${a.id}">急售拿回 ${wan(assetSaleValue(s, me, a))}</button>` : ''}`, fmt(a.cost))).join('')}
      ${row(`股票 ${b.stocks.reduce((t, x) => t + x.lots, 0)} 張`, fmt(b.stockTotal))}
      ${b.stocks.map(x => row(`　${esc(x.name)} ${x.lots} 張 × ${fmt(x.price)}`, fmt(x.value))).join('')}
      ${row('資產合計', fmt(b.assetTotal), 'total')}
    </table>
    <table class="ledger"><caption>負債（會讓錢流出去）</caption>
      ${b.liabilities.map(l => row(`${esc(l.name)}${mine && !l.noRepay && l.key !== 'bank' && s.players[me].cash >= l.v ? ` <button class="mini" data-repay="${esc(l.key)}">還清</button>` : ''}`, fmt(-l.v))).join('') || row('無', fmt(0))}
      ${row('負債合計', fmt(-b.liabTotal), 'total')}
      ${row('淨資產（資產 − 負債）', `<span class="${b.net < 0 ? 'neg' : 'pos'}">${fmt(b.net)}</span>`, 'total')}
    </table>
    <table class="ledger"><caption>自用資產（不會帶來收入，不計入淨資產）</caption>
      ${b.personal.map(x => row(`${x.name}（價值 ${fmt(x.value)}）`, x.loan ? '貸款 ' + fmt(-x.loan) : '已還清')).join('')}
      ${['home', 'car'].map(k => { const l = liabilities0(p, k); return mine && l && p.cash >= l ? row(k === 'home' ? '一次還清房貸' : '一次還清車貸', `<button class="mini" data-repay="${k}">還清 ${fmt(l)}</button>`) : ''; }).join('')}
    </table>
    ${G.tips ? '<div class="hint">富爸爸的觀念：自住房和車子每個月都要花錢，不會把錢放進你的口袋，所以它們是「自用資產」，不算真正的資產。還清房貸或車貸可以減少每月支出。</div>' : ''}`;
}
const liabilities0 = (p, k) => (k === 'home' ? p.homeLoan : p.carLoan);

function stockHTML(s) {
  const p = s.players[s.cur]; const act = canOptional();
  const meIdx = act ? s.cur : viewIdx(); const holder = s.players[meIdx];
  return `${G.tips ? '<div class="hint">一張 = 1,000 股。股價每一輪都會變動，市場消息也會讓股價大漲大跌。有配息的股票每次發薪日會給你股利（被動收入）。</div>' : ''}
    ${STOCKS.map(st => {
      const pr = s.stocks[st.id]; const ch = Math.round((pr / st.base - 1) * 100); const own = (holder.stocks[st.id] || 0) / LOT;
      const lotCost = pr * LOT;
      return `<div class="stock"><div><b>${esc(st.name)}</b> <span class="small">${st.id}</span><div class="small">${st.div ? `配息 每股 ${st.div} 元／發薪日` : '不配息'}・${esc(holder.name)} 持有 ${own} 張</div></div>
        <div style="text-align:right"><div class="num big" style="font-size:20px">${fmt(pr)}</div><div class="small num ${ch >= 0 ? 'pos' : 'neg'}">比平常 ${ch >= 0 ? '+' : ''}${ch}%</div></div>
        ${act ? `<div class="act"><button class="mini" data-buy="${st.id}" data-lots="1" ${p.cash + loanCapacity(s, s.cur) < lotCost ? 'disabled' : ''}>買 1 張（${wan(lotCost)}）</button>
          <button class="mini" data-buy="${st.id}" data-lots="5" ${p.cash + loanCapacity(s, s.cur) < lotCost * 5 ? 'disabled' : ''}>買 5 張</button>
          ${own ? `<button class="mini" data-sell="${st.id}" data-lots="1">賣 1 張</button><button class="mini" data-sell="${st.id}" data-lots="${own}">全部賣出</button>` : ''}</div>` : ''}
      </div>`;
    }).join('')}
    ${act ? '' : '<div class="small" style="margin-top:8px">輪到你的時候（擲骰子前或結束回合前）才能買賣。</div>'}`;
}

function bankHTML(s, me, p) {
  const cap = loanCapacity(s, me); const mine = canOptional() && s.cur === me;
  const opts = [10000, 100000, 500000].filter(v => v <= cap);
  return `<table class="ledger">${row('銀行借款餘額', fmt(p.bankLoan))}${row('每月利息（1%）', fmt(-Math.round(p.bankLoan * LOAN_RATE)))}${row('目前每月現金流', fmt(cashflow(s, me)))}${row('還可以借', fmt(cap), 'total')}</table>
    ${G.tips ? `<div class="hint">銀行每借 1 萬，每個月就要多付 100 元利息（年利率 12%）。只有當投資的報酬率高於 12%，借錢投資才划算。借款上限是「借完後每月現金流不能變成負的」。</div>` : ''}
    ${mine ? `<label>借錢</label><div class="row">${opts.map(v => `<button class="mini" data-loan="${v}">借 ${wan(v)}</button>`).join('') || '<span class="small">現金流不夠，借不到錢</span>'}${cap ? `<button class="mini" data-loan="${cap}">借最多</button>` : ''}</div>
      <label>還錢</label><div class="row">${[10000, 100000].filter(v => v <= p.bankLoan && v <= p.cash).map(v => `<button class="mini" data-pay="${v}">還 ${wan(v)}</button>`).join('')}${p.bankLoan && p.cash >= 10000 ? `<button class="mini green" data-pay="${Math.min(p.bankLoan, Math.floor(p.cash / 10000) * 10000)}">盡量還（${wan(Math.min(p.bankLoan, Math.floor(p.cash / 10000) * 10000))}）</button>` : '<span class="small">沒有需要還的借款</span>'}</div>` : '<div class="small">輪到你的時候才能借錢或還錢。</div>'}`;
}

function cityHTML(s, me) {
  const mine = canOptional() && s.cur === me;
  return `${REGIONS.map((rg, r) => `<table class="ledger"><caption style="color:${rg.color}">${rg.name}${ownsRegion(s, me, r) ? '（已買齊，可以蓋房子）' : ''}</caption>
    ${REGION_TILES[r].map(i => {
      const c = s.cities[i]; const t = BOARD[i];
      const owner = c ? `<span class="dot" style="display:inline-block;width:10px;height:10px;background:${s.players[c.owner].color}"></span> ${esc(s.players[c.owner].name)}` : '<span class="small">還沒人買</span>';
      const btn = c && c.owner === me && mine ? `${ownsRegion(s, me, r) && c.level < MAX_LEVEL ? `<button class="mini green" data-build="${i}">蓋${c.level === MAX_LEVEL - 1 ? '飯店' : '房子'} ${wan(buildCost(i))}</button>` : ''}<button class="mini" data-sellcity="${i}">賣回銀行</button>` : '';
      return row(`<b>${t.name}</b> ${owner}${c && c.level ? `・${c.level >= MAX_LEVEL ? '飯店' : '房子 ' + c.level + ' 棟'}` : ''}<div class="small">房價 ${wan(t.price)}・過路費 ${fmt(cityToll(s, i))}・租金 ${fmt(cityRent(s, i))}／月</div>${btn}`, '');
    }).join('')}</table>`).join('')}
    ${G.tips ? '<div class="hint">買齊同一區四座城市，過路費變兩倍，還可以蓋房子：房子越多，租金（被動收入）和過路費越高。賣回銀行只拿回七折，還要先還清該城市的房貸。</div>' : ''}`;
}

function cityPopupHTML(s, i) {
  const t = BOARD[i]; const c = s.cities[i]; const me = s.cur;
  const mine = c && c.owner === me && canOptional();
  return `<div class="modal" id="popbg"><div class="gcard"><div class="head" style="background:${REGIONS[t.region].color}">${t.name}・${REGIONS[t.region].name}</div><div class="inner">
    <table class="ledger">${row('房價', fmt(t.price))}${row('擁有者', c ? esc(s.players[c.owner].name) : '還沒人買')}${row('建築', c ? (c.level >= MAX_LEVEL ? '飯店' : c.level + ' 棟房子') : '—')}${row('過路費', fmt(cityToll(s, i)))}${row('每月租金', fmt(cityRent(s, i)))}${row('蓋一棟房子', fmt(buildCost(i)))}</table>
    <div class="acts">${mine && ownsRegion(s, me, t.region) && c.level < MAX_LEVEL ? `<button class="green" data-build="${i}">蓋${c.level === MAX_LEVEL - 1 ? '飯店' : '房子'}</button>` : ''}<button id="popclose">關閉</button></div>
  </div></div></div>`;
}

function decisionHTML(s) {
  const pd = s.pending; const p = s.players[s.cur]; const pi = s.cur;
  const card = (color, title, inner, acts) => `<div class="modal"><div class="gcard"><div class="head" style="background:${color}">${title}</div><div class="inner">${inner}<div class="acts">${acts}</div><div style="text-align:center"><button class="ghost mini" data-a="hide">先看看棋盤</button></div></div></div></div>`;
  const cap = loanCapacity(s, pi);
  const needLoan = amt => amt > p.cash ? `<div class="small">現金不夠，會自動向銀行借 ${fmt(Math.ceil((amt - p.cash) / 10000) * 10000)}</div>` : '';
  const afford = amt => p.cash + cap >= amt;
  switch (pd.kind) {
    case 'buyCity': {
      const t = BOARD[pd.tile]; const down = Math.round(t.price * CITY_LOAN_DOWN); const loanPay = Math.round((t.price - down) * LOAN_RATE);
      return card(REGIONS[t.region].color, `${t.name}・${REGIONS[t.region].name}`,
        `<table class="ledger">${row('房價', fmt(t.price))}${row('每月租金（被動收入）', fmt(t.rent))}${row('別人經過要付過路費', fmt(t.toll))}${row('你的現金', fmt(p.cash))}</table>
        ${G.tips ? `<div class="hint">現金買：每月多 ${fmt(t.rent)} 被動收入，年報酬約 ${Math.round(t.rent * 12 / t.price * 100)}%。<br>貸款買：頭期 ${fmt(down)}，每月房貸 ${fmt(loanPay)}，淨增加 ${fmt(t.rent - loanPay)}／月，但用很少的錢就能占住這塊地。</div>` : ''}
        ${needLoan(t.price)}`,
        `<button class="primary" data-d="buycash" ${afford(t.price) ? '' : 'disabled'}>現金買 ${wan(t.price)}</button>
         <button class="green" data-d="buyloan" ${afford(down) ? '' : 'disabled'}>貸款買（頭期 ${wan(down)}）</button>
         <button data-d="pass">不買</button>`);
    }
    case 'dealSize':
      return card('#3f8f5c', '🃏 投資機會', `<p>你要找哪一種投資？</p>${G.tips ? '<div class="hint">小交易：頭期款少（幾萬到幾十萬），適合剛起步。<br>大交易：頭期款要上百萬，但每月收入高很多，通常需要先存錢或借錢。</div>' : ''}<div class="small">你的現金 ${fmt(p.cash)}・還可以借 ${fmt(cap)}</div>`,
        '<button class="primary" data-d="small">小交易</button><button class="green" data-d="big">大交易</button>');
    case 'deal': {
      const c = pd.card;
      if (c.kind === 'stock') {
        const st = STOCK_BY_ID[c.stock]; const max = Math.max(0, Math.floor((p.cash + cap) / (c.price * LOT)));
        return card('#3f8f5c', `📈 ${esc(st.name)} 特價`, `<p>${esc(c.text)}</p>
          <table class="ledger">${row('特價（每股）', fmt(c.price))}${row('平常價格', fmt(st.base))}${row('一張（1,000 股）', fmt(c.price * LOT))}${row('你最多可以買', max + ' 張')}</table>
          ${G.tips ? `<div class="hint">${esc(dealHint(s, pi, c))}</div>` : ''}
          <label>要買幾張</label><input id="lots" type="number" min="1" max="${max}" value="${Math.min(1, max)}" inputmode="numeric">`,
          `<button class="primary" data-d="dealyes" ${max ? '' : 'disabled'}>買進</button><button data-d="dealno">放棄</button>`);
      }
      return card(c.big ? '#2d4a3e' : '#3f8f5c', `${c.big ? '大交易' : '小交易'}：${esc(c.name)}`, `<p>${esc(c.text)}</p>
        <table class="ledger">${row('總價', fmt(c.cost))}${row('頭期款（你要付）', fmt(c.down))}${row('貸款', fmt(c.cost - c.down))}${row('每月淨收入', fmt(c.cashflow))}</table>
        ${G.tips ? `<div class="hint">${esc(dealHint(s, pi, c))}</div>` : ''}${needLoan(c.down)}`,
        `<button class="primary" data-d="dealyes" ${afford(c.down) ? '' : 'disabled'}>投資</button><button data-d="dealno">放棄</button>`);
    }
    case 'doodad': {
      const c = pd.card;
      return card('#e07a5f', `🛍️ 消費誘惑：${esc(c.name)}`, `<table class="ledger">${row('價格', fmt(c.cost))}${row('你的現金', fmt(p.cash))}</table>
        ${G.tips ? `<div class="hint">刷卡分期現在不用付錢，但卡債會增加 ${fmt(c.cost)}，每月支出多 ${fmt(Math.round(c.cost / 20))}，離財務自由更遠。能付現就付現！</div>` : ''}`,
        `<button class="primary" data-d="dcash">付現金</button><button data-d="dinst">刷卡分期</button>`);
    }
    case 'charity':
      return card('#e56b8a', '❤️ 愛心捐款', `<p>捐出收入的 10%（${fmt(pd.amount)}），接下來 3 回合可以選擇擲三顆骰子，走得更快、更容易遇到機會。</p>`,
        `<button class="primary" data-d="cyes" ${p.cash >= pd.amount ? '' : 'disabled'}>捐款 ${wan(pd.amount)}</button><button data-d="cno">下次再說</button>`);
    case 'offer': {
      const list = p.assets.filter(a => a.tag === pd.card.tag);
      const items = list.map(a => { const price = pd.card.price || Math.round(a.cost * pd.card.priceMult); return row(`${esc(a.name)}（成本 ${wan(a.cost)}，每月 ${fmt(a.cashflow)}）`, '拿回 ' + fmt(price - a.mortgage)); }).join('');
      return card('#9b72cf', '📰 有人想收購', `<p>${esc(pd.card.text)}</p><table class="ledger">${items}</table>${G.tips ? '<div class="hint">賣掉可以一次拿到一大筆現金，拿去買更好的投資；但這些資產帶來的每月收入也會跟著消失。</div>' : ''}`,
        '<button class="primary" data-d="oyes">全部賣出</button><button data-d="ono">不賣</button>');
    }
    case 'cityOffer': {
      const list = Object.keys(s.cities).map(Number).filter(i => s.cities[i].owner === pi && BOARD[i].region === pd.region);
      const items = list.map(i => row(BOARD[i].name, '出價 ' + fmt(Math.round((BOARD[i].price + s.cities[i].level * buildCost(i)) * pd.card.mult)))).join('');
      return card('#9b72cf', '📰 建商收購', `<p>${esc(pd.card.text)}</p><table class="ledger">${items}</table>`, '<button class="primary" data-d="oyes">賣給建商</button><button data-d="ono">不賣</button>');
    }
  }
  return '';
}

function debtHTML(s) {
  const pi = s.cur; const p = s.players[pi]; const debt = -p.cash; const cap = loanCapacity(s, pi);
  const can = maxRaise(s, pi) >= debt;
  const stocks = STOCKS.filter(st => (p.stocks[st.id] || 0) >= LOT);
  const cities = Object.keys(s.cities).map(Number).filter(i => s.cities[i].owner === pi);
  return `<div class="modal"><div class="gcard"><div class="head" style="background:var(--red)">⚠️ 欠款 ${fmt(debt)}</div><div class="inner">
    <p>現金不夠付帳，要先湊到錢才能繼續。就像真實生活一樣，你可以借錢，或把資產賣掉換現金。</p>
    ${G.tips ? '<div class="hint">先賣「每月帶來收入最少」的東西，保留會生錢的資產。賣掉資產會讓被動收入減少；借錢會讓每月利息增加。</div>' : ''}
    <table class="ledger">
      ${cap ? row(`向銀行借款（最多 ${fmt(cap)}，每月利息 1%）`, `<button class="mini green" data-loan="${Math.min(cap, Math.ceil(debt / 10000) * 10000)}">借 ${wan(Math.min(cap, Math.ceil(debt / 10000) * 10000))}</button>`) : row('向銀行借款', '<span class="small">現金流不夠，借不到</span>')}
      ${stocks.map(st => row(`賣出 ${esc(st.name)} ${p.stocks[st.id] / LOT} 張`, `<button class="mini" data-sell="${st.id}" data-lots="${p.stocks[st.id] / LOT}">拿回 ${wan(p.stocks[st.id] * s.stocks[st.id])}</button>`)).join('')}
      ${p.assets.map(a => { const v = assetSaleValue(s, pi, a); return row(`急售「${esc(a.name)}」<div class="small">每月少 ${fmt(a.cashflow)} 收入</div>`, v > 0 ? `<button class="mini" data-sellasset="${a.id}">拿回 ${wan(v)}</button>` : '<span class="small">賣了要倒貼</span>'); }).join('')}
      ${cities.map(i => { const v = citySaleValue(s, i); return row(`${BOARD[i].name} 賣回銀行（七折）<div class="small">每月少 ${fmt(cityRent(s, i))} 租金</div>`, v > 0 ? `<button class="mini" data-sellcity2="${i}">拿回 ${wan(v)}</button>` : '<span class="small">賣了要倒貼</span>'); }).join('')}
    </table>
    ${can ? '' : '<div class="hint">就算全部賣掉、借到上限也還不清，只能宣告破產了。</div>'}
    <div class="acts"><button data-a="hide">先看看棋盤</button><button class="${can ? 'ghost' : 'primary'}" id="bk">宣告破產</button></div>
  </div></div></div>`;
}

function winnerHTML(s) {
  const rank = s.players.map((p, i) => ({ p, i, nw: netWorth(s, i) })).sort((a, b) => b.nw - a.nw);
  const host = isHostLike();
  return `<div class="modal"><div class="gcard winner"><div class="head" style="background:var(--red)">遊戲結束</div><div class="inner">
    <div class="big">🏆 ${esc(s.players[s.winner].name)}</div><p>${esc(s.winReason || '')}</p>
    <table class="ledger"><caption>最終排名（淨資產）</caption>${rank.map((r, k) => row(`${k + 1}. ${esc(r.p.name)}${r.p.out ? '（破產）' : ''}${r.p.free ? '（財務自由）' : ''}`, fmt(r.nw))).join('')}</table>
    <div class="small">共 ${s.round} 輪</div>
    <div class="acts">${G.mode === 'local' ? '<button class="primary" id="again">再玩一局</button>' : host ? '<button class="primary" id="lobby">回到房間大廳</button>' : ''}<button id="home">回首頁</button></div>
  </div></div></div>`;
}

function menuHTML() {
  return `<div class="modal" id="menubg"><div class="gcard"><div class="head" style="background:var(--ink)">選單</div><div class="inner stack">
    <button id="mlow">${scene.lowPower ? '✅' : '⬜'} 省電模式（關閉陰影、降低畫質）</button>
    <button id="mtips">${G.tips ? '✅' : '⬜'} 教學提示</button>
    ${G.mode === 'online-game' ? `<div class="small">房號 ${esc(G.room.code)}${G.room.isHost ? '・你是房主，離開時遊戲會暫停，回來後可以繼續' : ''}</div>` : '<div class="small">本機遊戲會自動存檔。</div>'}
    <button class="primary" id="mquit">離開遊戲</button><button id="mclose">繼續玩</button>
  </div></div></div>`;
}

function bindGame(s, me) {
  const q = sel => document.querySelectorAll(sel);
  q('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'roll2') submit({ type: 'roll', dice: 2 });
    if (a === 'roll3') submit({ type: 'roll', dice: 3 });
    if (a === 'end') { G.popup = null; scene.showHighlight(null); scene.hideDice(); submit({ type: 'endTurn' }); }
    if (a === 'hide') { G.modalHidden = true; renderGame(); }
    if (a === 'reopen') { G.modalHidden = false; renderGame(); }
  });
  q('[data-d]').forEach(b => b.onclick = () => {
    const d = b.dataset.d;
    const map = {
      buycash: { type: 'buyCity', mode: 'cash' }, buyloan: { type: 'buyCity', mode: 'loan' }, pass: { type: 'pass' },
      small: { type: 'dealSize', size: 'small' }, big: { type: 'dealSize', size: 'big' },
      dealno: { type: 'deal', accept: false }, dcash: { type: 'doodad', mode: 'cash' }, dinst: { type: 'doodad', mode: 'installment' },
      cyes: { type: 'charity', accept: true }, cno: { type: 'charity', accept: false }, oyes: { type: 'offer', accept: true }, ono: { type: 'offer', accept: false },
    };
    if (d === 'dealyes') { const l = document.getElementById('lots'); submit({ type: 'deal', accept: true, lots: l ? Math.max(1, +l.value || 1) : 1 }); }
    else submit(map[d]);
  });
  q('[data-tab]').forEach(b => b.onclick = () => { G.sheet = G.sheet === b.dataset.tab ? null : b.dataset.tab; renderGame(); });
  q('[data-chip]').forEach(b => b.onclick = () => { G.view = +b.dataset.chip; G.sheet = 'report'; renderGame(); });
  on('close', () => { G.sheet = null; G.view = null; renderGame(); });
  const who = document.getElementById('who'); if (who) who.onchange = () => { G.view = +who.value; renderGame(); };
  q('[data-buy]').forEach(b => b.onclick = () => submit({ type: 'buyStock', id: b.dataset.buy, lots: +b.dataset.lots }));
  q('[data-sell]').forEach(b => b.onclick = () => submit({ type: 'sellStock', id: b.dataset.sell, lots: +b.dataset.lots }));
  q('[data-loan]').forEach(b => b.onclick = () => submit({ type: 'loan', amount: +b.dataset.loan }));
  q('[data-pay]').forEach(b => b.onclick = () => submit({ type: 'repay', target: 'bank', amount: +b.dataset.pay }));
  q('[data-repay]').forEach(b => b.onclick = () => submit({ type: 'repay', target: b.dataset.repay }));
  q('[data-build]').forEach(b => b.onclick = () => submit({ type: 'build', tile: +b.dataset.build }));
  q('[data-sellcity]').forEach(b => b.onclick = () => confirmBox(`確定要把 ${BOARD[+b.dataset.sellcity].name} 以七折賣回銀行嗎？`, () => submit({ type: 'sellCity', tile: +b.dataset.sellcity })));
  q('[data-sellasset]').forEach(b => b.onclick = () => submit({ type: 'sellAsset', id: +b.dataset.sellasset }));
  q('[data-sellcity2]').forEach(b => b.onclick = () => submit({ type: 'sellCity', tile: +b.dataset.sellcity2 }));
  on('bk', () => confirmBox('確定要宣告破產嗎？你會退出這場遊戲。', () => submit({ type: 'bankrupt' })));
  on('popclose', () => { G.popup = null; renderGame(); });
  const pb = document.getElementById('popbg'); if (pb) pb.onclick = e => { if (e.target === pb) { G.popup = null; renderGame(); } };
  on('menu', () => { G.menu = true; renderGame(); });
  on('mclose', () => { G.menu = false; renderGame(); });
  on('mlow', () => { scene.setLowPower(!scene.lowPower); store.set('lowPower', scene.lowPower); renderGame(); });
  on('mtips', () => { G.tips = !G.tips; store.set('tips', G.tips); renderGame(); });
  on('mquit', () => { G.menu = false; if (G.mode === 'local') showHome(); else { if (G.room) store.del('lastRoom'); showHome(); } });
  on('again', () => { store.del('localSave'); showSetup('local'); });
  on('home', () => { if (G.mode === 'local') store.del('localSave'); showHome(); });
  on('lobby', async () => { const r = G.room; await r.t.remove(r.base + '/state'); await r.setStatus('lobby'); });
  const f = document.getElementById('chatf');
  if (f) { f.onsubmit = e => { e.preventDefault(); const i = document.getElementById('chatin'); G.room.sendChat(i.value); i.value = ''; }; }
}

function confirmBox(text, yes) {
  const el = document.createElement('div'); el.className = 'modal';
  el.innerHTML = `<div class="gcard"><div class="inner"><p>${esc(text)}</p><div class="acts"><button class="primary" id="cy">確定</button><button id="cn">取消</button></div></div></div>`;
  $ui.appendChild(el);
  el.querySelector('#cy').onclick = () => { el.remove(); yes(); };
  el.querySelector('#cn').onclick = () => el.remove();
}

function toast(text) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.id = 'toasts'; $ui.appendChild(box); }
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; box.appendChild(t);
  setTimeout(() => t.remove(), 2700);
}

function tickTimer() {
  const el = document.getElementById('timer'); const s = G.shown;
  if (!el || !s) return;
  const left = Math.max(0, s.settings.minutes * 60000 - (Date.now() - s.startedAt));
  const m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
  el.textContent = left > 0 ? `⏱ ${m}:${String(sec).padStart(2, '0')}` : '⏱ 最後一輪';
}
setInterval(() => { tickTimer(); if (G.mode === 'online-game' && G.room && G.room.isHost && !G.aiTimer && !G.busy) afterIdle(); }, 1000);

boot();
