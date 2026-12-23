// 新東西的模型：計算機、原子筆、文件夾、整疊傳票、飛出去的帽子／假髮、掉出來的手機。
// （props.js 的 make*() 是 people 線的，這邊的自己放。這個檔跟著 mayhem 那一包晚一點才載。）
import * as THREE from 'three';
import { canvasTexture, FONT } from '../../scene/textures.js';

const std = (c, r = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...extra });
const tex = new Map();
const cached = (key, make) => { if (!tex.has(key)) tex.set(key, make()); return tex.get(key); };

export function makeCalculator() {
  const face = cached('calc', () => canvasTexture(128, 168, (g, w, h) => {
    g.fillStyle = '#2f3336'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b9c9a8'; g.fillRect(10, 10, w - 20, 34);
    g.fillStyle = '#20281c'; g.font = '700 26px monospace'; g.textAlign = 'right'; g.fillText('8,700.', w - 16, 37);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      g.fillStyle = c === 3 ? '#c8641e' : r === 0 ? '#6c7378' : '#e6e3d8';
      g.fillRect(10 + c * 28, 54 + r * 22, 24, 18);
    }
  }));
  const side = std(0x2f3336, 0.5);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.022, 0.17), [side, side, new THREE.MeshStandardMaterial({ map: face, roughness: 0.48 }), side, side, side]);
  m.castShadow = true;
  return m;
}

export function makePen(color = 0x1d3f8a) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.13, 8), std(color, 0.4)); body.rotation.z = Math.PI / 2;
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0045, 0.016, 8), std(0xc9ccd0, 0.3, { metalness: 0.8 })); tip.rotation.z = -Math.PI / 2; tip.position.x = 0.073;
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0052, 0.03, 8), std(0xf3f1ea, 0.4)); cap.rotation.z = Math.PI / 2; cap.position.x = -0.052;
  g.add(body, tip, cap);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function makeFolder() {
  const g = new THREE.Group();
  const cover = std(0x2c5f8f, 0.7);
  const label = cached('folder', () => canvasTexture(128, 180, (c, w, h) => {
    c.fillStyle = '#2c5f8f'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#f7f3e6'; c.fillRect(22, 30, w - 44, 58);
    c.fillStyle = '#1d2c3a'; c.font = `900 20px ${FONT}`; c.textAlign = 'center'; c.fillText('日結傳票', w / 2, 56); c.fillText('115 年度', w / 2, 80);
  }));
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.004, 0.31), [cover, cover, new THREE.MeshStandardMaterial({ map: label, roughness: 0.7 }), cover, cover, cover]); top.position.y = 0.024;
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.3), std(0xf3efe2, 0.85)); pages.position.y = 0.013;
  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.235, 0.004, 0.31), cover); bottom.position.y = 0.002;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.026, 0.31), cover); spine.position.set(-0.118, 0.013, 0);
  g.add(top, pages, bottom, spine);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// 一整疊傳票：橡皮筋綁著，砸到東西會散開
export function makeVouchers() {
  const g = new THREE.Group();
  const face = cached('voucher', () => canvasTexture(160, 96, (c, w, h) => {
    c.fillStyle = '#fbf3f1'; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#c8474e'; c.lineWidth = 3; c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = '#c8474e'; c.font = `900 18px ${FONT}`; c.fillText('桂圓銀行 轉帳傳票', 12, 28);
    c.fillStyle = '#8b9299'; for (let y = 44; y < 84; y += 13) c.fillRect(12, y, w - 24, 2);
  }));
  const edge = std(0xf1e7e2, 0.9);
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.045, 0.105), [edge, edge, new THREE.MeshStandardMaterial({ map: face, roughness: 0.8 }), edge, edge, edge]); stack.position.y = 0.0225;
  const band = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.048, 0.109), std(0xb98a4a, 0.8)); band.position.set(0.03, 0.0235, 0);
  g.add(stack, band);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

// 飛出去的帽子／假髮／安全帽（people 線還沒給真的之前的暫時示意）
export function makeHeadwear(type, color = '#3a2c29') {
  const g = new THREE.Group();
  const col = new THREE.Color(color);
  if (type === 'helmet') {
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), std(col, 0.35));
    g.add(shell);
  } else if (type === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.5), std(col, 0.8));
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.008, 12, 1, false, 0, Math.PI), std(col, 0.8)); brim.position.set(0, 0.004, 0.105); brim.rotation.y = Math.PI / 2;
    g.add(dome, brim);
  } else { // 假髮：一團亂毛
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), std(col, 0.95));
    tuft.scale.set(1, 0.72, 1.06);
    for (let i = 0; i < 5; i++) {
      const lock = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.07, 5), std(col, 0.95));
      const a = i * 1.26; lock.position.set(Math.cos(a) * 0.09, 0.012, Math.sin(a) * 0.09); lock.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2);
      g.add(lock);
    }
    g.add(tuft);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function makeLoosePhone() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.008, 0.148), std(0x1d2126, 0.35));
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.001, 0.136), std(0x4f86c6, 0.2, { emissive: 0x2a4f7a, emissiveIntensity: 0.6 })); screen.position.y = 0.0046;
  g.add(body, screen); body.castShadow = true;
  return g;
}
