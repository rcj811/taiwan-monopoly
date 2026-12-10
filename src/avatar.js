// 頭像：一律用「遊戲暱稱」畫（不用 Google 帳號的名字或照片），兩邊名字才會一致
export function nickAvatar(nick) {
  const s = [...String(nick || '').trim()];
  if (!s.length) return { text: '👤', color: '#b9a37a' };
  const cjk = ch => /[㐀-鿿豈-﫿]/.test(ch);
  let text;
  if (s.every(cjk)) text = s.length <= 2 ? s.join('') : s.slice(-2).join('');   // 中文名取後兩字（跟 Google 一樣）
  else if (cjk(s[0])) text = s.filter(cjk).slice(0, 2).join('');
  else if (/[A-Za-z0-9]/.test(s[0])) { const w = s.join('').split(/[\s_.-]+/).filter(Boolean); text = (w.length > 1 ? w[0][0] + w[1][0] : w[0][0]).toUpperCase(); }   // 英文取字首
  else text = s[0];
  let h = 0; for (const ch of s.join('')) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  const colors = ['#e8553d', '#e0892b', '#c9a227', '#3fa34d', '#2a9d8f', '#3d7be0', '#6a5acd', '#b0479b', '#d6456b', '#607d8b'];
  return { text, color: colors[h % colors.length] };
}
