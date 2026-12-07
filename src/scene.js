// 3D 桌遊場景：木桌、紙板棋盤、塑膠棋子、骰子、房子
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BOARD, REGIONS } from './data.js';

const CELL = 1.2;             // 每格寬度
const N = 9;                  // 9×9 外圈 = 32 格
const HALF = (N * CELL) / 2;
const BOARD_H = 0.12;         // 棋盤厚度
const TOP = BOARD_H;          // 棋盤表面高度

const ICON = { payday: '💰', deal: '🃏', doodad: '🛍️', market: '📰', downsize: '📉', charity: '❤️', nightmarket: '🍢', child: '👶', invoice: '🧾', fate: '🎴' };
const TYPE_COLOR = { payday: '#f2c94c', deal: '#5fb37c', doodad: '#e07a5f', market: '#9b72cf', downsize: '#7a7a7a', charity: '#e56b8a', nightmarket: '#f08c3a', child: '#7ec8e3', invoice: '#4f9fd8', fate: '#d9a441' };

// 第 i 格在 9×9 格子中的位置（0 = 右下角，逆時針沿著下、左、上、右邊）
export function cellOf(i) {
  if (i <= 8) return [8 - i, 8];
  if (i <= 16) return [0, 8 - (i - 8)];
  if (i <= 24) return [i - 16, 0];
  return [8, i - 24];
}
function sideOf(i) { return i % 8 === 0 ? -1 : Math.floor(i / 8); } // 0 下、1 左、2 上、3 右
function cellCenter(i) {
  const [c, r] = cellOf(i);
  return new THREE.Vector3(-HALF + (c + 0.5) * CELL, TOP, -HALF + (r + 0.5) * CELL);
}
// 往棋盤內側的方向
function inward(i) {
  const s = sideOf(i);
  if (s === 0) return new THREE.Vector3(0, 0, -1);
  if (s === 1) return new THREE.Vector3(1, 0, 0);
  if (s === 2) return new THREE.Vector3(0, 0, 1);
  if (s === 3) return new THREE.Vector3(-1, 0, 0);
  return new THREE.Vector3(0, 0, 0);
}

// ---------- 材質貼圖 ----------
function woodTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1024;
  const g = cv.getContext('2d');
  g.fillStyle = '#8a5a32'; g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 2) {
    const v = Math.sin(y * 0.045) * 0.5 + Math.sin(y * 0.013 + 1.3) * 0.5;
    g.fillStyle = `rgba(${60 + v * 30},${35 + v * 15},${15},${0.18 + Math.abs(v) * 0.12})`;
    g.fillRect(0, y, 1024, 2);
  }
  for (let k = 0; k < 18; k++) { // 木紋節
    const x = Math.random() * 1024, y = Math.random() * 1024;
    g.strokeStyle = 'rgba(50,25,10,0.25)';
    for (let r = 4; r < 40; r += 5) { g.beginPath(); g.ellipse(x, y, r * 3, r, 0, 0, Math.PI * 2); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace; return t;
}

function boardTexture() {
  const S = 2048, cell = S / N;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#f3ead4'; g.fillRect(0, 0, S, S);
  // 紙張纖維
  for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(120,90,40,${Math.random() * 0.05})`; g.fillRect(Math.random() * S, Math.random() * S, 2, 2); }
  // 中央
  g.fillStyle = '#e9dcbc'; g.fillRect(cell, cell, S - 2 * cell, S - 2 * cell);
  g.strokeStyle = '#b89a5e'; g.lineWidth = 6; g.strokeRect(cell + 18, cell + 18, S - 2 * cell - 36, S - 2 * cell - 36);
  g.lineWidth = 2; g.strokeRect(cell + 30, cell + 30, S - 2 * cell - 60, S - 2 * cell - 60);
  // 台灣地圖
  const TW = [[121.51, 25.29], [121.9, 25.12], [122.0, 24.95], [121.83, 24.55], [121.62, 24.0], [121.49, 23.5], [121.3, 22.9], [121.0, 22.5], [120.86, 21.92], [120.72, 22.0], [120.62, 22.3], [120.3, 22.55], [120.15, 22.9], [120.05, 23.15], [120.1, 23.5], [120.2, 23.8], [120.43, 24.25], [120.7, 24.6], [120.95, 24.85], [121.15, 25.05]];
  const MAPH = cell * 4.4, MAPW = MAPH * (2.2 / 3.6) * 0.95;
  const mx = lon => S / 2 + ((lon - 121.0) / 2.2) * MAPW, my = lat => S / 2 - ((lat - 23.6) / 3.6) * MAPH;
  g.save();
  g.shadowColor = 'rgba(60,40,10,.25)'; g.shadowBlur = 30;
  g.beginPath(); TW.forEach(([a, b], k) => (k ? g.lineTo(mx(a), my(b)) : g.moveTo(mx(a), my(b)))); g.closePath();
  const grd = g.createLinearGradient(0, my(25.3), 0, my(21.9)); grd.addColorStop(0, '#9cc59a'); grd.addColorStop(1, '#6fa676');
  g.fillStyle = grd; g.fill(); g.shadowBlur = 0;
  g.strokeStyle = '#3f6e48'; g.lineWidth = 5; g.stroke();
  // 中央山脈
  g.strokeStyle = 'rgba(70,90,60,.45)'; g.lineWidth = 10; g.beginPath(); g.moveTo(mx(121.5), my(24.7)); g.quadraticCurveTo(mx(121.0), my(23.6), mx(120.85), my(22.3)); g.stroke();
  const CITY_XY = { 基隆: [121.74, 25.13], 台北: [121.56, 25.04], 新北: [121.45, 24.95], 桃園: [121.25, 24.95], 新竹: [120.97, 24.8], 苗栗: [120.82, 24.56], 台中: [120.68, 24.14], 彰化: [120.54, 24.02], 雲林: [120.43, 23.7], 嘉義: [120.45, 23.46], 台南: [120.21, 23.0], 高雄: [120.31, 22.63], 屏東: [120.52, 22.67], 台東: [121.14, 22.76], 花蓮: [121.6, 23.98], 宜蘭: [121.75, 24.7] };
  g.font = `700 ${cell * 0.12}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; g.textBaseline = 'middle';
  for (const t of BOARD) {
    if (t.type !== 'city') continue; const [a, b] = CITY_XY[t.name];
    g.fillStyle = REGIONS[t.region].color; g.beginPath(); g.arc(mx(a), my(b), 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#2a2018'; g.textAlign = a > 121.0 ? 'left' : 'right'; g.fillText(t.name, mx(a) + (a > 121.0 ? 20 : -20), my(b));
  }
  g.restore();
  g.save(); g.translate(S / 2, S / 2); g.rotate(-Math.PI / 4);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 18; g.strokeStyle = 'rgba(243,234,212,.92)'; g.lineJoin = 'round';
  g.font = `900 ${cell * 0.8}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;
  g.strokeText('台灣大富翁', 0, -cell * 0.1); g.fillStyle = '#b23a2b'; g.fillText('台灣大富翁', 0, -cell * 0.1);
  g.font = `700 ${cell * 0.3}px "Noto Sans TC","Microsoft JhengHei",sans-serif`; g.lineWidth = 12;
  g.strokeText('現金流 × 買地收租', 0, cell * 0.6); g.fillStyle = '#2d4a3e'; g.fillText('現金流 × 買地收租', 0, cell * 0.6);
  g.restore();
  // 卡片放置區
  const slot = (x, y, label, color) => {
    g.save(); g.translate(x, y); g.rotate(-Math.PI / 4);
    g.strokeStyle = color; g.lineWidth = 6; g.setLineDash([18, 12]);
    g.strokeRect(-cell * 0.55, -cell * 0.8, cell * 1.1, cell * 1.6);
    g.setLineDash([]); g.fillStyle = color; g.font = `700 ${cell * 0.2}px "Noto Sans TC",sans-serif`; g.textAlign = 'center';
    g.fillText(label, 0, cell * 1.0); g.restore();
  };
  slot(S * 0.25, S * 0.75, '機會', '#3f8f5c');
  slot(S * 0.75, S * 0.25, '市場消息', '#7b55b0');
  slot(S * 0.25, S * 0.25, '命運', '#b07d1f');
  slot(S * 0.75, S * 0.75, '消費誘惑', '#c9603f');

  BOARD.forEach((t, i) => {
    const [c, r] = cellOf(i);
    g.save();
    g.translate((c + 0.5) * cell, (r + 0.5) * cell);
    const side = sideOf(i);
    // 讓文字朝外（站在棋盤該側的人看得懂）
    const rot = side === 0 ? 0 : side === 1 ? Math.PI / 2 : side === 2 ? Math.PI : side === 3 ? -Math.PI / 2 : (i === 0 ? 0 : i === 8 ? Math.PI / 4 : i === 16 ? Math.PI * 0.75 : -Math.PI * 0.75);
    g.rotate(rot);
    const w = cell, h = cell;
    g.strokeStyle = '#3b2f22'; g.lineWidth = 4; g.strokeRect(-w / 2, -h / 2, w, h);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (t.type === 'city') {
      g.fillStyle = REGIONS[t.region].color; g.fillRect(-w / 2, -h / 2, w, h * 0.24);
      g.strokeRect(-w / 2, -h / 2, w, h * 0.24);
      g.fillStyle = '#231a12'; g.font = `900 ${cell * 0.24}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;
      g.fillText(t.name, 0, h * 0.05);
      g.font = `700 ${cell * 0.13}px "Noto Sans TC",sans-serif`; g.fillStyle = '#5a4630';
      g.fillText(Math.round(t.price / 10000) + ' 萬', 0, h * 0.3);
    } else {
      g.fillStyle = TYPE_COLOR[t.type] + '55'; g.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
      g.font = `${cell * 0.36}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
      g.fillText(ICON[t.type] || '', 0, -h * 0.12);
      g.fillStyle = '#231a12'; g.font = `800 ${cell * (t.name.length > 4 ? 0.12 : 0.15)}px "Noto Sans TC","Microsoft JhengHei",sans-serif`;
      g.fillText(t.name, 0, h * 0.3);
    }
    g.restore();
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return tex;
}

function pipTexture(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#fbfaf6'; g.fillRect(0, 0, 128, 128);
  const P = { 1: [[64, 64]], 2: [[34, 34], [94, 94]], 3: [[30, 30], [64, 64], [98, 98]], 4: [[34, 34], [94, 34], [34, 94], [94, 94]], 5: [[32, 32], [96, 32], [64, 64], [32, 96], [96, 96]], 6: [[34, 28], [94, 28], [34, 64], [94, 64], [34, 100], [94, 100]] };
  g.fillStyle = n === 1 ? '#c0282d' : '#1d1d1d';
  for (const [x, y] of P[n]) { g.beginPath(); g.arc(x, y, n === 1 ? 17 : 11, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function cardBack(label, color, symbol) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 360;
  const g = cv.getContext('2d');
  g.fillStyle = color; g.fillRect(0, 0, 256, 360);
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 8; g.strokeRect(14, 14, 228, 332);
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
  for (let k = -360; k < 360; k += 22) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 360, 360); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.95)'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 120px "Noto Sans TC",sans-serif'; g.fillText(symbol, 128, 150);
  g.font = '900 46px "Noto Sans TC","Microsoft JhengHei",sans-serif'; g.fillText(label, 128, 270);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function makeDeck(label, color, symbol) {
  const back = new THREE.MeshStandardMaterial({ map: cardBack(label, color, symbol), roughness: 0.6 });
  const edge = new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.8 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.85, 0.16, CELL * 1.2), [edge, edge, back, edge, edge, edge]);
  m.castShadow = true; m.receiveShadow = true; m.userData.back = back; return m;
}

// ---------- 模型 ----------
const plastic = color => new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05 });

function pawn(color) {
  const pts = [[0, 0], [0.26, 0], [0.27, 0.05], [0.2, 0.1], [0.12, 0.3], [0.09, 0.45], [0.14, 0.5], [0.09, 0.55], [0, 0.56]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), plastic(color));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 24, 16), plastic(color));
  head.position.y = 0.64;
  const grp = new THREE.Group(); grp.add(body, head);
  grp.traverse(o => { o.castShadow = true; o.receiveShadow = true; });
  return grp;
}

const SKIN = '#f1c7a5';
const OUTFIT = { eng: '#3d6fb6', nurse: '#f4f4f4', teacher: '#5a8f5c', sales: '#2f3540', manager: '#c8452f', driver: '#7b7f86', doctor: '#fbfbfb', civil: '#27406b', delivery: '#2e9d6a', chef: '#f7f5ef' };
export function figurine(prof, color) {
  const g = new THREE.Group();
  const add = (geo, col, x, y, z, opt = {}) => { const m = new THREE.Mesh(geo, plastic(col)); m.position.set(x, y, z); if (opt.rx) m.rotation.x = opt.rx; if (opt.rz) m.rotation.z = opt.rz; if (opt.ry) m.rotation.y = opt.ry; m.castShadow = true; g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.25, 0.27, 0.07, 28), color, 0, 0.035, 0);              // 底座（玩家顏色）
  add(new THREE.TorusGeometry(0.25, 0.025, 8, 28), '#ffffff', 0, 0.07, 0, { rx: Math.PI / 2 });
  if (!prof) { const p = pawn(color); p.position.y = 0.07; g.add(p); return g; }
  const body = OUTFIT[prof] || '#888';
  add(new THREE.CapsuleGeometry(0.13, 0.22, 6, 16), body, 0, 0.3, 0);                      // 身體
  add(new THREE.CapsuleGeometry(0.04, 0.16, 4, 8), body, -0.16, 0.33, 0, { rz: 0.25 });     // 手
  add(new THREE.CapsuleGeometry(0.04, 0.16, 4, 8), body, 0.16, 0.33, 0, { rz: -0.25 });
  add(new THREE.SphereGeometry(0.13, 20, 16), SKIN, 0, 0.6, 0);                             // 頭
  add(new THREE.SphereGeometry(0.018, 8, 8), '#222', -0.045, 0.62, 0.115);
  add(new THREE.SphereGeometry(0.018, 8, 8), '#222', 0.045, 0.62, 0.115);
  add(new THREE.TorusGeometry(0.035, 0.008, 6, 12, Math.PI), '#b5524a', 0, 0.57, 0.12, { rx: Math.PI });
  const hair = col => add(new THREE.SphereGeometry(0.135, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2.2), col, 0, 0.62, -0.005);
  switch (prof) {
    case 'eng': add(new THREE.SphereGeometry(0.145, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#f2c230', 0, 0.64, 0); add(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 20), '#f2c230', 0, 0.65, 0.02); add(new THREE.BoxGeometry(0.2, 0.13, 0.02), '#333', 0.02, 0.33, 0.15, { rx: -0.3 }); break;
    case 'nurse': hair('#3b2a20'); add(new THREE.BoxGeometry(0.18, 0.07, 0.12), '#ffffff', 0, 0.73, 0); add(new THREE.BoxGeometry(0.06, 0.02, 0.005), '#d33', 0, 0.735, 0.062); add(new THREE.BoxGeometry(0.02, 0.06, 0.005), '#d33', 0, 0.735, 0.062); break;
    case 'teacher': hair('#5a3d2b'); add(new THREE.TorusGeometry(0.035, 0.008, 6, 14), '#222', -0.05, 0.62, 0.125); add(new THREE.TorusGeometry(0.035, 0.008, 6, 14), '#222', 0.05, 0.62, 0.125); add(new THREE.BoxGeometry(0.16, 0.2, 0.05), '#b33a3a', 0.2, 0.27, 0.05, { rz: -0.2 }); break;
    case 'sales': hair('#1e1a18'); add(new THREE.BoxGeometry(0.04, 0.16, 0.01), '#d33a2f', 0, 0.36, 0.135); add(new THREE.BoxGeometry(0.2, 0.15, 0.06), '#6b4423', 0.24, 0.16, 0, { rz: 0 }); break;
    case 'manager': hair('#2b1d14'); add(new THREE.BoxGeometry(0.2, 0.25, 0.02), '#f0a43a', 0, 0.28, 0.13); add(new THREE.BoxGeometry(0.06, 0.03, 0.005), '#fff', 0.05, 0.4, 0.142); break;
    case 'driver': add(new THREE.CylinderGeometry(0.14, 0.14, 0.07, 20), '#2c3e50', 0, 0.71, 0); add(new THREE.BoxGeometry(0.17, 0.015, 0.1), '#2c3e50', 0, 0.68, 0.11); add(new THREE.TorusGeometry(0.1, 0.02, 8, 20), '#222', 0, 0.33, 0.17); add(new THREE.BoxGeometry(0.16, 0.06, 0.06), '#f5c518', 0, 0.8, 0); break;
    case 'doctor': hair('#3a2a1f'); add(new THREE.TorusGeometry(0.1, 0.012, 6, 20, Math.PI * 1.3), '#333', 0, 0.44, 0.06, { rx: 1.2 }); add(new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), '#ccc', 0, 0.35, 0.14, { rx: Math.PI / 2 }); add(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 16), '#ddd', 0.06, 0.7, 0.1, { rx: 1.3 }); break;
    case 'civil': hair('#111'); add(new THREE.BoxGeometry(0.04, 0.15, 0.01), '#2f6fb0', 0, 0.36, 0.135); add(new THREE.BoxGeometry(0.06, 0.08, 0.01), '#fff', 0.07, 0.3, 0.135); break;
    case 'delivery': add(new THREE.SphereGeometry(0.15, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), '#2e9d6a', 0, 0.63, 0); add(new THREE.BoxGeometry(0.26, 0.26, 0.2), '#e0457b', 0, 0.38, -0.2); break;
    case 'chef': add(new THREE.CylinderGeometry(0.12, 0.11, 0.16, 18), '#ffffff', 0, 0.78, 0); add(new THREE.SphereGeometry(0.15, 18, 12), '#ffffff', 0, 0.88, 0); add(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), '#888', 0.22, 0.3, 0.05, { rx: Math.PI / 2 }); add(new THREE.BoxGeometry(0.02, 0.14, 0.02), '#6b4423', 0.22, 0.38, 0.05); break;
  }
  return g;
}

function house(hotel) {
  const grp = new THREE.Group();
  const mat = plastic(hotel ? '#c8372d' : '#2f9e55');
  const w = hotel ? 0.34 : 0.17, d = 0.17, h = hotel ? 0.16 : 0.12;
  const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); base.position.y = h / 2;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0, d * 0.75, h * 0.8, 4, 1), mat);
  roof.rotation.y = Math.PI / 4; roof.scale.set(w / d, 1, 1); roof.position.y = h + h * 0.4;
  grp.add(base, roof); grp.traverse(o => { o.castShadow = true; });
  return grp;
}

function landmark(kind) {
  const g = new THREE.Group();
  const m = (geo, color, y = 0) => { const x = new THREE.Mesh(geo, plastic(color)); x.position.y = y; x.castShadow = true; g.add(x); return x; };
  switch (kind) {
    case 'tower101': for (let k = 0; k < 6; k++) m(new THREE.CylinderGeometry(0.07 - k * 0.006, 0.09 - k * 0.006, 0.12, 4), '#6fa3a0', 0.06 + k * 0.12).rotation.y = Math.PI / 4; m(new THREE.CylinderGeometry(0.005, 0.01, 0.2, 6), '#cfd8d8', 0.82); break;
    case 'tower85': m(new THREE.BoxGeometry(0.08, 0.5, 0.08), '#5d7f9c', 0.25).position.x = -0.06; m(new THREE.BoxGeometry(0.08, 0.5, 0.08), '#5d7f9c', 0.25).position.x = 0.06; m(new THREE.BoxGeometry(0.06, 0.25, 0.08), '#5d7f9c', 0.62); break;
    case 'temple': m(new THREE.BoxGeometry(0.3, 0.14, 0.18), '#c0533b', 0.07); m(new THREE.CylinderGeometry(0.02, 0.26, 0.1, 4), '#2f2a24', 0.19).rotation.y = Math.PI / 4; break;
    case 'mountain': m(new THREE.ConeGeometry(0.22, 0.32, 7), '#4b7f52', 0.16); m(new THREE.ConeGeometry(0.08, 0.1, 7), '#f4f1ea', 0.29); break;
    case 'port': m(new THREE.BoxGeometry(0.3, 0.06, 0.12), '#3a6ea5', 0.03); m(new THREE.BoxGeometry(0.1, 0.08, 0.08), '#e9e3d4', 0.1); break;
    case 'plane': m(new THREE.CylinderGeometry(0.03, 0.03, 0.34, 10), '#e8e8e8', 0.12).rotation.z = Math.PI / 2; m(new THREE.BoxGeometry(0.06, 0.01, 0.34), '#c8372d', 0.12); break;
    case 'chip': m(new THREE.BoxGeometry(0.24, 0.04, 0.24), '#2c2c2c', 0.02); m(new THREE.BoxGeometry(0.12, 0.02, 0.12), '#b9a46a', 0.05); break;
    case 'opera': m(new THREE.BoxGeometry(0.3, 0.14, 0.16), '#f0ede4', 0.07); m(new THREE.SphereGeometry(0.07, 12, 8), '#f0ede4', 0.16); break;
    case 'buddha': m(new THREE.CylinderGeometry(0.06, 0.12, 0.14, 12), '#7b6c4f', 0.07); m(new THREE.SphereGeometry(0.06, 12, 8), '#7b6c4f', 0.2); break;
    case 'train': m(new THREE.BoxGeometry(0.3, 0.1, 0.1), '#b1342d', 0.07); m(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 8), '#222', 0.15).position.x = 0.1; break;
    case 'balloon': m(new THREE.SphereGeometry(0.12, 16, 12), '#f2a541', 0.3); m(new THREE.BoxGeometry(0.06, 0.05, 0.06), '#8a5a32', 0.1); break;
    default: return null;
  }
  return g;
}

// ---------- 場景 ----------
export class Scene3D {
  constructor(container) {
    this.container = container;
    this.lowPower = false;
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true });
    r.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    container.appendChild(r.domElement);

    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color('#2a1d14');
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    this.camera.position.set(0, 15.5, 12.5);

    sc.add(new THREE.HemisphereLight('#fff4e0', '#3b2a1c', 0.9));
    const sun = this.sun = new THREE.DirectionalLight('#ffe9c9', 2.2);
    sun.position.set(6, 14, 8); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
    sun.shadow.bias = -0.0008;
    sc.add(sun);
    const lamp = new THREE.PointLight('#ffcf8a', 40, 32, 2); lamp.position.set(-7, 8, -5); sc.add(lamp);
    const spot = new THREE.SpotLight('#fff1d6', 60, 40, 0.75, 0.6, 1.5); spot.position.set(0, 16, 2); spot.target.position.set(0, 0, 0); sc.add(spot, spot.target);

    // 桌面
    const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.7 }));
    table.rotation.x = -Math.PI / 2; table.receiveShadow = true; sc.add(table);
    // 棋盤
    const side = new THREE.MeshStandardMaterial({ color: '#2d4a3e', roughness: 0.8 });
    const top = new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.85 });
    const board = new THREE.Mesh(new THREE.BoxGeometry(N * CELL, BOARD_H, N * CELL), [side, side, top, side, side, side]);
    board.position.y = BOARD_H / 2; board.receiveShadow = true; board.castShadow = true; sc.add(board);
    // 中央四疊卡片
    const D = HALF * 0.5;
    const deck = (x, z, label, color, sym) => { const m = makeDeck(label, color, sym); m.position.set(x, TOP + 0.08, z); m.rotation.y = Math.PI / 4; sc.add(m); return m; };
    this.decks = {
      deal: deck(-D, D, '機會', '#3f8f5c', '?'), market: deck(D, -D, '市場', '#7b55b0', '!'),
      fate: deck(-D, -D, '命運', '#b07d1f', '★'), doodad: deck(D, D, '消費', '#c9603f', '$'),
    };
    this.decks.big = this.decks.deal; this.decks.small = this.decks.deal;
    this.addProps(sc);

    // 地標
    BOARD.forEach((t, i) => {
      if (t.type !== 'city' || !t.landmark) return;
      const lm = landmark(t.landmark); if (!lm) return;
      const p = cellCenter(i).add(inward(i).multiplyScalar(-0.12));
      lm.position.copy(p); lm.rotation.y = [0, -Math.PI / 2, Math.PI, Math.PI / 2][sideOf(i)] || 0;
      lm.scale.setScalar(0.85); sc.add(lm);
    });

    // 骰子
    const faces = [3, 4, 1, 6, 2, 5].map(n => new THREE.MeshStandardMaterial({ map: pipTexture(n), roughness: 0.3 }));
    this.dice = [0, 1, 2].map(() => {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), faces);
      d.castShadow = true; d.visible = false; sc.add(d); return d;
    });

    this.tokens = []; this.cityObjs = {}; this.tweens = []; this.dirty = true;
    this.highlight = new THREE.Mesh(new THREE.PlaneGeometry(CELL * 0.96, CELL * 0.96), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.35, depthWrite: false }));
    this.highlight.rotation.x = -Math.PI / 2; this.highlight.visible = false; sc.add(this.highlight);

    const ctl = this.controls = new OrbitControls(this.camera, r.domElement);
    ctl.target.set(0, 0, 0.2); ctl.enableDamping = true; ctl.dampingFactor = 0.08;
    ctl.minDistance = 6; ctl.maxDistance = 26; ctl.maxPolarAngle = 1.25; ctl.minPolarAngle = 0.15;
    ctl.addEventListener('change', () => { this.dirty = true; });
    ctl.addEventListener('start', () => { this.userZoomed = true; });
    this.resize();

    // 點城市格子
    this.onTileClick = null;
    const ray = new THREE.Raycaster(); const v = new THREE.Vector2(); let down = null;
    r.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    r.domElement.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
      const rect = r.domElement.getBoundingClientRect();
      v.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      ray.setFromCamera(v, this.camera);
      const hit = ray.intersectObject(board)[0];
      if (!hit) return;
      const c = Math.floor((hit.point.x + HALF) / CELL), rr = Math.floor((hit.point.z + HALF) / CELL);
      const idx = BOARD.findIndex((_, i) => { const [a, b] = cellOf(i); return a === c && b === rr; });
      if (idx >= 0 && this.onTileClick) this.onTileClick(idx);
    });

    this.resize(); window.addEventListener('resize', () => this.resize());
    let last = performance.now();
    const loop = now => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const busy = this.tweens.length > 0;
      this.tweens = this.tweens.filter(tw => tw(dt) !== false);
      const moved = ctl.update();
      if (busy || moved || this.dirty) { r.render(sc, this.camera); this.dirty = false; }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  addProps(sc) {
    const P = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; sc.add(m); return m; };
    const ceramic = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.25 });
    // 咖啡杯
    P(new THREE.CylinderGeometry(0.55, 0.45, 1.0, 32, 1, true), ceramic('#f3efe6'), -8.2, 0.5, 4.6).material.side = THREE.DoubleSide;
    P(new THREE.CircleGeometry(0.45, 32), ceramic('#f3efe6'), -8.2, 0.01, 4.6).rotation.x = -Math.PI / 2;
    const coffee = P(new THREE.CircleGeometry(0.5, 32), new THREE.MeshStandardMaterial({ color: '#4a2a17', roughness: 0.15 }), -8.2, 0.85, 4.6); coffee.rotation.x = -Math.PI / 2;
    const handle = P(new THREE.TorusGeometry(0.28, 0.07, 10, 20), ceramic('#f3efe6'), -7.6, 0.52, 4.6); handle.rotation.y = Math.PI / 2;
    P(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 36), ceramic('#e8e1d3'), -8.2, 0.03, 4.6);
    // 一疊疊鈔票（千元藍、百元紅、五百元棕）
    const bill = (c, x, z, n, rot) => { for (let k = 0; k < n; k++) { const b = P(new THREE.BoxGeometry(1.6, 0.025, 0.75), new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 }), x + Math.sin(k) * 0.04, 0.013 + k * 0.026, z + Math.cos(k * 1.7) * 0.03); b.rotation.y = rot + Math.sin(k * 2.1) * 0.04; } };
    bill('#6f8fb8', 7.6, 4.6, 12, 0.3); bill('#c96a5f', 8.3, 3.1, 8, -0.2); bill('#a5835c', 6.8, 5.9, 6, 0.9);
    // 硬幣
    const gold = new THREE.MeshStandardMaterial({ color: '#d8b04c', metalness: 0.75, roughness: 0.3 });
    const silver = new THREE.MeshStandardMaterial({ color: '#c9c9c9', metalness: 0.8, roughness: 0.3 });
    const coins = (x, z, n, mat) => { for (let k = 0; k < n; k++) P(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 24), mat, x + Math.sin(k * 1.3) * 0.02, 0.025 + k * 0.05, z); };
    coins(6.2, 2.6, 7, gold); coins(6.7, 2.2, 4, silver); coins(5.9, 1.9, 3, gold);
    // 盆栽
    P(new THREE.CylinderGeometry(0.75, 0.55, 1.1, 24), new THREE.MeshStandardMaterial({ color: '#b5653c', roughness: 0.8 }), -8.4, 0.55, -5.2);
    P(new THREE.CylinderGeometry(0.7, 0.7, 0.05, 24), new THREE.MeshStandardMaterial({ color: '#4a3020' }), -8.4, 1.08, -5.2);
    const leaf = new THREE.MeshStandardMaterial({ color: '#3f8a4a', roughness: 0.6 });
    for (let k = 0; k < 9; k++) { const l = P(new THREE.SphereGeometry(0.42, 12, 10), leaf, -8.4 + Math.cos(k * 0.7) * 0.45, 1.5 + (k % 3) * 0.35, -5.2 + Math.sin(k * 0.7) * 0.45); l.scale.set(0.6, 1.2, 0.35); l.rotation.set(Math.sin(k) * 0.6, k * 0.7, Math.cos(k) * 0.5); }
    // 筆記本與筆
    const nb = P(new THREE.BoxGeometry(2.0, 0.12, 2.6), new THREE.MeshStandardMaterial({ color: '#2d4a3e', roughness: 0.7 }), 8.2, 0.06, -4.8); nb.rotation.y = -0.35;
    const pg = P(new THREE.BoxGeometry(1.85, 0.02, 2.45), new THREE.MeshStandardMaterial({ color: '#f6efdc' }), 8.2, 0.13, -4.8); pg.rotation.y = -0.35;
    const pen = P(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 10), new THREE.MeshStandardMaterial({ color: '#c8372d', roughness: 0.3 }), 8.4, 0.2, -4.6); pen.rotation.z = Math.PI / 2; pen.rotation.y = 0.7;
    // 背景：暖色漸層
    const cv = document.createElement('canvas'); cv.width = 16; cv.height = 512; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#120a06'); gr.addColorStop(0.55, '#3a2416'); gr.addColorStop(1, '#5a3a22');
    g.fillStyle = gr; g.fillRect(0, 0, 16, 512);
    const bg = new THREE.CanvasTexture(cv); bg.colorSpace = THREE.SRGBColorSpace; sc.background = bg;
    sc.fog = new THREE.Fog('#2a1a10', 26, 55);
  }

  // 抽卡：卡片從牌堆飛起、翻面
  async drawCard(deckName) {
    const deck = this.decks[deckName]; if (!deck) return;
    const card = new THREE.Mesh(new THREE.BoxGeometry(CELL * 0.85, 0.02, CELL * 1.2), [deck.material[0], deck.material[0], deck.userData.back, new THREE.MeshStandardMaterial({ color: '#fffaf0' }), deck.material[0], deck.material[0]]);
    card.position.copy(deck.position); card.position.y += 0.1; card.rotation.y = deck.rotation.y; card.castShadow = true;
    this.scene.add(card);
    const from = card.position.clone(); const to = new THREE.Vector3(from.x * 0.3, 3.2, from.z * 0.3 + 2.5);
    await this.tween(0.7, t => { const e = t * t * (3 - 2 * t); card.position.lerpVectors(from, to, e); card.position.y += Math.sin(t * Math.PI) * 0.8; card.rotation.z = e * Math.PI; card.rotation.x = -e * 0.9; });
    await this.tween(0.25, t => { card.scale.setScalar(1 - t); });
    this.scene.remove(card);
  }

  resize() {
    const w = this.container.clientWidth, h = this.container.clientHeight;
    this.renderer.setSize(w, h); this.camera.aspect = w / h;
    // 直式手機：拉遠讓整個棋盤看得到
    const aspect = w / h;
    this.camera.fov = aspect < 1 ? 50 : 42;
    const want = 20 * Math.max(1, 0.8 / aspect);
    if (!this.userZoomed) {
      const dir = this.camera.position.clone().sub(this.controls ? this.controls.target : new THREE.Vector3()).normalize();
      this.camera.position.copy((this.controls ? this.controls.target : new THREE.Vector3()).clone().add(dir.multiplyScalar(want)));
    }
    if (this.controls) this.controls.maxDistance = Math.max(26, want * 1.3);
    this.camera.updateProjectionMatrix(); this.dirty = true;
  }

  setLowPower(on) {
    this.lowPower = on;
    this.renderer.shadowMap.enabled = !on; this.sun.castShadow = !on;
    this.renderer.setPixelRatio(on ? 1 : Math.min(window.devicePixelRatio, 2));
    this.scene.traverse(o => { if (o.material) o.material.needsUpdate = true; });
    this.resize();
  }

  tween(dur, fn) {
    return new Promise(res => {
      let t = 0;
      this.tweens.push(dt => { t += dt; const k = Math.min(1, t / dur); fn(k); if (k >= 1) { res(); return false; } });
    });
  }

  tokenSpot(pi, tile, count) {
    const base = cellCenter(tile).add(inward(tile).multiplyScalar(0.15));
    const offs = [[-0.24, -0.2], [0.24, -0.2], [-0.24, 0.22], [0.24, 0.22], [0, -0.05], [0, 0.4]];
    const o = count > 1 ? offs[pi % 6] : [0, 0];
    return base.add(new THREE.Vector3(o[0], 0, o[1]));
  }

  // 依照遊戲狀態同步棋子、城市擁有者、房子（不含動畫）
  sync(s, skipTokens = new Set()) {
    // 人數或職業改變就重建棋子（修正首頁示範棋子殘留）
    while (this.tokens.length > s.players.length) this.scene.remove(this.tokens.pop());
    s.players.forEach((p, i) => {
      const key = `${p.prof || '-'}|${p.color}`;
      if (!this.tokens[i] || this.tokens[i].userData.key !== key) {
        const old = this.tokens[i]; const t = figurine(p.prof, p.color); t.userData.key = key;
        if (old) { t.position.copy(old.position); this.scene.remove(old); }
        this.scene.add(t); this.tokens[i] = t;
      }
    });
    s.players.forEach((p, i) => {
      const tk = this.tokens[i];
      tk.visible = !p.out;
      if (!skipTokens.has(i)) tk.position.copy(this.tokenSpot(i, p.pos, s.players.length));
    });
    for (const i of BOARD.map((_, k) => k)) {
      const c = s.cities[i]; const key = c ? `${c.owner}-${c.level}` : '';
      const cur = this.cityObjs[i];
      if ((cur && cur.key) === key) continue;
      if (cur) this.scene.remove(cur.group);
      if (!c) { delete this.cityObjs[i]; continue; }
      const grp = new THREE.Group();
      const color = s.players[c.owner].color;
      const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 20), plastic(color));
      const center = cellCenter(i); const inw = inward(i);
      flag.position.copy(center).add(inw.clone().multiplyScalar(0.47)); flag.position.y += 0.02; flag.castShadow = true;
      grp.add(flag);
      const across = new THREE.Vector3(-inw.z, 0, inw.x);
      if (c.level >= 5) { const h = house(true); h.position.copy(center).add(inw.clone().multiplyScalar(-0.42)); h.rotation.y = Math.atan2(inw.x, inw.z); grp.add(h); }
      else for (let k = 0; k < c.level; k++) {
        const h = house(false); h.position.copy(center).add(inw.clone().multiplyScalar(-0.42)).add(across.clone().multiplyScalar((k - 1.5) * 0.24));
        h.rotation.y = Math.atan2(inw.x, inw.z); grp.add(h);
      }
      this.scene.add(grp); this.cityObjs[i] = { key, group: grp };
      // 剛蓋好的有長出來的動畫
      grp.scale.set(1, 0.01, 1);
      this.tween(0.45, k => { grp.scale.y = 0.01 + 0.99 * (1 - Math.pow(1 - k, 3)); });
    }
    this.dirty = true;
  }

  showHighlight(tile) {
    if (tile == null) { this.highlight.visible = false; this.dirty = true; return; }
    const c = cellCenter(tile); this.highlight.position.set(c.x, TOP + 0.005, c.z); this.highlight.visible = true; this.dirty = true;
  }

  async rollDice(values, onBounce) {
    const ds = this.dice;
    ds.forEach(d => { d.visible = false; });
    const rot = { 1: [0, 0], 6: [Math.PI, 0], 2: [-Math.PI / 2, 0], 5: [Math.PI / 2, 0], 3: [0, Math.PI / 2], 4: [0, -Math.PI / 2] };
    const dur = this.lowPower ? 1.0 : 1.4;
    await Promise.all(values.map((v, k) => {
      const d = ds[k]; d.visible = true;
      const endX = (k - (values.length - 1) / 2) * 0.8 + (Math.random() - 0.5) * 0.3, endZ = 0.6 + (Math.random() - 0.5) * 0.4;
      const start = new THREE.Vector3(endX + (Math.random() - 0.5) * 1.5, 9 + k * 0.6, endZ - 1.5);
      const end = new THREE.Vector3(endX, TOP + 0.25, endZ);
      const [rx, rz] = rot[v];
      const fin = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz, 'XYZ'));
      fin.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2));
      const spin = new THREE.Vector3(Math.random() * 16 + 10, Math.random() * 10, Math.random() * 16 + 10);
      const q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6));
      // 從天而降：自由落體 + 三次彈跳（高度遞減）
      const bounces = [[0, 0.42, 1], [0.42, 0.66, 0.35], [0.66, 0.82, 0.12], [0.82, 0.92, 0.04]];
      let lastSeg = -1;
      return this.tween(dur, t => {
        const xz = 1 - Math.pow(1 - Math.min(1, t / 0.92), 2);
        d.position.x = start.x + (end.x - start.x) * xz; d.position.z = start.z + (end.z - start.z) * xz;
        let y = end.y;
        for (let si = 0; si < bounces.length; si++) {
          const [a0, a1, h] = bounces[si];
          if (t >= a0 && t < a1) {
            const u = (t - a0) / (a1 - a0);
            y = si === 0 ? end.y + (start.y - end.y) * (1 - u * u) : end.y + h * 3 * 4 * u * (1 - u);
            if (si !== lastSeg) { if (si > 0 && k === 0 && onBounce) onBounce(si); lastSeg = si; }
          }
        }
        d.position.y = y;
        if (t < 0.8) d.quaternion.copy(q0).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(spin.x * t, spin.y * t, spin.z * t)));
        else d.quaternion.slerp(fin, Math.min(1, (t - 0.8) / 0.15));
      });
    }));
  }
  hideDice() { this.dice.forEach(d => { d.visible = false; }); this.dirty = true; }

  async moveToken(pi, from, steps, total, onStep) {
    const tk = this.tokens[pi];
    let pos = from;
    for (let k = 0; k < steps; k++) {
      const a = tk.position.clone();
      pos = (pos + 1) % BOARD.length;
      const b = this.tokenSpot(pi, pos, total);
      await this.tween(this.lowPower ? 0.14 : 0.22, t => {
        tk.position.lerpVectors(a, b, t); tk.position.y = TOP + Math.sin(t * Math.PI) * 0.35;
      });
      if (onStep) onStep();
    }
    tk.position.y = TOP;
  }

  focusOn(tile) {
    const c = cellCenter(tile);
    const from = this.controls.target.clone();
    const to = new THREE.Vector3(c.x * 0.35, 0, c.z * 0.35 + 0.2);
    this.tween(0.6, t => { this.controls.target.lerpVectors(from, to, t * t * (3 - 2 * t)); });
  }
}
