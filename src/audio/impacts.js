// 撞擊聲的排程：一次撞擊 = 東西的聲音（o_*）＋被打到的面的聲音（s_*）。
// 每次從兩三個版本挑一個不跟上次一樣的，再隨機變速變調，音量跟著力道走，
// 同一種聲音太密就跳過（不然一袋硬幣落地會變成機關槍）。
// 這裡每一次要播什麼都記在 log，tools/sound-report.mjs 拿它當「聲音真的有觸發」的證明。

// 東西的聲音家族 → [版本, 基本音量, 基本音高]
export const OBJECT = {
  paper: [['o_paper_1', 'o_paper_2'], 0.5, 1],
  book: [['o_book_1', 'o_book_2'], 0.8, 1],
  wood: [['o_wood_1', 'o_wood_2'], 0.95, 1],
  plastic: [['o_plastic_1', 'o_plastic_2'], 0.85, 1],
  click: [['o_click'], 0.5, 1],
  coinbag: [['o_coinbag'], 1, 1],
  coin: [['o_coin_1', 'o_coin_2', 'o_coin_3'], 0.42, 1],
  food: [['o_food_1', 'o_food_2'], 0.9, 1],
  soft: [['o_soft'], 0.7, 1],
  metal: [['s_metal_1', 's_metal_2'], 0.8, 1.25],
};
// 子彈打到的面 → 聲音（wood／metal／glass／cloth／hard 五種）
const BULLET = { wood: 'wp_hit_wood', metal: 'wp_hit_metal', helmet: 'wp_hit_metal', glass: 'wp_hit_glass', screen: 'wp_hit_glass', soft: 'wp_hit_cloth', body: 'wp_hit_cloth', head: 'wp_hit_cloth' };
// 面的聲音 → [版本, 基本音量]
export const SURFACE = {
  hard: [['s_hard_1', 's_hard_2'], 0.75],
  glass: [['s_glass_1', 's_glass_2'], 0.9],
  metal: [['s_metal_1', 's_metal_2'], 0.85],
  wood: [['s_wood'], 0.8],
  soft: [['s_soft'], 0.7],
  tile: [['s_tile'], 0.7],
  screen: [['s_screen'], 0.85],
  body: [['s_body_1', 's_body_2'], 0.9],
  head: [['s_head_1', 's_head_2'], 0.95],
  helmet: [['s_helmet'], 0.95],
};
// 多重的東西才敲得響面：紙打玻璃只有紙的聲音
export const DRIVE = { paper: 0.12, book: 0.7, wood: 1, plastic: 0.8, click: 0.3, coinbag: 1.1, coin: 0.25, food: 0.75, soft: 0.6, metal: 1 };

import { LOW } from '../game/quality.js';
import './stand-in.js';

const MAX_LOG = 400;
const LEVEL = 0.8; // 整套的總音量（跟語音、叫號比，不要蓋過去）
// 大概會響多久（秒）：用來估現在這邊佔了幾個聲道。引擎總共 24 個聲道，滿了會把最舊的（環境音）擠掉，所以這邊自己先節制。
const LONG = [[/^s_(glass|metal)/, 0.7], [/^(mutter|claps|laugh|coin_spill|paper_flutter|sting_tada|coin_roll|crowd_)/, 1.2], [/^(post_fall|rimshot|ooh|snicker|sting_boing)/, 0.9], [/^(whoosh_heavy|oof|yelp|butt|thud|gasp|cloth)/, 0.5]];
const lengthOf = (name) => { for (const [re, sec] of LONG) if (re.test(name)) return sec; return 0.28; };
const rnd = (a, b) => a + Math.random() * (b - a);

export class Impacts {
  constructor(audio) {
    this.audio = audio;
    this.log = []; // {t, why, name, volume, rate, detune, at}
    this.last = new Map(); // 上次挑到哪個版本
    this.cool = new Map(); // 每種聲音下一次可以播的時間
    this.clock = 0;
    this.live = []; // 這邊還在響的聲音各自的結束時間
    this.budget = LOW ? 8 : 11;
    this.soon = []; // 等一下才播的 {t, fn}
  }

  tick(dt) {
    this.clock += dt;
    for (let i = this.soon.length - 1; i >= 0; i--) if (this.soon[i].t <= this.clock) this.soon.splice(i, 1)[0].fn();
  }

  #pick(names, key) {
    if (names.length === 1) return names[0];
    let i = Math.floor(Math.random() * names.length);
    if (i === this.last.get(key)) i = (i + 1 + Math.floor(Math.random() * (names.length - 1))) % names.length;
    this.last.set(key, i);
    return names[i];
  }

  // 真的去播；gap：同一個 key 最短間隔
  // prio：2 = 一定要聽到（出手、打到人、人聲、倒地），1 = 一般，聲道滿了就讓
  emit(why, name, { at, volume = 1, rate = 1, detune = 0, key = name, gap = 0.05, force = false, prio = 1 } = {}) {
    const now = this.clock;
    volume *= LEVEL;
    if (volume < 0.02) return false;
    const live = this.live;
    for (let i = live.length - 1; i >= 0; i--) if (live[i] <= now) live.splice(i, 1);
    if (!force) {
      if ((this.cool.get(key) ?? -1) > now) return false;
      // 聲道快滿：小聲的先不播；真的滿了只留大聲的
      if (prio < 2 && live.length >= this.budget && volume < 0.45) return false;
      if (prio < 2 && live.length >= this.budget + 4 && volume < 0.7) return false;
    }
    this.cool.set(key, now + gap);
    live.push(now + lengthOf(name) / Math.max(0.5, rate));
    const v = Math.min(1.2, volume);
    this.audio.play?.(name, { at, volume: v, rate, detune });
    this.log.push({ t: +now.toFixed(3), why, name, volume: +v.toFixed(3), rate: +rate.toFixed(3), detune: Math.round(detune) });
    if (this.log.length > MAX_LOG) this.log.shift();
    return true;
  }

  // 東西 × 面。speed：垂直撞上去的速度（m/s）
  hit(family, surface, speed, at, { why = `${family}×${surface}`, scale = 1, prio = 1 } = {}) {
    if (family === 'none') return;
    const o = OBJECT[family] ?? OBJECT.paper, s = SURFACE[surface] ?? SURFACE.hard;
    const force = Math.min(1, speed / 11) ** 0.8; // 0..1
    if (force < 0.04) return;
    const small = family === 'coin' || family === 'click';
    this.emit(why, this.#pick(o[0], 'o' + family), {
      at, volume: o[1] * (0.25 + 0.75 * force) * scale, rate: o[2] * rnd(0.9, 1.12) * (1.06 - force * 0.12), detune: rnd(-90, 90),
      key: 'o' + family, gap: small ? 0.07 : 0.06, prio,
    });
    const drive = DRIVE[family] ?? 0.5;
    if (small && force < 0.45) return; // 小東西輕輕落地：只有它自己的聲音
    this.emit(why, this.#pick(s[0], 's' + surface), {
      at, volume: s[1] * force * drive * scale, rate: rnd(0.92, 1.1) * (small ? 1.25 : 1), detune: rnd(-70, 70),
      key: 's' + surface, gap: 0.07, prio,
    });
  }

  // 子彈打到東西：照材質挑（wood／metal／glass／screen／soft／hard／tile…，跟 hit() 的面同一套名字）。
  // 晚 0.06 秒才出來，不然會被槍聲自己蓋掉、聽不出打到什麼；一槍好幾顆打在同一種面只響一次
  bullet(surface, at, { volume = 1, delay = 0.06, why = `子彈打到${surface}` } = {}) {
    const name = BULLET[surface] ?? 'wp_hit_hard', p = { x: at.x, y: at.y, z: at.z };
    this.soon.push({ t: this.clock + delay, fn: () => this.emit(why, name, { at: p, volume, rate: rnd(0.93, 1.08), detune: rnd(-60, 60), gap: 0.05, prio: 2 }) });
  }

  // 砸到人：東西的聲音＋身體部位
  body(family, zone, power, at, { helmet = false } = {}) {
    const surface = zone === 'head' ? (helmet ? 'helmet' : 'head') : 'body';
    this.hit(family, surface, 4 + power * 6, at, { why: `人:${zone}:${family}`, prio: 2 });
  }

  whoosh(mass, at) {
    const heavy = mass > 0.15;
    this.emit(heavy ? '出手:重' : '出手:輕', heavy ? 'whoosh_heavy' : 'whoosh_light', { at, volume: heavy ? 0.75 : 0.5, rate: rnd(0.9, 1.15) * (heavy ? 1.1 - Math.min(0.25, mass * 0.25) : 1), key: 'whoosh', gap: 0.08, prio: 2 });
  }

  // 被打的人出聲。type：grunt 悶哼／yelp 叫出來／oof 倒地的那一口氣／mutter 爬起來碎念
  vocal(type, female, at, { pitch = 1, volume = 1 } = {}) {
    const sex = female ? 'f' : 'm';
    const name = type === 'grunt' ? this.#pick([`grunt_${sex}_1`, `grunt_${sex}_2`], 'grunt' + sex) : `${type}_${sex}`;
    this.emit(`人聲:${type}`, name, { at, volume: (type === 'mutter' ? 0.8 : 0.85) * volume, rate: pitch * rnd(0.93, 1.09), detune: rnd(-60, 60), key: 'vocal' + type, gap: 0.14, prio: 2 });
  }

  // 旁邊的人。type：gasp／snicker／laugh／claps／ooh
  crowd(type, at, { volume = 1 } = {}) {
    const name = type === 'gasp' ? this.#pick(['gasp_1', 'gasp_2'], 'gasp') : type === 'snicker' ? this.#pick(['snicker_1', 'snicker_2'], 'snicker')
      : type === 'laugh' ? 'laugh_small' : type === 'claps' ? 'claps_few' : type === 'ooh' ? 'ooh_small' : type;
    this.emit(`旁人:${type}`, name, { at, volume: 0.8 * volume, rate: rnd(0.92, 1.1), detune: rnd(-80, 80), key: 'crowd' + type, gap: 0.35 });
  }

  // 其他一次性的（倒地、紅龍倒、硬幣轉、連續命中的過門）
  one(why, name, at, { volume = 1, rate = 1, vary = 0.08, gap = 0.08, force = false, prio = 1 } = {}) {
    return this.emit(why, name, { at, volume, rate: rate * rnd(1 - vary, 1 + vary), detune: rnd(-50, 50), gap, force, prio });
  }
}

export const IMPACT_TABLE = { OBJECT, SURFACE, DRIVE };
