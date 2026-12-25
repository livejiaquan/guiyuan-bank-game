import * as THREE from 'three';
import { facePatch } from './head.js';
import { atlasTexture, mapUV, onPaint, SIZE } from './atlas.js';
import { nearFade } from './near-fade.js';

const INK = '#34252b';
const TILE = 160;
const COLS = 6;
const UNIT = TILE / 128; // 臉都用 128 見方的座標畫，再放大到一格
const styles = {
  neutral:      ['open',   0,   'soft'],
  angry:        ['narrow', 9,   'frown'],
  furious:      ['wide',   14,  'grit'],
  smug:         ['half',   -3,  'smirk'],
  happy:        ['arc',    -5,  'grin'],
  sad:          ['open',   -10, 'frown'],
  shocked:      ['wide',   -8,  'gasp'],
  bored:        ['half',   1,   'line'],
  dizzy:        ['swirl',  4,   'wavy'],
  forced_smile: ['wide',   -3,  'grin'],
  crying:       ['shut',   -12, 'yell'],
  sleepy:       ['lid',    0,   'gasp'],
  polite:       ['open',   -4,  'smile'],
  nervous:      ['wide',   -9,  'wavy'],
};

export const EXPRESSIONS = Object.freeze(Object.keys(styles));
// 臉上的特徵（皺紋、鬍渣、腮紅、黑眼圈、眼影），烤進身體那一個網格裡，不另外多畫一次
export const FEATURES = ['elder', 'stubble', 'blush', 'tired', 'makeup'];
const tiles = [...EXPRESSIONS, 'talk', 'lids', ...FEATURES, 'shout'];
const tileAt = name => {
  const i = tiles.indexOf(name);
  return [(i % COLS) * TILE, Math.floor(i / COLS) * TILE];
};
export const featurePrint = name => [...tileAt(name), TILE, TILE];
// 整張臉對到一格：寬 0.16、高 0.17，中心在鼻子上面一點
export const featurePatch = () => facePatch(0, -0.012, 0.160, 0.170, 0, 0.002, 14, 14);
const fx = x => 64 + x / 0.160 * 128;
const fy = y => (0.073 - y) / 0.170 * 128;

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
    const y = expression === 'shocked' ? 22 : 32;
    stroke(ctx, x + side * 14, y - brow / 2, path => {
      path.quadraticCurveTo(x, y - 6, x - side * 12, y + brow / 2);
    }, expression === 'furious' ? 6.5 : 5.5);

    if (expression === 'crying') {
      stroke(ctx, x + side * 6, 66, path => path.lineTo(x + side * 11, 90), 10, '#49bfe4');
      oval(ctx, x + side * 12, 90, 6, 7, '#79d9f5');
    }

    if (eye === 'swirl') {
      stroke(ctx, x + 12, 56, path => {
        path.bezierCurveTo(x + 12, 74, x - 15, 73, x - 11, 53);
        path.bezierCurveTo(x - 7, 40, x + 11, 48, x + 6, 60);
        path.quadraticCurveTo(x + 2, 67, x - 2, 58);
      }, 4);
    } else if (eye === 'arc' || eye === 'lid' || eye === 'shut') {
      stroke(ctx, x - 15, 63, path => {
        path.quadraticCurveTo(x, eye === 'arc' ? 40 : 76, x + 15, 63);
      }, 6);
      if (eye === 'shut') {
        stroke(ctx, x - 8, 51, path => path.lineTo(x + 7, 64), 4);
      }
    } else {
      // 眼白、有顏色的虹膜、瞳孔、反光，上緣一道深色眼線
      const ry = { open: 13, wide: 16, half: 10, narrow: 8.5 }[eye];
      const gaze = expression === 'smug' ? 5 : 0;
      oval(ctx, x, 60, 17.5, ry + 0.5, INK);
      oval(ctx, x, 61, 15.8, ry - 1.2, '#fffaf0');
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, 61, 15.8, ry - 1.2, 0, 0, 7); ctx.clip();
      oval(ctx, x + gaze, 60.5, 10, 11, '#5a3a26');
      oval(ctx, x + gaze, 60.5, 5.4, 6, '#1c1316');
      oval(ctx, x + gaze + 4, 55.5, 3.3, 3.3, '#fffaf0');
      if (eye === 'half' || eye === 'narrow') {
        // 眼皮蓋下來
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.moveTo(x - 19, 40); ctx.lineTo(x + 19, 40);
        ctx.lineTo(x + 19, 56 - side * (eye === 'narrow' ? 5 : 0)); ctx.lineTo(x - 19, 56 + side * (eye === 'narrow' ? 5 : 0));
        ctx.fill();
      }
      ctx.restore();
    }
  }
  if (expression === 'forced_smile') {
    oval(ctx, 112, 37, 5, 10, '#57c8e4');
    oval(ctx, 111, 34, 1.7, 3, '#c2f2f6');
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
  if (mouth === 'grit' || mouth === 'shout') {
    // 生氣的嘴：嘴角往下。grit 咬牙（沒出聲的時候）、shout 罵人張開的嘴
    const low = mouth === 'grit' ? 113 : 134;
    ctx.beginPath(); ctx.moveTo(44, 118); ctx.quadraticCurveTo(64, 82, 84, 118); ctx.quadraticCurveTo(64, low, 44, 118);
    ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = ctx.fillStyle = INK; ctx.fill(); ctx.stroke();
    ctx.save(); ctx.clip();
    if (mouth === 'grit') {
      ctx.fillStyle = '#fff8e7'; ctx.fillRect(48, 98, 32, 20);
      for (const x of [56, 64, 72]) stroke(ctx, x, 98, path => path.lineTo(x, 120), 1.6);
      stroke(ctx, 46, 113, path => path.quadraticCurveTo(64, 101, 82, 113), 1.8);
    } else {
      ctx.fillStyle = '#fff8e7'; ctx.beginPath(); ctx.moveTo(50, 112); ctx.quadraticCurveTo(64, 88, 78, 112); ctx.quadraticCurveTo(64, 97, 50, 112); ctx.fill();
      oval(ctx, 64, 125, 10, 4, '#ef8a87');
    }
    ctx.restore();
    return;
  }
  const bend = { soft: 119, smile: 128, frown: 98, smirk: 120, line: 110, wavy: 110 }[mouth];
  stroke(ctx, 47, mouth === 'smile' ? 105 : 110, path => {
    if (mouth === 'wavy') path.bezierCurveTo(54, 96, 67, 123, 82, 108);
    else path.quadraticCurveTo(64, bend, 81, mouth === 'smirk' ? 103 : mouth === 'smile' ? 105 : 110);
  }, 5);
}

// 這些顏色會再乘上膚色，所以畫的是「比皮膚深多少、偏什麼色」
function drawFeature(ctx, name) {
  for (const side of [-1, 1]) {
    const line = (points, width, color = '#c59f93') => stroke(ctx, fx(side * points[0]), fy(points[1]), path => {
      for (let i = 2; i < points.length; i += 4) path.quadraticCurveTo(fx(side * points[i]), fy(points[i + 1]), fx(side * points[i + 2]), fy(points[i + 3]));
    }, width, color);
    if (name === 'elder') {
      line([0.004, 0.060, 0.020, 0.064, 0.040, 0.058], 2.2);
      line([0.004, 0.050, 0.022, 0.054, 0.044, 0.048], 2.2);
      line([0.058, 0.020, 0.066, 0.022, 0.071, 0.026], 2);
      line([0.058, 0.014, 0.066, 0.012, 0.072, 0.008], 2);
      line([0.016, -0.026, 0.030, -0.036, 0.034, -0.056], 2.6);
      line([0.026, -0.003, 0.036, -0.010, 0.050, -0.006], 2.4, '#d2aca4');
      oval(ctx, fx(side * 0.052), fy(-0.030 - side * 0.006), 3, 2.4, '#c9a48f');
    } else if (name === 'stubble') {
      ctx.fillStyle = '#e2dde4';
      ctx.beginPath();
      ctx.moveTo(fx(0), fy(-0.040)); ctx.quadraticCurveTo(fx(side * 0.030), fy(-0.038), fx(side * 0.040), fy(-0.056));
      ctx.quadraticCurveTo(fx(side * 0.062), fy(-0.040), fx(side * 0.066), fy(-0.012));
      ctx.quadraticCurveTo(fx(side * 0.074), fy(-0.060), fx(side * 0.052), fy(-0.090));
      ctx.quadraticCurveTo(fx(side * 0.030), fy(-0.104), fx(0), fy(-0.104));
      ctx.fill();
    } else if (name === 'blush') {
      oval(ctx, fx(side * 0.050), fy(-0.030), 10, 6, '#fbd0c8');
    } else if (name === 'tired') {
      line([0.016, -0.014, 0.034, -0.024, 0.050, -0.012], 2.6, '#d4bcc4');
    } else {
      oval(ctx, fx(side * 0.0335), fy(0.016), 19, 15, '#b7c6e2');
      oval(ctx, fx(side * 0.050), fy(-0.030), 10, 6, '#f7b9b4');
    }
  }
}

onPaint((ctx) => {
  for (const name of tiles) {
    const [x, y] = tileAt(name);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(UNIT, UNIT);
    if (styles[name]) {
      const [eye, brow, mouth] = styles[name];
      drawEyes(ctx, name, eye, brow);
      drawMouth(ctx, mouth);
    } else if (name === 'talk' || name === 'shout') {
      drawMouth(ctx, name);
    } else if (name === 'lids') {
      // 眨眼：白色會被材質染成膚色，蓋住眼白，留一道睫毛
      for (const side of [-1, 1]) {
        const x2 = 64 + side * 27;
        oval(ctx, x2, 60, 19.5, 18, '#ffffff');
        stroke(ctx, x2 - 15, 64, path => path.quadraticCurveTo(x2, 73, x2 + 15, 64), 5);
      }
    } else {
      drawFeature(ctx, name);
    }
    ctx.restore();
  }
});

function atlasPatch(name, firstY, lastY, mouthScale = 1, clearance = 0.003) {
  const eyes = firstY === 0;
  const geometry = eyes
    ? facePatch(0, 0.020, 0.154, 0.085, 0, clearance, 10, 8)
    : facePatch(0, -0.061, 0.119, 0.039 * mouthScale, 0, clearance, 8, 5);
  const [left, top] = tileAt(name);
  return mapUV(geometry, left + 0.5, top + firstY * UNIT + 0.5, TILE - 1, (lastY - firstY) * UNIT - 1);
}

const mouths = (name, from, more) => Array.from({ length: 24 }, (_, i) => atlasPatch(name, 96, 128, from + more * i / 23));
let sharedAtlas;
const lidMaterials = new Map();
export function getFaceAtlas() {
  if (sharedAtlas) return sharedAtlas;
  const map = atlasTexture();
  const expressions = new Map();
  for (const expression of [...EXPRESSIONS, 'talk']) {
    expressions.set(expression, {
      eyes: atlasPatch(expression, 0, 99),
      mouth: atlasPatch(expression, 96, 128),
    });
  }
  const decal = { map, alphaTest: 0.35, roughness: 0.84, polygonOffset: true, polygonOffsetFactor: -1 };
  return (sharedAtlas = {
    expressions,
    talkMouths: mouths('talk', 0.29, 0.91),
    shoutMouths: mouths('shout', 0.45, 0.95), // 生氣時講話
    material: nearFade(new THREE.MeshStandardMaterial(decal)),
    lids: atlasPatch('lids', 0, 99, 1, 0.005),
    // 眼皮要跟膚色一樣：每種膚色共用一個材質
    lidMaterial(skin) {
      if (!lidMaterials.has(skin)) lidMaterials.set(skin, nearFade(new THREE.MeshStandardMaterial({ ...decal, color: skin, polygonOffsetFactor: -2 })));
      return lidMaterials.get(skin);
    },
  });
}

// wide：橫的方框章，字比較大（蓋在額頭正中間，遠遠也看得到）
export function makeStampMaterial(text, color, seed, wide = false) {
  const ctx = canvas2D(192);
  ctx.globalAlpha = 0.83;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const [radius, lineWidth] of [[82, 8], [71, 2.5]]) {
    ctx.beginPath();
    if (wide) ctx.rect(96 - radius - 8, 96 - radius - 6, radius * 2 + 16, radius * 2 + 12);
    else ctx.arc(96, 96, radius, 0, Math.PI * 2);
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
  ctx.font = '900 70px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (wide) { // 貼上去的時候寬是高的兩倍：先畫高，貼好剛好是正的
    ctx.setTransform(1, 0, 0, 2, 0, -96); ctx.font = '900 74px sans-serif'; ctx.fillText(text, 96, 99, 152); ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else ctx.fillText(text, 96, 100, 129);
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
