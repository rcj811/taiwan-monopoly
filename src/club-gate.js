// ⚠️ 這支檔案和 rcj811/army-chess 的 portal/club-gate.js 相同，改的時候兩邊一起改
// 桌遊俱樂部的「來客數」限制：同時在線超過上限，新來的人就先看到「客滿」，等有人離開再進來。
// 大廳和每款遊戲共用這支程式（大廳直接載入，遊戲打包時引用）。
// 資料位置：
//   presence/{uid}/{連線編號} = 最後一次心跳的時間（關掉網頁時自動刪除）
//   config/maxOnline           同時在線上限（管理員可以改，沒設定就是 DEFAULT_MAX）
// 管理員（config/admin）一律放行。已經進來的人不會被踢出去。
// 讀不到資料（網路問題、規則還沒部署）時一律放行，不會因為這個功能讓大家都進不來。
export const DEFAULT_MAX = 80;
const FRESH = 150000;   // 2.5 分鐘沒心跳就不算在線（瀏覽器當掉、斷網時）
const BEAT = 60000;     // 每分鐘心跳一次
const RETRY = 20;       // 客滿時幾秒後自動再試

// 算有幾個「人」在線（同一個人開好幾個分頁只算一個）
export function countOnline(pres, now, exceptUid) {
  let n = 0;
  for (const [uid, conns] of Object.entries(pres || {})) {
    if (uid === exceptUid) continue;
    if (Object.values(conns || {}).some(t => typeof t === 'number' && t > now - FRESH)) n++;
  }
  return n;
}
export const maxOf = v => (typeof v === 'number' && v >= 1 ? Math.floor(v) : DEFAULT_MAX);

// io：{ get(path), newKey(), join(path)（寫入時間＋關網頁自動刪除）, now(), onReconnect(cb) }
// 回傳 Promise：進來了（true）；客滿時會一直顯示客滿畫面並自動重試，直到進來才 resolve
export function clubGate(io, { uid, back = null, onStatus = null }) {
  const path = `presence/${uid}/${io.newKey()}`;
  let shown = null;
  async function status() {
    const [pres, max, admin] = await Promise.all([io.get('presence'), io.get('config/maxOnline'), io.get('config/admin')]);
    return { count: countOnline(pres, io.now(), uid), max: maxOf(max), admin: !!admin && admin === uid };
  }
  return new Promise(resolve => {
    const attempt = async () => {
      let s = null;
      try { s = await status(); } catch (e) { console.warn('來客數檢查失敗，先放行', e); }
      if (onStatus && s) onStatus(s);
      if (s && !s.admin && s.count >= s.max) { shown = showFull(s, back, attempt, shown); return; }
      if (shown) { shown.remove(); shown = null; }
      try { await io.join(path); } catch (e) { console.warn('登記在線失敗', e); }
      setInterval(() => { io.join(path).catch(() => {}); }, BEAT);
      io.onReconnect(() => { io.join(path).catch(() => {}); });
      resolve(true);
    };
    attempt();
  });
}

// ===== 客滿畫面 =====
function showFull(s, back, retry, old) {
  if (old) old.remove();
  const el = document.createElement('div');
  el.id = 'clubFull';
  el.setAttribute('role', 'alertdialog');
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(20,10,5,.82);backdrop-filter:blur(4px);font-family:"Noto Sans TC",system-ui,sans-serif';
  el.innerHTML = `<div style="max-width:380px;width:100%;background:linear-gradient(#fff8e6,#f3e2b8);color:#3a2410;border:4px solid #e0a325;border-radius:20px;padding:22px 20px;text-align:center;box-shadow:0 0 40px rgba(255,190,60,.5),0 16px 40px rgba(0,0,0,.5)">
    <div style="font-size:54px;line-height:1">🎪</div>
    <h2 style="margin:8px 0 4px;font-size:26px;font-weight:900">客滿了！</h2>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.6">桌遊俱樂部目前有 <b style="font-size:20px;color:#c0392b">${s.count}</b> 人在玩，<br>同時最多 ${s.max} 人。有人離開就能進來囉！</p>
    <p style="margin:0 0 14px;font-size:13px;opacity:.75"><span id="clubFullSec">${RETRY}</span> 秒後自動再試一次</p>
    <button id="clubFullRetry" type="button" style="font:inherit;font-weight:900;font-size:17px;border:0;border-radius:12px;padding:11px 22px;color:#fff;background:linear-gradient(#ff7a4a,#e0442a);box-shadow:0 4px 0 #9a2a14;cursor:pointer">現在再試</button>
    ${back ? `<a href="${back}" style="display:block;margin-top:12px;color:#7a4a10;font-weight:700;font-size:14px">回桌遊俱樂部</a>` : ''}
  </div>`;
  document.body.appendChild(el);
  let sec = RETRY;
  const tick = setInterval(() => {
    sec--; const t = el.querySelector('#clubFullSec'); if (t) t.textContent = sec;
    if (sec <= 0) { clearInterval(tick); retry(); }
  }, 1000);
  el.querySelector('#clubFullRetry').onclick = () => { clearInterval(tick); el.querySelector('#clubFullRetry').textContent = '檢查中…'; retry(); };
  const _remove = el.remove.bind(el);
  el.remove = () => { clearInterval(tick); _remove(); };
  return el;
}
