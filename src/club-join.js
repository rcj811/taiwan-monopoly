// 大富翁加入桌遊俱樂部：來客數限制（大富翁自己的上限）＋紀錄（打開遊戲、裝置螢幕、程式錯誤）。
// 寫在大富翁自己的資料庫；桌遊俱樂部後台會另外連過來讀。對局和留言沿用大富翁原本的 games／feedback。
import { getFirebase } from './net.js';
import { clubGate } from './club-gate.js';
import { clubTrack } from './club-track.js';
import { CLUB_URL } from './club.js';

const LOCAL = new URLSearchParams(location.search).get('net') === 'local';
export function joinClub(ver) {
  const c = LOCAL ? Promise.resolve(null) : (async () => {
    const { a, db, d } = await getFirebase();
    if (a.authStateReady) await a.authStateReady();
    const u = a.currentUser;
    if (!u || u.isAnonymous) return null;   // 沒用 Google 登入的不算人數、不記錄
    let off = 0;
    db.onValue(db.ref(d, '.info/serverTimeOffset'), s => { off = s.val() || 0; });
    return { u, io: {
      get: async p => (await db.get(db.ref(d, p))).val(),
      newKey: () => db.push(db.ref(d, 'presence')).key,
      join: async p => { const r = db.ref(d, p); await db.onDisconnect(r).remove(); await db.set(r, db.serverTimestamp()); },
      now: () => Date.now() + off,
      onReconnect: cb => { let was = null; db.onValue(db.ref(d, '.info/connected'), s => { const v = !!s.val(); if (v && was === false) cb(); if (was !== null || v) was = v; }); },
      push: async (p, v) => { const r = db.push(db.ref(d, p)); await db.set(r, v); return r.key; },
      update: (p, v) => db.update(db.ref(d, p), v),
    } };
  })().catch(e => { console.warn('桌遊俱樂部連線略過', e); return null; });
  const T = clubTrack({
    ready: c.then(x => (x ? { uid: x.u.uid, name: x.u.displayName || (x.u.email || '').split('@')[0] || '玩家' } : null)),
    push: async (p, v) => (await c).io.push(p, v), update: async (p, v) => (await c).io.update(p, v), now: () => Date.now(),
  }, 'monopoly', ver);
  c.then(x => { if (x) clubGate(x.io, { uid: x.u.uid, back: CLUB_URL }); });
  return T;
}
