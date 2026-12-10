// ⚠️ 這支檔案和 rcj811/army-chess 的 portal/club-track.js 相同，改的時候兩邊一起改
// 桌遊俱樂部共用紀錄：每款遊戲的開啟次數、對局、留言（建議／問題回報）、程式錯誤，給後台看。
// 大廳的程式直接載入；遊戲打包時引用。只有登入的玩家才會寫入（沒登入照常玩，不記錄）。
// 資料位置（都只有管理員看得到）：
//   visits/{id}   打開遊戲：{ uid, g, ver, dev, os, br, vw, vh, sw, sh, dpr, ori, touch, rot?, t, last }（last 每兩分鐘更新，算停留多久）
//   games/{id}    對局：{ uid, name, g, ver, t, end?, mode, level, np, won, result, moves… }
//   feedback/{id} 留言：{ uid, name, nick, g, kind（suggest/bug/other）, rating?, text, ver, dev, t }
//   errors/{id}   程式錯誤：{ uid, g, ver, msg, stack, where, dev, ua, t }
export const GAME_NAMES = {
  army: '陸軍棋', monopoly: '台灣大富翁', watermelon: '西瓜棋', xiangqi: '山水象棋', blocks: '方塊領地',
  armor: '飛狼突擊隊', bingo: '夜市賓果', mahjong: '台灣麻將', wild: '變色大戰', portal: '大廳',
};
export const KINDS = { suggest: '👍 建議', bug: '🐞 問題回報', other: '💬 其他' };
// 裝置與螢幕：給後台看大家用什麼螢幕玩，方便針對尺寸調整版面
export function deviceInfo() {
  const ua = navigator.userAgent || '', mtp = navigator.maxTouchPoints || 0;
  const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && mtp > 1);   // 新 iPad 會假裝成 Mac
  const tablet = ipad || (/Android/.test(ua) && !/Mobile/.test(ua)) || /Tablet|Silk|Kindle|PlayBook/i.test(ua);
  const phone = !tablet && /Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua);
  const os = ipad ? 'iPadOS' : /iPhone|iPod/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /CrOS/.test(ua) ? 'ChromeOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '其他';
  const br = /\bLine\//i.test(ua) ? 'LINE 內建' : /FBAN|FBAV|FB_IAB/.test(ua) ? 'Facebook 內建' : /Instagram/.test(ua) ? 'Instagram 內建' : /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '其他';
  const vw = Math.round(innerWidth), vh = Math.round(innerHeight);
  return { dev: phone ? '手機' : tablet ? '平板' : '電腦', os, br, vw, vh, sw: screen.width, sh: screen.height, dpr: Math.round((devicePixelRatio || 1) * 100) / 100, ori: vw > vh ? '橫' : '直', touch: mtp > 0 };
}
const dev = () => deviceInfo().dev;

// io：{ ready: Promise<{uid,name}|null>, push(path, obj) → key, update(path, obj), now }
export function clubTrack(io, g, ver) {
  let user = null, gameId = null, visitId = null;
  const done = new Set(), dup = k => { if (k == null) return false; if (done.has(k)) return true; done.add(k); return false; };
  const errQ = [], seen = new Set();
  const safe = p => p.catch(e => console.warn('紀錄寫入失敗', e));
  const base = () => ({ uid: user.uid, g, ver: String(ver || '').slice(0, 60), dev: dev() });

  // ---- 程式錯誤：自動收集（同一個錯誤一頁只送一次，一頁最多 8 筆） ----
  function onErr(msg, stack, where) {
    msg = String(msg || '').slice(0, 300);
    if (!msg || /ResizeObserver loop|^Script error\.?$|chrome-extension|moz-extension|safari-extension|Load failed|NetworkError|Failed to fetch|AbortError/i.test(msg + stack)) return;
    if (seen.has(msg) || seen.size >= 8) return;
    seen.add(msg);
    const d = deviceInfo();
    const rec = { msg, stack: String(stack || '').slice(0, 1500), where: String(where || location.pathname).slice(0, 200), ua: navigator.userAgent.slice(0, 200), os: d.os, br: d.br, scr: `${d.vw}×${d.vh}` };
    if (user) send(rec); else errQ.push(rec);
  }
  const send = rec => safe(io.push('errors', { ...base(), ...rec, t: io.now() }));
  addEventListener('error', e => onErr(e.message || (e.error && e.error.message), e.error && e.error.stack, e.filename ? `${e.filename.split('/').pop()}:${e.lineno}` : ''));
  addEventListener('unhandledrejection', e => { const r = e.reason || {}; onErr(r.message || String(r), r.stack, 'promise'); });

  io.ready.then(u => {
    if (!u) return;
    user = u;
    errQ.splice(0).forEach(send);
    // 打開遊戲（停留時間每兩分鐘更新一次）
    const di = deviceInfo();
    io.push('visits', { ...base(), ...di, t: io.now(), last: io.now() }).then(k => {
      visitId = k;
      // 中途轉向（直↔橫）也記下來
      let ori = di.ori;
      addEventListener('resize', () => { const o = innerWidth > innerHeight ? '橫' : '直'; if (o !== ori) { ori = o; safe(io.update(`visits/${visitId}`, { uid: user.uid, g, rot: true })); } });
      setInterval(() => { if (!document.hidden) safe(io.update(`visits/${visitId}`, { uid: user.uid, g, last: io.now() })); }, 120000);
    }).catch(e => console.warn(e));
  }).catch(() => {});

  const T = {
    get user() { return user; },
    // 一局開始；info 例如 { mode: 'ai', level: 'hard', np: 2 }
    start(info = {}) {
      gameId = null;
      if (!user) return;
      const p = io.push('games', { ...base(), name: user.name, t: io.now(), ...clean(info) });
      p.then(k => { gameId = k; }).catch(e => console.warn(e));
      T._pending = p;
    },
    // 一局結束；info 例如 { won: true, result: '藍方 62：48', moves: 40 }
    // key：同一局只記一次（例如連線重新同步又跑一次結算時）
    async end(info = {}, key) {
      if (!user || dup(key)) return;
      if (!gameId && T._pending) { try { await T._pending; } catch { /* 沒寫成功 */ } T._pending = null; }
      if (!gameId) { await T.round(info); return; }   // 沒記到開局（例如連線房間）就整局一起記
      const id = gameId; gameId = null;
      await safe(io.update(`games/${id}`, { uid: user.uid, end: io.now(), last: io.now(), ...clean(info) }));
    },
    // 沒有明確開局時間的遊戲：一局打完一次記
    async round(info = {}, key) {
      if (!user || dup(key)) return;
      const t = io.now();
      await safe(io.push('games', { ...base(), name: user.name, t: info.t || t, end: t, last: t, ...clean(info) }));
    },
    async feedback(f) {
      if (!user) throw new Error('請先到桌遊俱樂部用 Google 登入');
      const d = deviceInfo();
      const rec = { ...base(), name: user.name, t: io.now(), os: d.os, br: d.br, scr: `${d.vw}×${d.vh}`, kind: f.kind || 'other', text: String(f.text || '').slice(0, 1000), where: String(f.where || '').slice(0, 40) };
      if (f.rating) rec.rating = f.rating;
      if (f.nick) rec.nick = String(f.nick).slice(0, 20);
      await io.push('feedback', rec);
    },
    error: onErr,
  };
  return T;
}
const clean = o => { const r = {}; for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && !(typeof v === 'number' && !isFinite(v))) r[k] = typeof v === 'string' ? v.slice(0, 200) : v; return r; };

// ===== 遊戲裡的「💬 意見」小標籤＋留言視窗 =====
export function feedbackTab(T, { gameName = '', getNick = () => '', where = () => '', side = 'right', top = '42%' } = {}) {
  if (document.getElementById('clubFbTab')) return;
  const css = document.createElement('style');
  css.textContent = `#clubFbTab{position:fixed;${side}:0;top:${top};z-index:9000;writing-mode:vertical-rl;padding:9px 5px;border:0;border-radius:${side === 'right' ? '10px 0 0 10px' : '0 10px 10px 0'};background:rgba(224,163,37,.88);color:#3a2000;font:900 13px/1 "Noto Sans TC",system-ui,sans-serif;letter-spacing:2px;cursor:pointer;box-shadow:0 2px 10px rgba(0,0,0,.35);opacity:.78;transition:opacity .2s}
#clubFbTab:hover{opacity:1}
#clubFb{position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(10,6,2,.6);font-family:"Noto Sans TC",system-ui,sans-serif}
#clubFb .b{width:100%;max-width:400px;background:linear-gradient(#fff9ea,#f3e3bd);color:#3a2410;border:3px solid #e0a325;border-radius:18px;padding:16px;box-shadow:0 14px 40px rgba(0,0,0,.5)}
#clubFb h3{margin:0 0 8px;font-size:19px;text-align:center}
#clubFb .k{display:flex;gap:5px;margin:6px 0}
#clubFb .k button{flex:1;font:inherit;font-size:13px;font-weight:700;padding:7px 2px;border-radius:10px;border:2px solid #d9b76a;background:#fff;color:#3a2410;cursor:pointer}
#clubFb .k button.on{background:#e0a325;border-color:#b07d10;color:#fff}
#clubFb .s{display:flex;justify-content:center;gap:4px;margin:6px 0;font-size:28px}
#clubFb .s button{border:0;background:none;cursor:pointer;font-size:28px;line-height:1;padding:0 2px;color:#d9b76a}
#clubFb .s button.on{color:#f0a000}
#clubFb textarea{width:100%;box-sizing:border-box;min-height:96px;font:inherit;font-size:15px;padding:8px;border-radius:10px;border:2px solid #d9b76a;resize:vertical}
#clubFb .r{display:flex;gap:8px;margin-top:10px}
#clubFb .r button{flex:1;font:inherit;font-weight:900;font-size:16px;padding:10px;border-radius:12px;border:0;cursor:pointer}
#clubFb .go{background:linear-gradient(#ff7a4a,#e0442a);color:#fff}
#clubFb .no{background:rgba(0,0,0,.1);color:#3a2410}
#clubFb .m{font-size:12px;opacity:.75;margin:6px 0 0;text-align:center}
#clubFb .e{color:#c0392b;font-weight:700;font-size:13px;min-height:1em;text-align:center;margin-top:6px}`;
  document.head.appendChild(css);
  const tab = document.createElement('button');
  tab.id = 'clubFbTab'; tab.type = 'button'; tab.textContent = '💬 意見'; tab.title = '給我們建議或回報問題';
  document.body.appendChild(tab);
  tab.onclick = () => {
    let kind = 'suggest', rating = 0;
    const el = document.createElement('div');
    el.id = 'clubFb';
    el.innerHTML = `<div class="b" role="dialog" aria-label="意見回饋"><h3>💬 ${gameName ? gameName + '・' : ''}意見回饋</h3>
      <div class="k">${Object.entries(KINDS).map(([k, n]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="s" aria-label="評分（可不選）">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-s="${n}" aria-label="${n} 顆星">★</button>`).join('')}</div>
      <textarea id="clubFbText" maxlength="1000" placeholder="想建議什麼？遇到什麼問題？（例如：哪個畫面、做了什麼、發生什麼事）"></textarea>
      <p class="m">遊戲版本、裝置會一起送出，方便找問題。只有管理員看得到。</p>
      <div class="e" id="clubFbErr"></div>
      <div class="r"><button type="button" class="no" id="clubFbNo">取消</button><button type="button" class="go" id="clubFbGo">送出</button></div></div>`;
    document.body.appendChild(el);
    const q = s => el.querySelector(s);
    el.onclick = e => { if (e.target === el) el.remove(); };
    el.querySelectorAll('[data-k]').forEach(b => { b.onclick = () => { kind = b.dataset.k; el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); q('#clubFbText').placeholder = kind === 'bug' ? '在哪個畫面？做了什麼？發生什麼事？（越詳細越好修）' : '想建議什麼？'; }; });
    el.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { rating = +b.dataset.s; el.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', +x.dataset.s <= rating)); }; });
    q('#clubFbNo').onclick = () => el.remove();
    q('#clubFbGo').onclick = async () => {
      const text = q('#clubFbText').value.trim();
      if (!text && !rating) { q('#clubFbErr').textContent = '寫幾個字或給個星星吧'; return; }
      q('#clubFbGo').disabled = true; q('#clubFbGo').textContent = '送出中…';
      try {
        await T.feedback({ kind, rating, text, nick: getNick(), where: where() });
        el.querySelector('.b').innerHTML = '<h3>🙏 謝謝你的意見！</h3><p style="text-align:center;margin:6px 0 12px">我們會參考你的建議改進遊戲。</p><div class="r"><button type="button" class="go" id="clubFbOk">好</button></div>';
        el.querySelector('#clubFbOk').onclick = () => el.remove();
        setTimeout(() => el.remove(), 2500);
      } catch (e) {
        q('#clubFbErr').textContent = e.message && /登入/.test(e.message) ? e.message : '送出失敗：' + (e.message || e);
        q('#clubFbGo').disabled = false; q('#clubFbGo').textContent = '送出';
      }
    };
    setTimeout(() => q('#clubFbText').focus(), 50);
  };
}
