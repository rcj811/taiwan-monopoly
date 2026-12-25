// 主程式：畫面切換、遊戲進行、玩家介面、連線
import { Scene3D } from './scene.js';
import { inAppName, escapeLine, showOpenOutside, LOGIN_MSG } from './inapp.js';
escapeLine();
import {
  createGame, applyAction, fmt, wan, balanceSheet, loanCapacity, cashflow, passiveIncome, totalExpenses,
  netWorth, cityToll, cityRent, buildCost, ownsRegion, STOCK_BY_ID, PLAYER_COLORS, ANYTIME,
} from './engine.js';
import { aiAction, dealHint } from './ai.js';
import { assetSaleValue, citySaleValue, maxRaise, stockCost, passiveTarget, paymentRoom, creditLimit, monthlyIncome, debtPayments, taxDue } from './engine.js';
import { SECTORS, FREQ } from './stocks.js';
import { GLOBAL_BY_ID, HAND_MAX } from './data.js';
import { BOARD, REGIONS, REGION_TILES, STOCKS, LOT, CITY_LOAN_DOWN, LOAN_RATE, MAX_LEVEL, MORT_LOAN_RATE, BIZ_LOAN_RATE, RENT_YIELD, CREDIT_MULT, DSR_MAX } from './data.js';
import * as MKT from './market.js';
import { Room, firebaseTransport, broadcastTransport, ON_CLUB, clubEmail } from './net.js';
import { initCloud } from './cloud.js';
import { takeClubData, CLUB_URL } from './club.js';
import { sfx, unlock, setMusic, setSfx, audioPrefs, setMusicVolume, setSfxVolume, setTrack, setMood, previewTrack, currentTrack, TRACKS } from './audio.js';
import { playEffects, moods, chipEmote } from './fx.js';
import { PROFESSIONS, FATES, BAIL, MORTGAGE_RATE, UNMORTGAGE_RATE, START_CASH, PASSIVE_GOAL, STATION_TILES, UTILITY_TILES } from './data.js';
import { nickAvatar } from './avatar.js';
import { joinClub } from './club-join.js';
import { yourTurn } from './your-turn.js';
document.addEventListener('pointerdown', () => unlock(), { capture: true });
document.addEventListener('click', e => { if (e.target.closest('button')) sfx.click(); }, { capture: true });
const PROF_ICON = { eng: '👷', nurse: '👩‍⚕️', teacher: '👨‍🏫', sales: '💼', manager: '🏪', driver: '🚕', doctor: '🩺', civil: '🏛️', delivery: '🛵', chef: '👨‍🍳' };
const DECK = {
  fate: { name: '命運', color: '#3f67a8' }, chance: { name: '機會', color: '#d9791b' }, invest: { name: '投資機會', color: '#2f8a57' },
  market: { name: '市場消息', color: '#7b55b0' }, doodad: { name: '消費誘惑', color: '#c9603f' },
  deal: { name: '機會', color: '#3f8f5c' }, role: { name: '職業', color: '#2d4a3e' },
};
const tileColor = t => (t.type === 'city' ? REGIONS[t.region].color : t.type === 'station' ? '#555' : '#4f8fbf');
const tileGroup = t => (t.type === 'city' ? REGIONS[t.region].name + '區' : t.type === 'station' ? '車站' : '公用事業');
function cardIcon(kind, card) {
  if (kind === 'chance' || (kind === 'fate' && ['jailFree', 'goJail', 'repairs', 'collectEach', 'payEach', 'back', 'nearestStation'].includes(card.kind))) {
    const m = { moveTo: '📍', nearestStation: '🚄', back: '↩️', goJail: '🚔', jailFree: '🔑', repairs: '🔧', payEach: '🍱', collectEach: '🎂', typhoon: '🌀', stockMove: card.pct > 0 ? '📈' : '📉', cash: card.amount > 0 ? '💰' : '💸' };
    if (m[card.kind]) return m[card.kind];
  }
  if (kind === 'fate') return { cash: card.amount > 0 ? '💰' : '💸', salaryMonths: '🧧', raise: '📈', expense: card.amount > 0 ? '🛒' : '🍱', perProperty: '🏠', scam: '⚠️', skip: '⏸️', moveTo: '🚄', allExpense: '⛽', allCash: '🎁' }[card.kind] || '🎴';
  if (kind === 'market') return { offer: '🤝', cityOffer: '🏗️', stockMove: card.pct > 0 ? '📈' : '📉', typhoon: '🌀', boom: '🏖️', rate: '🏦', repair: '🔧' }[card.kind] || '📰';
  if (kind === 'doodad') return '🛍️';
  return '🃏';
}

const $ui = document.getElementById('ui');
export const VERSION = typeof __VERSION__ !== 'undefined' ? __VERSION__ : '開發版';
{ const v = document.createElement('div'); v.className = 'version'; v.textContent = '版本 ' + VERSION; document.body.appendChild(v); }
const verNum = v => { const m = /v1\.(\d+)/.exec(v || ''); return m ? +m[1] : 0; };
// ===== 新版本提醒：定時檢查網站上的版本號 =====
let latestVersion = null;
async function checkUpdate() {
  if (VERSION === '開發版') return;
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const v = (await r.text()).trim();
    if (v && v !== VERSION && verNum(v) > verNum(VERSION)) { latestVersion = v; showUpdateBar(); }
  } catch { /* 離線時略過 */ }
}
function showUpdateBar() {
  if (document.getElementById('updbar')) return;
  const el = document.createElement('div'); el.id = 'updbar'; el.className = 'updbar';
  const playing = G.mode === 'online-game' && G.shown && G.shown.phase !== 'over';
  el.innerHTML = `<span>🆕 有新版本 ${esc(latestVersion)}${playing ? '（建議這局結束後再更新）' : ''}</span><button id="updgo">立即更新</button><button class="ghost" id="updlater">稍後</button>`;
  document.body.appendChild(el);
  el.querySelector('#updgo').onclick = () => doUpdate();
  el.querySelector('#updlater').onclick = () => { el.remove(); setTimeout(showUpdateBar, 10 * 60000); };
}
function doUpdate(rejoin) {
  try { if (rejoin) sessionStorage.setItem('tm_rejoin', JSON.stringify(rejoin)); } catch { /* 無法存取 */ }
  location.reload();
}
setInterval(checkUpdate, 3 * 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
setTimeout(checkUpdate, 5000);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem('tm_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tm_' + k, JSON.stringify(v)); } catch { /* 無法存取 */ } },
  del(k) { try { localStorage.removeItem('tm_' + k); } catch { /* 無法存取 */ } },
};
const params = new URLSearchParams(location.search);
// 邀請連結：?room=房號#pw=密碼（和西瓜棋一樣，點連結直接進房）。密碼讀完就從網址拿掉；
// 若要先跳去 Google 登入，先暫存在這個分頁，登入回來再接著進房
let INVITE = null;
{
  const code = params.get('room'); const pm = location.hash.match(/(?:^#|&)pw=([^&]*)/);
  if (code) INVITE = { code, pw: pm ? decodeURIComponent(pm[1]) : '' };
  if (pm) { try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 無法改網址 */ } }
  if (!INVITE) { try { INVITE = JSON.parse(sessionStorage.getItem('tm_invite') || 'null'); } catch { /* 無法存取 */ } }
  try { sessionStorage.removeItem('tm_invite'); } catch { /* 無法存取 */ }
  if (INVITE) { try { sessionStorage.setItem('tm_invite', JSON.stringify(INVITE)); } catch { /* 無法存取 */ } }
}
function dropInvite() {
  INVITE = null; try { sessionStorage.removeItem('tm_invite'); } catch { /* 無法存取 */ }
  const q = new URLSearchParams(location.search); if (!q.has('room')) return;
  q.delete('room'); const qs = q.toString();
  try { history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash); } catch { /* 無法改網址 */ }
}
const inviteLink = (code, pw) => `${location.origin}${location.pathname}?room=${code}${pw ? '#pw=' + encodeURIComponent(pw) : ''}`;
// 複製或分享邀請（手機有分享選單就用，例如 LINE）
async function shareInvite(code, pw, native) {
  const text = `一起來玩台灣大富翁！點連結直接進房：\n${inviteLink(code, pw)}\n（房號 ${code}${pw ? '・密碼 ' + pw : ''}）`;
  if (native && navigator.share) { try { await navigator.share({ title: '台灣大富翁', text }); return; } catch { /* 取消分享 */ } }
  try { await navigator.clipboard.writeText(text); toast('✅ 邀請連結已複製，貼給朋友吧！'); }
  catch { toast(`無法自動複製，請把房號 ${code}${pw ? '、密碼 ' + pw : ''} 告訴朋友`); }
}
const LEVEL_NAME = { easy: '簡單', normal: '普通', hard: '困難' };
const clone = o => JSON.parse(JSON.stringify(o));
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 落後（還有排隊中的狀態）或分頁在背景時，跳過等待，直接追上最新進度
const nap = ms => (G.fast ? Promise.resolve() : sleep(ms));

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
  scene.onTileClick = tile => { if (G.shown && BOARD[tile].price) { G.popup = tile; renderGame(); } };
  document.getElementById('loading').remove();
  // 首頁背景：放一個示範盤面
  scene.sync(createGame({}, [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }], 1, 0));
  Room.version = VERSION;
  let rejoin = null; try { rejoin = JSON.parse(sessionStorage.getItem('tm_rejoin') || 'null'); sessionStorage.removeItem('tm_rejoin'); } catch { /* 無法存取 */ }
  $ui.innerHTML = '<div class="screen"><div class="card stack"><div class="title">台灣大富翁</div><div class="sub">連線中…</div></div></div>';
  initCloud(params.get('net') === 'local').then(async c => {
    G.cloud = c;
    await useClub(c);
    if (c.user) recordLoginOnce();
    route(rejoin);
  }).catch(e => {
    console.error(e);
    $ui.innerHTML = `<div class="screen"><div class="card stack"><div class="title">台灣大富翁</div><div class="err">無法連線到伺服器，請確認網路後重新整理。</div><button class="primary" onclick="location.reload()">重新整理</button></div></div>`;
  });
}
// 從桌遊俱樂部進來：帶入暱稱，並用大廳交過來的 Google 憑證自動登入
async function useClub(c) {
  const club = takeClubData(); if (!club) return;
  if (club.n) store.set('name', String(club.n).slice(0, 12));
  // 安全：不接受網址帶來的登入憑證（別人可以做一個連結，讓你被登入成他的帳號）；只讀暱稱
}
function route(rejoin) {
  if (location.hash === '#admin') { showAdmin(); return; }
  if (!G.cloud.user) { showLogin(rejoin); return; }
  if (rejoin) { showHome(); doJoin(rejoin.code, rejoin.password, store.get('name', '玩家')); return; }
  if (INVITE) {   // 點邀請連結進來：有密碼又有暱稱就直接進房，否則先填
    const v = INVITE;
    if (v.pw && store.get('name', '')) { showConnecting(`正在進入房間 ${v.code}…`); doJoin(v.code, v.pw, store.get('name'), true); }
    else showJoin(v.code, v.pw);
    return;
  }
  autoResume();
}
// 重新整理或重開網頁：上次的房間還在就自動回去（和西瓜棋一樣）
async function autoResume() {
  const last = store.get('lastRoom', null);
  if (!last || !last.password) { showHome(); return; }
  showConnecting(`正在回到房間 ${last.code}…`);
  try {
    const t = await transport();
    if (await Room.alive(t, last.code)) { await doJoin(last.code, last.password, store.get('name', '玩家'), true); return; }
  } catch { /* 回不去就回首頁 */ }
  store.del('lastRoom'); showHome();
}
function showConnecting(text) {
  $ui.innerHTML = `<div class="screen"><div class="card stack"><div class="title">台灣大富翁</div><div class="sub">${esc(text)}</div><button class="ghost" id="cancelc">取消，回首頁</button></div></div>`;
  on('cancelc', () => { G.cancelJoin = true; dropInvite(); store.del('lastRoom'); showHome(); });
}
window.addEventListener('hashchange', () => { if (G.cloud && location.hash === '#admin' && !(G.mode === 'online-game' || (G.mode === 'local' && G.shown && G.shown.phase !== 'over'))) route(); });
function recordLoginOnce() {
  try { if (sessionStorage.getItem('tm_login_rec') === G.cloud.user.uid) return; sessionStorage.setItem('tm_login_rec', G.cloud.user.uid); } catch { /* 無法存取 */ }
  G.cloud.recordLogin(store.get('name', '')).catch(e => console.warn('recordLogin', e));
}
const inApp = !!inAppName();
// ======================= 登入 =======================
function showLogin(rejoin) {
  // 在桌遊俱樂部網站：大廳已經登入的話，按鈕直接用同一個帳號（大廳通常已經幫忙登入好，不會看到這頁）
  if (ON_CLUB && G.clubEmail === undefined) { G.clubEmail = ''; clubEmail().then(e => { G.clubEmail = e; if (e && document.getElementById('glogin')) showLogin(rejoin); }); }
  const hint = G.clubEmail || '';
  $ui.innerHTML = `<div class="screen"><div class="card stack">
    <div class="title">台灣大富翁</div>
    <div class="sub">現金流 × 買地收租・學會看懂資產負債表</div>
    <p style="margin:4px 0">請先用 Google 帳號登入再開始玩。登入只用來記錄你玩過幾局和你的留言，不會公開你的 Email。</p>
    <button class="primary gbtn" id="glogin"><span class="g">G</span> ${hint ? '用大廳的帳號繼續' : '使用 Google 帳號登入'}</button>
    ${hint ? `<div class="small" style="text-align:center">${esc(hint)}</div>` : ''}
    ${inApp ? '<div class="err">你現在是在「${esc(inAppName())}」App 裡面開啟，Google 不允許在這裡登入。請改用 Safari／Chrome 開啟。</div>' : ''}
    ${G.clubErr ? `<div class="err">${esc(G.clubErr)}</div>` : ''}
    <div class="err" id="err"></div>
    <div class="small" style="text-align:center">版本 ${esc(VERSION)}</div>
  </div></div>`;
  if (inApp) setTimeout(showOpenOutside, 300);
  on('glogin', async () => {
    const b = document.getElementById('glogin'); b.disabled = true;
    try {
      await G.cloud.signIn(hint);
      if (!G.cloud.user) return; // 改用整頁跳轉登入，回來後會自動進入
      if (!store.get('name', '')) store.set('name', G.cloud.user.name.slice(0, 12));
      recordLoginOnce(); route(rejoin);
    } catch (e) {
      console.error(e); b.disabled = false;
      const m = { ...LOGIN_MSG, 'auth/popup-closed-by-user': '登入視窗被關掉了，請再試一次', 'auth/network-request-failed': '網路連線失敗，請再試一次', 'auth/operation-not-allowed': '伺服器還沒開啟 Google 登入，請通知管理員', 'auth/unauthorized-domain': '這個網址還沒被允許登入，請通知管理員' }[e.code];
      document.getElementById('err').textContent = m || ('登入失敗：' + (e.code || e.message || e));
    }
  });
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
  setMood('home');
  if (!G.cloud || !G.cloud.user) { leaveRoom(); if (G.cloud) showLogin(); return; }
  leaveRoom();
  G.mode = null; G.state = null; G.shown = null;
  const name = defaultName();
  const last = store.get('lastRoom', null);
  // 本機遊戲離開超過 10 分鐘就不再保留「繼續上次的遊戲」
  if (store.get('localSave', null) && Date.now() - store.get('localSaveAt', 0) > LEAVE_MS) { store.del('localSave'); store.del('localSaveAt'); }
  const hasSave = !!store.get('localSave', null);
  const u = G.cloud.user;
  $ui.innerHTML = `<div class="screen"><div class="card stack">
    <div class="userbar"><span class="av nickav" id="myav"></span><span class="un"></span><button class="ghost sm" id="admin" style="display:none">🛠 後台</button><button class="ghost sm" id="logout">登出</button></div>
    <div class="title">台灣大富翁</div>
    <div class="sub">現金流 × 買地收租・學會看懂資產負債表</div>
    <div><label for="nm">你的暱稱（可以自己改）</label><input id="nm" maxlength="12" value="${esc(name)}"></div>
    ${hasSave ? '<button class="green" id="resume">繼續上次的本機遊戲</button>' : ''}
    <button class="primary" id="local">本機遊戲（同一台輪流玩／對電腦）</button>
    <div class="row"><button id="create">建立房間</button><button id="join">加入房間</button></div>
    ${last ? `<button class="ghost" id="rejoin" style="visibility:hidden">回到上次的房間 ${esc(last.code)}</button>` : ''}
    <div class="row"><button class="ghost" id="haudio">🎵 音樂與音效</button><button class="ghost" id="fb">💬 留言評分・建議</button></div>
    <button class="ghost" id="club">🎲 回桌遊俱樂部（更多遊戲）</button>
    <div class="err" id="err"></div>
    <div class="small" style="text-align:center">版本 ${esc(VERSION)}</div>
    <div class="small">玩法：照大富翁規則買地、蓋房、收過路費，再加上真實生活的薪水、支出和投資。每月被動收入最先達到自己薪水好幾倍（財富自由）的人獲勝！</div>
  </div></div>`;
  const paintAv = () => { const el = document.getElementById('myav'), n = document.getElementById('nm').value.trim() || name, av = nickAvatar(n); el.textContent = av.text; el.style.background = av.color; el.title = n; el.classList.toggle('two', [...av.text].length > 1); };
  paintAv(); document.getElementById('nm').addEventListener('input', paintAv);
  const nm = () => { const v = document.getElementById('nm').value.trim(); if (!v) { document.getElementById('err').textContent = '請先輸入暱稱'; return null; } store.set('name', v); return v; };
  on('local', () => { if (nm()) showSetup('local'); });
  on('create', () => { if (nm()) showSetup('online'); });
  on('join', () => { if (nm()) showJoin(''); });
  on('resume', () => { const s = store.get('localSave', null); if (s) startLocal(s); });
  on('fb', () => openFeedback());
  on('club', () => { location.href = CLUB_URL; });
  on('haudio', () => openAudio());
  on('logout', async () => { if (!confirm('確定要登出嗎？')) return; await G.cloud.signOut(); try { sessionStorage.removeItem('tm_login_rec'); } catch { /* 無法存取 */ } G.transport = null; showLogin(); });
  on('admin', () => { location.hash = '#admin'; });
  G.cloud.adminUid().then(a => { const b = document.getElementById('admin'); if (b && a && a === u.uid) b.style.display = ''; }).catch(() => {});
  if (last) (async () => {
    try {
      const t = await transport(); const ok = await Room.alive(t, last.code);
      const b = document.getElementById('rejoin');
      if (!ok) { store.del('lastRoom'); if (b) b.remove(); } else if (b) b.style.visibility = 'visible';
      Room.cleanup(t);
    } catch { const b = document.getElementById('rejoin'); if (b) b.remove(); }
  })();
  on('rejoin', async () => { const n = nm(); if (!n) return; const l = store.get('lastRoom'); await doJoin(l.code, l.password, n); });
}
function on(id, fn) { const el = document.getElementById(id); if (el) el.onclick = fn; }

// ======================= 設定 =======================
const TARGETS = [4000000, 5000000, 6000000, 8000000];
const LEAVE_MS = 10 * 60000;   // 離開超過 10 分鐘：本機存檔與連線房間都不再保留
const SETUP_DEFAULT = { count: 4, winMode: 'freedom', target: 5000000, minutes: 60, freeMult: 1, lapMonths: 3 };
const MULTS = [1, 2, 3, 4, 5];
// 模擬（4 個普通電腦）得到的大約回合數：[一圈一個月, 一圈一季]
const MULT_EST2 = { 1: ['約 130', '約 85'], 2: ['常打到 200 回合上限', '約 160'], 3: ['常打到 200 回合上限', '常打到 200 回合上限'], 4: ['常打到 200 回合上限', '常打到 200 回合上限'], 5: ['常打到 200 回合上限', '常打到 200 回合上限'] };
const MULT_EST = { 2: '約 90～200 回合', 3: '約 140 回合以上', 4: '很長，常打到 200 回合上限', 5: '非常長，常打到 200 回合上限' };
function showSetup(kind) {
  const me = store.get('name', '玩家');
  const cfg = { ...SETUP_DEFAULT, ...store.get('setup', {}) };
  if (!TARGETS.includes(cfg.target)) cfg.target = SETUP_DEFAULT.target;   // 舊版的目標金額已不適用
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
      ${winSettingsHTML(cfg, false, kind !== 'local')}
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
      store.set('setup', { count: cfg.count, winMode: cfg.winMode, target: cfg.target, minutes: cfg.minutes, freeMult: cfg.freeMult, lapMonths: cfg.lapMonths, rollSec: cfg.rollSec });
      const settings = { winMode: cfg.winMode, target: cfg.target, minutes: cfg.minutes, freeMult: cfg.freeMult, lapMonths: cfg.lapMonths || 1, rollSec: kind === 'local' ? 5 : clampRoll(cfg.rollSec), liveMarket: true };
      const list = seats.slice(0, cfg.count);
      if (kind === 'local') {
        let ai = 0;
        const players = list.map((s, i) => s.type === 'human' ? { name: (s.name || '').trim() || (i === 0 ? me : '玩家' + (i + 1)) } : { name: '電腦' + (++ai), ai: s.type });
        const st = createGame(settings, players, Date.now() & 0x7fffffff);
        startLocal(st);
        recordGameStart(st, 'local');
      } else {
        const pw = document.getElementById('pw').value.trim();
        if (pw.length < 4) { document.getElementById('err').textContent = '密碼至少 4 個字'; return; }
        const btn = document.getElementById('go'); btn.disabled = true; btn.textContent = '建立中…';
        try {
          const t = await transport(); Room.cleanup(t);
          const room = await Room.create(t, me, pw, settings, list.map(s => s.type === 'open' ? { type: 'open' } : { type: 'ai', level: s.type }));
          store.set('lastRoom', { code: room.code, password: pw });
          G.password = pw; enterRoom(room);
        } catch (e) { console.error(e); document.getElementById('err').textContent = '建立失敗：' + (e.message || e); btn.disabled = false; btn.textContent = '建立房間'; }
      }
    });
  };
  draw();
}

function winSettingsHTML(cfg, disabled = false, online = false) {
  const d = disabled ? 'disabled' : ''; const rs = clampRoll(cfg.rollSec);
  return `${online ? `<label>自動擲骰秒數：<b id="rollsecv">${rs} 秒</b></label><input type="range" class="vol" id="rollsec" min="5" max="120" step="5" value="${rs}" style="--v:${(rs - 5) / 115 * 100}%" ${d} aria-label="自動擲骰秒數"><div class="small">輪到的人超過這個秒數沒擲骰，會自動幫他擲（5～120 秒）。</div>` : ''}<label>勝利條件</label>
    <div class="seg" id="wm">${[['freedom', '財富自由'], ['netWorth', '目標資產'], ['time', '限時']].map(([k, l]) => `<button ${d} data-m="${k}" class="${cfg.winMode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <label>時間速度</label><div class="seg" id="lap">${[[1, '一圈＝一個月'], [3, '一圈＝一季（3 個月）']].map(([v, l]) => `<button ${d} data-l="${v}" class="${(cfg.lapMonths || 1) === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="small">${(cfg.lapMonths || 1) === 3 ? '每經過起點領 3 個月的薪水、租金、股利，也付 3 個月的支出和利息：金額照真實，時間走得比較快。' : '每經過起點領 1 個月的現金流。'}</div>
    ${cfg.winMode === 'freedom' ? `<label>每月被動收入要達到薪水的幾倍</label><div class="seg" id="mult">${MULTS.map(v => `<button ${d} data-x="${v}" class="${(cfg.freeMult || 1) === v ? 'on' : ''}">${v} 倍</button>`).join('')}</div>` : ''}
    ${cfg.winMode === 'netWorth' ? `<label>淨資產先達到</label><select id="target" ${d}>${TARGETS.map(v => `<option value="${v}" ${cfg.target === v ? 'selected' : ''}>${wan(v)}</option>`).join('')}</select>` : ''}
    ${cfg.winMode === 'time' ? `<label>遊戲時間（時間到時淨資產最高的人贏）</label><select id="minutes" ${d}>${[15, 30, 60, 90, 120, 180].map(v => `<option value="${v}" ${cfg.minutes === v ? 'selected' : ''}>${v >= 60 ? v / 60 + ' 小時' : v + ' 分鐘'}</option>`).join('')}</select>` : ''}
    <div class="small">${cfg.winMode === 'freedom' ? `每月被動收入（地產租金、投資收入、股利）最先達到自己薪水 ${cfg.freeMult || 1} 倍的人獲勝。例如月薪 5 萬，被動收入要 ${(cfg.freeMult || 1) * 5} 萬。預估 ${MULT_EST2[cfg.freeMult || 1][(cfg.lapMonths || 1) === 3 ? 1 : 0]} 回合（照真實報酬率，倍數越高越久）。` : cfg.winMode === 'netWorth' ? '淨資產 = 現金 + 地產 + 投資 + 股票 − 負債，不含自住房和車子。' : '時間到時會把這一輪玩完再結算，淨資產最高的人獲勝。'}其他人都破產時，剩下的人直接獲勝。</div>`;
}
function bindWinSettings(cfg, redraw) {
  document.querySelectorAll('#wm button').forEach(b => { b.onclick = () => { cfg.winMode = b.dataset.m; redraw(); }; });
  document.querySelectorAll('#mult button').forEach(b => { b.onclick = () => { cfg.freeMult = +b.dataset.x; redraw(); }; });
  document.querySelectorAll('#lap button').forEach(b => { b.onclick = () => { cfg.lapMonths = +b.dataset.l; redraw(); }; });
  const t = document.getElementById('target'); if (t) t.onchange = () => { cfg.target = +t.value; };
  const m = document.getElementById('minutes'); if (m) m.onchange = () => { cfg.minutes = +m.value; };
  const r = document.getElementById('rollsec');
  if (r) { r.oninput = () => { document.getElementById('rollsecv').textContent = r.value + ' 秒'; r.style.setProperty('--v', (r.value - 5) / 115 * 100 + '%'); }; r.onchange = () => { cfg.rollSec = clampRoll(r.value); redraw(); }; }
}
// 自動擲骰秒數：連線房間可設定 5～120 秒，其他一律 5 秒
function clampRoll(v) { return Math.max(5, Math.min(120, Math.round((+v || 5) / 5) * 5)); }
const rollSecs = s => clampRoll(s && s.settings && s.settings.rollSec);

// ======================= 加入房間 =======================
function showJoin(code, pw0 = '') {
  $ui.innerHTML = `<div class="screen"><div class="card stack">
    <h2>加入房間</h2>
    <div><label for="nm">你的暱稱（可以自己改）</label><input id="nm" maxlength="12" value="${esc(defaultName())}"></div>
    <div><label for="code">房號</label><input id="code" inputmode="numeric" maxlength="6" value="${esc(code)}" placeholder="6 位數字"></div>
    <div><label for="pw">密碼</label><input id="pw" maxlength="12" value="${esc(pw0)}"></div>
    <div class="err" id="err"></div>
    <div class="row"><button class="ghost" id="back">返回</button><button class="primary" id="go">加入</button></div>
  </div></div>`;
  on('back', () => { dropInvite(); showHome(); });
  on('go', async () => {
    const nmEl = document.getElementById('nm');
    if (nmEl) { if (!nmEl.value.trim()) { document.getElementById('err').textContent = '請輸入暱稱'; return; } store.set('name', nmEl.value.trim()); }
    await doJoin(document.getElementById('code').value, document.getElementById('pw').value.trim(), store.get('name'));
  });
}
async function doJoin(code, pw, name, auto = false) {
  const err = document.getElementById('err'); G.cancelJoin = false;
  try {
    if (err) err.textContent = '連線中…';
    const t = await transport();
    const room = await Room.join(t, code, pw, name);
    if (G.cancelJoin) { room.leave(); return; }
    store.set('lastRoom', { code: room.code, password: pw });
    G.password = pw; dropInvite(); enterRoom(room);
  } catch (e) {
    console.error(e);
    if (auto) { const v = INVITE; if (v) { showJoin(v.code, v.pw); const e2 = document.getElementById('err'); if (e2) e2.textContent = e.message || '加入失敗'; } else { store.del('lastRoom'); showHome(); toast('上次的房間已經不在了'); } return; }
    if (err) err.textContent = e.message || '加入失敗'; else showHome();
  }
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
  const onCh = what => {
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
    if (what === 'meta' && !room.meta && room.listeners.size) { toast('這個房間已經關閉了'); store.del('lastRoom'); showHome(); return; }
    if (room.meta && room.meta.status === 'playing' && room.state) {
      if (G.mode !== 'online-game') startOnlineGame();
      else if (what === 'state' && !room.isHost) receiveState(room.state);
      else if (what === 'chat' && G.sheet === 'chat') renderGame();
      else if (what === 'members' || (what === 'hist' && G.sheet === 'stock')) renderGame();
    } else if (G.mode !== 'online-game' || (room.meta && room.meta.status === 'lobby')) {
      if (G.mode === 'online-game') { G.mode = 'online'; G.state = null; G.shown = null; }
      renderLobby();
    }
  };
  room.onChange(onCh);
  renderLobby();
  // 進房時資料可能已經先到了（在開始監聽之前），主動處理一次，免得卡在等待畫面
  if (room.meta) onCh('meta');
}
function renderConn() {
  let el = document.getElementById('connbar');
  const down = G.room && G.room.connected === false;
  if (!down) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'connbar'; el.className = 'connbar'; document.body.appendChild(el); }
  el.textContent = '連線中斷，正在重新連線…（這段時間由電腦代打）';
}
function leaveRoom() { hideTicker(); if (G.room) { G.room.leave(); G.room = null; } clearTimeout(G.aiTimer); }

function renderLobby() {
  const r = G.room; if (!r || !r.meta) { $ui.innerHTML = '<div class="screen"><div class="card">連線中…</div></div>'; return; }
  const host = r.isHost; const cfg = { ...r.meta.settings };
  const meSeat = r.seats.findIndex(s => s.uid === r.uid);
  const humans = r.seats.filter(s => s.type === 'human');
  const allReady = humans.every(s => s.uid === r.meta.hostUid || (r.members[s.uid] && r.members[s.uid].ready));
  const hostVer = (r.members[r.meta.hostUid] && r.members[r.meta.hostUid].ver) || r.meta.ver || '';
  const badVer = humans.filter(s => r.members[s.uid] && r.members[s.uid].ver !== hostVer);
  const myVer = VERSION; const iAmOld = !host && myVer !== hostVer && verNum(myVer) < verNum(hostVer); const hostOld = myVer !== hostVer && verNum(hostVer) < verNum(myVer);
  $ui.innerHTML = `<div class="screen"><div class="card">
    <div class="small" style="text-align:center">房號</div>
    <div class="code num">${esc(r.code)}</div>
    ${G.password ? `<div class="small" style="text-align:center">密碼：<b>${esc(G.password)}</b></div>` : ''}
    <div class="row"><button id="copy">📋 複製邀請連結</button>${navigator.share ? '<button id="share">📤 分享</button>' : ''}</div>
    <div class="small" style="text-align:center">朋友點連結就能直接進房，不用自己輸入房號和密碼</div>
    <label for="rn">你的暱稱</label><div class="row"><input id="rn" maxlength="12" value="${esc(r.name)}"><button class="mini" id="rnbtn" style="flex:0 0 auto">改名</button></div>
    <label>座位（${r.seats.length} 人）</label>
    ${r.seats.map((s, i) => {
      const m = s.uid && r.members[s.uid];
      const vbad = m && m.ver !== hostVer;
      const label = s.type === 'human' ? `${esc(s.name)}${s.uid === r.meta.hostUid ? '（房主）' : ''}${s.uid === r.uid ? '（你）' : ''}<span class="online ${m && m.online ? '' : 'offline'}"></span>${m && m.ready && s.uid !== r.meta.hostUid ? ' ✅' : ''}<div class="small ${vbad ? 'neg' : ''}">版本 ${esc(m && m.ver ? m.ver.split('・')[0] : '?')}${vbad ? '（和房主不同，需要更新）' : ''}</div>` : s.type === 'open' ? '<span class="small">等待朋友加入…</span>' : `電腦・${LEVEL_NAME[s.level]}`;
      const ctl = host && i > 0 ? `<select data-seat="${i}"><option value="open">開放</option><option value="easy">電腦簡單</option><option value="normal">電腦普通</option><option value="hard">電腦困難</option>${s.type === 'human' ? '<option value="keep" selected>保留</option>' : ''}</select>` : '';
      return `<div class="lobbyseat"><span class="dot" style="background:${PLAYER_COLORS[i]}"></span><div>${label}</div>${ctl}</div>`;
    }).join('')}
    ${host ? `<div class="row" style="margin-top:8px"><button class="mini" id="addseat" ${r.seats.length >= 6 ? 'disabled' : ''}>＋ 座位</button><button class="mini" id="delseat" ${r.seats.length <= 2 ? 'disabled' : ''}>－ 座位</button></div>` : ''}
    ${winSettingsHTML(cfg, !host, true)}
    ${iAmOld ? `<div class="hint">你的版本比房主舊，請先更新才能一起玩。<div class="row" style="margin-top:6px"><button class="primary" id="verupd">更新並回到房間</button></div></div>` : ''}
    ${hostOld ? `<div class="hint">房主的版本比你舊，請房主重新整理網頁更新（你不用動）。</div>` : ''}
    ${host && badVer.length ? `<div class="hint">${badVer.map(s => esc(s.name)).join('、')} 的版本和你不同，請他們按「更新並回到房間」，大家版本一樣才能開始。</div>` : ''}
    ${host && latestVersion ? `<div class="hint">有新版本 ${esc(latestVersion)}，建議先按右上角提醒更新，再邀請大家。</div>` : ''}
    <div class="err" id="err"></div>
    <div class="row">
      <button class="ghost" id="leave">離開</button>
      ${host ? `<button class="primary" id="start" ${allReady && !badVer.length ? '' : 'disabled'}>${badVer.length ? '等大家更新版本' : allReady ? '開始遊戲' : '等大家按準備'}</button>`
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
  on('copy', () => shareInvite(r.code, G.password, false));
  on('share', () => shareInvite(r.code, G.password, true));
  on('rnbtn', async () => { const v = document.getElementById('rn').value.trim(); if (v) { store.set('name', v); await r.rename(v); toast('暱稱已更新'); } });
  on('verupd', () => doUpdate({ code: r.code, password: G.password || (store.get('lastRoom') || {}).password }));
  on('ready', () => r.setReady(!(r.members[r.uid] && r.members[r.uid].ready)));
  on('leave', () => { store.del('lastRoom'); showHome(); });
  on('start', async () => {
    let ai = 0;
    const players = r.seats.map(s => s.type === 'human' ? { name: s.name, uid: s.uid } : { name: '電腦' + (++ai), ai: s.type === 'ai' ? s.level : 'normal' });
    const st = createGame({ freeMult: 1, lapMonths: 1, ...r.meta.settings, liveMarket: true }, players, Date.now() & 0x7fffffff, Date.now());   // 舊房間沒設定倍數就用 2 倍
    const b = document.getElementById('start'); if (b) { b.disabled = true; b.textContent = '開始中…'; }
    try { await r.writeState(st); await r.setStatus('playing'); }
    catch (e) { console.error(e); toast('開始失敗：' + (e.code || e.message || e) + '，請再按一次'); renderLobby(); }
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
      if (seat >= 0 && (seat === G.state.cur || ANYTIME.has(a.type))) doApply(seat, a);
    });
  }
  recordGameStart(r.state, 'online');
  present(r.state, true).then(() => afterIdle());
}
// ===== 遊玩紀錄：每一局開始和結束各記一次（每台裝置只記自己） =====
// 用每局固定不變的 gameId 對應紀錄（舊存檔沒有 gameId 就用亂數種子）
const gameKey = s => String(s.gameId || s.rng0 || s.startedAt);
function recordGameStart(s, mode) {
  if (!G.cloud || !G.cloud.user || !s || s.phase === 'over') return;
  const key = gameKey(s);
  const recs = store.get('gameRecs', {});
  if (recs[key]) return;
  const humans = s.players.filter(p => !p.ai).length;
  G.cloud.gameStart({ mode, humans, ais: s.players.length - humans, winMode: s.settings.winMode, ver: VERSION })
    .then(id => { if (!id) return; const r = store.get('gameRecs', {}); r[key] = { id }; const ks = Object.keys(r); if (ks.length > 20) delete r[ks[0]]; store.set('gameRecs', r); })
    .catch(e => console.warn('gameStart', e));
  recs[key] = { id: null }; store.set('gameRecs', recs);
}
// 每進入新的一輪就更新一次進度：中途離開的局也看得到玩到第幾輪、玩了多久
function recordGameProgress(s) {
  if (!G.cloud || !G.cloud.user || s.phase === 'over') return;
  const r = store.get('gameRecs', {})[gameKey(s)];
  if (!r || !r.id || r.done || r.round === s.round) return;
  const recs = store.get('gameRecs', {}); recs[gameKey(s)].round = s.round; store.set('gameRecs', recs);
  G.cloud.gameProgress(r.id, { rounds: s.round }).catch(e => console.warn('gameProgress', e));
}
function recordGameEnd(s) {
  if (!G.cloud || !G.cloud.user) return;
  const recs = store.get('gameRecs', {}); const r = recs[gameKey(s)];
  if (!r || !r.id || r.done) return;
  r.done = true; store.set('gameRecs', recs);
  const won = [...G.mySeats].includes(s.winner);
  const w = s.players[s.winner] || {};
  G.cloud.gameEnd(r.id, { rounds: s.round, won, winner: w.name || '', reason: s.winReason || '', months: s.month || 0 }).catch(e => console.warn('gameEnd', e));
  offerClubShare({ mode: G.mode === 'online-game' ? 'online' : 'ai', won });
}
// 玩完跳出桌遊俱樂部的「邀朋友一起來玩」分享卡（從大廳網站載入，各遊戲共用同一個）
function offerClubShare(info) {
  const url = 'https://rcj-boardgame-club.web.app/club-share.js';
  import(url).then(m => m.offerShare('monopoly', info, 2600)).catch(e => console.warn('share', e));
}
const CARD_SECONDS = 10, DECIDE_SECONDS = 30, ROLL_SECONDS = 5, AUTO_END_MS = 2200;
const isHostLike = () => G.mode === 'local' || (G.mode === 'online-game' && G.room && G.room.isHost);

function doApply(seat, action) {
  const ns = clone(G.state);
  const err = applyAction(ns, seat, action, Date.now());
  if (err) { if (G.mySeats.has(seat) && !ns.players[seat].ai) toast(err); return false; }
  const prev = G.state; G.state = ns; tradeAck(prev, ns);
  if (G.mode === 'local') { store.set('localSave', ns.phase === 'over' ? null : ns); store.set('localSaveAt', Date.now()); }
  if (G.mode === 'online-game') G.room.writeState(ns);
  enqueue(ns);
  return true;
}
function submit(action, seat) {
  const s = G.state; if (!s) return;
  seat = seat ?? s.cur;
  if (!G.mySeats.has(seat)) return;
  const anytime = ANYTIME.has(action.type);
  if (anytime) {   // 下單後立刻有反應；6 秒內沒成交就提醒
    const tag = G.pendingTrade = { t: Date.now() };
    setTimeout(() => { if (G.pendingTrade === tag) { G.pendingTrade = null; toast('⚠️ 還沒收到成交回覆，請確認網路後再試一次'); renderGame(); } }, 6000);
  }
  if (isHostLike()) { if (!doApply(seat, action) && anytime) G.pendingTrade = null; }
  else { G.room.sendAction(action); if (!anytime) { G.waiting = true; renderGame(); } else { toast(action.type.endsWith('Stock') ? '📨 下單中…' : '📨 送出中…', 1500); renderGame(); } }
}
function receiveState(s) { const prev = G.state; G.state = s; G.waiting = false; tradeAck(prev, s); enqueue(s); }
// 股票成交回報：一收到新狀態就馬上告訴你成交了，並更新股市畫面（不等前面的動畫）
function tradeAck(prev, ns) {
  if (!prev || !ns || !ns.log || prev.gameId !== ns.gameId) return;
  const fresh = ns.log.filter(e => e.n > (prev.logN || 0));   // 用紀錄編號找出新的紀錄（內容一樣的兩筆也分得出來）
  const mine = fresh.filter(e => G.mySeats.has(e.p) && (/^📈|^📉/.test(e.t) || G.pendingTrade));
  if (!mine.length) return;
  G.pendingTrade = null; G.ackSeq = ns.seq;   // 這一步已經有回報，畫面不再重複顯示金額
  for (const e of mine) toast((/^📈|^📉/.test(e.t) ? '✅ 成交！' : '✅ ') + e.t.replace(/^\S+ (?=[^：]+：)/u, '').replace(/^[^：]+：/, ''), 4200);
  if (G.busy) renderGame();
}
function enqueue(s) { G.queue.push(s); pump(); }
async function pump() {
  if (G.busy) return; G.busy = true;
  while (G.queue.length) {
    const s = G.queue.shift();
    if (G.shown && s.seq <= G.shown.seq && s.seq !== 0) continue;
    G.fast = scene.fast = G.queue.length > 0 || document.hidden;
    try { await present(s, false); } finally { G.fast = scene.fast = false; }
  }
  G.busy = false; renderGame(); afterIdle();
}

async function present(s, instant) {
  if (!instant && G.shown) {
    const anims = s.fx.filter(e => e.t === 'roll' || e.t === 'move');
    if (anims.length) { G.modalHidden = true; renderGame(true); }
    for (const e of anims) {
      if (e.t === 'roll') { scene.focusOn(e.from); sfx.diceShake(); await scene.rollDice(e.dice, k => sfx.diceHit(1 / k)); sfx.diceHit(0.3); await nap(250); }
      else {
        scene.sync(G.shown, new Set([e.p]));
        await scene.moveToken(e.p, e.from, e.steps, s.players.length, () => sfx.step());
        scene.showHighlight(e.to);
      }
    }
    const cardFx = s.fx.find(e => e.t === 'card');
    if (cardFx) { sfx.card(); await scene.drawCard(cardFx.deck); }
    if (s.fx.some(e => e.t === 'investWin')) sfx.good();
    if (s.fx.some(e => e.t === 'investLose')) sfx.bad();
    if (s.fx.some(e => e.t === 'role')) sfx.role();
    if (s.fx.some(e => e.t === 'buy')) sfx.buy();
    if (s.fx.some(e => e.t === 'build')) sfx.build();
    if (s.fx.some(e => e.t === 'bankrupt')) sfx.bankrupt();
    if (s.fx.some(e => e.t === 'global')) { sfx.card(); setTimeout(() => (s.fx.some(e => e.t === 'global' && ['crash', 'disaster', 'equalPoor', 'inflation'].includes(e.gid)) ? sfx.bad() : sfx.good()), 500); }
    if (s.fx.some(e => e.t === 'win')) sfx.win(); else if (s.fx.some(e => e.t === 'free')) sfx.good();
    const myDelta = s.fx.filter(e => e.t === 'cash').reduce((t, e) => t + e.d, 0);
    if (!s.fx.some(e => e.t === 'buy' || e.t === 'build')) { if (myDelta > 0) sfx.coin(); else if (myDelta < 0) sfx.pay(); }
    if (s.fx.some(e => e.t === 'toll' || e.t === 'tax')) sfx.pay();
    if (s.fx.some(e => e.t === 'jail')) sfx.bad();
    const fxWait = playEffects(s, s.fx.filter(e => ['toll', 'tax', 'payday', 'buy', 'build', 'investWin', 'investLose', 'jail', 'bankrupt', 'free', 'global'].includes(e.t)));
    G.fxWait = fxWait;
    G.pendingMoods = moods(s, s.fx);
    if (G.shown && G.shown.cur !== s.cur && G.mySeats.has(s.cur) && !s.players[s.cur].ai) sfx.turn();
  }
  // 倒數只在換人、換階段、棋子移動（例如擲出相同點數再擲一次）時重新計時；
  // 中間買股票、借錢、抵押等操作不會讓倒數重來
  const pk = s.pending ? `${s.pending.kind}:${s.pending.tile ?? ''}` : '';
  const phaseKey = `${s.gameId}|${s.round}|${s.cur}|${s.phase}|${s.players[s.cur] ? s.players[s.cur].pos : ''}|${pk}`;
  if (G.phaseKey !== phaseKey) { G.phaseKey = phaseKey; G.phaseSince = Date.now(); }
  G.shown = s; G.modalHidden = false; G.hold = false;
  // 輪到你擲骰：畫面中間大大的提醒（同一個人的同一輪只跳一次；同一台多人玩時寫出是誰）
  if ((s.phase === 'roll' || s.phase === 'role') && G.mySeats.has(s.cur) && s.players[s.cur] && !s.players[s.cur].ai && !s.players[s.cur].out) {
    const k = `tm:${s.gameId}:${s.phase}:${s.round}:${s.cur}`, who = s.players[s.cur].name, ph = s.phase;
    setTimeout(() => { const t = G.shown; if (t && t.phase === ph && t.cur === s.cur && t.gameId === s.gameId) yourTurn({ title: '該你了！', sub: (G.mySeats.size > 1 ? `輪到 ${who}・` : '') + (ph === 'role' ? '按「抽職業」' : s.players[s.cur].jail ? '在監獄裡：擲骰或付保釋金' : '按「擲骰子」出發'), color: '#e0a21e', key: k }); }, Math.min(1500, (G.fxWait || 0)) + 300);
  }
  if (s.phase === 'over') recordGameEnd(s); else recordGameProgress(s);
  if (s.phase === 'over' && G.mode === 'online-game' && G.room && !G.room.endHandled) {
    G.room.endHandled = true; store.del('lastRoom');
    if (G.room.isHost) { const r = G.room; r.markOver(true); r.closeTimer = setTimeout(() => { if (r.meta && r.meta.status === 'playing') r.close(); }, 5 * 60000); }
  }
  scene.sync(s);
  if (!instant) {
    const sums = {};
    for (const e of s.fx) if (e.t === 'cash' && e.d) sums[e.p] = (sums[e.p] || 0) + e.d;
    const special = new Set(s.fx.filter(e => ['toll', 'tax', 'payday', 'investWin', 'investLose'].includes(e.t)).flatMap(e => [e.p, e.to]));
    const tradeStep = G.ackSeq === s.seq || (s.log.length && /^📈|^📉/.test(s.log[s.log.length - 1].t));   // 股票、銀行、城市已經有回報，不再重複顯示金額
    if (!tradeStep) for (const [p, d] of Object.entries(sums)) if (!special.has(+p)) toast(`${s.players[p].name} ${d > 0 ? '+' : '−'}${fmt(Math.abs(d)).replace('-', '')}`);
    if (s.fx.some(e => e.t === 'free')) toast('🎉 財務自由！');
  }
  renderGame();
  if (G.pendingMoods) { for (const m of G.pendingMoods) { scene.emote(m.p, m.emoji, m.mood); chipEmote(m.p, m.emoji, m.mood); } G.pendingMoods = null; }
  if (!instant && G.fxWait) { await nap(Math.min(1400, G.fxWait)); G.fxWait = 0; }
  else if (s.phase !== 'decide' && s.fx.some(e => e.t === 'move')) await nap(350);
}

function afterIdle() {
  clearTimeout(G.aiTimer); G.aiTimer = null;
  const s = G.state;
  if (!s || s.phase === 'over' || !isHostLike() || G.busy) return;
  const p = s.players[s.cur];
  let auto = !!p.ai;
  // 真人玩家離線：立刻由電腦（普通）代打，重新連線後自動交還
  if (!auto && G.mode === 'online-game' && p.uid && !G.room.isOnline(p.uid)) auto = true;
  if (!auto) {
    // 真人沒反應：卡片 10 秒自動關閉，做決定 30 秒後自動選「不要」
    const limit = s.phase === 'card' ? CARD_SECONDS * 1000 : s.phase === 'decide' ? DECIDE_SECONDS * 1000 : s.phase === 'roll' ? rollSecs(s) * 1000 : 0;
    if (!limit) return;
    const left = limit - (Date.now() - (G.phaseSince || Date.now()));
    G.aiTimer = setTimeout(() => {
      G.aiTimer = null;
      if (G.state !== s || G.busy) return;
      let a;
      if (s.phase === 'roll') a = s.players[s.cur].cash < 0 ? null : { type: 'roll' };   // 超時只幫忙擲骰，不替玩家做其他事
      else if (s.phase === 'decide') a = fallback(s);   // 超時不買、不蓋、不投資，絕不替玩家花錢或借錢
      else a = aiAction({ ...s, players: s.players.map((q, i) => i === s.cur ? { ...q, ai: 'normal' } : q) }, s.cur);
      if (a) doApply(s.cur, a);
    }, Math.max(0, left));
    return;
  }
  const optional = s.phase === 'action' && s.turnActs > 0;
  G.aiTimer = setTimeout(() => {
    G.aiTimer = null;
    if (G.state !== s || G.busy) return;
    const a = aiAction(p.ai ? s : { ...s, players: s.players.map((q, i) => i === s.cur ? { ...q, ai: 'normal' } : q) }, s.cur) || { type: s.phase === 'roll' ? 'roll' : s.phase === 'action' ? 'endTurn' : 'pass' };
    if (!doApply(s.cur, a) && !doApply(s.cur, s.phase === 'decide' ? fallback(s) : { type: 'endTurn' })) {
      // 保險：電腦玩家欠款又什麼都做不了時直接破產，避免遊戲卡住
      if (p.ai && s.players[s.cur].cash < 0) doApply(s.cur, { type: 'bankrupt' });
    }
  }, s.phase === 'card' ? 3500 : s.phase === 'decide' ? 1300 : s.phase === 'role' ? 900 : optional ? 350 : 650);
}
function fallback(s) {
  const k = s.pending && s.pending.kind;
  if (k === 'invest') return { type: 'invest', accept: false };
  return k === 'build' ? { type: 'buildHere', accept: false } : k === 'buyCity' ? { type: 'pass' } : k === 'dealSize' ? { type: 'dealSize', size: 'small' } : k === 'deal' ? { type: 'deal', accept: false } :
    k === 'doodad' ? { type: 'doodad', mode: 'installment' } : k === 'charity' ? { type: 'charity', accept: false } : { type: 'offer', accept: false };
}

// ======================= 遊戲畫面 =======================
const canAct = () => { const s = G.shown; return s && G.state && s.seq === G.state.seq && !G.busy && !G.waiting && G.mySeats.has(s.cur) && s.phase !== 'over'; };
const canOptional = () => canAct() && (G.shown.phase === 'roll' || G.shown.phase === 'action');
// 股票、銀行、城市隨時能操作：只要是自己的座位、還沒出局、遊戲進行中
const canAnytime = me => { const s = G.state; return !!s && G.mySeats.has(me) && s.players[me] && !s.players[me].out && s.phase !== 'role' && s.phase !== 'over'; };
function viewIdx() {
  const s = G.shown;
  // 本機多人輪流玩：顯示目前輪到的真人；否則固定顯示自己
  if (G.mySeats.has(s.cur) && !s.players[s.cur].ai) { G.lastMe = s.cur; return s.cur; }
  if (G.lastMe != null && G.mySeats.has(G.lastMe)) return G.lastMe;
  const mine = [...G.mySeats]; return mine.length ? mine[0] : s.cur;
}
// 畫面上的股票與持股一律用「最新的遊戲狀態」：買賣股票不用等前面的動畫播完
function latest(s) { return G.state && G.state.gameId === s.gameId && G.state.seq > s.seq ? { ...s, players: G.state.players } : s; }
function holdings(s, me) {
  const p = s.players[me];
  return STOCKS.filter(st => (p.stocks[st.id] || 0) > 0).map(st => {
    const sh = p.stocks[st.id]; const val = Math.round(sh * s.stocks[st.id]); const cost = stockCost(s, me, st.id);
    return { st, lots: sh / LOT, val, cost, pnl: val - cost, pct: cost ? (val - cost) / cost * 100 : 0 };
  }).sort((a, b) => b.val - a.val);
}
const pnlHTML = (v, pct) => `<b class="${v >= 0 ? 'up' : 'down'}">${v >= 0 ? '賺' : '賠'} ${fmt(Math.abs(v))}${pct != null ? `（${v >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%）` : ''}</b>`;
// 右上角的「我的卡牌」：全體卡牌，輪到自己（擲骰前或走完後）可以使用
const canPlayCard = me => canAct() && G.shown.cur === me && (G.shown.phase === 'roll' || G.shown.phase === 'action') && G.shown.players[me].cash >= 0;
function myCardsHTML(s, me) {
  const hand = (latest(s).players[me].hand || []); if (!hand.length) return '';
  const can = canPlayCard(me);
  return `<div class="mystk mycards"><div class="mh">🃏 我的卡牌 <span class="small">${hand.length}／${HAND_MAX}</span>${can ? '' : '<span class="small mt">輪到你時可以使用</span>'}</div>
    <div class="ml">${hand.map(id => { const g = GLOBAL_BY_ID[id]; return `<div class="mr gc" title="${esc(g.text)}"><span class="gi" style="background:${g.color}">${g.icon}</span><span class="mn">${g.name}</span><span class="small">${esc(g.text)}</span><button class="mini" data-play="${id}" ${can ? '' : 'disabled'}>使用</button></div>`; }).join('')}</div></div>`;
}
// 右上角的「我的股票」小框
function myStocksHTML(s, me) {
  s = latest(s); const h = holdings(s, me);
  const tv = h.reduce((t, x) => t + x.val, 0), tc = h.reduce((t, x) => t + x.cost, 0), tp = tv - tc;
  const pend = G.pendingTrade ? '<span class="small pend">⏳ 下單中…</span>' : '';
  if (!h.length) return pend ? `<div class="mystk"><div class="mh">📈 我的股票 ${pend}</div></div>` : '';   // 沒有庫存就不顯示
  return `<div class="mystk"><div class="mh" data-tab2="stock">📈 我的庫存 <span class="mt">合計 ${pnlHTML(tp, tc ? tp / tc * 100 : 0)}</span> ${pend}</div>
    <div class="ml">${h.map(x => `<div class="mr" data-mystk="${x.st.id}"><span class="mn">${esc(x.st.name)}</span><span class="small">${x.lots} 張</span>${pnlHTML(x.pnl, x.pct)}</div>`).join('')}</div></div>`;
}
function mySummaryHTML(s, me) {
  const b = balanceSheet(s, me); const gi = goalInfo(s, me);
  return `<div class="mysum" data-tab2="report"><div><span class="small">現金</span><b class="num">${fmt(b.cash)}</b></div><div><span class="small">淨資產</span><b class="num">${wan(b.net)}</b></div>
    <div><span class="small">每月現金流</span><b class="num ${b.cashflow < 0 ? 'neg' : ''}">${fmt(b.cashflow)}</b></div>
    ${(() => { const h = holdings(latest(s), me); if (!h.length) return ''; const tp = h.reduce((t, x) => t + x.pnl, 0), tc = h.reduce((t, x) => t + x.cost, 0); return `<div data-tab2="stock" data-mine="1"><span class="small">股票損益</span>${pnlHTML(tp, tc ? tp / tc * 100 : 0)}</div>`; })()}<div style="flex:2"><span class="small">${gi.text}</span><div class="bar"><i style="width:${gi.pct}%"></i></div></div></div>`;
}
function peekHTML(s, i) {
  const p = s.players[i];
  return `<div class="modal" id="peekbg"><div class="gcard" style="width:min(460px,100%);max-height:80vh;display:flex;flex-direction:column"><div class="head" style="background:${p.color}"><span>${esc(p.name)} 的財務報表</span><button class="xbtn" id="peekclose" aria-label="關閉">✕</button></div>
    <div class="inner" style="overflow:auto">${reportHTML(s, i, true)}</div></div></div>`;
}

// 依局勢自動換背景音樂：自己現金是負的或每月現金流是負的 → 緊張；有人目標達成 80% 以上 → 戰鬥；其他 → 溫暖
function musicMood(s) {
  if (!s || s.phase === 'over' || s.phase === 'role') return 'calm';
  const me = viewIdx(); const p = s.players[me];
  if (p && !p.out && (p.cash < 0 || cashflow(s, me) < 0)) return 'tense';
  if (s.players.some((q, i) => !q.out && goalInfo(s, i).pct >= 80)) return 'battle';
  return 'calm';
}
function renderGame(dimmed = false) {
  if (G.shown) setMood(musicMood(G.shown));
  if (G.shown && scene.setGoalText) scene.setGoalText(goalTitle(G.shown.settings));
  // 即時股市：畫面上的股價、股票市值都用現在的價格
  if (G.shown && G.shown.settings.liveMarket) { G.shown.stocks = MKT.pricesAt(Date.now()); G.lastTick = MKT.marketTime(Date.now()).j; }
  const s = G.shown; if (!s) return;
  const me = viewIdx();
  const cur = s.players[s.cur];
  const mine = G.mySeats.has(s.cur);
  const last = s.log[s.log.length - 1];
  let msg, acts = '';
  if (s.phase === 'over') msg = `🏆 ${esc(s.players[s.winner].name)} 獲勝！`;
  else if (mine && !cur.ai) {
    msg = `輪到${G.mySeats.size > 1 ? ' ' + esc(cur.name) : '你'}了！`;
    if (canAct() && cur.cash < 0 && (s.phase === 'roll' || s.phase === 'action')) { msg = `你欠款 ${fmt(-cur.cash)}，請先處理`; acts = '<button class="primary" data-a="reopen">處理欠款</button>'; }
    else if (canAct()) {
      if (s.phase === 'role') { msg = `輪到${G.mySeats.size > 1 ? ' ' + esc(cur.name) + ' ' : '你'}抽職業！`; acts = '<button class="primary" data-a="role">🎭 抽職業</button>'; }
      else if (s.phase === 'roll' && cur.jail) {
        msg = `你在監獄裡（第 ${cur.jail} 回合）`;
        acts = `<button class="primary" data-a="bail" ${cur.cash + loanCapacity(s, s.cur) >= BAIL ? '' : 'disabled'}>付保釋金 ${wan(BAIL)}</button>${cur.jailFree ? '<button class="green" data-a="jailcard">用出獄許可證</button>' : ''}<button data-a="roll2">🎲 擲骰子拚相同點數</button>${countdownHTML(rollSecs(s))}`;
      }
      else if (s.phase === 'roll') acts = `<button class="primary" data-a="roll2">🎲 擲骰子</button>${countdownHTML(rollSecs(s))}`;
      else if (s.phase === 'action') {
        if (blockingUI()) { msg += '<span class="small">　操作完按「結束回合」</span>'; acts = '<button class="primary" data-a="end">結束回合</button>'; }
        else { msg = '即將換下一位…'; acts = '<button data-a="hold">等等，我還要操作</button>'; scheduleAutoEnd(s); }
      }
      else if ((s.phase === 'decide' || s.phase === 'card') && G.modalHidden) acts = '<button class="primary" data-a="reopen">回到卡片</button>';
    }
  } else msg = s.phase === 'role' ? `等待 ${esc(cur.name)} 抽職業…` : `等待 ${esc(cur.name)}${cur.ai ? '（電腦）' : ''}…`;
  if (G.waiting) acts = '<span class="small">送出中…</span>';
  else if (G.busy && mine && !cur.ai) acts = '<span class="small">🎲 擲骰中…</span>';
  const timeMode = s.settings.winMode === 'time' && s.phase !== 'over';
  const tabs = [['stock', '📈 股市'], ['bank', '🏦 銀行'], ['city', '🏠 城市'], ['report', '📒 完整報表'], ['log', '📜 紀錄']];
  if (G.mode === 'online-game') tabs.push(['chat', '💬 聊天']);
  if ((latest(s).players[me].hand || []).length) tabs.push(['cards', `🃏 卡牌 ${latest(s).players[me].hand.length}`]);

  mountTicker(s);
  $ui.innerHTML = `
    <div class="players">${ranking(s).map((i, k) => chipHTML(s, s.players[i], i, k + 1)).join('')}</div>
    <div class="topright">${timeMode ? '<span class="timer num" id="timer"></span>' : ''}<button id="menu">⚙️ 選單</button></div>
    <div class="rightcol">${myCardsHTML(s, me)}${myStocksHTML(s, me)}<aside class="mypanel"><header><span class="dot" style="background:${s.players[me].color}"></span><h3>${esc(s.players[me].name)} 的財務報表</h3></header><div class="body" id="mybody">${reportHTML(s, me)}</div></aside></div>
    <aside class="logpanel"><header><h3>📜 遊戲紀錄</h3></header><div class="body">${s.log.slice().reverse().map(l => `<div><span class="dot" style="background:${l.p != null ? s.players[l.p].color : '#999'}"></span><span>${esc(l.t)}</span></div>`).join('')}</div></aside>
    ${mySummaryHTML(s, me)}
    ${G.sheet ? sheetHTML(s, me) : ''}
    ${G.peek != null ? peekHTML(s, G.peek) : ''}
    <div class="dock">
      <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${G.sheet === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="turnbar"><div class="msg"><div>${msg}</div><div class="small lastlog">${last ? esc(last.t) : ''}</div></div><div class="acts">${acts}</div></div>
    </div>
    <div class="feed" ${G.sheet ? 'style="display:none"' : ''}>${s.log.slice(-5).map(l => `<div><span class="dot" style="background:${l.p != null ? s.players[l.p].color : '#999'}"></span>${esc(l.t)}</div>`).join('')}</div>
    ${!dimmed && s.phase === 'decide' && !G.modalHidden && !G.busy ? (canAct() ? decisionHTML(s) : watchHTML(s)) : ''}
    ${!dimmed && s.phase === 'card' && !G.modalHidden && !G.busy ? cardHTML(s) : ''}
    ${!dimmed && (s.phase === 'roll' || s.phase === 'action') && canAct() && cur.cash < 0 && !G.modalHidden ? debtHTML(s) : ''}
    ${G.popup != null ? cityPopupHTML(s, G.popup) : ''}
    ${s.phase === 'over' && !G.busy ? winnerHTML(s) : ''}
    ${G.menu ? menuHTML() : ''}
    ${G.mode === 'online-game' && G.room && G.room.meta && G.room.meta.ver && G.room.meta.ver !== VERSION ? `<div class="verwarn">⚠️ 你的版本和房主不同，這局畫面可能有誤，結束後請更新</div>` : ''}`;
  bindGame(s, me);
  tickTimer();
}

// 跑馬燈：股市新聞與影響的股票（台股習慣：紅漲綠跌）
const pctTxt = p => `${p >= 0 ? '▲' : '▼'}${Math.abs(p * 100).toFixed(1)}%`;
const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
function tickerHTML(s) {
  const live = s.settings && s.settings.liveMarket;
  const news = live ? MKT.newsAt(Date.now(), 8) : (s.news || []).slice().reverse();
  if (!news.length) return '<span class="tkitem">📰 股市開盤！股價隨時在變動，隨時會有新聞事件。（遊戲模擬行情，事件皆為虛構）</span>';
  const items = news.map(n => `<span class="tkitem">📰 ${live ? hhmm(n.t) : `第 ${n.m} 個月`}｜${esc(n.text)}${n.moves && n.moves.length ? '：' + n.moves.map(([id, p]) => `<b class="${p >= 0 ? 'up' : 'down'}">${esc((STOCK_BY_ID[id] || {}).name || id)} ${pctTxt(p)}</b>`).join(' ') : ''}${n.all ? ' <b>（全面影響）</b>' : ''}</span>`).join('');
  return items;
}
// 跑馬燈放在畫面最上層、不跟著畫面重畫，才不會每次有動作就從頭開始跑。
// 有新新聞時先等目前這一輪整段跑完，再換上新內容。
const TICK_SPEED = 90; // 每秒移動幾個像素
function mountTicker(s) {
  let el = document.getElementById('ticker');
  if (!el) {
    el = document.createElement('div'); el.id = 'ticker'; el.className = 'ticker';
    el.innerHTML = '<div class="tk"></div>'; document.body.appendChild(el);
    el.firstChild.addEventListener('animationiteration', () => { if (el.pending != null) { applyTicker(el, el.pending); el.pending = null; } });
  }
  el.style.display = '';
  const html = tickerHTML(s);
  if (html === el.cur || html === el.pending) return;
  if (el.cur == null) applyTicker(el, html); else el.pending = html;
}
function applyTicker(el, html) {
  const tk = el.firstChild; el.cur = html; tk.innerHTML = html;
  const dist = tk.scrollWidth; // 含左邊 100% 的留白：整段從右邊進來、完全從左邊出去
  tk.style.animationDuration = Math.max(12, dist / TICK_SPEED) + 's';
}
function hideTicker() { const el = document.getElementById('ticker'); if (el) { el.style.display = 'none'; el.cur = null; el.pending = null; el.firstChild.innerHTML = ''; } }

// 排名：被動收入模式比被動月收入，其他模式比淨資產；破產的排最後
function rankScore(s, i) { return s.settings.winMode === 'freedom' ? passiveIncome(s, i) : netWorth(s, i); }
function ranking(s) {
  return s.players.map((p, i) => i).sort((a, b) => (s.players[a].out - s.players[b].out) || (rankScore(s, b) - rankScore(s, a)) || (netWorth(s, b) - netWorth(s, a)) || a - b);
}
const MEDAL = ['', '🥇', '🥈', '🥉'];
// 依勝利條件顯示目標：被動收入模式看被動月收入、目標資產模式看淨資產、限時模式看淨資產與剩餘時間
function goalInfo(s, i) {
  const st = s.settings;
  if (st.winMode === 'netWorth') { const v = netWorth(s, i); return { label: '淨資產', v, goal: st.target, pct: Math.max(0, Math.min(100, Math.round(v / st.target * 100))), text: `淨資產 ${wan(v)}／目標 ${wan(st.target)}` }; }
  if (st.winMode === 'time') { const v = netWorth(s, i); const top = Math.max(1, ...s.players.map((q, k) => q.out ? 0 : netWorth(s, k))); return { label: '淨資產', v, goal: null, pct: Math.max(0, Math.min(100, Math.round(v / top * 100))), text: `淨資產 ${wan(v)}（限時 ${st.minutes} 分鐘，時間到最高者贏）` }; }
  const v = passiveIncome(s, i); const g = passiveTarget(s, i);
  return { label: '被動月收入', v, goal: g, pct: g > 0 ? Math.min(100, Math.round(v / g * 100)) : 0, text: st.freeMult > 0 ? `被動收入 ${wan(v)}／目標 ${wan(g)}` : st.passiveGoal > 0 ? `被動月收入 ${wan(v)}／${wan(g)}` : `被動收入 ${wan(v)}／支出 ${wan(g)}` };
}
function lapText(s) { return (s.settings.lapMonths || 1) === 3 ? '走完一圈是一季（3 個月），經過起點會領 3 個月的現金流' : '走完一圈是一個月，經過起點會領這個月的現金流'; }
function goalTitle(st) { return st.winMode === 'netWorth' ? `淨資產先到 ${wan(st.target)} 就贏！` : st.winMode === 'time' ? `限時 ${st.minutes} 分鐘，淨資產最高的人贏！` : (st.freeMult > 0 ? `被動收入達到薪水 ${st.freeMult} 倍就財富自由！` : st.passiveGoal > 0 ? `被動月收入先到 ${wan(st.passiveGoal)} 就贏！` : '被動收入超過每月支出就贏！'); }
function chipHTML(s, p, i, rank) {
  const gi = goalInfo(s, i);
  const offline = G.mode === 'online-game' && p.uid && G.room && !G.room.isOnline(p.uid);
  return `<div class="chip ${i === s.cur ? 'cur' : ''} ${p.out ? 'out' : ''}" data-chip="${i}">
    <div class="rank">${p.out ? '出局' : `${MEDAL[rank] || ''}第 ${rank} 名`}</div>
    <div class="nm"><span class="dot" style="background:${p.color}"></span><b>${esc(p.name)}</b>${G.mySeats.has(i) && G.mode === 'online-game' ? '<span class="tag">你</span>' : ''}${p.ai ? `<span class="tag">電腦</span>` : ''}${offline ? '<span class="tag" style="background:#b23a2b">離線代打</span>' : ''}${p.free ? '<span class="tag" style="background:var(--green)" title="被動收入已超過每月支出">收支自由</span>' : ''}${p.skip ? '<span class="tag" style="background:#777">失業</span>' : ''}${(p.hand || []).length ? `<span class="tag" style="background:#6b4fa0" title="手上的全體卡牌">🃏${p.hand.length}</span>` : ''}</div>
    <div class="job">${p.prof ? (PROF_ICON[p.prof] || '') + ' ' : ''}${esc(p.profName)}・淨資產 <span class="num">${wan(netWorth(s, i))}</span></div>
    <div class="cash num">${fmt(p.cash)}</div>
    <div class="bar" title="${gi.label}／目標"><i style="width:${gi.pct}%"></i></div>
    <div class="job num">${s.settings.winMode === 'time' ? `被動月收入 ${wan(passiveIncome(s, i))}` : gi.text}${p.jail ? '・🚔' : ''}${p.jailFree ? '・🔑' : ''}</div>
  </div>`;
}

function sheetHTML(s, me) {
  const titles = { report: '財務報表', stock: '股市', bank: '銀行', city: '城市', log: '遊戲紀錄', chat: '聊天', cards: '我的卡牌' };
  const p = s.players[me];
  const who = '';
  let body = '';
  if (G.sheet === 'report') body = reportHTML(s, me);
  if (G.sheet === 'stock') body = stockHTML(s);
  if (G.sheet === 'bank') body = bankHTML(s, me, p);
  if (G.sheet === 'city') body = cityHTML(s, me);
  if (G.sheet === 'cards') body = (myCardsHTML(s, me) || '<div class="small">手上沒有卡牌。在機會、命運有機會抽到全體卡牌。</div>') + '<div class="hint">全體卡牌的效果會作用在所有人身上，想清楚對誰有利再出牌！輪到你、擲骰前或走完後都可以使用。手牌最多 3 張，滿了再抽到會直接使用。</div>';
  if (G.sheet === 'log') body = `<div class="log">${s.log.slice().reverse().map(l => `<div><span class="small">第 ${l.r} 輪</span> ${esc(l.t)}</div>`).join('')}</div>`;
  if (G.sheet === 'chat') body = `<div class="log">${G.room.chat.slice().reverse().map(c => `<div><b>${esc(c.name)}</b>：${esc(c.text)}</div>`).join('') || '<div class="small">還沒有訊息</div>'}</div>`;
  return `<div class="sheet ${G.sheet === 'stock' ? 'wide' : ''}"><header><h3>${titles[G.sheet]}</h3>${who}<button id="close">關閉</button></header><div class="body">${body}</div>
    ${G.sheet === 'chat' ? '<form class="chatbox" id="chatf"><input id="chatin" maxlength="200" placeholder="說點什麼…"><button class="primary">送出</button></form>' : ''}</div>`;
}

const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="num">${b}</td></tr>`;
function reportHTML(s, me, readOnly = false) {
  const b = balanceSheet(s, me); const p = s.players[me];
  const mine = !readOnly && G.mySeats.has(me) && canOptional() && s.cur === me;
  const gi = goalInfo(s, me);
  return `
    <div class="row" style="align-items:flex-start">
      <div><div class="small">${esc(p.profName)}・現金</div><div class="big num">${fmt(b.cash)}</div></div>
      <div><div class="small">淨資產</div><div class="big num ${b.net < 0 ? 'neg' : ''}">${fmt(b.net)}</div></div>
    </div>
    <div class="small" style="margin-top:6px">🎯 ${goalTitle(s.settings)}　目前${gi.text}</div>
    <div class="bar" style="height:12px"><i style="width:${gi.pct}%"></i></div>
    <div class="small">被動月收入 ${fmt(b.passive)}・每月總支出 ${fmt(b.expenseTotal)}</div>
    ${!p.prof ? '<div class="hint">還沒抽職業，抽完就會看到薪水、支出和起始資金。</div>' : G.tips ? `<div class="hint">${s.settings.freeMult > 0 ? (b.passive >= passiveTarget(s, me) ? '你已經財富自由了！' : `被動收入還差 ${fmt(passiveTarget(s, me) - b.passive)} 就能達到薪水的 ${s.settings.freeMult} 倍、財富自由。${b.passive > b.expenseTotal ? '被動收入已經超過每月支出，不用工作也過得下去了。' : ''}`) : b.passive > b.expenseTotal ? '被動收入已經超過每月支出！' : `被動收入還差 ${fmt(b.expenseTotal - b.passive)} 就能超過每月支出。`}被動收入來自地產租金、投資成功的生意與房產、股票 ETF 股利。${lapText(s)}</div>` : ''}
    <table class="ledger"><caption>損益表（每月）</caption>
      ${b.income.map(x => row(esc(x.name), fmt(x.v))).join('')}
      ${row('收入合計', fmt(p.salary + b.passive), 'total')}
      ${b.expenses.map(x => row(esc(x.name), fmt(-x.v))).join('')}
      ${row('支出合計', fmt(-b.expenseTotal), 'total')}
      ${row('每月現金流（發薪日入帳）', `<span class="${b.cashflow < 0 ? 'neg' : 'pos'}">${fmt(b.cashflow)}</span>`, 'total')}
    </table>
    <table class="ledger"><caption>資產（會帶來收入或可以變現）</caption>
      ${row('現金', fmt(b.cash))}
      ${row(`地產 ${b.cities.length} 筆・房子 ${b.houses} 棟・旅館 ${b.hotels} 間`, fmt(b.cityTotal))}
      ${b.cities.map(c => row(`　${esc(c.name)}${c.level ? (c.level >= MAX_LEVEL ? '・旅館' : '・房子 ' + c.level + ' 棟') : ''}${c.mortgaged ? '（抵押中）' : `（租金 ${fmt(c.rent)}／月）`}`, fmt(c.value))).join('')}
      ${row(`投資的生意與房產 ${b.deals.length} 筆`, fmt(b.dealTotal))}
      ${b.deals.map(a => row(`　${esc(a.name)}（淨收入 ${fmt(a.cashflow)}／月）${mine && assetSaleValue(s, me, a) > 0 ? ` <button class="mini" data-sellasset="${a.id}">急售拿回 ${wan(assetSaleValue(s, me, a))}</button>` : ''}`, fmt(a.cost))).join('')}
      ${row(`股票 ${b.stocks.reduce((t, x) => t + x.lots, 0)} 張`, fmt(b.stockTotal))}
      ${b.stocks.map(x => { const c = stockCost(s, me, x.id); const pnl = x.value - c; return row(`　${esc(x.name)} ${x.lots} 張・成本 ${wan(c)}・<span class="${pnl >= 0 ? 'up' : 'down'}">${pnl >= 0 ? '賺' : '賠'} ${wan(Math.abs(pnl))}</span>`, fmt(x.value)); }).join('')}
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

const closes = h => (h || []).map(x => (Array.isArray(x) ? x[3] : x));
function spark(arr, w = 90, h = 26) {
  arr = closes(arr);
  if (!arr || arr.length < 2) return `<svg width="${w}" height="${h}"></svg>`;
  const mn = Math.min(...arr), mx = Math.max(...arr), r = mx - mn || 1;
  const pts = arr.map((v, k) => `${(k / (arr.length - 1) * (w - 2) + 1).toFixed(1)},${(h - 2 - (v - mn) / r * (h - 4)).toFixed(1)}`).join(' ');
  const up = arr[arr.length - 1] >= arr[0];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><polyline points="${pts}" fill="none" stroke="${up ? '#d23b3b' : '#1f9d55'}" stroke-width="1.6"/></svg>`;
}
// 簡易 K 線圖：每根代表一個月（開、高、低、收），紅 K 漲、綠 K 跌
function bigChart(arr, st) {
  const W = 560, H = 190;
  const ks = (arr || []).map(x => (Array.isArray(x) ? x : [x, x, x, x]));
  if (ks.length < 2) return '<div class="small">還沒有足夠的歷史資料（每個月畫一根 K 棒）</div>';
  const mn = Math.min(...ks.map(k => k[2])), mx = Math.max(...ks.map(k => k[1])), r = mx - mn || 1;
  const n = ks.length, step = (W - 56) / n, bw = Math.max(3, Math.min(14, step * 0.6));
  const y = v => 10 + (1 - (v - mn) / r) * (H - 34);
  const grid = [mn, (mn + mx) / 2, mx].map(v => `<line x1="44" x2="${W - 8}" y1="${y(v)}" y2="${y(v)}" stroke="#d8c9a6" stroke-dasharray="3 4"/><text x="40" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#6d5a44">${v >= 100 ? Math.round(v) : v.toFixed(1)}</text>`).join('');
  const bars = ks.map(([o, h, l, c], k) => {
    const cx = 48 + step * (k + 0.5); const col = c >= o ? '#d23b3b' : '#1f9d55';
    const top = y(Math.max(o, c)), bot = y(Math.min(o, c));
    return `<line x1="${cx}" x2="${cx}" y1="${y(h)}" y2="${y(l)}" stroke="${col}" stroke-width="1.3"/><rect x="${cx - bw / 2}" y="${top}" width="${bw}" height="${Math.max(1.5, bot - top)}" fill="${col}"/>`;
  }).join('');
  // 3 個月均線
  const ma = ks.map((_, k) => k >= 2 ? (ks[k][3] + ks[k - 1][3] + ks[k - 2][3]) / 3 : null);
  const maPts = ma.map((v, k) => (v == null ? null : `${(48 + step * (k + 0.5)).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${bars}${maPts ? `<polyline points="${maPts}" fill="none" stroke="#e0a21e" stroke-width="1.6" opacity=".9"/>` : ''}
    <text x="48" y="${H - 6}" font-size="11" fill="#6d5a44">${n} 個月前</text><text x="${W - 8}" y="${H - 6}" font-size="11" fill="#6d5a44" text-anchor="end">本月　<tspan fill="#e0a21e">— 3 個月均線</tspan></text></svg>`;
}
const canTrade = () => { const s = G.shown; return s && s.phase !== 'over' && s.phase !== 'role' && G.mySeats.size > 0; };
function stockHTML(s) {
  s = latest(s);
  const me = viewIdx(); const holder = s.players[me]; const hist = s.hist || (G.room && G.room.hist) || {};
  const live = s.settings && s.settings.liveMarket; const now = Date.now();
  const series = id => (live ? MKT.closes(id, now, 12) : closes(hist[id]));
  const f = G.stockFilter || 'all'; const q = (G.stockQuery || '').trim();
  let list = STOCKS.filter(st => f === 'all' ? true : f === 'stock' ? st.kind === 'stock' : f === 'pass' ? st.type === 'pass' : f === 'act' ? st.type === 'act' : f === 'M' || f === 'Q' ? st.freq === f : f === 'mine' ? (holder.stocks[st.id] || 0) > 0 : true);
  if (q) list = list.filter(st => st.id.includes(q) || st.name.includes(q));
  const chg = st => { if (live) return s.stocks[st.id] / MKT.prevClose(st.id, now) - 1; const h = closes(hist[st.id]); const prev = h.length >= 1 ? h[h.length - 1] : st.base; return s.stocks[st.id] / prev - 1; };
  if (G.stockSort === 'up') list.sort((a, b) => chg(b) - chg(a)); else if (G.stockSort === 'yld') list.sort((a, b) => b.yld - a.yld);
  const sel = STOCK_BY_ID[G.stockSel] || null;
  const trade = canTrade() && !holder.out;
  const detail = sel ? (() => {
    const pr = s.stocks[sel.id]; const own = (holder.stocks[sel.id] || 0) / 1000; const lot = pr * 1000; const c = chg(sel);
    const fq = FREQ[sel.freq];
    return `<div class="sdetail"><div class="row" style="align-items:flex-start"><div><b style="font-size:20px">${esc(sel.name)}</b> <span class="small">${sel.id}・${sel.kind === 'etf' ? (sel.type === 'act' ? '主動式 ETF' : '被動式 ETF') : SECTORS[sel.sector] + '・權值第 ' + sel.rank + ' 名'}</span>
      <div class="small">殖利率約 ${sel.yld}%・${sel.yld ? fq.name + '（每 ' + fq.every + ' 個月配一次）' : '不配息'}</div></div>
      <div style="text-align:right"><div class="big num ${c >= 0 ? 'up' : 'down'}">$${pr}</div><div class="num ${c >= 0 ? 'up' : 'down'}">${pctTxt(c)}（比上個月）</div></div></div>
      ${bigChart(live ? MKT.candles(sel.id, now, 24) : hist[sel.id], sel)}
      <div class="small">K 線：每根是一個月，<b class="up">紅色</b>收盤比開盤高（漲）、<b class="down">綠色</b>收盤比開盤低（跌）；上下的細線是那個月的最高和最低價。${live ? '這是全站共用的即時股市，沒人玩時也在走：每 30 秒變動一次，現實的 10 分鐘是一個「市場月」，圖上是最近 2 年（24 個月）。' : ''}</div>
      ${own ? (() => { const cost = stockCost(s, me, sel.id); const val = own * lot; const pnl = val - cost; return `<table class="ledger pos">
        ${row(`${esc(holder.name)} 持有`, `${own} 張（${(own * 1000).toLocaleString()} 股）`)}${row('平均買進成本', `每股 $${(cost / (own * 1000)).toFixed(2)}`)}${row('總成本', fmt(cost))}${row('現在市值', fmt(val))}
        ${row('現在賣掉會', `<b class="${pnl >= 0 ? 'up' : 'down'}">${pnl >= 0 ? '賺' : '賠'} ${fmt(Math.abs(pnl))}（${pnl >= 0 ? '+' : '−'}${Math.abs(cost ? pnl / cost * 100 : 0).toFixed(1)}%）</b>`, 'total')}
        ${sel.yld ? row('平均每月股利約', fmt(val * sel.yld / 100 / 12)) : ''}</table>`; })() : `<div class="small">${esc(holder.name)} 還沒有這檔股票</div>`}
      <div class="small">一張（1000 股）現在要 ${fmt(lot)}</div>
      ${trade ? `<div class="row" style="margin-top:6px">${[1, 5, 10, 50].map(n => `<button class="mini buy" data-buy="${sel.id}" data-lots="${n}" ${holder.cash >= lot * n ? '' : 'disabled'}>買 ${n} 張</button>`).join('')}</div>
      ${own ? `<div class="row" style="margin-top:6px">${[1, 5].filter(n => n <= own).map(n => `<button class="mini sell" data-sell="${sel.id}" data-lots="${n}">賣 ${n} 張</button>`).join('')}<button class="mini sell" data-sell="${sel.id}" data-lots="${own}">全部賣出（${fmt(own * lot)}）</button></div>` : ''}` : ''}
      <button class="ghost mini" data-ssel="">收起</button></div>`;
  })() : '';
  const tabs = [['all', '全部'], ['stock', '權值股'], ['pass', '被動 ETF'], ['act', '主動 ETF'], ['M', '月配'], ['Q', '季配'], ['mine', '我的持股']];
  return `<div class="small">遊戲模擬行情（皆為虛構）：${s.settings && s.settings.liveMarket ? '全站共用的即時股市，每 30 秒變動一次，所有房間看到的價格都一樣。' : '股價每個月變動，新聞事件隨時發生。'}股票隨時都能買賣，不用等輪到自己。台股顏色：<b class="up">紅漲</b>、<b class="down">綠跌</b>。</div>
    ${detail}
    <div class="seg stabs">${tabs.map(([k, l]) => `<button data-sf="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="row" style="margin:6px 0"><input id="sq" placeholder="搜尋代號或名稱，例如 2330、高股息" value="${esc(G.stockQuery || '')}">
      <select id="ssort" style="width:auto"><option value="rank">依權值</option><option value="up" ${G.stockSort === 'up' ? 'selected' : ''}>依漲跌</option><option value="yld" ${G.stockSort === 'yld' ? 'selected' : ''}>依殖利率</option></select></div>
    <div class="slist">${list.map(st => { const c = chg(st); const own = (holder.stocks[st.id] || 0) / 1000; return `<div class="srow ${G.stockSel === st.id ? 'on' : ''}" data-ssel="${st.id}">
      <div class="sname"><b>${esc(st.name)}</b><span class="small"> ${st.id}</span><div class="small">${st.kind === 'etf' ? (st.type === 'act' ? '主動' : '被動') + ' ETF' : SECTORS[st.sector]}・${st.yld ? FREQ[st.freq].name + ' ' + st.yld + '%' : '不配息'}${own ? (() => { const cost = stockCost(s, me, st.id); const pnl = own * 1000 * s.stocks[st.id] - cost; return `・<b>持有 ${own} 張</b> <b class="${pnl >= 0 ? 'up' : 'down'}">${pnl >= 0 ? '賺' : '賠'} ${wan(Math.abs(pnl))}</b>`; })() : ''}</div></div>
      ${spark(series(st.id))}<div class="sprice num"><b class="${c >= 0 ? 'up' : 'down'}">${s.stocks[st.id]}</b><div class="small ${c >= 0 ? 'up' : 'down'}">${pctTxt(c)}</div></div></div>`; }).join('') || '<div class="small">沒有符合的股票</div>'}</div>`;
}

function bankHTML(s, me, p) {
  s = latest(s); p = s.players[me];
  const cap = loanCapacity(s, me); const mine = canAnytime(me);
  const opts = [10000, 100000, 500000].filter(v => v <= cap);
  const inc = monthlyIncome(s, me), dp = debtPayments(s, me);
  return `<table class="ledger">${row('信用貸款餘額', fmt(p.bankLoan))}${row('每月利息（年利率 6%）', fmt(-Math.round(p.bankLoan * LOAN_RATE)))}
    ${row('每月收入（薪水＋被動收入）', fmt(inc))}${row(`所有貸款每月還款`, `${fmt(dp)}（佔收入 ${inc ? Math.round(dp / inc * 100) : 0}%，上限 ${Math.round(DSR_MAX * 100)}%）`)}
    ${row(`信貸額度（月收入 ${CREDIT_MULT} 倍，已扣掉借的）`, fmt(creditLimit(s, me)))}${row('目前每月現金流', fmt(cashflow(s, me)))}${row('還可以借', fmt(cap), 'total')}</table>
    ${G.tips ? `<div class="hint">銀行審核跟現實一樣：① 信用貸款總額不能超過月收入的 ${CREDIT_MULT} 倍（金管會規定）；② 所有貸款每個月要還的錢，加起來不能超過收入的 ${Math.round(DSR_MAX * 100)}%；③ 借完後每月現金流不能變負。信貸年利率 6%：借 100 萬每月要付 5,000 利息。房貸（貸款買地）年利率只有 2.4%，所以買房地產通常用房貸，比用信貸划算。</div>` : ''}
    ${mine ? `<label>借錢</label><div class="row">${opts.map(v => `<button class="mini" data-loan="${v}">借 ${wan(v)}</button>`).join('') || '<span class="small">現金流不夠，借不到錢</span>'}${cap ? `<button class="mini" data-loan="${cap}">借最多</button>` : ''}</div>
      <label>還錢</label><div class="row">${[10000, 100000].filter(v => v <= p.bankLoan && v <= p.cash).map(v => `<button class="mini" data-pay="${v}">還 ${wan(v)}</button>`).join('')}${p.bankLoan && p.cash >= 10000 ? `<button class="mini green" data-pay="${Math.min(p.bankLoan, Math.floor(p.cash / 10000) * 10000)}">盡量還（${wan(Math.min(p.bankLoan, Math.floor(p.cash / 10000) * 10000))}）</button>` : '<span class="small">沒有需要還的借款</span>'}</div>` : '<div class="small">輪到你的時候才能借錢或還錢。</div>'}`;
}

function cityHTML(s, me) {
  s = latest(s); const mine = canAnytime(me); const p = s.players[me];
  const groups = [...REGIONS.map((rg, r) => ({ name: rg.name + '區', color: rg.color, tiles: REGION_TILES[r], r })), { name: '車站', color: '#555', tiles: STATION_TILES }, { name: '公用事業', color: '#4f8fbf', tiles: UTILITY_TILES }];
  return `${G.tips ? '<div class="hint">走到自己的城市可以加蓋一層：1～4 棟房子，第 5 次蓋成旅館。買齊同一區的城市，空地過路費變兩倍，而且隨時都能在這裡加蓋。缺錢時可以把房子半價賣回銀行，或把空地抵押拿半價（抵押中收不到過路費和租金，贖回要付 55%）。</div>' : ''}
  ${groups.map(gp => `<table class="ledger"><caption style="color:${gp.color}">${gp.name}${gp.r != null && ownsRegion(s, me, gp.r) ? '（已買齊）' : ''}</caption>
    ${gp.tiles.map(i => {
      const c = s.cities[i]; const t = BOARD[i];
      const owner = c ? `<span class="dot" style="display:inline-block;width:10px;height:10px;background:${s.players[c.owner].color}"></span> ${esc(s.players[c.owner].name)}` : '<span class="small">還沒人買</span>';
      let btn = '';
      if (c && c.owner === me && mine) {
        if (t.type === 'city' && !c.mortgaged && c.level < MAX_LEVEL && ownsRegion(s, me, t.region)) btn += `<button class="mini green" data-build="${i}">加蓋 ${wan(buildCost(i))}</button>`;
        if (c.level) btn += `<button class="mini" data-sellhouse="${i}">賣${c.level === MAX_LEVEL ? '旅館' : '一棟'}（拿回 ${wan(buildCost(i) / 2)}）</button>`;
        if (!c.level && !c.mortgaged) btn += `<button class="mini" data-mortgage="${i}">抵押（拿 ${wan(t.price * MORTGAGE_RATE)}）</button>`;
        if (c.mortgaged) btn += `<button class="mini green" data-unmortgage="${i}" ${p.cash >= t.price * UNMORTGAGE_RATE ? '' : 'disabled'}>贖回（付 ${wan(t.price * UNMORTGAGE_RATE)}）</button>`;
      }
      return row(`<b>${t.name}</b> ${owner}${c && c.level ? `・${c.level >= MAX_LEVEL ? '旅館' : '房子 ' + c.level + ' 棟'}` : ''}${c && c.mortgaged ? '・<span class="neg">抵押中</span>' : ''}<div class="small">價格 ${wan(t.price)}・過路費 ${t.type === 'utility' ? '點數 × ' + wan(cityToll(s, i, 1)) : fmt(cityToll(s, i))}・租金 ${fmt(cityRent(s, i))}／月</div><div class="row" style="gap:4px;margin-top:4px">${btn}</div>`, '');
    }).join('')}</table>`).join('')}`;
}

function cityPopupHTML(s, i) {
  const t = BOARD[i]; const c = s.cities[i]; const me = s.cur;
  const mine = c && c.owner === me && canOptional();
  return `<div class="modal" id="popbg"><div class="gcard"><div class="head" style="background:${tileColor(t)}"><span>${t.name}・${tileGroup(t)}</span><button class="xbtn" id="popclose2" aria-label="關閉">✕</button></div><div class="inner">
    <table class="ledger">${row('房價', fmt(t.price))}${row('擁有者', c ? esc(s.players[c.owner].name) : '還沒人買')}${row('建築', c ? (c.level >= MAX_LEVEL ? '旅館' : c.level + ' 棟房子') : '—')}${row('過路費', t.type === 'utility' ? '點數 × ' + fmt(cityToll(s, i, 1)) : fmt(cityToll(s, i)))}${row('每月租金', fmt(cityRent(s, i)))}${t.type === 'city' ? row('蓋一棟房子', fmt(buildCost(i))) : ''}</table>
    <div class="acts">${mine && t.type === 'city' && ownsRegion(s, me, t.region) && c.level < MAX_LEVEL ? `<button class="green" data-build="${i}">蓋${c.level === MAX_LEVEL - 1 ? '旅館' : '房子'}</button>` : ''}<button id="popclose">關閉</button></div>
  </div></div></div>`;
}

function decisionHTML(s) {
  const pd = s.pending; const p = s.players[s.cur]; const pi = s.cur;
  const card = (color, title, inner, acts) => `<div class="modal"><div class="gcard flip"><div class="head" style="background:${color}">${title}</div><div class="inner">${inner}<div class="acts">${acts}</div>${countdownHTML(DECIDE_SECONDS)}<div style="text-align:center"><button class="ghost mini" data-a="hide">先看看棋盤</button></div></div></div></div>`;
  const cap = loanCapacity(s, pi);
  const needLoan = amt => { if (amt <= p.cash) return ''; const L = Math.ceil((amt - p.cash) / 10000) * 10000; return `<div class="loanwarn">⚠️ 你的現金只有 ${fmt(p.cash)}，不夠付 ${fmt(amt)}。按下去會<b>自動向銀行借 ${fmt(L)}</b>，每月多付利息 ${fmt(L * LOAN_RATE)}（信貸年利率 6%）。</div>`; };
  const afford = amt => p.cash + cap >= amt;
  switch (pd.kind) {
    case 'buyCity': {
      const t = BOARD[pd.tile];
      const info = t.type === 'city' ? `${row('房價', fmt(t.price))}${row('過路費（空地）', fmt(t.tolls[0]))}${row('過路費（旅館）', fmt(t.tolls[5]))}${row('每月租金（被動收入）', `${fmt(Math.round(t.price * RENT_YIELD[0] / 100) * 100)}（年報酬 ${(RENT_YIELD[0] * 1200).toFixed(1)}%）`)}`
        : t.type === 'station' ? `${row('價格', fmt(t.price))}${row('過路費', '擁有 1～4 座：2／4／8／16 萬')}`
          : `${row('價格', fmt(t.price))}${row('過路費', '骰子點數 × 2,000（擁有兩家 × 5,000）')}`;
      return card(tileColor(t), `${t.name}・${tileGroup(t)}`,
        `<table class="ledger">${info}${row('你的現金', fmt(p.cash))}</table>${needLoan(t.price)}
        ${G.tips ? `<div class="hint">貸款買：先付 30% 頭期 ${fmt(t.price * 0.3)}，其餘 ${fmt(t.price * 0.7)} 是房貸（年利率 2.4%），每月要付 ${fmt(t.price * 0.7 * MORT_LOAN_RATE)}，會算進每月支出。租金報酬率比房貸利率高，用貸款可以用比較少的錢買更多地（槓桿），但萬一現金不夠付，還是要被迫賣地。</div><div class="hint">${t.type === 'city' ? '買齊同一區的城市，空地過路費變兩倍。走到自己的城市可以加蓋房子，房子越多，過路費和每月租金越高。' : t.type === 'station' ? '車站擁有越多座，過路費越高。' : '公用事業的過路費要看對方擲的點數。'}</div>` : ''}`,
        `<button class="primary" data-d="buycash" ${afford(t.price) ? '' : 'disabled'}>${t.price > p.cash ? '借錢' : ''}全額買下 ${wan(t.price)}</button>
         <button class="green" data-d="buyloan" ${afford(t.price * 0.3) && t.price * 0.7 * MORT_LOAN_RATE <= paymentRoom(s, pi) ? '' : 'disabled'}>貸款買（頭期 ${wan(t.price * 0.3)}）</button>
         <button data-d="pass">不買</button>`);
    }
    case 'invest': {
      const c = pd.card;
      const exp = r => [r.cashflow ? `每月 +${wan(r.cashflow)}` : '', r.payout != null && !r.cashflow ? `拿回 ${wan(r.payout)}` : '', r.extra ? `額外支出 ${wan(-r.extra)}` : ''].filter(Boolean).join('，');
      return card('#2f8a57', `💡 投資機會：${esc(c.name)}`, `<p>${esc(c.text)}</p>
        <table class="ledger">${row('要投入', fmt(c.cost))}${row('風險', `<b style="color:${c.risk === '低' ? 'var(--green)' : c.risk === '中' ? '#b8860b' : 'var(--red)'}">${esc(c.risk)}</b>`)}${row('你的現金', fmt(p.cash))}</table>
        ${G.tips ? `<div class="hint">${c.scam ? '想一想：天下真的有「保證」高報酬又不會賠的投資嗎？' : `如果成功：${esc(exp(c.win))}。如果失敗：${esc(exp(c.lose) || '血本無歸')}。投資前先想想，萬一失敗你承受得起嗎？`}</div><div class="hint">貸款投資：只付 30% 頭期 ${fmt(c.cost * 0.3)}，其餘 ${fmt(c.cost * 0.7)} 向銀行貸款（${c.asset === 're' ? '房貸年利率 2.4%' : '企業貸款年利率 4.8%'}），每月付 ${fmt(c.cost * 0.7 * (c.asset === 're' ? MORT_LOAN_RATE : BIZ_LOAN_RATE))}。成功時用少少的錢賺到一樣的收入（槓桿）；失敗時貸款還是要還！</div>` : ''}${needLoan(c.cost)}`,
        `<button class="primary" data-d="investyes" ${afford(c.cost) ? '' : 'disabled'}>全額投資 ${wan(c.cost)}</button>
         <button class="green" data-d="investloan" ${afford(c.cost * 0.3) && c.cost * 0.7 * (c.asset === 're' ? MORT_LOAN_RATE : BIZ_LOAN_RATE) <= paymentRoom(s, pi) ? '' : 'disabled'}>貸款投資（頭期 ${wan(c.cost * 0.3)}）</button>
         <button data-d="investno">不投資</button>`);
    }
    case 'build': {
      const t = BOARD[pd.tile]; const c = s.cities[pd.tile]; const cost = buildCost(pd.tile); const nl = c.level + 1;
      const what = nl === MAX_LEVEL ? '旅館' : `第 ${nl} 棟房子`;
      const after = { ...s, cities: { ...s.cities, [pd.tile]: { ...c, level: nl } } };
      return card(REGIONS[t.region].color, `🏗️ 回到自己的${t.name}`,
        `<p>要加蓋${what}嗎？${nl === MAX_LEVEL ? '旅館是最高級，過路費最貴！' : ''}</p>
        <table class="ledger">${row('目前', c.level ? (c.level + ' 棟房子') : '空地')}${row('加蓋費用', fmt(cost))}
        ${row('過路費', `${fmt(cityToll(s, pd.tile))} → <b>${fmt(cityToll(after, pd.tile))}</b>`)}${row('每月租金', `${fmt(cityRent(s, pd.tile))} → <b>${fmt(cityRent(after, pd.tile))}</b>`)}${row('你的現金', fmt(p.cash))}</table>${needLoan(cost)}
        ${G.tips ? `<div class="hint">加蓋後每月多 ${fmt(cityRent(after, pd.tile) - cityRent(s, pd.tile))} 租金，約 ${Math.round(cost / Math.max(1, cityRent(after, pd.tile) - cityRent(s, pd.tile)))} 個月回本；別人經過付的過路費也會變多。</div>` : ''}`,
        `<button class="primary" data-d="build" ${afford(cost) ? '' : 'disabled'}>${cost > p.cash ? '借錢' : ''}加蓋${what}（${wan(cost)}）</button><button data-d="nobuild">這次先不要</button>`);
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
      ${cap ? row(`向銀行借款（最多 ${fmt(cap)}，信貸年利率 6%）`, `<button class="mini green" data-loan="${Math.min(cap, Math.ceil(debt / 10000) * 10000)}">借 ${wan(Math.min(cap, Math.ceil(debt / 10000) * 10000))}</button>`) : row('向銀行借款', '<span class="small">銀行審核沒通過（收入或還款能力不夠），借不到</span>')}
      ${stocks.map(st => row(`賣出 ${esc(st.name)} ${p.stocks[st.id] / LOT} 張`, `<button class="mini" data-sell="${st.id}" data-lots="${p.stocks[st.id] / LOT}">拿回 ${wan(p.stocks[st.id] * s.stocks[st.id])}</button>`)).join('')}
      ${p.assets.map(a => { const v = assetSaleValue(s, pi, a); return row(`賣掉「${esc(a.name)}」<div class="small">每月少 ${fmt(a.cashflow)} 收入</div>`, v > 0 ? `<button class="mini" data-sellasset="${a.id}">拿回 ${wan(v)}</button>` : '<span class="small">賣了要倒貼</span>'); }).join('')}
      ${cities.filter(i => s.cities[i].level).map(i => row(`賣掉${BOARD[i].name}的${s.cities[i].level === MAX_LEVEL ? '旅館' : '一棟房子'}<div class="small">過路費和租金會變少</div>`, `<button class="mini" data-sellhouse="${i}">拿回 ${wan(buildCost(i) / 2)}</button>`)).join('')}
      ${cities.filter(i => !s.cities[i].level && !s.cities[i].mortgaged).map(i => row(`抵押${BOARD[i].name}<div class="small">抵押中收不到過路費和每月 ${fmt(cityRent(s, i))} 租金</div>`, `<button class="mini" data-mortgage="${i}">拿 ${wan(BOARD[i].price * MORTGAGE_RATE)}</button>`)).join('')}
    </table>
    ${can ? '' : '<div class="hint">就算全部賣掉、借到上限也還不清，只能宣告破產了。</div>'}
    <div class="acts"><button data-a="hide">先看看棋盤</button><button class="${can ? 'ghost' : 'primary'}" id="bk">宣告破產</button></div>
  </div></div></div>`;
}

function countdownHTML(sec) {
  return `<div class="cd" id="cd" data-sec="${sec}"></div>`;
}
function bigCard(deckKey, icon, title, bodyHTML, footHTML) {
  const d = DECK[deckKey];
  return `<div class="modal"><div class="gcard flip"><div class="head" style="background:${d.color}"><span>${d.name}</span></div>
    <div class="art" style="--c:${d.color}"><div class="icon">${icon}</div></div>
    <div class="inner"><h3 class="ctitle">${title}</h3>${bodyHTML}${footHTML}</div></div></div>`;
}
// 抽到的卡（命運、市場、消費、職業）：所有人都看得到
function cardHTML(s) {
  const pd = s.pending; const p = s.players[s.cur]; const mine = canAct();
  const who = `<div class="who"><span class="dot" style="background:${p.color}"></span>${esc(p.name)} 抽到</div>`;
  const foot = mine ? `<div class="acts"><button class="primary" data-a="ack">確認</button></div>${countdownHTML(CARD_SECONDS)}`
    : `<div class="small" style="text-align:center;margin-top:10px">等待 ${esc(p.name)} 確認…</div>${countdownHTML(CARD_SECONDS)}`;
  if (pd.kind === 'role') {
    const pr = PROFESSIONS.find(x => x.id === pd.prof);
    const cf = pr.salary - (pr.tax + (pr.homeLoan ? pr.homeLoanPay : 0) + pr.carPay + pr.cardPay + pr.otherExp);
    return bigCard('role', PROF_ICON[pr.id] || '🎭', `${who}${esc(pr.name)}`, `<p class="small">${esc(pr.desc || '')}</p>
      <table class="ledger">${row('月薪', fmt(pr.salary))}${row('每月支出', fmt(-(pr.salary - cf)))}${row('每月現金流', fmt(cf), 'total')}${row('起始資金 + 存款', fmt(START_CASH + pr.savings))}
      ${row('自住房貸', pr.homeLoan ? fmt(-pr.homeLoan) : '租屋')}${row('車貸', fmt(-pr.carLoan))}${row('信用卡債', fmt(-pr.cardDebt))}</table>
      ${G.tips ? `<div class="hint">${lapText(s)}（這個職業每月 ${fmt(cf)}）。目標：${goalTitle(s.settings)}</div>` : ''}`, foot);
  }
  if (pd.kind === 'investResult') {
    const c = pd.card; const r = pd.ok ? c.win : c.lose;
    return bigCard('invest', pd.ok ? '🎉' : '💥', `<div class="who"><span class="dot" style="background:${p.color}"></span>${esc(p.name)} 投資「${esc(c.name)}」</div><span style="color:${pd.ok ? 'var(--green)' : 'var(--red)'}">${pd.ok ? '成功！' : '失敗了…'}</span>`,
      `<p>${esc(r.text)}</p>${pd.loan ? `<p class="small">這筆是貸款投資，貸款 ${fmt(pd.loan)}${pd.ok || r.cashflow ? '，每月要付 ' + fmt(pd.loan * (c.asset === 're' ? MORT_LOAN_RATE : BIZ_LOAN_RATE)) : '，生意沒了但貸款還要繼續還'}。</p>` : ''}<div class="hint">📘 ${esc(c.lesson)}</div>`, foot);
  }
  const card = pd.card;
  if (card.kind === 'hold') { const g = GLOBAL_BY_ID[card.gid]; const full = (p.hand || []).length >= HAND_MAX;
    return bigCard(pd.kind, g.icon, `${who}全體卡牌【${g.name}】`, `<p>${esc(g.text)}</p><div class="hint">${full ? `手牌已經有 ${HAND_MAX} 張，這張會直接使用！` : '這張卡會放進手牌，輪到你時（擲骰前或走完後）可以在右上角「我的卡牌」使用，效果作用在所有人身上。'}</div>`, foot); }
  const title = pd.kind === 'doodad' ? `${esc(card.name)}<div class="num" style="color:var(--red)">${fmt(-card.cost)}</div>` : esc(card.text);
  return bigCard(pd.kind, cardIcon(pd.kind, card), `${who}${title}`, '', foot);
}
// 別人正在做決定時，大家看得到內容
function watchHTML(s) {
  const pd = s.pending; const p = s.players[s.cur];
  let deck = 'deal', icon = '🃏', title = '', body = '';
  if (pd.kind === 'invest') { deck = 'invest'; icon = '💡'; title = `投資「${esc(pd.card.name)}」${wan(pd.card.cost)}？`; body = `<p>${esc(pd.card.text)}</p><p class="small">風險：${esc(pd.card.risk)}</p>`; }
  else if (pd.kind === 'build') { const t = BOARD[pd.tile]; icon = '🏗️'; title = `要不要在${t.name}加蓋？`; body = `<table class="ledger">${row('加蓋費用', fmt(buildCost(pd.tile)))}${row('目前', s.cities[pd.tile].level + ' 棟')}</table>`; }
  else if (pd.kind === 'buyCity') { const t = BOARD[pd.tile]; icon = t.type === 'station' ? '🚄' : t.type === 'utility' ? t.icon : '🏠'; title = `要不要買${t.name}？`; body = `<table class="ledger">${row('價格', fmt(t.price))}</table>`; }
  else if (pd.kind === 'dealSize') { title = '選擇小交易或大交易'; }
  else if (pd.kind === 'deal') { const c = pd.card; icon = c.kind === 'stock' ? '📈' : c.kind === 're' ? '🏢' : '🏪'; title = c.kind === 'stock' ? `${esc(STOCK_BY_ID[c.stock].name)} 特價 ${fmt(c.price)}` : esc(c.name); body = `<p>${esc(c.text)}</p>${c.kind !== 'stock' ? `<table class="ledger">${row('頭期款', fmt(c.down))}${row('每月淨收入', fmt(c.cashflow))}</table>` : ''}`; }
  else if (pd.kind === 'doodad') { deck = 'doodad'; icon = '🛍️'; title = `${esc(pd.card.name)} ${fmt(pd.card.cost)}`; body = '<p class="small">付現金或刷卡分期？</p>'; }
  else if (pd.kind === 'charity') { icon = '❤️'; title = `要不要捐款 ${fmt(pd.amount)}？`; }
  else if (pd.kind === 'offer' || pd.kind === 'cityOffer') { deck = 'market'; icon = '🤝'; title = esc(pd.card.text); }
  return bigCard(deck, icon, `<div class="who"><span class="dot" style="background:${p.color}"></span>${esc(p.name)} 正在考慮</div>${title}`, body,
    `<div class="small" style="text-align:center;margin-top:10px">等待 ${esc(p.name)} 決定…</div>${countdownHTML(DECIDE_SECONDS)}<div style="text-align:center"><button class="ghost mini" data-a="hide">先看看棋盤</button></div>`);
}

// 看股市、紀錄、報表、聊天時遊戲照常進行（股票隨時都能買賣）；
// 只有開著銀行、城市（抵押、賣房等只能在自己回合做的事）或按了「等等」才停下來等你
const PASSIVE_SHEETS = new Set(['stock', 'log', 'report', 'chat', 'bank', 'city']);
function blockingUI() { return G.hold || (G.sheet && !PASSIVE_SHEETS.has(G.sheet)) || G.popup != null || G.menu; }
function scheduleAutoEnd(s) {
  clearTimeout(G.autoEnd);
  G.autoEnd = setTimeout(() => {
    const cur = G.shown;
    if (!cur || cur !== s || !canAct() || cur.phase !== 'action' || blockingUI()) return;
    if (cur.players[cur.cur].cash < 0) return;
    scene.showHighlight(null); scene.hideDice(); submit({ type: 'endTurn' });
  }, AUTO_END_MS);
}

function winnerHTML(s) {
  const rank = s.players.map((p, i) => ({ p, i, nw: netWorth(s, i) })).sort((a, b) => b.nw - a.nw);
  const host = isHostLike();
  return `<div class="modal"><div class="gcard winner"><div class="head" style="background:var(--red)">遊戲結束</div><div class="inner">
    <div class="big">🏆 ${esc(s.players[s.winner].name)}</div><p>${esc(s.winReason || '')}</p>
    <table class="ledger"><caption>最終排名（淨資產）</caption>${rank.map((r, k) => row(`${k + 1}. ${esc(r.p.name)}${r.p.out ? '（破產）' : ''}${r.p.free ? '（財務自由）' : ''}`, fmt(r.nw))).join('')}</table>
    <div class="small">共 ${s.round} 輪</div>
    <div class="acts">${G.mode === 'local' ? '<button class="primary" id="again">再玩一局</button>' : host ? '<button class="primary" id="lobby">回到房間大廳</button>' : ''}<button id="home">回首頁</button></div>
    <button class="ghost" id="fbwin" style="margin-top:8px;width:100%">💬 這局好玩嗎？給個評分和建議</button>
  </div></div></div>`;
}

function menuHTML() {
  return `<div class="modal" id="menubg"><div class="gcard"><div class="head" style="background:var(--ink)"><span>選單</span><button class="xbtn" id="mclose2" aria-label="關閉">✕</button></div><div class="inner stack">
    <button id="mlow">${scene.lowPower ? '✅' : '⬜'} 省電模式（關閉陰影、降低畫質）</button>
    <button id="mtips">${G.tips ? '✅' : '⬜'} 教學提示</button>
    <button id="maudio">🎵 音樂與音效（音量、選曲）</button>
    ${G.mode === 'online-game' ? `<div class="row"><button id="mcopy">📋 複製邀請連結</button>${navigator.share ? '<button id="mshare">📤 分享</button>' : ''}</div>` : ''}
    ${G.mode === 'online-game' ? `<div class="small">房號 ${esc(G.room.code)}${G.password ? '・密碼 ' + esc(G.password) : ''}${G.room.isHost ? '・你是房主，離開時遊戲會暫停，回來後可以繼續' : ''}</div>` : '<div class="small">本機遊戲會自動存檔。</div>'}
    <div class="small">版本 ${esc(VERSION)}</div>
    <button class="primary" id="mquit">離開遊戲</button><button id="mclose">繼續玩</button>
  </div></div></div>`;
}

function bindGame(s, me) {
  const q = sel => document.querySelectorAll(sel);
  q('[data-a]').forEach(b => b.onclick = () => {
    const a = b.dataset.a;
    if (a === 'roll2') submit({ type: 'roll', dice: 2 });
    if (a === 'roll3') submit({ type: 'roll', dice: 3 });
    if (a === 'end') { G.popup = null; G.hold = false; G.sheet = null; scene.showHighlight(null); scene.hideDice(); submit({ type: 'endTurn' }); }
    if (a === 'hide') { G.modalHidden = true; renderGame(); }
    if (a === 'role') submit({ type: 'drawRole' });
    if (a === 'bail') submit({ type: 'payBail' });
    if (a === 'jailcard') submit({ type: 'useJailCard' });
    if (a === 'ack') submit({ type: 'ack' });
    if (a === 'hold') { G.hold = true; clearTimeout(G.autoEnd); renderGame(); }
    if (a === 'reopen') { G.modalHidden = false; renderGame(); }
  });
  q('[data-d]').forEach(b => b.onclick = () => {
    const d = b.dataset.d;
    const map = {
      buycash: { type: 'buyCity', mode: 'cash' }, buyloan: { type: 'buyCity', mode: 'loan' }, pass: { type: 'pass' },
      investyes: { type: 'invest', accept: true, mode: 'cash' }, investloan: { type: 'invest', accept: true, mode: 'loan' }, investno: { type: 'invest', accept: false },
      small: { type: 'dealSize', size: 'small' }, build: { type: 'buildHere', accept: true }, nobuild: { type: 'buildHere', accept: false }, big: { type: 'dealSize', size: 'big' },
      dealno: { type: 'deal', accept: false }, dcash: { type: 'doodad', mode: 'cash' }, dinst: { type: 'doodad', mode: 'installment' },
      cyes: { type: 'charity', accept: true }, cno: { type: 'charity', accept: false }, oyes: { type: 'offer', accept: true }, ono: { type: 'offer', accept: false },
    };
    if (d === 'dealyes') { const l = document.getElementById('lots'); submit({ type: 'deal', accept: true, lots: l ? Math.max(1, +l.value || 1) : 1 }); }
    else submit(map[d]);
  });
  q('[data-tab]').forEach(b => b.onclick = () => { G.sheet = G.sheet === b.dataset.tab ? null : b.dataset.tab; renderGame(); });
  q('[data-tab2]').forEach(b => b.onclick = () => { G.sheet = b.dataset.tab2 || 'report'; renderGame(); });
  q('[data-chip]').forEach(b => b.onclick = () => { const i = +b.dataset.chip; if (i === viewIdx()) return; G.peek = i; renderGame(); });
  on('peekclose', () => { G.peek = null; renderGame(); });
  const pk = document.getElementById('peekbg'); if (pk) pk.onclick = e => { if (e.target === pk) { G.peek = null; renderGame(); } };
  const mb = document.getElementById('mybody'); if (mb) { mb.scrollTop = G.myScroll || 0; mb.onscroll = () => { G.myScroll = mb.scrollTop; }; }
  on('close', () => { G.sheet = null; G.view = null; renderGame(); });
  const who = document.getElementById('who'); if (who) who.onchange = () => { G.view = +who.value; renderGame(); };
  q('[data-play]').forEach(b => b.onclick = e => { e.stopPropagation(); const g = GLOBAL_BY_ID[b.dataset.play]; confirmBox(`確定要使用「${g.icon} ${g.name}」嗎？\n${g.text}`, () => { if (G.sheet === 'cards') G.sheet = null; submit({ type: 'playCard', id: b.dataset.play }); }); });
  q('[data-mystk]').forEach(b => b.onclick = e => { e.stopPropagation(); G.sheet = 'stock'; G.stockSel = b.dataset.mystk; renderGame(); });
  q('[data-mine]').forEach(b => b.onclick = e => { e.stopPropagation(); G.sheet = 'stock'; G.stockFilter = 'mine'; renderGame(); });
  q('[data-buy]').forEach(b => b.onclick = () => submit({ type: 'buyStock', id: b.dataset.buy, lots: +b.dataset.lots }, viewIdx()));
  q('[data-sell]').forEach(b => b.onclick = () => submit({ type: 'sellStock', id: b.dataset.sell, lots: +b.dataset.lots }, viewIdx()));
  q('[data-sf]').forEach(b => b.onclick = () => { G.stockFilter = b.dataset.sf; renderGame(); });
  q('[data-ssel]').forEach(b => b.onclick = e => { if (e.target.closest('button') && e.target.closest('button') !== b) return; G.stockSel = b.dataset.ssel || null; renderGame(); const d = document.querySelector('.sheet .body'); if (d && G.stockSel) d.scrollTop = 0; });
  const sq = document.getElementById('sq');
  if (sq) { sq.oninput = () => { G.stockQuery = sq.value; G.stockFocus = true; renderGame(); }; sq.onblur = () => { G.stockFocus = false; }; if (G.stockFocus) { sq.focus(); sq.setSelectionRange(sq.value.length, sq.value.length); } }
  const ss = document.getElementById('ssort'); if (ss) ss.onchange = () => { G.stockSort = ss.value; renderGame(); };
  const sb = document.querySelector('.sheet .body'); if (sb && G.sheet === 'stock') { sb.scrollTop = G.stockScroll || 0; sb.onscroll = () => { G.stockScroll = sb.scrollTop; }; }
  const vi = () => viewIdx();   // 銀行、城市操作都算自己的座位（不一定輪到自己）
  q('[data-loan]').forEach(b => b.onclick = () => submit({ type: 'loan', amount: +b.dataset.loan }, vi()));
  q('[data-pay]').forEach(b => b.onclick = () => submit({ type: 'repay', target: 'bank', amount: +b.dataset.pay }, vi()));
  q('[data-repay]').forEach(b => b.onclick = () => submit({ type: 'repay', target: b.dataset.repay }, vi()));
  q('[data-build]').forEach(b => b.onclick = () => submit({ type: 'build', tile: +b.dataset.build }, vi()));
  q('[data-sellcity]').forEach(b => b.onclick = () => confirmBox(`確定要把 ${BOARD[+b.dataset.sellcity].name} 以七折賣回銀行嗎？`, () => submit({ type: 'sellCity', tile: +b.dataset.sellcity }, vi())));
  q('[data-sellhouse]').forEach(b => b.onclick = () => submit({ type: 'sellHouse', tile: +b.dataset.sellhouse }, vi()));
  q('[data-mortgage]').forEach(b => b.onclick = () => submit({ type: 'mortgage', tile: +b.dataset.mortgage }, vi()));
  q('[data-unmortgage]').forEach(b => b.onclick = () => submit({ type: 'unmortgage', tile: +b.dataset.unmortgage }, vi()));
  q('[data-sellasset]').forEach(b => b.onclick = () => submit({ type: 'sellAsset', id: +b.dataset.sellasset }, vi()));
  q('[data-sellcity2]').forEach(b => b.onclick = () => submit({ type: 'sellCity', tile: +b.dataset.sellcity2 }, vi()));
  on('bk', () => confirmBox('確定要宣告破產嗎？你會退出這場遊戲。', () => submit({ type: 'bankrupt' })));
  on('popclose', () => { G.popup = null; renderGame(); });
  on('popclose2', () => { G.popup = null; renderGame(); });
  const pb = document.getElementById('popbg'); if (pb) pb.onclick = e => { if (e.target === pb) { G.popup = null; renderGame(); } };
  on('menu', () => { G.menu = true; renderGame(); });
  on('mclose', () => { G.menu = false; renderGame(); });
  on('mclose2', () => { G.menu = false; renderGame(); });
  on('mlow', () => { scene.setLowPower(!scene.lowPower); store.set('lowPower', scene.lowPower); renderGame(); });
  on('mcopy', () => shareInvite(G.room.code, G.password, false));
  on('mshare', () => shareInvite(G.room.code, G.password, true));
  on('maudio', () => { G.menu = false; renderGame(); openAudio(); });
  on('mtips', () => { G.tips = !G.tips; store.set('tips', G.tips); renderGame(); });
  on('mquit', () => { G.menu = false; if (G.mode === 'local') showHome(); else { if (G.room) store.del('lastRoom'); showHome(); } });
  on('fbwin', () => openFeedback());
  on('again', () => { store.del('localSave'); showSetup('local'); });
  on('home', () => {
    if (G.mode === 'local') store.del('localSave');
    if (G.mode === 'online-game' && G.room && G.room.isHost && G.shown && G.shown.phase === 'over') { clearTimeout(G.room.closeTimer); G.room.close(); }
    showHome();
  });
  on('lobby', async () => { const r = G.room; clearTimeout(r.closeTimer); r.endHandled = false; await r.markOver(false); await r.t.remove(r.base + '/state'); await r.setStatus('lobby'); store.set('lastRoom', { code: r.code, password: G.password }); });
  const f = document.getElementById('chatf');
  if (f) { f.onsubmit = e => { e.preventDefault(); const i = document.getElementById('chatin'); G.room.sendChat(i.value); i.value = ''; }; }
}

function confirmBox(text, yes) {
  const el = document.createElement('div'); el.className = 'modal confirmtop';
  el.innerHTML = `<div class="gcard"><div class="inner"><p>${esc(text)}</p><div class="acts"><button class="primary" id="cy">確定</button><button id="cn">取消</button></div></div></div>`;
  $ui.appendChild(el);
  el.querySelector('#cy').onclick = () => { el.remove(); yes(); };
  el.querySelector('#cn').onclick = () => el.remove();
}

function toast(text, ms = 2700) {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.className = 'toasts'; box.id = 'toasts'; document.body.appendChild(box); }   // 放在遊戲畫面外面，畫面重畫也不會被清掉
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = text; box.appendChild(t);
  setTimeout(() => t.remove(), ms);
}

function tickTimer() {
  const cd = document.getElementById('cd');
  if (cd && G.phaseSince) { const left = Math.max(0, Math.ceil(+cd.dataset.sec - (Date.now() - G.phaseSince) / 1000)); cd.textContent = left > 0 ? `${left} 秒後自動${G.shown && G.shown.phase === 'card' ? '關閉' : G.shown && G.shown.phase === 'roll' ? '擲骰' : '選「不要」（不會替你花錢或借錢）'}` : ''; }
  const el = document.getElementById('timer'); const s = G.shown;
  if (!el || !s) return;
  const left = Math.max(0, s.settings.minutes * 60000 - (Date.now() - s.startedAt));
  const m = Math.floor(left / 60000), sec = Math.floor(left / 1000) % 60;
  el.textContent = left > 0 ? `⏱ ${m}:${String(sec).padStart(2, '0')}` : '⏱ 最後一輪';
}
setInterval(() => { tickTimer();
  if (G.mode === 'local' && !G.aiTimer && !G.busy) afterIdle(); if (G.mode === 'online-game' && G.room && G.room.isHost && !G.aiTimer && !G.busy) afterIdle(); }, 1000);

boot();

// ======================= 留言評分 =======================
function openFeedback() {
  const old = document.getElementById('fbbox'); if (old) old.remove();
  const el = document.createElement('div'); el.id = 'fbbox'; el.className = 'modal fbmodal';
  let rating = 0;
  el.innerHTML = `<div class="gcard"><div class="head" style="background:var(--green,#2f8a57)"><span>💬 留言評分</span><button class="xbtn" id="fbx" aria-label="關閉">✕</button></div><div class="inner stack">
    <label>好不好玩？</label>
    <div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button data-r="${n}" aria-label="${n} 顆星">☆</button>`).join('')}</div>
    <div class="small" id="rtxt">點星星評分</div>
    <label for="fbt">哪裡好玩、哪裡可以改進？（遇到問題也可以寫在這裡）</label>
    <textarea id="fbt" maxlength="1000" rows="5" placeholder="例如：股票介面很好用，但手機上字太小…"></textarea>
    <div class="err" id="fberr"></div>
    <div class="row"><button class="ghost" id="fbcancel">取消</button><button class="primary" id="fbsend">送出</button></div>
    <div class="small">留言只有管理員看得到。</div>
  </div></div>`;
  document.body.appendChild(el);
  const close = () => el.remove();
  el.onclick = e => { if (e.target === el) close(); };
  el.querySelector('#fbx').onclick = close; el.querySelector('#fbcancel').onclick = close;
  const WORD = ['', '不好玩', '普通偏弱', '還可以', '好玩', '超好玩！'];
  el.querySelectorAll('#stars button').forEach(b => b.onclick = () => {
    rating = +b.dataset.r;
    el.querySelectorAll('#stars button').forEach(x => { x.textContent = +x.dataset.r <= rating ? '★' : '☆'; x.classList.toggle('on', +x.dataset.r <= rating); });
    el.querySelector('#rtxt').textContent = WORD[rating];
  });
  el.querySelector('#fbsend').onclick = async () => {
    const text = el.querySelector('#fbt').value.trim();
    const err = el.querySelector('#fberr');
    if (!rating) { err.textContent = '請先點星星評分'; return; }
    const b = el.querySelector('#fbsend'); b.disabled = true; b.textContent = '送出中…';
    try {
      await G.cloud.sendFeedback({ rating, text, nick: store.get('name', ''), ver: VERSION, where: G.shown && G.shown.phase === 'over' ? '遊戲結束' : G.mode ? '遊戲中' : '首頁' });
      close(); toast('謝謝你的留言！');
    } catch (e) { console.error(e); err.textContent = '送出失敗，請再試一次'; b.disabled = false; b.textContent = '送出'; }
  };
}

// ======================= 管理員後台 =======================
const dstr = t => { if (!t) return '—'; const d = new Date(t); const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const DAY = 86400000;
async function showAdmin(tab = 'overview') {
  leaveRoom(); G.mode = null; G.state = null; G.shown = null;
  const back = () => { history.replaceState(null, '', location.pathname + location.search); showHome(); };
  const frame = body => {
    $ui.innerHTML = `<div class="admin"><div class="ahead"><b>🛠 台灣大富翁・管理後台</b><span class="small">${G.cloud.user ? esc(G.cloud.user.email || G.cloud.user.name) : ''}</span><button class="ghost sm" id="aback">回首頁</button></div><div class="abody">${body}</div></div>`;
    on('aback', back);
  };
  if (!G.cloud.user) {
    frame(`<div class="card stack"><p>請先用 Google 帳號登入。</p><button class="primary" id="alogin">使用 Google 帳號登入</button><div class="err" id="err"></div></div>`);
    on('alogin', async () => { try { await G.cloud.signIn(); if (G.cloud.user) { recordLoginOnce(); showAdmin(); } } catch (e) { document.getElementById('err').textContent = '登入失敗：' + (e.code || e.message); } });
    return;
  }
  frame('<div class="card">讀取中…</div>');
  let admin = null; try { admin = await G.cloud.adminUid(); } catch (e) { console.error(e); }
  if (!admin) {
    frame(`<div class="card stack"><h2>設定管理員</h2><p>目前還沒有管理員。按下面的按鈕，你現在登入的帳號（${esc(G.cloud.user.email)}）就會成為唯一的管理員，之後其他人都不能再認領。</p><button class="primary" id="claim">我是管理員，認領後台</button><div class="err" id="err"></div></div>`);
    on('claim', async () => { try { await G.cloud.claimAdmin(); toast('你已經是管理員了'); showAdmin(); } catch (e) { document.getElementById('err').textContent = '認領失敗：' + (e.message || e); } });
    return;
  }
  if (admin !== G.cloud.user.uid) { frame('<div class="card stack"><h2>沒有權限</h2><p>後台只有管理員可以進入。</p></div>'); return; }
  let data;
  try { data = await G.cloud.adminData(); } catch (e) { console.error(e); frame(`<div class="card err">讀取失敗：${esc(e.message || e)}</div>`); return; }
  const users = Object.entries(data.users).map(([uid, u]) => ({ uid, ...u })).sort((a, b) => (b.last || 0) - (a.last || 0));
  const games = Object.entries(data.games).map(([id, g]) => ({ id, ...g })).sort((a, b) => (b.t || 0) - (a.t || 0));
  const fbs = Object.entries(data.feedback).map(([id, f]) => ({ id, ...f })).sort((a, b) => (b.t || 0) - (a.t || 0));
  const t = Date.now();
  const active7 = users.filter(u => t - (u.last || 0) < 7 * DAY).length;
  const new7 = users.filter(u => t - (u.first || 0) < 7 * DAY).length;
  const played = users.filter(u => (u.plays || 0) > 0).length;
  const g7 = games.filter(g => t - g.t < 7 * DAY).length;
  const finished = games.filter(g => g.end).length;
  const avg = fbs.length ? (fbs.reduce((a, f) => a + (f.rating || 0), 0) / fbs.length) : 0;
  const dist = [5, 4, 3, 2, 1].map(n => [n, fbs.filter(f => f.rating === n).length]);
  // 最近 14 天每天的局數
  const days = Array.from({ length: 14 }, (_, k) => { const d = new Date(t - (13 - k) * DAY); d.setHours(0, 0, 0, 0); return d.getTime(); });
  const perDay = days.map(d => games.filter(g => g.t >= d && g.t < d + DAY).length);
  const maxDay = Math.max(1, ...perDay);
  const stat = (n, l) => `<div class="astat"><b>${n}</b><span>${l}</span></div>`;
  const stars = n => '★'.repeat(n || 0) + '☆'.repeat(5 - (n || 0));
  const tabs = [['overview', '總覽'], ['feedback', `留言（${fbs.length}）`], ['users', `玩家（${users.length}）`], ['games', `遊戲紀錄（${games.length}）`]];
  let body = `<div class="seg atabs">${tabs.map(([k, l]) => `<button data-at="${k}" class="${tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  if (tab === 'overview') {
    body += `<div class="astats">${stat(users.length, '登入過的玩家')}${stat(played, '實際玩過的玩家')}${stat(active7, '最近 7 天有來')}${stat(new7, '最近 7 天新玩家')}${stat(games.length, '總共開了幾局')}${stat(finished, '玩到結束的局數')}${stat(g7, '最近 7 天的局數')}${stat(fbs.length ? avg.toFixed(1) + ' ★' : '—', `平均評分（${fbs.length} 則）`)}</div>
      <div class="card"><h3>最近 14 天每天開了幾局</h3><div class="bars">${perDay.map((n, k) => `<div class="abar"><span class="v">${n || ''}</span><i style="height:${Math.round(n / maxDay * 100)}%"></i><span class="d">${new Date(days[k]).getMonth() + 1}/${new Date(days[k]).getDate()}</span></div>`).join('')}</div></div>
      <div class="card"><h3>評分分布</h3>${dist.map(([n, c]) => `<div class="dist"><span>${n} ★</span><i style="width:${fbs.length ? c / fbs.length * 100 : 0}%"></i><span>${c}</span></div>`).join('')}</div>
      <div class="card"><h3>最新留言</h3>${fbs.slice(0, 5).map(fbItem).join('') || '<p class="small">還沒有人留言。</p>'}</div>
      <div class="card stack danger"><h3>🗑️ 清除紀錄</h3>
        <p class="small">清除後無法復原。管理員身分不會被清掉；玩家下次登入會重新建立資料。</p>
        <div class="row wrap">
          <button class="ghost" data-clear="games">清除遊戲紀錄（${games.length} 局）</button>
          <button class="ghost" data-clear="feedback">清除留言（${fbs.length} 則）</button>
          <button class="ghost" data-clear="users">清除玩家資料（${users.length} 人）</button>
          <button class="primary" data-clear="all">全部清除</button>
        </div></div>`;
  }
  function fbItem(f) {
    return `<div class="fbitem"><div><span class="st">${stars(f.rating)}</span> <b>${esc(f.nick || f.name)}</b> <span class="small">${esc(f.email || '')}・${dstr(f.t)}・${esc(f.where || '')}・${esc((f.ver || '').split('・')[0])}</span>
      <button class="ghost sm" data-del="${esc(f.id)}">刪除</button></div><p>${f.text ? esc(f.text).replace(/\n/g, '<br>') : '<span class="small">（只有評分，沒有文字）</span>'}</p></div>`;
  }
  if (tab === 'feedback') body += `<div class="card">${fbs.map(fbItem).join('') || '<p class="small">還沒有人留言。</p>'}</div>`;
  if (tab === 'users') body += `<div class="card ascroll"><table class="atable"><tr><th>玩家</th><th>Email</th><th>遊戲暱稱</th><th>玩過幾局</th><th>登入次數</th><th>第一次來</th><th>最近一次</th></tr>${users.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.nick || '')}</td><td>${u.plays || 0}</td><td>${u.logins || 0}</td><td>${dstr(u.first)}</td><td>${dstr(u.last)}</td></tr>`).join('')}</table></div>`;
  if (tab === 'games') body += `<div class="card ascroll"><table class="atable"><tr><th>開始</th><th>玩家</th><th>方式</th><th>真人／電腦</th><th>勝利條件</th><th>結果</th><th>輪數</th><th>玩了多久</th></tr>${games.slice(0, 300).map(g => `<tr><td>${dstr(g.t)}</td><td>${esc(g.name)}</td><td>${g.mode === 'online' ? '連線房間' : '本機'}</td><td>${g.humans || 0}／${g.ais || 0}</td><td>${{ freedom: '被動收入', netWorth: '目標資產', time: '限時' }[g.winMode] || ''}</td><td>${g.end ? (g.won ? '🏆 獲勝' : `輸（${esc(g.winner || '')} 贏）`) : (g.last && Date.now() - g.last < 30 * 60000 ? '進行中' : '沒玩完（中途離開）')}</td><td>${g.rounds || '—'}</td><td>${(g.end || g.last) ? Math.max(1, Math.round(((g.end || g.last) - g.t) / 60000)) + ' 分' : '—'}</td></tr>`).join('')}</table>${games.length > 300 ? '<p class="small">只顯示最近 300 局</p>' : ''}</div>`;
  frame(body);
  document.querySelectorAll('[data-at]').forEach(b => b.onclick = () => showAdmin(b.dataset.at));
  const CLR = { games: ['games'], feedback: ['feedback'], users: ['users'], all: ['games', 'feedback', 'users'] };
  const CLR_NAME = { games: '所有遊戲紀錄', feedback: '所有留言', users: '所有玩家資料', all: '所有遊戲紀錄、留言和玩家資料' };
  document.querySelectorAll('[data-clear]').forEach(b => b.onclick = async () => {
    const k = b.dataset.clear;
    if (!confirm(`確定要清除${CLR_NAME[k]}嗎？\n清除後無法復原。`)) return;
    if (k === 'all' && prompt('最後確認：請輸入「清除」兩個字') !== '清除') { toast('沒有清除'); return; }
    try { await G.cloud.clearAll(CLR[k]); store.del('gameRecs'); toast('已清除' + CLR_NAME[k]); showAdmin(tab); }
    catch (e) { console.error(e); toast('清除失敗：' + (e.message || e)); }
  });
  document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('確定要刪除這則留言嗎？刪除後無法復原。')) return; await G.cloud.deleteFeedback(b.dataset.del); toast('已刪除'); showAdmin(tab); });
}

// 即時股市每 30 秒換一次價格：到了就更新畫面（正在搜尋股票時不打斷輸入）
setInterval(() => {
  const s = G.shown; if (!s || !s.settings || !s.settings.liveMarket || s.phase === 'over') return;
  const j = MKT.marketTime(Date.now()).j; if (j === G.lastTick) return;
  if (document.activeElement && document.activeElement.id === 'sq') return;
  renderGame();
}, 2000);

// ======================= 音樂與音效設定 =======================
function openAudio() {
  const old = document.getElementById('audiobox'); if (old) old.remove();
  const el = document.createElement('div'); el.id = 'audiobox'; el.className = 'modal fbmodal';
  const draw = () => {
    const a = audioPrefs(); const playing = currentTrack();
    el.innerHTML = `<div class="gcard"><div class="head" style="background:var(--ink)"><span>🎵 音樂與音效</span><button class="xbtn" id="ax" aria-label="關閉">✕</button></div><div class="inner stack">
      <div class="arow"><button class="tog ${a.music ? 'on' : ''}" id="amusic">${a.music ? '🔊' : '🔇'} 背景音樂</button>
        <input type="range" class="vol" min="0" max="100" step="5" value="${a.musicVol}" style="--v:${a.musicVol}%" id="amvol" aria-label="背景音樂音量"><b class="num" id="amvt">${a.musicVol}</b></div>
      <div class="arow"><button class="tog ${a.sfx ? 'on' : ''}" id="asfx">${a.sfx ? '🔊' : '🔇'} 音效</button>
        <input type="range" class="vol" min="0" max="100" step="5" value="${a.sfxVol}" style="--v:${a.sfxVol}%" id="asvol" aria-label="音效音量"><b class="num" id="asvt">${a.sfxVol}</b></div>
      <label>選曲</label>
      <div class="tracks">
        <button class="trk ${a.track === 'auto' ? 'on' : ''}" data-trk="auto"><span class="ti">🎬</span><b>自動依情境</b><span class="small">首頁輕快、平常溫暖、有人快贏了換戰鬥、快破產換緊張</span></button>
        ${Object.entries(TRACKS).map(([id, t]) => `<button class="trk ${a.track === id ? 'on' : ''}" data-trk="${id}"><span class="ti">${t.icon}</span><b>${t.name}${playing === id && a.music ? ' <span class="playing">♪ 播放中</span>' : ''}</b><span class="small">${t.desc}</span></button>`).join('')}
      </div>
      <div class="small">設定會記在這台裝置上。點曲目可以直接試聽。</div>
      <button class="primary" id="aok">完成</button>
    </div></div>`;
    const $ = id => el.querySelector('#' + id);
    $('ax').onclick = $('aok').onclick = () => el.remove();
    $('amusic').onclick = () => { unlock(); setMusic(!audioPrefs().music); draw(); };
    $('asfx').onclick = () => { unlock(); setSfx(!audioPrefs().sfx); draw(); if (audioPrefs().sfx) sfx.coin(); };
    $('amvol').oninput = e => { unlock(); setMusicVolume(e.target.value); $('amvt').textContent = e.target.value; e.target.style.setProperty('--v', e.target.value + '%'); };
    $('amvol').onchange = () => draw();
    $('asvol').oninput = e => { setSfxVolume(e.target.value); $('asvt').textContent = e.target.value; e.target.style.setProperty('--v', e.target.value + '%'); };
    $('asvol').onchange = () => { unlock(); sfx.coin(); draw(); };
    el.querySelectorAll('[data-trk]').forEach(b => b.onclick = () => { unlock(); const id = b.dataset.trk; setTrack(id); if (id !== 'auto') previewTrack(id); setTimeout(draw, 250); });
  };
  el.onclick = e => { if (e.target === el) el.remove(); };
  document.body.appendChild(el); draw();
}

// 關掉或離開網頁時馬上標成離線，電腦立刻接手，其他人也馬上看到（Firebase 斷線時也會自動標記）
addEventListener('pagehide', () => { const r = G.room; if (r && r.t) { try { r.t.set(`${r.base}/members/${r.uid}/online`, false); } catch { /* 已經斷線 */ } } });

// 桌遊俱樂部：大富翁自己的同時在線上限、打開紀錄（含裝置螢幕）、程式錯誤回報（桌遊俱樂部後台看得到）
joinClub(VERSION);
