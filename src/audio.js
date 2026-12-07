// 音樂與音效：全部用 Web Audio 即時合成，不需要下載音檔
let ctx = null, master = null, sfxBus = null, musicBus = null;
const prefs = { music: true, sfx: true };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('tm_audio') || '{}')); } catch { /* 無法存取 */ }
const save = () => { try { localStorage.setItem('tm_audio', JSON.stringify(prefs)); } catch { /* 無法存取 */ } };

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? 0.22 : 0; musicBus.connect(master);
  return ctx;
}
// 瀏覽器規定要使用者點過畫面才能出聲
export function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (prefs.music && !music.on) startMusic();
}
export const audioPrefs = () => ({ ...prefs });
export function setMusic(on) { prefs.music = on; save(); if (!ctx) return; musicBus.gain.setTargetAtTime(on ? 0.22 : 0, ctx.currentTime, 0.2); if (on && !music.on) startMusic(); }
export function setSfx(on) { prefs.sfx = on; save(); if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05); }

// ---------- 基本合成 ----------
function tone(freq, dur, { type = 'sine', vol = 0.3, at = 0, attack = 0.005, slide = 0, bus = sfxBus } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf = null;
function noise(dur, { vol = 0.3, at = 0, freq = 2000, q = 1, type = 'bandpass', sweep = 0, bus = sfxBus } = {}) {
  if (!ctx) return;
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource(); src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (sweep) f.frequency.exponentialRampToValueAtTime(freq * sweep, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(bus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

// ---------- 音效 ----------
export const sfx = {
  click() { tone(880, 0.06, { type: 'triangle', vol: 0.15 }); },
  diceShake() { for (let i = 0; i < 6; i++) noise(0.05, { at: i * 0.06, freq: 2500 + Math.random() * 1500, q: 3, vol: 0.25 }); },
  diceHit(strength = 1) { noise(0.08, { freq: 1400, q: 2, vol: 0.4 * strength }); tone(180, 0.08, { type: 'triangle', vol: 0.25 * strength }); },
  step() { tone(520 + Math.random() * 60, 0.07, { type: 'triangle', vol: 0.18 }); noise(0.04, { freq: 3000, vol: 0.06 }); },
  card() { noise(0.35, { freq: 800, sweep: 5, q: 0.8, vol: 0.35 }); tone(660, 0.12, { type: 'sine', vol: 0.08, at: 0.25 }); },
  coin() { tone(1320, 0.12, { type: 'square', vol: 0.06 }); tone(1760, 0.3, { type: 'square', vol: 0.06, at: 0.08 }); },
  pay() { tone(440, 0.15, { type: 'triangle', vol: 0.15 }); tone(330, 0.25, { type: 'triangle', vol: 0.15, at: 0.1 }); },
  buy() { tone(1046, 0.1, { type: 'square', vol: 0.06 }); tone(1318, 0.1, { type: 'square', vol: 0.06, at: 0.08 }); tone(1568, 0.35, { type: 'square', vol: 0.07, at: 0.16 }); noise(0.15, { at: 0.02, freq: 4000, vol: 0.12 }); },
  build() { for (let i = 0; i < 3; i++) { noise(0.06, { at: i * 0.16, freq: 900, q: 4, vol: 0.4 }); tone(240, 0.07, { type: 'square', vol: 0.08, at: i * 0.16 }); } tone(784, 0.3, { type: 'triangle', vol: 0.12, at: 0.5 }); },
  turn() { tone(988, 0.4, { type: 'sine', vol: 0.2 }); tone(1319, 0.6, { type: 'sine', vol: 0.15, at: 0.12 }); },
  good() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.14, at: i * 0.08 })); },
  bad() { tone(392, 0.25, { type: 'sawtooth', vol: 0.08 }); tone(330, 0.25, { type: 'sawtooth', vol: 0.08, at: 0.18 }); tone(262, 0.5, { type: 'sawtooth', vol: 0.08, at: 0.36 }); },
  role() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, { type: 'triangle', vol: 0.13, at: i * 0.07 })); noise(0.5, { freq: 6000, type: 'highpass', vol: 0.05, at: 0.3 }); },
  win() { [523, 523, 523, 659, 784, 659, 784, 1046].forEach((f, i) => tone(f, i === 7 ? 0.9 : 0.2, { type: 'square', vol: 0.08, at: [0, .15, .3, .45, .7, .95, 1.1, 1.3][i] })); },
  bankrupt() { tone(300, 1.2, { type: 'sawtooth', vol: 0.1, slide: 0.3 }); },
};

// ---------- 背景音樂：輕鬆的 lo-fi 循環（Cmaj7 - Am7 - Dm7 - G7） ----------
const music = { on: false, timer: null, next: 0, step: 0 };
const N = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[48, 52, 55, 59], [45, 48, 52, 55], [50, 53, 57, 60], [43, 47, 50, 53]];
const MELODY = [72, 0, 76, 74, 72, 0, 69, 0, 72, 74, 76, 0, 79, 76, 74, 0, 69, 0, 72, 69, 67, 0, 69, 72, 74, 0, 72, 74, 71, 0, 67, 0];
function startMusic() {
  if (!ctx || music.on) return;
  music.on = true; music.next = ctx.currentTime + 0.1; music.step = 0;
  const beat = 60 / 84 / 2; // 八分音符
  const tick = () => {
    while (music.next < ctx.currentTime + 0.3) {
      const st = music.step, t = music.next - ctx.currentTime;
      const bar = Math.floor(st / 8) % 4, ch = CHORDS[bar];
      if (st % 8 === 0) ch.forEach(n => tone(N(n + 12), beat * 7.5, { type: 'triangle', vol: 0.05, at: t, attack: 0.04, bus: musicBus }));
      if (st % 4 === 0) tone(N(ch[0] - 12), beat * 3.5, { type: 'sine', vol: 0.18, at: t, attack: 0.01, bus: musicBus });
      if (st % 2 === 1) noise(0.04, { at: t, freq: 8000, type: 'highpass', vol: 0.05, bus: musicBus });
      if (st % 8 === 4) noise(0.12, { at: t, freq: 1800, q: 0.7, vol: 0.08, bus: musicBus });
      const m = MELODY[st % 32]; if (m && Math.floor(st / 32) % 2 === 1) tone(N(m), beat * 1.6, { type: 'sine', vol: 0.07, at: t, attack: 0.02, bus: musicBus });
      music.next += beat; music.step++;
    }
  };
  music.timer = setInterval(tick, 100); tick();
}
