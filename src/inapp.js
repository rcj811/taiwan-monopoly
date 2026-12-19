// 在 LINE、Facebook、Instagram、Threads 等 App 裡面開網頁時（App 內建瀏覽器），
// Google 不允許登入，iPhone 上還會出現「missing initial state」的英文錯誤頁。
// 這個檔案負責：
//   1. 認出是不是 App 內建瀏覽器
//   2. LINE：網址加 openExternalBrowser=1，LINE 會自動改用 Safari／Chrome 開啟
//   3. 其他 App：顯示「用 Safari／Chrome 開啟」的說明畫面（有一鍵開啟、複製網址）
//   4. 登入失敗時不要再改用「整頁跳轉登入」（新版瀏覽器會出現上面那個錯誤頁）
const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
export const IOS = /iPhone|iPad|iPod/.test(UA) || (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const ANDROID = /Android/i.test(UA);

export function inAppName(ua = UA, ios = IOS, standalone = typeof navigator !== 'undefined' && navigator.standalone) {
  if (/\bLine\//i.test(ua)) return 'LINE';
  if (/FBAN|FBAV|FB_IAB|FBIOS|FB4A|FBSV/.test(ua)) return 'Facebook';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/Barcelona|Threads/i.test(ua)) return 'Threads';
  if (/MicroMessenger/i.test(ua)) return '微信';
  if (/Twitter/i.test(ua)) return 'X';
  if (/KAKAOTALK/i.test(ua)) return 'KakaoTalk';
  if (/Android/i.test(ua) && /; wv\)/.test(ua)) return 'App';
  // iPhone 上真正的 Safari、Chrome、Firefox、Edge 都有 Safari/ 字樣；App 內建瀏覽器通常沒有
  if (ios && !/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua) && !standalone) return 'App';
  return '';
}

// LINE 支援在網址加 openExternalBrowser=1 → 自動跳到手機的預設瀏覽器
export function escapeLine() {
  try {
    if (inAppName() !== 'LINE') return false;
    const u = new URL(location.href);
    if (u.searchParams.get('openExternalBrowser') === '1') return false;   // 已經試過了，別無限循環
    u.searchParams.set('openExternalBrowser', '1');
    location.replace(u.toString());
    return true;
  } catch { return false; }
}

function openOutsideUrl() {
  const u = new URL(location.href);
  u.searchParams.delete('openExternalBrowser');
  return u.toString();
}
// iOS 17 以後支援 x-safari-https:// 直接叫出 Safari；Android 用 intent 叫出 Chrome
function openOutside() {
  const url = openOutsideUrl();
  if (IOS) { location.href = 'x-safari-' + url; return; }
  if (ANDROID) {
    const u = new URL(url);
    location.href = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
    return;
  }
  window.open(url, '_blank');
}

const CSS = `.iab{position:fixed;inset:0;z-index:2147483000;background:rgba(10,30,22,.94);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Noto Sans TC",system-ui,sans-serif;color:#2b2118}
.iab-c{background:#fbf6ea;border-radius:18px;max-width:420px;width:100%;padding:24px 20px 20px;box-shadow:0 12px 40px rgba(0,0,0,.4);line-height:1.7;position:relative}
.iab h2{margin:0 0 8px;font-size:20px;color:#1d4a37}
.iab p{margin:0 0 12px;font-size:16px}
.iab ol{margin:0 0 16px;padding-left:22px;font-size:15px}
.iab button{display:block;width:100%;min-height:48px;border:0;border-radius:999px;font-size:17px;font-weight:700;margin-top:8px;cursor:pointer;font-family:inherit}
.iab .p{background:#d9a52b;color:#2b2118}
.iab .s{background:#1d4a37;color:#fbf6ea}
.iab .x{position:absolute;top:8px;right:8px;width:44px;min-height:44px;margin:0;background:none;font-size:24px;color:#6b5a48}
.iab .ok{font-size:14px;color:#1d4a37;text-align:center;min-height:20px;margin:8px 0 0}`;

// 顯示「請改用 Safari／Chrome 開啟」的畫面
export function showOpenOutside() {
  if (typeof document === 'undefined' || document.querySelector('.iab')) return;
  const app = inAppName() || '這個 App';
  const br = IOS ? 'Safari' : 'Chrome';
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const d = document.createElement('div'); d.className = 'iab'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true');
  d.innerHTML = `<div class="iab-c">
    <button class="x" type="button" aria-label="關閉">×</button>
    <h2>請改用 ${br} 開啟</h2>
    <p>你現在是在「${app}」裡面開啟網頁，Google 不允許在這裡登入。換到 ${br} 就能正常登入、開始玩。</p>
    <button class="p" type="button" data-a="open">用 ${br} 開啟</button>
    <button class="s" type="button" data-a="copy">複製網址</button>
    <p class="ok" aria-live="polite"></p>
    <ol>
      <li>如果按了沒反應：點畫面右上角或右下角的「⋯」選單</li>
      <li>選「用瀏覽器開啟」或「在 ${br} 中開啟」</li>
      <li>或按「複製網址」，打開 ${br} 貼到網址列</li>
    </ol></div>`;
  document.body.appendChild(d);
  const ok = d.querySelector('.ok');
  d.querySelector('.x').onclick = () => d.remove();
  d.querySelector('[data-a=open]').onclick = openOutside;
  d.querySelector('[data-a=copy]').onclick = async () => {
    const url = openOutsideUrl();
    try { await navigator.clipboard.writeText(url); ok.textContent = `已複製，請打開 ${br} 貼上`; }
    catch { window.prompt('請長按複製這個網址：', url); }
  };
}

// 登入前呼叫：是 App 內建瀏覽器就顯示說明畫面並停止登入
export function blockInApp() {
  if (!inAppName()) return false;
  showOpenOutside();
  return true;
}
const err = (code, msg) => Object.assign(new Error(msg), { code });
export const IN_APP_ERROR = () => err('club/in-app', '請改用 Safari 或 Chrome 開啟網頁再登入');
// signInWithPopup 失敗時的處理：不再改用整頁跳轉登入（會出現 missing initial state 錯誤頁）
export function popupFailed(e) {
  if (e && e.code === 'auth/operation-not-supported-in-this-environment') { showOpenOutside(); return IN_APP_ERROR(); }
  if (e && e.code === 'auth/popup-blocked') return err('auth/popup-blocked', '瀏覽器擋住了登入視窗，請允許「彈出式視窗」後再按一次');
  return e;
}
export const LOGIN_MSG = {
  'club/in-app': '請改用 Safari 或 Chrome 開啟網頁再登入',
  'auth/popup-blocked': '瀏覽器擋住了登入視窗，請允許「彈出式視窗」後再按一次',
  'auth/cancelled-popup-request': '登入視窗已經開著了，請在那個視窗完成登入',
};
