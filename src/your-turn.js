// 輪到你：畫面正中間蓋一個大大的提醒，約 2 秒後自己淡掉（和桌遊俱樂部各遊戲同一款）
// 提醒是「透明可點穿」的，不會擋到點牌、拖棋子
// 用法：yourTurn({ title: '該你了！', sub: '點一顆棋子', color: '#b3241c', key: 局號 + 步數 })
//   key：同一個 key 只提醒一次（畫面重畫很多次也不會一直跳）
let cssDone = false, lastKey = null, hideT = 0;
const CSS = `
.ytx { position: fixed; inset: 0; z-index: 2147483000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; pointer-events: none; }
.ytx[hidden] { display: none; }
.ytx .ytx-seal { font: 900 clamp(52px, 15vmin, 132px)/1 'BQKai', 'XQKai', system-ui, 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif; letter-spacing: .06em; white-space: nowrap;
  color: #fff8ec; padding: .2em .42em .24em .48em; border-radius: .16em; background: var(--ytc, #d9480f);
  box-shadow: 0 0 0 .06em #fff8ec inset, 0 0 0 .1em var(--ytc, #d9480f) inset, 0 14px 44px rgba(20,10,0,.4);
  text-shadow: 0 .04em 0 rgba(0,0,0,.25); transform: rotate(-5deg) scale(2.2); opacity: 0; }
.ytx .ytx-sub { font: 700 clamp(15px, 3.6vmin, 23px)/1.35 system-ui, 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', sans-serif; color: #2b2116; background: rgba(255,250,238,.95);
  padding: 7px 18px; border-radius: 22px; box-shadow: 0 4px 16px rgba(30,20,5,.25); opacity: 0; transform: translateY(10px); max-width: 88vw; text-align: center; }
.ytx .ytx-sub:empty { display: none; }
.ytx.show .ytx-seal { animation: ytxStamp .5s cubic-bezier(.2,1.4,.4,1) forwards; }
.ytx.show .ytx-sub { animation: ytxSub .4s .25s ease-out forwards; }
.ytx.out .ytx-seal, .ytx.out .ytx-sub { transition: opacity .35s; opacity: 0 !important; }
@keyframes ytxStamp { 0% { transform: rotate(-5deg) scale(2.2); opacity: 0; } 60% { transform: rotate(-5deg) scale(.94); opacity: 1; } 100% { transform: rotate(-5deg) scale(1); opacity: 1; } }
@keyframes ytxSub { to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .ytx.show .ytx-seal { animation: none; opacity: 1; transform: rotate(-5deg); } .ytx.show .ytx-sub { animation: none; opacity: 1; transform: none; } }
`;
export function yourTurn({ title = '該你了！', sub = '', color = '', key = null, ms = 1900, vibrate = true } = {}) {
  if (typeof document === 'undefined') return false;
  if (key != null) { if (key === lastKey) return false; lastKey = key; }
  if (!cssDone) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); cssDone = true; }
  let el = document.getElementById('ytx');
  if (!el) { el = document.createElement('div'); el.id = 'ytx'; el.className = 'ytx'; el.setAttribute('aria-live', 'assertive'); el.innerHTML = '<div class="ytx-seal"></div><div class="ytx-sub"></div>'; document.body.appendChild(el); }
  el.querySelector('.ytx-seal').textContent = title;
  el.querySelector('.ytx-sub').textContent = sub;
  if (color) el.style.setProperty('--ytc', color); else el.style.removeProperty('--ytc');
  el.hidden = false; el.className = 'ytx'; void el.offsetWidth; el.className = 'ytx show';
  clearTimeout(hideT);
  hideT = setTimeout(() => { el.classList.add('out'); hideT = setTimeout(() => { el.hidden = true; el.className = 'ytx'; }, 400); }, ms);
  try { if (vibrate && navigator.vibrate && !document.hidden) navigator.vibrate([60, 60, 120]); } catch { /* 不支援震動 */ }
  return true;
}
// 局面變了（例如自己已經下了）就提早收起來
export function hideYourTurn() { const el = typeof document !== 'undefined' && document.getElementById('ytx'); if (el && !el.hidden) { clearTimeout(hideT); el.classList.add('out'); hideT = setTimeout(() => { el.hidden = true; el.className = 'ytx'; }, 350); } }
