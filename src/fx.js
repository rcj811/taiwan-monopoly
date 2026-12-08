import { GLOBAL_BY_ID } from './data.js';
// 情境小動畫：付過路費、投資成功／失敗、買地、蓋房、發薪、繳稅、入獄、破產、財務自由
const fmtMoney = n => '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let layer = null;
function stage() {
  if (!layer || !document.body.contains(layer)) { layer = document.createElement('div'); layer.className = 'fxlayer'; document.body.appendChild(layer); }
  return layer;
}
const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function add(html, ms, cls = '') {
  const el = document.createElement('div'); el.className = 'fxscene ' + cls; el.innerHTML = html;
  stage().appendChild(el); setTimeout(() => el.remove(), ms); return el;
}
function chipRect(i) {
  const c = document.querySelector(`[data-chip="${i}"]`);
  return c ? c.getBoundingClientRect() : { left: innerWidth / 2, top: 60, width: 0, height: 0 };
}
// 金幣從 A 飛到 B
function coins(fromRect, toRect, n = 10, emoji = '🪙') {
  if (reduced()) return;
  for (let k = 0; k < n; k++) {
    const c = document.createElement('div'); c.className = 'fxcoin'; c.textContent = emoji;
    const x0 = fromRect.left + fromRect.width / 2, y0 = fromRect.top + fromRect.height / 2;
    const x1 = toRect.left + toRect.width / 2, y1 = toRect.top + toRect.height / 2;
    c.style.left = x0 + 'px'; c.style.top = y0 + 'px';
    c.style.setProperty('--dx', (x1 - x0) + 'px'); c.style.setProperty('--dy', (y1 - y0) + 'px');
    c.style.setProperty('--arc', (-60 - Math.random() * 80) + 'px');
    c.style.animationDelay = (k * 70) + 'ms';
    stage().appendChild(c); setTimeout(() => c.remove(), 1500 + k * 70);
  }
}
function shake() { if (reduced()) return; document.body.classList.remove('fxshake'); void document.body.offsetWidth; document.body.classList.add('fxshake'); setTimeout(() => document.body.classList.remove('fxshake'), 700); }
function confetti(n = 60) {
  if (reduced()) return;
  const colors = ['#c8372d', '#e0a21e', '#2f9e55', '#2b6cb0', '#d94f9a', '#f6efdc'];
  for (let k = 0; k < n; k++) {
    const c = document.createElement('div'); c.className = 'fxconf';
    c.style.left = Math.random() * 100 + 'vw'; c.style.background = colors[k % colors.length];
    c.style.animationDelay = Math.random() * 400 + 'ms'; c.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
    c.style.setProperty('--drift', (Math.random() * 160 - 80) + 'px');
    stage().appendChild(c); setTimeout(() => c.remove(), 2600);
  }
}
function rain(emoji, n = 24) {
  if (reduced()) return;
  for (let k = 0; k < n; k++) {
    const c = document.createElement('div'); c.className = 'fxrain'; c.textContent = emoji;
    c.style.left = Math.random() * 100 + 'vw'; c.style.animationDelay = Math.random() * 600 + 'ms';
    c.style.fontSize = (20 + Math.random() * 18) + 'px';
    stage().appendChild(c); setTimeout(() => c.remove(), 2400);
  }
}
// 畫面中間的事件橫幅：同時只顯示一個，新的事件一來就取代舊的，不在畫面上排隊，
// 每台電腦看到的永遠是最新的那一步
let curBanner = null;
const banner = (icon, title, sub, color, ms = 2200, extra = '') => {
  if (curBanner) curBanner.remove();
  curBanner = add(`<div class="fxbanner" style="--c:${color}"><div class="fxicon">${icon}</div><div><div class="fxtitle">${title}</div>${sub ? `<div class="fxsub">${sub}</div>` : ''}</div></div>${extra}`, ms);
  return curBanner;
};

// 依照遊戲事件播放動畫；回傳大約要等多久（毫秒）
export function playEffects(s, events) {
  let wait = 0;
  const P = i => s.players[i];
  const nm = i => `<b style="color:${P(i).color}">${esc(P(i).name)}</b>`;
  for (const e of events) {
    switch (e.t) {
      case 'toll':
        coins(chipRect(e.p), chipRect(e.to), 12);
        banner('💸', `${nm(e.p)} 資金減少 <span class="fxneg">−${fmtMoney(e.amount)}</span>`, `付過路費給 ${esc(P(e.to).name)}`, '#c8372d');
        wait = Math.max(wait, 1500); break;
      case 'tax':
        banner('🧾', `${nm(e.p)} 繳${esc(e.name)} <span class="fxneg">−${fmtMoney(e.amount)}</span>`, '國稅局來收錢了', '#6b5a44');
        coins(chipRect(e.p), { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, 8);
        wait = Math.max(wait, 1300); break;
      case 'payday':
        rain('💵', 26);
        banner('💰', `${nm(e.p)} 經過起點 <span class="fxpos">+${fmtMoney(e.amount)}</span>`, '領到一年的現金流', '#2f9e55');
        wait = Math.max(wait, 1300); break;
      case 'buy':
        add(`<div class="fxstamp" style="--c:${P(e.p).color}">已購入</div>`, 1500);
        banner('🏠', `${nm(e.p)} 買下新地產！`, '', P(e.p).color, 1600);
        wait = Math.max(wait, 1000); break;
      case 'build':
        add('<div class="fxhammer">🔨</div><div class="fxspark">✨</div>', 1400);
        wait = Math.max(wait, 800); break;
      case 'investWin':
        confetti(70);
        banner('🎉', `${nm(e.p)} 投資「${esc(e.name)}」成功！`, e.cashflow ? `每月被動收入 <span class="fxpos">+${fmtMoney(e.cashflow)}</span>` : `拿回 <span class="fxpos">${fmtMoney(e.payout)}</span>`, '#2f9e55', 2400);
        wait = Math.max(wait, 1600); break;
      case 'investLose':
        // 晴天霹靂：閃光、雷雲、閃電、畫面震動、下雨
        add('<div class="fxflash"></div><div class="fxcloud">☁️</div><svg class="fxbolt" viewBox="0 0 64 128"><polygon points="38,0 8,70 30,70 20,128 58,46 34,46 48,0" fill="#ffe14a" stroke="#fff6b0" stroke-width="3"/></svg>', 2200, 'dark');
        setTimeout(shake, 150); rain('💧', 30);
        banner('⚡', `晴天霹靂！${nm(e.p)} 投資「${esc(e.name)}」失敗`, e.loan ? `還背著 ${fmtMoney(e.loan)} 的貸款…` : '錢打水漂了…', '#3b3b4f', 2600);
        wait = Math.max(wait, 1900); break;
      case 'jail':
        add('<div class="fxbars"></div>', 1800);
        banner('🚔', `${nm(e.p)} 入獄！`, '下回合付保釋金、用出獄許可證，或擲出相同點數', '#3a4a66', 1900);
        wait = Math.max(wait, 1400); break;
      case 'bankrupt':
        shake();
        banner('💀', `${nm(e.p)} 破產出局`, '所有地產都歸還銀行', '#333', 2600);
        wait = Math.max(wait, 1800); break;
      case 'free':
        confetti(90);
        banner('🎆', `${nm(e.p)} 被動收入超過支出！`, '不用工作也過得下去了，離財富自由更近一步', '#e0a21e', 2600);
        wait = Math.max(wait, 1500); break;
      case 'global': {   // 全體卡牌：所有人都看得到出了什麼牌、結果如何
        const g = GLOBAL_BY_ID[e.gid] || {};
        if (['equalRich', 'bull', 'infra', 'raise'].includes(e.gid)) confetti(60); else shake();
        add(`<div class="fxgcard" style="--c:${g.color}"><div class="gi">${g.icon}</div><div class="gn">${g.name}</div></div>`, 2600);
        banner('🃏', `${nm(e.p)} 使用了「${g.name}」`, `${g.text}（${e.sum}）`, g.color || '#6b4fa0', 3600);
        wait = Math.max(wait, 2600); break;
      }
      case 'role':
        confetti(30); break;
    }
  }
  return wait;
}

// ===== 心情：每個事件對應每位相關玩家的表情 =====
function cardMood(card) {
  if (!card) return null;
  switch (card.kind) {
    case 'cash': return card.amount > 0 ? ['😆', 'happy'] : ['😣', 'sad'];
    case 'salaryMonths': return ['🤩', 'happy'];
    case 'raise': return ['😆', 'happy'];
    case 'expense': return card.amount > 0 ? ['😒', 'sad'] : ['😊', 'happy'];
    case 'perProperty': case 'repairs': return ['😫', 'sad'];
    case 'scam': case 'goJail': return ['😱', 'sad'];
    case 'skip': return ['😴', 'sad'];
    case 'jailFree': return ['😏', 'happy'];
    case 'moveTo': case 'nearestStation': return ['😮', 'meh'];
    case 'back': return ['😅', 'meh'];
    case 'payEach': return ['😓', 'sad'];
    case 'collectEach': return ['🥳', 'happy'];
    case 'stockMove': return card.pct > 0 ? ['📈', 'happy'] : ['😰', 'sad'];
    case 'typhoon': return ['😨', 'sad'];
    case 'allCash': return ['🎁', 'happy'];
    case 'allExpense': return ['😒', 'sad'];
    case 'invest': return ['🤔', 'meh'];
  }
  return null;
}
export function moods(s, events, prev) {
  const out = []; const add = (p, e, m) => { if (p != null && !out.some(x => x.p === p)) out.push({ p, emoji: e, mood: m }); };
  for (const e of events) {
    switch (e.t) {
      case 'toll': add(e.p, '😭', 'sad'); add(e.to, '🤑', 'happy'); break;
      case 'tax': add(e.p, '😩', 'sad'); break;
      case 'payday': add(e.p, '😄', 'happy'); break;
      case 'buy': add(e.p, '😎', 'happy'); break;
      case 'build': add(e.p, '💪', 'happy'); break;
      case 'investWin': add(e.p, '🥳', 'happy'); break;
      case 'investLose': add(e.p, '😱', 'sad'); break;
      case 'jail': add(e.p, '😵', 'sad'); break;
      case 'bankrupt': add(e.p, '💀', 'sad'); break;
      case 'free': add(e.p, '🎉', 'happy'); break;
      case 'role': add(e.p, '🤩', 'happy'); break;
      case 'win': add(e.p, '🏆', 'happy'); break;
    }
  }
  // 抽到機會／命運卡：卡片內容決定心情（確認後生效時再表現一次）
  if (s.phase === 'card' && s.pending && (s.pending.kind === 'chance' || s.pending.kind === 'fate')) {
    const m = cardMood(s.pending.card); if (m) add(s.cur, m[0], m[1]);
  }
  if (s.phase === 'decide' && s.pending && s.pending.kind === 'doodad') add(s.cur, '😅', 'meh');
  if (s.phase === 'decide' && s.pending && s.pending.kind === 'invest') add(s.cur, '🤔', 'meh');
  // 其他錢的變化
  const sums = {};
  for (const e of events) if (e.t === 'cash' && e.d) sums[e.p] = (sums[e.p] || 0) + e.d;
  for (const [p, d] of Object.entries(sums)) add(+p, d > 0 ? '😊' : '😟', d > 0 ? 'happy' : 'sad');
  return out;
}
export function chipEmote(i, emoji, mood) {
  const c = document.querySelector(`[data-chip="${i}"]`); if (!c) return;
  const r = c.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'fxemote ' + mood; el.textContent = emoji;
  el.style.left = (r.left + r.width - 26) + 'px'; el.style.top = (r.top + 4) + 'px';
  stage().appendChild(el); setTimeout(() => el.remove(), 2300);
  c.classList.remove('mood-happy', 'mood-sad'); void c.offsetWidth; c.classList.add('mood-' + mood); setTimeout(() => c.classList.remove('mood-' + mood), 1200);
}
