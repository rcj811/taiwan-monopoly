// 從「桌遊俱樂部」進來時，網址 # 後面帶著登入資料（Google 憑證、暱稱）
// 讀完馬上從網址拿掉，不會留在瀏覽紀錄或被分享出去
export const CLUB_URL = 'https://rcj-boardgame-club.web.app/';
export function takeClubData() {
  const m = /(?:^|&)club=([^&]+)/.exec(location.hash.slice(1));
  if (!m) return null;
  try { history.replaceState(null, '', location.pathname + location.search); } catch { /* 無法改網址 */ }
  try {
    let b = m[1].replace(/-/g, '+').replace(/_/g, '/');
    b += '==='.slice((b.length + 3) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(b))));
  } catch { return null; }
}
// 遊戲這邊登入不見了，回大廳重新帶登入資料過來
export const clubRelinkUrl = id => CLUB_URL + '?relink=' + encodeURIComponent(id) + (new URLSearchParams(location.search).get('net') === 'local' ? '&net=local' : '');
