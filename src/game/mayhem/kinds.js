// 每一種丟得出去的東西：多重、多彈、飄不飄、滾不滾、聽起來像什麼、砸到會不會散開。
// m 公斤　r 碰撞半徑　e 反彈　f 落地摩擦（0 滑、1 黏）　drag 空氣阻力　flutter 紙類左右飄
// roll 落地後繼續滾　speed 出手速度　up 出手往上帶多少　spin 自轉　snd 聲音家族　lie 停下來的姿勢 [rx, rz, 離地]
// burst 第一次撞到東西時散開成什麼　ttl 躺在地上多久才收掉　mark 砸到牆上留什麼字的章

const base = { m: 0.05, r: 0.05, e: 0.25, f: 0.6, drag: 0.15, flutter: 0, roll: 0, speed: 10, up: 1.2, spin: 14, snd: 'paper', lie: [0, 0, 0.004], ttl: 26 };
const K = (o) => ({ ...base, ...o });

export const KINDS = {
  ticket: K({ m: 0.002, r: 0.04, e: 0.04, f: 0.95, drag: 1.5, flutter: 1, speed: 11, spin: 9, snd: 'paper', stick: 0.5 }),
  back: K({ m: 0.002, r: 0.04, e: 0.04, f: 0.95, drag: 0.4, speed: 8, spin: 9, snd: 'paper' }),
  dm: K({ m: 0.004, r: 0.05, e: 0.04, f: 0.95, drag: 1.6, flutter: 1.2, speed: 10, spin: 8, snd: 'paper', stick: 0.35 }),
  sheet: K({ m: 0.004, r: 0.05, e: 0.02, f: 0.95, drag: 2.6, flutter: 1.6, spin: 5, snd: 'paper', ttl: 16 }),
  passbook: K({ m: 0.05, r: 0.06, e: 0.22, f: 0.7, drag: 0.5, speed: 11, snd: 'book', lie: [0, 0, 0.007] }),
  vouchers: K({ m: 0.28, r: 0.08, e: 0.1, f: 0.8, drag: 0.1, speed: 11, spin: 5, snd: 'book', burst: 'sheets', lie: [0, 0, 0.004] }),
  folder: K({ m: 0.32, r: 0.11, e: 0.16, f: 0.75, drag: 0.5, speed: 10.5, spin: 7, snd: 'book', burst: 'sheets', lie: [0, 0, 0.012] }),
  stamp: K({ m: 0.18, r: 0.045, e: 0.34, f: 0.45, drag: 0.02, speed: 13, spin: 16, snd: 'wood', lie: [0, Math.PI / 2, 0.03], mark: '已核章' }),
  reject_stamp: K({ m: 0.2, r: 0.045, e: 0.34, f: 0.45, drag: 0.02, speed: 13, spin: 16, snd: 'wood', lie: [0, Math.PI / 2, 0.03], mark: '退件' }),
  calculator: K({ m: 0.2, r: 0.07, e: 0.3, f: 0.5, drag: 0.08, speed: 12, spin: 11, snd: 'plastic', lie: [0, 0, 0.012], beep: true }),
  pen: K({ m: 0.01, r: 0.012, e: 0.42, f: 0.25, drag: 0.1, speed: 14, spin: 22, roll: 0.5, snd: 'click', lie: [0, Math.PI / 2, 0.006] }),
  sign: K({ m: 0.25, r: 0.1, e: 0.28, f: 0.5, drag: 0.1, speed: 11, spin: 9, snd: 'plastic', lie: [Math.PI / 2, 0, 0.01] }),
  bento: K({ m: 0.5, r: 0.09, e: 0.1, f: 0.9, drag: 0.1, speed: 11, spin: 6, snd: 'food', burst: 'food', lie: [0, 0, 0.0] }),
  lunch: K({ m: 0.5, r: 0.09, e: 0.1, f: 0.9, drag: 0.1, speed: 11, spin: 6, snd: 'food', burst: 'food', lie: [0, 0, 0.0] }),
  drink: K({ m: 0.45, r: 0.05, e: 0.12, f: 0.8, drag: 0.08, speed: 12, spin: 8, snd: 'food', burst: 'splash', lie: [0, Math.PI / 2, 0.04] }),
  coinbag: K({ m: 0.8, r: 0.08, e: 0.06, f: 0.9, drag: 0.03, speed: 12, spin: 5, snd: 'coinbag', burst: 'coins', lie: [0, 0, 0.0] }),
  coin: K({ m: 0.004, r: 0.011, e: 0.5, f: 0.12, drag: 0.02, roll: 1, spin: 30, snd: 'coin', lie: [0, 0, 0.001], ttl: 20 }),
  orange: K({ m: 0.6, r: 0.09, e: 0.3, f: 0.7, drag: 0.05, speed: 11, spin: 6, snd: 'soft', burst: 'oranges', lie: [0, 0, 0.0] }),
  orange1: K({ m: 0.12, r: 0.035, e: 0.45, f: 0.3, drag: 0.05, roll: 0.8, spin: 10, snd: 'soft', lie: [0, 0, 0.035], ttl: 20 }),
  wig: K({ m: 0.03, r: 0.1, e: 0.05, f: 0.8, drag: 1.1, flutter: 0.4, speed: 9, spin: 7, snd: 'soft', lie: [0, 0, 0.0] }),
  hat: K({ m: 0.06, r: 0.1, e: 0.2, f: 0.6, drag: 0.9, flutter: 0.3, spin: 7, snd: 'soft', lie: [0, 0, 0.0], ttl: 14 }),
  phone: K({ m: 0.18, r: 0.05, e: 0.35, f: 0.4, drag: 0.05, spin: 14, snd: 'plastic', lie: [Math.PI / 2, 0, 0.006], ttl: 14 }),
  // 場景裡拿得起來的小東西（breakables.js 的 BANK 對照表）
  sanitizer: K({ m: 0.3, r: 0.045, e: 0.3, f: 0.5, drag: 0.05, speed: 12, spin: 12, snd: 'plastic', lie: [0, Math.PI / 2, 0.04] }),
  mug: K({ m: 0.35, r: 0.05, e: 0.12, f: 0.6, drag: 0.04, speed: 12, spin: 10, snd: 'click', burst: 'shatter', bits: [0xf1ede2, 0xe2ddd0, 0x6b4a2e] }),
  cactus: K({ m: 0.4, r: 0.06, e: 0.1, f: 0.7, drag: 0.05, speed: 11, spin: 7, snd: 'click', burst: 'shatter', bits: [0xb5653a, 0x5b3d26, 0x3f8f3a, 0x5b3d26] }),
  glasses: K({ m: 0.03, r: 0.04, e: 0.2, f: 0.5, drag: 0.5, speed: 11, spin: 16, snd: 'click', burst: 'shatter', bits: [0xdfe9ee, 0x2a2a2a] }),
  tray: K({ m: 0.25, r: 0.12, e: 0.3, f: 0.5, drag: 0.6, speed: 10.5, spin: 9, snd: 'plastic', lie: [0, 0, 0.01] }),
  tissue: K({ m: 0.15, r: 0.08, e: 0.2, f: 0.7, drag: 0.5, speed: 10.5, spin: 8, snd: 'soft', burst: 'sheets' }),
  stapler: K({ m: 0.3, r: 0.05, e: 0.3, f: 0.5, drag: 0.03, speed: 12.5, spin: 13, snd: 'wood' }),
  inkpad: K({ m: 0.15, r: 0.05, e: 0.3, f: 0.5, drag: 0.1, speed: 12, spin: 14, snd: 'plastic', lie: [0, 0, 0.008] }),
  deskcal: K({ m: 0.15, r: 0.07, e: 0.15, f: 0.7, drag: 0.6, speed: 10.5, spin: 8, snd: 'book' }),
  plush: K({ m: 0.1, r: 0.08, e: 0.5, f: 0.6, drag: 0.5, speed: 10.5, spin: 7, snd: 'soft' }),
  invoicebox: K({ m: 0.4, r: 0.09, e: 0.25, f: 0.6, drag: 0.1, speed: 11, spin: 7, snd: 'plastic', burst: 'sheets' }),
  flyers: K({ m: 0.2, r: 0.09, e: 0.08, f: 0.8, drag: 0.3, speed: 10.5, spin: 5, snd: 'book', burst: 'sheets', scatter: true }),
  snack: K({ m: 0.1, r: 0.07, e: 0.15, f: 0.7, drag: 0.8, speed: 10, spin: 8, snd: 'paper' }),
  clipboard: K({ m: 0.2, r: 0.1, e: 0.25, f: 0.6, drag: 0.6, speed: 11, spin: 10, snd: 'wood', lie: [0, 0, 0.006] }),
  coinroll: K({ m: 0.25, r: 0.03, e: 0.2, f: 0.5, drag: 0.02, speed: 13, spin: 16, snd: 'coinbag', burst: 'coins', scatter: true }),
  extinguisher: K({ m: 4, r: 0.1, e: 0.1, f: 0.9, drag: 0.02, speed: 6, spin: 3, snd: 'wood', lie: [0, Math.PI / 2, 0.07] }),
  suggestion: K({ m: 1.5, r: 0.12, e: 0.15, f: 0.8, drag: 0.05, speed: 8, spin: 4, snd: 'wood', burst: 'sheets' }),
  // 客人手上被打掉的東西（bodies.js）
  umbrella: K({ m: 0.35, r: 0.05, e: 0.2, f: 0.6, drag: 0.2, spin: 6, snd: 'plastic', lie: [0, Math.PI / 2, 0.03], ttl: 40 }),
  tote: K({ m: 0.3, r: 0.1, e: 0.05, f: 0.9, drag: 0.4, spin: 3, snd: 'soft', ttl: 40 }),
  envelope: K({ m: 0.05, r: 0.08, e: 0.05, f: 0.9, drag: 1.2, flutter: 0.6, spin: 6, snd: 'paper', ttl: 40 }),
  bit: K({ m: 0.001, r: 0.01, e: 0.3, f: 0.6, drag: 0.6, spin: 20, snd: 'none', ttl: 5 }),
};

export const kindOf = (kind) => KINDS[kind] ?? base;
// 動能大概多少（0 輕輕碰一下，1 以上會讓人站不穩）
export const powerOf = (kind, speed) => Math.min(2.2, Math.sqrt(kindOf(kind).m) * speed * 0.28);
