// 把桌上的單子和證件拿起來並排看。再點一下、拿了別的東西、過幾秒就放回去。
// 證件有問題的那幾張在這裡畫，畫風跟 props.js 的證件一樣，都壓「遊戲道具」。
import * as THREE from 'three';
import { FONT } from '../scene/textures.js';
import { NAME } from './casebook.js';

const W = 336, H = 212; let art = null;
const CARDS = {
  market: ['#fff0a6', '#1464b8', '好鄰居超市 會員卡', ['姓名　' + NAME, '紅利　87 點', '特價排骨折 5 元'], 'cabbage'],
  other: ['#e6eef2', '#2d5d88', '國民身分證', ['姓名　陳阿財', '出生　民國 41 年 2 月 3 日', '發證　桂圓市 97.11.02', 'GY00000000'], 'old'],
  pet: ['#fbe9d2', '#a8602c', '寵物登記證', ['姓名　旺財', '品種　米克斯', '專長　握手、裝死'], 'dog'],
  drawn: ['#fffdf6', '#fffdf6', '國民身分正', ['姓名　' + NAME, '出生　我生日那天', '發證　我自己'], 'stick'],
  gym: ['#23272f', '#e0483a', '鐵牛健身房 會員證', ['姓名　' + NAME, '加入　3 年', '來過　1 次'], 'arm'],
  school: ['#e9f3e2', '#3f7d3a', '桂圓國小 學生證', ['姓名　' + NAME, '班級　三年二班', '有效　民國 78 年 6 月'], 'kid'],
};
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const FACE = {
  cabbage(g) { disc(g, 272, 116, 40, '#4c9a3f'); disc(g, 272, 118, 29, '#86c46a'); disc(g, 272, 122, 17, '#c4e3a4'); g.strokeStyle = '#e8f5d6'; g.lineWidth = 3; for (const a of [-1, -0.5, 0, 0.5, 1]) { g.beginPath(); g.moveTo(272, 150); g.quadraticCurveTo(272 + a * 20, 122, 272 + a * 34, 92); g.stroke(); } },
  old(g) { disc(g, 272, 176, 40, '#6b5a48'); disc(g, 272, 108, 24, '#cfa587'); g.fillStyle = '#e8e8e8'; g.fillRect(247, 100, 8, 16); g.fillRect(289, 100, 8, 16); g.strokeStyle = '#333'; g.lineWidth = 2; g.strokeRect(255, 102, 14, 10); g.strokeRect(275, 102, 14, 10); },
  dog(g) { disc(g, 272, 176, 40, '#b9824a'); disc(g, 272, 112, 28, '#c99257'); g.fillStyle = '#7a4d24'; for (const x of [242, 290]) { g.beginPath(); g.ellipse(x + 6, 106, 9, 22, 0, 0, 7); g.fill(); } disc(g, 262, 106, 4, '#1d1a17'); disc(g, 282, 106, 4, '#1d1a17'); disc(g, 272, 122, 12, '#f1ddc2'); disc(g, 272, 117, 5, '#1d1a17'); g.fillStyle = '#e8748a'; g.fillRect(268, 129, 8, 11); },
  stick(g) { g.strokeStyle = '#2a3f8f'; g.lineWidth = 3; g.beginPath(); g.arc(272, 98, 20, 0, 7); g.moveTo(272, 118); g.lineTo(272, 156); g.moveTo(246, 134); g.lineTo(298, 130); g.moveTo(262, 104); g.quadraticCurveTo(272, 114, 284, 103); g.stroke(); disc(g, 265, 94, 2.5, '#2a3f8f'); disc(g, 280, 94, 2.5, '#2a3f8f'); },
  arm(g) { disc(g, 272, 176, 40, '#e0483a'); disc(g, 272, 104, 22, '#d8b496'); g.fillStyle = '#e0483a'; g.fillRect(250, 90, 44, 7); g.fillStyle = '#9aa3ad'; g.fillRect(238, 148, 68, 6); for (const x of [234, 302]) g.fillRect(x, 138, 9, 26); },
  kid(g) { disc(g, 272, 176, 38, '#f0c93c'); disc(g, 272, 112, 27, '#e2bd9d'); g.fillStyle = '#2b2622'; g.beginPath(); g.arc(272, 106, 28, Math.PI, 0); g.fill(); g.fillRect(245, 102, 54, 7); disc(g, 262, 116, 3, '#1d1a17'); disc(g, 282, 116, 3, '#1d1a17'); },
};
export function fillCard(card, id) {
  if (!art) { const c = document.createElement('canvas'); c.width = W; c.height = H; const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; art = { g: c.getContext('2d'), map, mat: new THREE.MeshStandardMaterial({ map, roughness: 0.6 }), geo: new THREE.PlaneGeometry(0.0855, 0.0535).rotateX(-Math.PI / 2) }; }
  const { g } = art, [paper, bar, title, rows, face] = CARDS[id], pen = id === 'drawn', dark = id === 'gym';
  const T = (t, x, y, px, c) => { g.font = `${pen ? 600 : 800} ${px}px ${FONT}`; g.fillStyle = c; g.fillText(t, x, y, W - x - 8); };
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = paper; g.fillRect(0, 0, W, H); g.fillStyle = bar; g.fillRect(0, 0, W, 40);
  T(title, 14, 28, 21, pen ? '#2a3f8f' : '#fff'); T('遊戲道具', W - 78, 27, 15, pen ? '#8a8f9c' : '#ffd9a0');
  if (pen) { g.strokeStyle = '#2a3f8f'; g.lineWidth = 2; g.strokeRect(5, 5, W - 10, H - 10); }
  g.save(); g.beginPath(); g.rect(224, 56, 96, 116); g.clip(); g.fillStyle = pen ? paper : '#fff'; g.fillRect(224, 56, 96, 116); FACE[face](g); g.restore();
  g.strokeStyle = pen ? '#2a3f8f' : '#8fa3b5'; g.lineWidth = 2; g.strokeRect(224, 56, 96, 116);
  g.save(); g.beginPath(); g.rect(0, 0, 220, H); g.clip(); rows.forEach((t, i) => T(t, 16, 80 + i * 32, i ? 16 : 20, pen ? '#2a3f8f' : dark ? '#f3f4f6' : '#1a2530')); g.restore();
  art.map.needsUpdate = true;
  const top = new THREE.Mesh(art.geo, art.mat); top.position.y = 0.0045; top.receiveShadow = true; card.add(top);
}

export function hold(s, svc) {
  drop(s);
  const g = new THREE.Group(), wide = s.camera.aspect > 1, { form, idcard } = svc.items;
  const put = (m, x, y, tilt) => {
    const c = m.clone(); c.position.set(x, y, 0); c.rotation.set(Math.PI / 2, tilt, 0);
    c.traverse((o) => { o.userData = {}; o.castShadow = false; }); g.add(c);
  };
  if (form) put(form, idcard && wide ? -0.09 : 0, idcard && !wide ? 0.055 : 0, 0.03);
  if (idcard) put(idcard, wide ? 0.09 : 0, wide ? 0.02 : -0.115, -0.04);
  g.position.set(0, wide ? 0.01 : 0.03, wide ? -0.36 : -0.5);
  s.camera.add(g); s.look = { g, svc, t: 7, held: s.held };
}
export function drop(s) { const l = s.look; if (!l) return false; s.camera.remove(l.g); s.look = null; return true; }
export function tickHold(s, dt) { const l = s.look; if (l && ((l.t -= dt) <= 0 || s.svc !== l.svc || s.held !== l.held || s.phase !== 'shift' || s.sceneplay || s.police?.chasing)) drop(s); }
