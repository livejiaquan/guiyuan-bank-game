import * as THREE from 'three';
import { facePatch } from './head.js';

const INK = '#34252b';
const TILE = 128;
const ATLAS = 512;
const styles = {
  neutral:      ['open',   0,   'soft'],
  angry:        ['narrow', 9,   'frown'],
  furious:      ['wide',   14,  'yell'],
  smug:         ['half',   -3,  'smirk'],
  happy:        ['arc',    -5,  'grin'],
  sad:          ['open',   -10, 'frown'],
  shocked:      ['wide',   -8,  'gasp'],
  bored:        ['half',   1,   'line'],
  dizzy:        ['swirl',  4,   'wavy'],
  forced_smile: ['wide',   -3,  'grin'],
  crying:       ['shut',   -12, 'yell'],
  sleepy:       ['lid',    0,   'gasp'],
};

export const EXPRESSIONS = Object.freeze(Object.keys(styles));

function canvas2D(width, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

function textureFrom(ctx) {
  const texture = new THREE.CanvasTexture(ctx.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

function stroke(ctx, x, y, draw, width = 4, color = INK) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  draw(ctx);
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = color;
  ctx.stroke();
}

function drawEyes(ctx, expression, eye, brow) {
  for (const side of [-1, 1]) {
    const x = 64 + side * 27;
    const y = expression === 'shocked' ? 21 : 30;
    stroke(ctx, x + side * 13, y - brow / 2, path => {
      path.quadraticCurveTo(x, y - 5, x - side * 11, y + brow / 2);
    }, expression === 'furious' ? 5 : 4);

    if (expression === 'crying') {
      stroke(ctx, x + side * 6, 63, path => path.lineTo(x + side * 11, 87), 10, '#49bfe4');
      oval(ctx, x + side * 12, 87, 6, 7, '#79d9f5');
    }

    if (eye === 'swirl') {
      stroke(ctx, x + 12, 54, path => {
        path.bezierCurveTo(x + 12, 72, x - 15, 71, x - 11, 51);
        path.bezierCurveTo(x - 7, 38, x + 11, 46, x + 6, 58);
        path.quadraticCurveTo(x + 2, 65, x - 2, 56);
      }, 4);
    } else if (eye === 'arc' || eye === 'lid' || eye === 'shut') {
      stroke(ctx, x - 11, 59, path => {
        path.quadraticCurveTo(x, eye === 'arc' ? 38 : 69, x + 11, 59);
      }, 5);
      if (eye === 'shut') {
        stroke(ctx, x - 8, 49, path => path.lineTo(x + 7, 62), 4);
      }
    } else {
      const ry = { open: 6, wide: 9, half: 4, narrow: 4 }[eye];
      oval(ctx, x, 56, eye === 'wide' ? 12 : 11, ry + 1, '#fff8e7');
      oval(ctx, x + (expression === 'smug' ? 4 : 0), 56, 5, ry + 0.5, INK);
      oval(ctx, x + 1.5, 54, 1.4, 1.4, '#fff8e7');
      if (eye === 'half' || eye === 'narrow') {
        stroke(ctx, x - 12, 51 + side * (eye === 'narrow' ? 3 : 0), path => {
          path.lineTo(x + 12, 51 - side * (eye === 'narrow' ? 3 : 0));
        }, 4);
      }
    }
  }
  if (expression === 'forced_smile') {
    oval(ctx, 112, 35, 5, 10, '#57c8e4');
    oval(ctx, 111, 32, 1.7, 3, '#c2f2f6');
  }
}

function drawMouth(ctx, mouth) {
  if (mouth === 'talk' || mouth === 'gasp' || mouth === 'yell' || mouth === 'grin') {
    const rx = { talk: 15, gasp: 9, yell: 21, grin: 22 }[mouth];
    const ry = { talk: 13, gasp: 11, yell: 12, grin: 8 }[mouth];
    oval(ctx, 64, 110, rx, ry, INK);
    oval(ctx, 65, 110 + ry * 0.52, rx * 0.54, ry * 0.33, '#ef8a87');
    if (mouth === 'grin' || mouth === 'yell') {
      oval(ctx, 64, 110 - ry * 0.49, rx * 0.83, ry * 0.35, '#fff8e7');
    }
    return;
  }
  const bend = { soft: 119, frown: 98, smirk: 120, line: 110, wavy: 110 }[mouth];
  stroke(ctx, 47, 110, path => {
    if (mouth === 'wavy') path.bezierCurveTo(54, 96, 67, 123, 82, 108);
    else path.quadraticCurveTo(64, bend, 81, mouth === 'smirk' ? 103 : 110);
  }, 5);
}

function atlasPatch(col, row, firstY, lastY, mouthScale = 1) {
  const eyes = firstY === 0;
  const geometry = eyes
    ? facePatch(0, 0.020, 0.154, 0.085, 0, 0.003, 10, 8)
    : facePatch(0, -0.061, 0.119, 0.039 * mouthScale, 0, 0.003, 8, 5);
  const left = col * TILE;
  const top = row * TILE;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const x = left + 0.5 + uv.getX(i) * (TILE - 1);
    const y = top + lastY - 0.5 - uv.getY(i) * (lastY - firstY - 1);
    uv.setXY(i, x / ATLAS, 1 - y / ATLAS);
  }
  return geometry;
}

let sharedAtlas;
export function getFaceAtlas() {
  if (sharedAtlas) return sharedAtlas;
  const ctx = canvas2D(ATLAS);
  const expressions = new Map();
  [...EXPRESSIONS, 'talk'].forEach((expression, i) => {
    const col = i % 4;
    const row = Math.floor(i / 4);
    ctx.save();
    ctx.translate(col * TILE, row * TILE);
    if (expression !== 'talk') {
      const [eye, brow, mouth] = styles[expression];
      drawEyes(ctx, expression, eye, brow);
      drawMouth(ctx, mouth);
    } else {
      drawMouth(ctx, 'talk');
    }
    ctx.restore();
    expressions.set(expression, {
      eyes: atlasPatch(col, row, 0, 99),
      mouth: atlasPatch(col, row, 96, 128),
    });
  });
  const map = textureFrom(ctx);
  return (sharedAtlas = {
    expressions,
    talkMouths: Array.from({ length: 24 }, (_, i) => atlasPatch(0, 3, 96, 128, 0.29 + 0.91 * i / 23)),
    material: new THREE.MeshStandardMaterial({
      map, alphaTest: 0.35, roughness: 0.84, polygonOffset: true, polygonOffsetFactor: -1,
    }),
  });
}

export function makeStampMaterial(text, color, seed) {
  const ctx = canvas2D(192);
  ctx.globalAlpha = 0.83;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const [radius, lineWidth] of [[82, 8], [71, 2.5]]) {
    ctx.beginPath();
    ctx.arc(96, 96, radius, 0, Math.PI * 2);
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.font = '900 70px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 96, 100, 129);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 260; i++) {
    const x = ((i * 73 + seed * 17) % 193 + 193) % 193;
    const y = ((i * i * 43 + seed * 13) % 191 + 191) % 191;
    ctx.fillRect(x, y, 1 + i % 3, 1 + i % 2);
  }
  return new THREE.MeshStandardMaterial({
    map: textureFrom(ctx), alphaTest: 0.36, roughness: 0.84,
    polygonOffset: true, polygonOffsetFactor: -2,
  });
}
