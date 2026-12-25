// 線上房間：Firebase Realtime Database（測試時可換成記憶體版本）
// 資料位置：lobby/{房號} 只記錄房號存在；rooms/{房號}/{密碼雜湊}/... 才是房間內容，
// 不知道密碼就算不出路徑，也就讀不到房間。

export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCiOmuyV3hxXodrGkFrvwC8KwgZ5m_Ciyg',
  authDomain: 'taiwan-monopoly-7ddd6.firebaseapp.com',
  databaseURL: 'https://taiwan-monopoly-7ddd6-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'taiwan-monopoly-7ddd6',
  storageBucket: 'taiwan-monopoly-7ddd6.firebasestorage.app',
  messagingSenderId: '42329049509',
  appId: '1:42329049509:web:e097de92a5c9984171004c',
};

// 放在桌遊俱樂部網站底下（/monopoly/）時：用固定名字 'monopoly'，大廳登入時就會順便幫大富翁登入好（登入狀態共用），不用再登入一次
export const ON_CLUB = typeof location !== 'undefined' && /^rcj-boardgame-club\.(web\.app|firebaseapp\.com)$/.test(location.hostname);
// 大廳登入的 Google 帳號 Email（只在桌遊俱樂部網站上讀得到；用來在登入視窗帶入同一個帳號）
export async function clubEmail() {
  if (!ON_CLUB) return '';
  try {
    const [cfg, { initializeApp, getApps }, auth] = await Promise.all([
      fetch('/__/firebase/init.json').then(r => (r.ok ? r.json() : null)), import('firebase/app'), import('firebase/auth'),
    ]);
    if (!cfg || !cfg.apiKey) return '';
    const app = getApps().find(x => x.name === '[DEFAULT]') || initializeApp(cfg);
    const a = auth.getAuth(app);
    if (a.authStateReady) await a.authStateReady();
    const u = a.currentUser;
    return u && !u.isAnonymous ? u.email || '' : '';
  } catch { return ''; }
}

// ---------- Firebase 傳輸層 ----------
let fbPromise = null;
export function getFirebase() {
  if (!fbPromise) fbPromise = (async () => {
    const [{ initializeApp }, auth, db] = await Promise.all([
      import('firebase/app'), import('firebase/auth'), import('firebase/database'),
    ]);
    const app = ON_CLUB ? initializeApp(FIREBASE_CONFIG, 'monopoly') : initializeApp(FIREBASE_CONFIG);
    return { app, auth, db, a: auth.getAuth(app), d: db.getDatabase(app) };
  })();
  return fbPromise;
}
export async function firebaseTransport() {
  const { a, auth, db, d } = await getFirebase();
  // 已用 Google 登入就用 Google 帳號；沒有才用匿名
  const user = a.currentUser || (await auth.signInAnonymously(a)).user;
  const r = p => db.ref(d, p);
  return {
    uid: user.uid,
    get: async p => (await db.get(r(p))).val(),
    set: (p, v) => db.set(r(p), v),
    update: (p, v) => db.update(r(p), v),
    remove: p => db.remove(r(p)),
    push: async (p, v) => (await db.push(r(p), v)).key,
    on: (p, cb) => db.onValue(r(p), snap => cb(snap.val())),
    onChildAdded: (p, cb) => db.onChildAdded(r(p), snap => cb(snap.key, snap.val())),
    onChildAddedLast: (p, n, cb) => db.onChildAdded(db.query(r(p), db.limitToLast(n)), snap => cb(snap.key, snap.val())),
    txn: async (p, fn) => { const res = await db.runTransaction(r(p), fn); return { committed: res.committed, value: res.snapshot.val() }; },
    onDisconnectSet: (p, v) => db.onDisconnect(r(p)).set(v),
    onConnected: cb => db.onValue(r('.info/connected'), snap => cb(!!snap.val())),
  };
}

// ---------- 記憶體傳輸層（本機測試多人用） ----------
export function memoryHub() {
  return { data: {}, listeners: [], n: 0 };
}
export function memoryTransport(hub, uid) {
  const parts = p => p.split('/').filter(Boolean);
  const getAt = p => parts(p).reduce((o, k) => (o == null ? undefined : o[k]), hub.data);
  const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const setAt = (p, v) => {
    const ks = parts(p); let o = hub.data;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    if (v == null) delete o[ks.at(-1)]; else o[ks.at(-1)] = clone(v);
  };
  // 測試用：網址加 &sync=1 時，寫入當下立刻通知（跟真的 Firebase 一樣），用來抓「事件順序」的問題
  const SYNC = typeof location !== 'undefined' && /[?&]sync=1\b/.test(location.search);
  const fire = () => (SYNC ? f => f() : f => setTimeout(f, 0))(() => {
    for (const l of [...hub.listeners]) {
      const v = getAt(l.p);
      if (l.kind === 'value') { const j = JSON.stringify(v ?? null); if (j !== l.last) { l.last = j; l.cb(clone(v)); } }
      else if (l.kind === 'child') {
        for (const k of Object.keys(v || {})) if (!l.seen.has(k)) { l.seen.add(k); l.cb(k, clone(v[k])); }
      }
    }
  });
  const listen = l => { hub.listeners.push(l); fire(); return () => { hub.listeners = hub.listeners.filter(x => x !== l); }; };
  return {
    uid,
    get: async p => clone(getAt(p)),
    set: async (p, v) => { setAt(p, v); fire(); },
    update: async (p, v) => { for (const k of Object.keys(v)) setAt(p + '/' + k, v[k]); fire(); },
    remove: async p => { setAt(p, null); fire(); },
    push: async (p, v) => { const k = 'k' + String(++hub.n).padStart(8, '0'); setAt(p + '/' + k, v); fire(); return k; },
    on: (p, cb) => listen({ kind: 'value', p, cb, last: undefined }),
    onChildAdded: (p, cb) => listen({ kind: 'child', p, cb, seen: new Set() }),
    onChildAddedLast: (p, n, cb) => listen({ kind: 'child', p, cb, seen: new Set() }),
    txn: async (p, fn) => { const cur = clone(getAt(p)); const nv = fn(cur); if (nv === undefined) return { committed: false, value: cur }; setAt(p, nv); fire(); return { committed: true, value: nv }; },
    onDisconnectSet: async () => {},
    onConnected: cb => { setTimeout(() => cb(true), 0); },
  };
}

// ---------- 跨分頁傳輸層（同一台電腦開多個分頁測試連線用，網址加 ?net=local） ----------
export function broadcastTransport() {
  const hub = memoryHub();
  let uid = null;
  try { uid = sessionStorage.getItem('tm_bc_uid'); } catch { /* 無法存取 */ }
  if (!uid) { uid = 'u' + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem('tm_bc_uid', uid); } catch { /* 無法存取 */ } }
  const t = memoryTransport(hub, uid);
  const bc = new BroadcastChannel('tm-net');
  const local = { set: t.set, update: t.update, remove: t.remove, push: t.push, txn: t.txn };
  const relay = (op, args) => bc.postMessage({ op, args });
  t.set = async (p, v) => { await local.set(p, v); relay('set', [p, v]); };
  t.update = async (p, v) => { await local.update(p, v); relay('update', [p, v]); };
  t.remove = async p => { await local.remove(p); relay('remove', [p]); };
  t.push = async (p, v) => { const k = uid + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await local.set(p + '/' + k, v); relay('set', [p + '/' + k, v]); return k; };
  t.txn = async (p, fn) => { const r = await local.txn(p, fn); if (r.committed) relay('set', [p, r.value]); return r; };
  bc.onmessage = e => {
    const { op, args } = e.data;
    if (op === 'hello') bc.postMessage({ op: 'snapshot', args: [hub.data] });
    else if (op === 'snapshot') { if (!Object.keys(hub.data).length) { hub.data = args[0]; local.update('', {}); } }
    else local[op](...args);
  };
  bc.postMessage({ op: 'hello' });
  return new Promise(res => setTimeout(() => res(t), 150));
}

// ---------- 房間 ----------
async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 24);
}
export const roomKey = (code, pw) => sha(`taiwan-monopoly:${code}:${pw}`);

export class Room {
  static version = '';
  constructor(t, code, key, name) {
    this.t = t; this.code = code; this.key = key; this.name = name;
    this.base = `rooms/${code}/${key}`;
    this.meta = null; this.seats = []; this.members = {}; this.state = null; this.chat = [];
    this.listeners = new Set(); this.unsubs = [];
  }
  get uid() { return this.t.uid; }
  get isHost() { return !!this.meta && this.meta.hostUid === this.uid; }
  onChange(cb) { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  emit(what) { for (const cb of this.listeners) cb(what, this); }

  static async create(t, name, password, settings, seats) {
    let code = null;
    for (let k = 0; k < 20 && !code; k++) {
      const c = String(Math.floor(100000 + Math.random() * 900000));
      const res = await t.txn(`lobby/${c}`, cur => (cur ? undefined : { h: t.uid, t: Date.now() }));
      if (res.committed) code = c;
    }
    if (!code) throw new Error('建立房間失敗，請再試一次');
    const key = await roomKey(code, password);
    const room = new Room(t, code, key, name);
    seats = seats.map((s, i) => (i === 0 ? { type: 'human', uid: t.uid, name } : s));
    await t.set(room.base, {
      meta: { hostUid: t.uid, hostName: name, settings, status: 'lobby', createdAt: Date.now(), ver: Room.version },
      seats,
    });
    await room.enter();
    return room;
  }

  static async join(t, code, password, name) {
    code = String(code).trim();
    if (!/^\d{6}$/.test(code)) throw new Error('房號是 6 位數字');
    const lobby = await t.get(`lobby/${code}`);
    if (!lobby) throw new Error('找不到這個房號');
    const key = await roomKey(code, password);
    const room = new Room(t, code, key, name);
    const meta = await t.get(room.base + '/meta');
    if (!meta) throw new Error('密碼錯誤');
    await room.enter();
    return room;
  }

  async enter() {
    const t = this.t; const me = `${this.base}/members/${t.uid}`;
    await t.set(me, { name: this.name, online: true, t: Date.now(), ver: Room.version });
    // 每次重新連上都要重新登記「斷線時標記離線」，並把自己標回上線
    t.onConnected(c => {
      this.connected = c; this.emit('conn');
      if (c && this.unsubs.length) { t.onDisconnectSet(me + '/online', false); t.update(me, { online: true, t: Date.now() }); }
    });
    t.onDisconnectSet(me + '/online', false);
    this.heartbeat(); this.hb = setInterval(() => this.heartbeat(), 60000);
    this.unsubs.push(
      t.on(this.base + '/meta', v => {
        this.meta = v; this.emit('meta');
        // 房主更新後重新進房，順便更新房間記錄的版本
        if (v && v.hostUid === t.uid && v.ver !== Room.version) t.update(this.base + '/meta', { ver: Room.version });
      }),
      t.on(this.base + '/seats', v => { this.seats = toArr(v); this.emit('seats'); }),
      t.on(this.base + '/members', v => { this.members = v || {}; this.emit('members'); if (this.isHost) this.autoSeat(); }),
      t.on(this.base + '/state', v => { if (v && v.json) { this.state = JSON.parse(v.json); this.state.hist = this.hist || {}; this.emit('state'); } }),
      // 股價歷史很大，只在換月時另外寫一次，不跟著每個動作傳
      t.on(this.base + '/hist', v => { if (v && v.json) { this.hist = JSON.parse(v.json); if (this.state) this.state.hist = this.hist; this.emit('hist'); } }),
      t.onChildAddedLast(this.base + '/chat', 30, (k, v) => { this.chat.push(v); if (this.chat.length > 50) this.chat.shift(); this.emit('chat'); }),
    );
  }

  leave() { clearInterval(this.hb); this.unsubs.forEach(u => u && u()); this.unsubs = []; this.t.set(`${this.base}/members/${this.uid}/online`, false); }
  // 有真人在房間就每分鐘回報一次；沒有人回報超過 30 分鐘的房間會被清掉
  heartbeat() { this.t.update(`lobby/${this.code}`, { t: Date.now() }).catch(() => {}); }
  async markOver(over) { await this.t.update(`lobby/${this.code}`, { over: !!over, t: Date.now() }).catch(() => {}); }
  // 清掉已經沒人或已經結束的房間（任何人進來時順手清理）
  static async cleanup(t) {
    let all; try { all = await t.get('lobby'); } catch { return 0; }
    const now = Date.now(); let n = 0;
    for (const [code, v] of Object.entries(all || {})) {
      if (!v || typeof v.t !== 'number') continue;
      const stale = now - v.t > ABANDON_MS || (v.over && now - v.t > OVER_MS);
      if (!stale) continue;
      try { await t.remove(`rooms/${code}`); await t.remove(`lobby/${code}`); n++; } catch { /* 規則不允許就略過 */ }
    }
    return n;
  }
  // 房號是否還有效（給首頁「回到上次的房間」用）
  static async alive(t, code) {
    try { const v = await t.get(`lobby/${code}`); return !!v && !v.over && Date.now() - (v.t || 0) < ABANDON_MS; } catch { return false; }
  }

  async rename(name) {
    name = String(name).trim().slice(0, 12); if (!name) return;
    this.name = name; await this.t.update(`${this.base}/members/${this.uid}`, { name });
  }
  // 房主：把新進來的人放進空位、同步暱稱
  async autoSeat() {
    if (!this.meta || this.meta.status !== 'lobby') return;
    const seats = this.seats.map(s => ({ ...s }));
    let changed = false;
    seats.forEach(s => { const m = s.uid && this.members[s.uid]; if (m && m.name && m.name !== s.name) { s.name = m.name; changed = true; } });
    const seated = new Set(seats.filter(s => s.uid).map(s => s.uid));
    for (const [uid, m] of Object.entries(this.members)) {
      if (seated.has(uid) || !m.online) continue;
      const i = seats.findIndex(s => s.type === 'open');
      if (i < 0) break;
      seats[i] = { type: 'human', uid, name: m.name }; seated.add(uid); changed = true;
    }
    // 離線且還在大廳的人讓出座位
    seats.forEach((s, i) => { if (s.type === 'human' && s.uid !== this.uid && this.members[s.uid] && !this.members[s.uid].online) { seats[i] = { type: 'open' }; changed = true; } });
    if (changed) await this.t.set(this.base + '/seats', seats);
  }
  async setSeats(seats) { await this.t.set(this.base + '/seats', seats); }
  async setSettings(settings) { await this.t.update(this.base + '/meta', { settings }); }
  async setReady(ready) { await this.t.update(`${this.base}/members/${this.uid}`, { ready }); }
  async writeState(state) {
    const { hist, ...rest } = state;
    if (hist && (state.month !== this.histMonth || !this.hist)) { this.histMonth = state.month; this.hist = hist; await this.t.set(this.base + '/hist', { json: JSON.stringify(hist), m: state.month || 0 }); }
    await this.t.set(this.base + '/state', { json: JSON.stringify(rest), seq: state.seq });
  }
  async setStatus(status) { await this.t.update(this.base + '/meta', { status }); }
  async sendAction(a) { await this.t.push(this.base + '/actions', { uid: this.uid, a, t: Date.now() }); }
  async sendChat(text) {
    text = String(text).trim().slice(0, 200); if (!text) return;
    await this.t.push(this.base + '/chat', { uid: this.uid, name: this.name, text, t: Date.now() });
  }
  // 房主：接收大家送來的動作
  listenActions(cb) {
    // 先處理再刪除，少等一次網路來回
    this.unsubs.push(this.t.onChildAdded(this.base + '/actions', (k, v) => {
      if (v && v.a) cb(v.uid, v.a);
      this.t.remove(`${this.base}/actions/${k}`).catch(() => {});
    }));
  }
  isOnline(uid) { const m = this.members[uid]; return !!(m && m.online); }
  async close() { await this.t.remove(this.base); await this.t.remove(`lobby/${this.code}`); }
}
// 房間裡所有玩家都斷線超過 10 分鐘（沒有人回報心跳）就關閉；遊戲結束的房間 5 分鐘後關閉
export const ABANDON_MS = 10 * 60000, OVER_MS = 5 * 60000;
const toArr = v => (Array.isArray(v) ? v : v ? Object.keys(v).sort((a, b) => a - b).map(k => v[k]) : []);
