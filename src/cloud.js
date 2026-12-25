// 帳號登入（Google）、遊玩統計、留言評分、管理員後台
// 資料位置：
//   config/admin        管理員的 uid（第一次用 Google 登入並按「認領管理員」的人）
//   users/{uid}         玩家資料：名字、Email、第一次／最近登入、登入次數、玩過幾局
//   games/{id}          每一局的紀錄：誰、單機或連線、幾個真人／電腦、開始與結束時間、輪數、是否獲勝
//   feedback/{id}       留言評分（只有管理員看得到）
import { getFirebase } from './net.js';
import { blockInApp, popupFailed, IN_APP_ERROR } from './inapp.js';

const now = () => Date.now();

// ---------- 正式版：Firebase ----------
async function firebaseCloud() {
  const { a, auth, d, db } = await getFirebase();
  const r = p => db.ref(d, p);
  const get = async p => (await db.get(r(p))).val();
  const toUser = u => (u && !u.isAnonymous ? { uid: u.uid, name: u.displayName || (u.email || '').split('@')[0] || '玩家', email: u.email || '', photo: u.photoURL || '' } : null);
  try { await auth.getRedirectResult(a); } catch (e) { console.warn('redirect', e); }
  await new Promise(res => { const off = auth.onAuthStateChanged(a, () => { off(); res(); }); });
  const c = {
    user: toUser(a.currentUser),
    async signIn(hint) {
      if (blockInApp()) throw IN_APP_ERROR();
      // hint：大廳登入的 Email，直接帶入同一個帳號（通常不用再選）
      const p = new auth.GoogleAuthProvider(); p.setCustomParameters(hint ? { login_hint: hint } : { prompt: 'select_account' });
      try { await auth.signInWithPopup(a, p); }
      catch (e) {
        throw popupFailed(e);
      }
      c.user = toUser(a.currentUser);
    },
    // 桌遊俱樂部交過來的 Google 憑證（不用再跳出登入視窗）
    async signInWithGoogleToken(idToken) {
      await auth.signInWithCredential(a, auth.GoogleAuthProvider.credential(idToken));
      c.user = toUser(a.currentUser);
    },
    async signOut() { await auth.signOut(a); c.user = null; },
    adminUid: () => get('config/admin'),
    async claimAdmin() { await db.set(r('config/admin'), c.user.uid); },
    async recordLogin(nick) {
      const u = c.user; if (!u) return;
      const old = (await get(`users/${u.uid}`)) || {};
      await db.update(r(`users/${u.uid}`), { name: u.name, email: u.email, photo: u.photo, nick: nick || '', first: old.first || now(), last: now(), logins: (old.logins || 0) + 1 });
    },
    async touch(nick) { if (c.user) await db.update(r(`users/${c.user.uid}`), { last: now(), nick: nick || '' }); },
    async gameStart(info) {
      const u = c.user; if (!u) return null;
      const ref = db.push(r('games'));
      await db.set(ref, { uid: u.uid, name: u.name, t: now(), ...info });
      await db.runTransaction(r(`users/${u.uid}/plays`), v => (v || 0) + 1);
      return ref.key;
    },
    async gameEnd(id, info) { if (id && c.user) await db.update(r(`games/${id}`), { end: now(), last: now(), ...info }); },
    async gameProgress(id, info) { if (id && c.user) await db.update(r(`games/${id}`), { last: now(), ...info }); },
    async sendFeedback(f) {
      const u = c.user;
      await db.set(db.push(r('feedback')), { uid: u.uid, name: u.name, email: u.email, t: now(), ...f });
    },
    async adminData() {
      const [users, games, feedback] = await Promise.all([get('users'), get('games'), get('feedback')]);
      return { users: users || {}, games: games || {}, feedback: feedback || {} };
    },
    deleteFeedback: id => db.remove(r(`feedback/${id}`)),
    clearAll: what => Promise.all(what.map(k => db.remove(r(k)))),   // 管理員清除紀錄：games、feedback、users
  };
  return c;
}

// ---------- 測試版：網址加 ?net=local 時用，資料存在這台電腦的瀏覽器 ----------
function localCloud() {
  const K = 'tm_fakecloud';
  const load = () => { try { return JSON.parse(localStorage.getItem(K) || '{}'); } catch { return {}; } };
  const save = v => localStorage.setItem(K, JSON.stringify(v));
  const U = () => { try { return JSON.parse(sessionStorage.getItem('tm_fakeuser') || 'null'); } catch { return null; } };
  const id = () => 'f' + now().toString(36) + Math.random().toString(36).slice(2, 6);
  const c = {
    user: U(),
    async signIn() {
      const n = sessionStorage.getItem('tm_bc_uid') || ('u' + Math.random().toString(36).slice(2, 8));
      c.user = { uid: 'g_' + n, name: '測試玩家 ' + n.slice(-3), email: n + '@example.com', photo: '' };
      sessionStorage.setItem('tm_fakeuser', JSON.stringify(c.user));
    },
    async signInWithGoogleToken(t) {
      if (!String(t).startsWith('fake:')) throw Object.assign(new Error('測試模式只接受假憑證'), { code: 'auth/invalid-credential' });
      const u = JSON.parse(decodeURIComponent(escape(atob(t.slice(5)))));
      c.user = { uid: 'g_' + u.uid, name: u.name, email: u.email, photo: u.photo || '' };
      sessionStorage.setItem('tm_fakeuser', JSON.stringify(c.user));
    },
    async signOut() { sessionStorage.removeItem('tm_fakeuser'); c.user = null; },
    adminUid: async () => (load().config || {}).admin || null,
    async claimAdmin() { const v = load(); v.config = v.config || {}; if (v.config.admin) throw new Error('已經有管理員了'); v.config.admin = c.user.uid; save(v); },
    async recordLogin(nick) {
      const v = load(); v.users = v.users || {}; const old = v.users[c.user.uid] || {};
      v.users[c.user.uid] = { ...old, name: c.user.name, email: c.user.email, nick, first: old.first || now(), last: now(), logins: (old.logins || 0) + 1 }; save(v);
    },
    async touch(nick) { const v = load(); if (v.users && v.users[c.user.uid]) { v.users[c.user.uid].last = now(); v.users[c.user.uid].nick = nick; save(v); } },
    async gameStart(info) {
      const v = load(); const k = id(); v.games = v.games || {}; v.games[k] = { uid: c.user.uid, name: c.user.name, t: now(), ...info };
      v.users = v.users || {}; v.users[c.user.uid] = v.users[c.user.uid] || {}; v.users[c.user.uid].plays = (v.users[c.user.uid].plays || 0) + 1; save(v); return k;
    },
    async gameEnd(k, info) { const v = load(); if (v.games && v.games[k]) { Object.assign(v.games[k], { end: now(), last: now(), ...info }); save(v); } },
    async gameProgress(k, info) { const v = load(); if (v.games && v.games[k]) { Object.assign(v.games[k], { last: now(), ...info }); save(v); } },
    async sendFeedback(f) { const v = load(); v.feedback = v.feedback || {}; v.feedback[id()] = { uid: c.user.uid, name: c.user.name, email: c.user.email, t: now(), ...f }; save(v); },
    async adminData() { const v = load(); if ((v.config || {}).admin !== c.user.uid) throw new Error('PERMISSION_DENIED'); return { users: v.users || {}, games: v.games || {}, feedback: v.feedback || {} }; },
    async deleteFeedback(k) { const v = load(); delete v.feedback[k]; save(v); },
    async clearAll(what) { const v = load(); for (const k of what) delete v[k]; save(v); },
  };
  return c;
}

export async function initCloud(local) { return local ? localCloud() : firebaseCloud(); }
