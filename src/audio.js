// 音樂與音效：全部用 Web Audio 即時合成，不需要下載音檔
let ctx = null, master = null, sfxBus = null, musicBus = null;
// music／sfx：開或關；musicVol／sfxVol：音量 0～100；track：'auto'（依情境自動切換）或曲目代號
const prefs = { music: true, sfx: true, musicVol: 60, sfxVol: 80, track: 'auto' };
try { Object.assign(prefs, JSON.parse(localStorage.getItem('tm_audio') || '{}')); } catch { /* 無法存取 */ }
const save = () => { try { localStorage.setItem('tm_audio', JSON.stringify(prefs)); } catch { /* 無法存取 */ } };

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = sfxLevel(); sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = musicLevel(); musicBus.connect(master);
  return ctx;
}
// 瀏覽器規定要使用者點過畫面才能出聲
export function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume();
  if (prefs.music && !music.on) startMusic();
}
export const audioPrefs = () => ({ ...prefs });
// 音量曲線用平方，滑桿前段變化比較細
const musicLevel = () => (prefs.music ? 0.4 * (prefs.musicVol / 100) ** 2 : 0);
const sfxLevel = () => (prefs.sfx ? 1.0 * (prefs.sfxVol / 100) ** 2 : 0);
function applyLevels(fade = 0.15) { if (!ctx) return; musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, fade); sfxBus.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05); }
export function setMusic(on) { prefs.music = on; save(); applyLevels(); if (on && ctx && !music.on) startMusic(); }
export function setSfx(on) { prefs.sfx = on; save(); applyLevels(); }
export function setMusicVolume(v) { prefs.musicVol = Math.max(0, Math.min(100, +v)); if (prefs.musicVol > 0) prefs.music = true; save(); applyLevels(0.05); if (ctx && prefs.music && !music.on) startMusic(); }
export function setSfxVolume(v) { prefs.sfxVol = Math.max(0, Math.min(100, +v)); if (prefs.sfxVol > 0) prefs.sfx = true; save(); applyLevels(); }
// 選曲：'auto' 依遊戲情境自動切換，或指定一首
export function setTrack(id) { prefs.track = id; save(); switchTo(id === 'auto' ? moodTrack() : id, true); }
// 遊戲畫面告訴音樂現在的情境：home 首頁、calm 平常、tense 自己快撐不住、battle 有人快贏了
let mood = 'home';
const MOOD_TRACK = { home: 'lively', calm: 'warm', tense: 'tension', battle: 'battle' };
const moodTrack = () => MOOD_TRACK[mood] || 'warm';
export function setMood(m) { if (m === mood) return; mood = m; if (prefs.track === 'auto') switchTo(moodTrack()); }
export const currentTrack = () => music.track;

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

// ---------- 背景音樂：6 首即時合成的曲子，依情境或自己選 ----------
// 每首 4 小節和弦循環、每小節 8 個八分音符；旋律 64 步（兩段）。0 是休止。
const N = n => 440 * Math.pow(2, (n - 69) / 12);
export const TRACKS = {
  lively: { name: '輕快', icon: '☀️', desc: '明亮的流行節奏', bpm: 118,
    chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]],                 // C G Am F
    lead: { type: 'square', vol: 0.035, notes: [76, 0, 79, 76, 74, 0, 72, 0, 74, 0, 76, 74, 71, 0, 67, 0, 72, 0, 76, 72, 69, 0, 72, 76, 77, 0, 76, 74, 72, 0, 0, 0,
      79, 79, 0, 76, 74, 76, 0, 72, 74, 74, 0, 71, 67, 71, 74, 0, 76, 0, 72, 0, 69, 72, 76, 79, 77, 76, 74, 72, 74, 0, 72, 0] },
    bass: 'octave', pad: { type: 'triangle', vol: 0.025 }, drums: { kick: [0, 4], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7], hatVol: 0.03 } },
  warm: { name: '溫暖', icon: '☕', desc: '輕鬆的 lo-fi', bpm: 84,
    chords: [[60, 64, 67, 71], [57, 60, 64, 67], [62, 65, 69, 72], [55, 59, 62, 65]],   // Cmaj7 Am7 Dm7 G7
    lead: { type: 'sine', vol: 0.06, notes: [...Array(32).fill(0), 72, 0, 76, 74, 72, 0, 69, 0, 72, 74, 76, 0, 79, 76, 74, 0, 69, 0, 72, 69, 67, 0, 69, 72, 74, 0, 72, 74, 71, 0, 67, 0] },
    bass: 'root', pad: { type: 'triangle', vol: 0.045 }, drums: { kick: [0, 5], snare: [4], hat: [1, 3, 5, 7], hatVol: 0.04, soft: true } },
  battle: { name: '戰鬥', icon: '⚔️', desc: '緊湊有力，適合決勝負', bpm: 142,
    chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]],                 // Am F G E
    lead: { type: 'sawtooth', vol: 0.028, notes: [69, 0, 72, 0, 76, 74, 72, 71, 72, 0, 69, 0, 65, 67, 69, 0, 71, 0, 74, 0, 79, 77, 76, 74, 76, 0, 68, 0, 71, 0, 76, 0,
      81, 0, 79, 77, 76, 0, 72, 0, 77, 0, 76, 74, 72, 0, 69, 0, 74, 76, 77, 79, 77, 76, 74, 72, 71, 0, 68, 71, 76, 0, 0, 0] },
    bass: 'drive', pad: { type: 'sawtooth', vol: 0.018 }, drums: { kick: [0, 2, 4, 6], snare: [2, 6], hat: [0, 1, 2, 3, 4, 5, 6, 7], hatVol: 0.035, crash: true } },
  market: { name: '夜市', icon: '🏮', desc: '熱鬧的台灣夜市風', bpm: 104,
    chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]],                 // C Am F G（五聲音階旋律）
    lead: { type: 'triangle', vol: 0.06, notes: [72, 74, 76, 0, 79, 76, 74, 72, 74, 0, 72, 69, 72, 0, 0, 0, 76, 79, 81, 79, 76, 74, 72, 74, 76, 0, 74, 72, 69, 72, 0, 0,
      79, 0, 81, 79, 76, 0, 74, 76, 72, 0, 69, 72, 74, 0, 0, 0, 81, 79, 76, 79, 81, 0, 84, 0, 79, 76, 74, 76, 72, 0, 0, 0] },
    bass: 'root', pad: null, drums: { kick: [0, 4], wood: [0, 3, 4, 6], tom: [2, 7], hat: [1, 5], hatVol: 0.025 } },
  tension: { name: '緊張', icon: '⏳', desc: '低沉的心跳感，危機時刻', bpm: 92,
    chords: [[62, 65, 69], [58, 62, 65], [55, 58, 62], [57, 61, 64]],                 // Dm Bb Gm A
    lead: { type: 'sine', vol: 0.05, notes: [74, 0, 0, 0, 77, 0, 76, 0, 74, 0, 0, 0, 70, 0, 0, 0, 67, 0, 70, 0, 74, 0, 72, 0, 73, 0, 0, 0, 76, 0, 0, 0,
      ...Array(32).fill(0)] },
    bass: 'pulse', pad: { type: 'sine', vol: 0.05 }, drums: { kick: [0, 3], tick: [0, 1, 2, 3, 4, 5, 6, 7] } },
  chill: { name: '悠閒', icon: '🌙', desc: '慢慢的鋼琴琶音', bpm: 70,
    chords: [[65, 69, 72, 76], [64, 67, 71, 74], [62, 65, 69, 72], [60, 64, 67, 71]],   // Fmaj7 Em7 Dm7 Cmaj7
    lead: null, arp: true, bass: 'root', pad: { type: 'sine', vol: 0.03 }, drums: { hat: [2, 6], hatVol: 0.02, soft: true } },
};
const music = { on: false, timer: null, next: 0, step: 0, track: 'lively', want: null };

function kick(t, soft) {
  const o = ctx.createOscillator(), g = ctx.createGain(); const at = ctx.currentTime + t;
  o.frequency.setValueAtTime(soft ? 110 : 140, at); o.frequency.exponentialRampToValueAtTime(42, at + 0.12);
  g.gain.setValueAtTime(soft ? 0.25 : 0.45, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
  o.connect(g); g.connect(musicBus); o.start(at); o.stop(at + 0.25);
}
// now：自己選的曲子立刻換；依情境自動換的等到小節開頭才換，比較自然
function switchTo(id, now = false) { if (TRACKS[id]) { music.want = id; music.wantNow = now; } if (ctx && prefs.music && !music.on) startMusic(); }
function startMusic() {
  if (!ctx || music.on) return;
  music.on = true; music.next = ctx.currentTime + 0.1; music.step = 0;
  music.track = music.want || (prefs.track === 'auto' ? moodTrack() : prefs.track) || 'warm'; music.want = null;
  const tick = () => {
    let tr = TRACKS[music.track] || TRACKS.warm;
    while (music.next < ctx.currentTime + 0.3) {
      // 換曲：在小節開頭換，先淡出再淡入
      if (music.want && music.want !== music.track && (music.wantNow || music.step % 8 === 0)) {
        music.track = music.want; music.want = null; music.wantNow = false; music.step = 0; tr = TRACKS[music.track];
        musicBus.gain.cancelScheduledValues(ctx.currentTime); musicBus.gain.setValueAtTime(musicLevel() * 0.2, ctx.currentTime); musicBus.gain.setTargetAtTime(musicLevel(), ctx.currentTime, 0.6);
      } else if (music.want === music.track) music.want = null;
      const beat = 60 / tr.bpm / 2; const st = music.step, t = music.next - ctx.currentTime, b = st % 8;
      const ch = tr.chords[Math.floor(st / 8) % 4]; const root = ch[0] - 24;
      if (prefs.music) {
        if (tr.pad && b === 0) ch.forEach(n => tone(N(n), beat * 7.6, { type: tr.pad.type, vol: tr.pad.vol, at: t, attack: 0.06, bus: musicBus }));
        if (tr.arp) tone(N(ch[[0, 1, 2, 3, 2, 1, 3, 2][b] % ch.length] + (b >= 4 ? 12 : 0)), beat * 2.2, { type: 'sine', vol: 0.07, at: t, attack: 0.005, bus: musicBus });
        if (tr.bass === 'root' && b % 4 === 0) tone(N(root), beat * 3.5, { type: 'sine', vol: 0.18, at: t, attack: 0.01, bus: musicBus });
        if (tr.bass === 'octave') tone(N(root + (b % 2 ? 12 : 0)), beat * 0.9, { type: 'triangle', vol: 0.16, at: t, attack: 0.005, bus: musicBus });
        if (tr.bass === 'drive') tone(N(root), beat * 0.8, { type: 'sawtooth', vol: 0.07, at: t, attack: 0.003, bus: musicBus });
        if (tr.bass === 'pulse' && b % 2 === 0) tone(N(root), beat * 1.6, { type: 'sine', vol: 0.2, at: t, attack: 0.02, bus: musicBus });
        const m = tr.lead && tr.lead.notes[st % tr.lead.notes.length];
        if (m) tone(N(m), beat * 1.5, { type: tr.lead.type, vol: tr.lead.vol, at: t, attack: 0.01, bus: musicBus });
        const d = tr.drums || {};
        if (d.kick && d.kick.includes(b)) kick(t, d.soft);
        if (d.snare && d.snare.includes(b)) noise(d.soft ? 0.1 : 0.14, { at: t, freq: 1800, q: 0.7, vol: d.soft ? 0.07 : 0.12, bus: musicBus });
        if (d.hat && d.hat.includes(b)) noise(0.04, { at: t, freq: 8000, type: 'highpass', vol: d.hatVol || 0.03, bus: musicBus });
        if (d.wood && d.wood.includes(b)) tone(1250, 0.06, { type: 'sine', vol: 0.09, at: t, bus: musicBus });
        if (d.tom && d.tom.includes(b)) tone(220, 0.15, { type: 'sine', vol: 0.14, at: t, slide: 0.6, bus: musicBus });
        if (d.tick && d.tick.includes(b)) tone(b % 2 ? 1800 : 2400, 0.03, { type: 'square', vol: 0.012, at: t, bus: musicBus });
        if (d.crash && st % 32 === 0) noise(0.9, { at: t, freq: 6000, type: 'highpass', vol: 0.05, bus: musicBus });
      }
      music.next += beat; music.step++;
    }
  };
  music.timer = setInterval(tick, 100); tick();
}
// 選曲時試聽：短暫提高音量提示（若音樂原本是關的就打開）
export function previewTrack(id) { if (!prefs.music) setMusic(true); switchTo(id, true); }
