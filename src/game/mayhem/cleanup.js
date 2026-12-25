// 動手之後的事：人倒下去不再起來、旁邊的人各自反應、叫警衛阿龍推車來「代為保管」、自己拖去藏、有人報警、員警到場。
// 調性：銀行一本正經，大家照流程處理。殺了人，行裡在乎的是表單有沒有填。
// 界線：弱勢的客人、長輩、抱小孩的人（protects()）打不到也殺不死——卡彈、打結，或被阿嬤、退休老師沒收；流彈、連鎖倒地也碰不到。
//       行員、警衛被打只會誇張倒地，過一下爬起來抱怨。沒有血、沒有傷口。
// 做法參考：Hitman（屍體被看到才有後果、可以拖去藏、一個容器放兩具）、Postal 2（世界照常運轉）、Goat Simulator（被撞飛的人帶倒一排）。
import * as THREE from 'three';
import { LOW } from '../quality.js';
import { WEAPON_LINES as L } from './weapon-lines.js';
import { wetFloorSign } from './breakables.js';
import { WEAPONS } from './weapon-table.js';
import { guardedLook, guardedName } from '../guarded.js';
import { Fear } from './fear.js';

// ---------- 數字都在這裡（時間單位：遊戲秒，一班 594 秒） ----------
const HP = 2; // 客人幾格：拆信刀一下一格、手槍打身體一格打頭兩格、霰彈槍近距離兩格
const WHIP_DOWN = 8; // 皮鞭連抽幾下才倒（倒了會自己爬起來，不會死）
const WHIP_RESET = 6; // 幾秒沒被抽就重算
const STAFF_DOWN = 3.2; // 襄理、珮珮姐、警衛被打倒躺幾秒
const CONFISCATE_SEC = 25; // 被阿嬤沒收多久
const JAM_SEC = 1.2; // 卡彈／打結要弄多久
const RANK = ['hurt', 'down', 'shot'], REPORT = { hurt: '行員拿刀子刺客人', down: '銀行裡有人倒在地上', shot: '銀行裡有槍聲' };
const SHOT_DELAY = [2, 3.5], SHOT_ETA = [15, 20]; // 開了槍：整條街都聽到，第一聲之後 30 秒內員警要進門（含跑進來那幾秒）；倒幾位都一樣
const REPORT_DELAY = [4, 8]; // 開槍或有人倒下之後，多久有人報警
// 報警到員警進門：倒得越多來得越快。只倒一位還有時間叫警衛收乾淨，倒一整排就沒有了
const policeEta = (n) => (n >= 5 ? [10, 15] : n >= 3 ? [16, 24] : n === 2 ? [24, 32] : [30, 40]);
const POLICE_REVISIT = 60; // 上一趟走了之後至少隔這麼久才會再來（又有人倒下就不用等）
const POLICE_WARN = [12, 40]; // 到之前多久開始在提示條提醒：地上乾淨的、還有人躺著的
const SIREN = [[26, 0.35], [17, 0.6], [8, 1]]; // 剩幾秒的時候響、多大聲：由遠到近
const CART_SPEED = 3.4, CART_MAX = 2; // 推車多快、一車疊幾位
const LOAD_SEC = 0.9, COVER_SEC = 0.5, MOP_SEC = 1.0;
const DRAG_HOLD = 0.3; // 按住互動多久變成拖著走
const HIDE_PLANTS = [[8.2, -13.2], [-8.2, -2], [8.2, -2]], HIDE_R = 1.4; // 大廳三盆發財樹；櫃檯後面（z > 0.7）也算藏好
const REFILL_BELOW = 5, REFILL = [4, 8]; // 動過手之後，等候的人少於幾位就加快補人（幾秒來一位）
const BOSS_GAP = 90; // 襄理出來看一次之後隔多久才會再出來
const MAX_WET = 4; // 「小心地滑」最多留幾個
const LOBBY = { minX: -8.2, maxX: 8.2, minZ: -13.2, maxZ: -1.25 };
const GUARD_HOME = new THREE.Vector3(3.3, 0, -12.7);
const BACK = [new THREE.Vector3(8.38, 0, -1.5), new THREE.Vector3(8.38, 0, 0.95), new THREE.Vector3(7.1, 0, 3.5)]; // 推進後面：右邊員工通道 → 金庫門口
const REPEATS = new Set(['wp_kill', 'wp_cart', 'wp_hide', 'wp_staff', 'wp_property', 'wp_whip', 'wp_confiscate', 'wp_police_clean', 'wp_police_scold', 'wp_boss', 'wp_report']);
const SURFACE = { glass: '玻璃', screen: '螢幕', metal: '機台', wood: '木作', tile: '地板', hard: '牆面' };

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const lines = (k) => L[k].slice(1);
const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const std = (color, rough = 0.6, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const FONT = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei",sans-serif';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// 警衛的推車：鐵架平台、把手、拖把，蓋上去的綠白條紋布和「本行代為保管」的牌子
function makeCart() {
  const g = new THREE.Group(), steel = std(0xb9bfc6, 0.3, 0.8), dark = std(0x2a2d31, 0.7);
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = !LOW; g.add(o); return o; };
  add(new THREE.BoxGeometry(0.6, 0.04, 1.75), std(0x5b6168, 0.5, 0.5), 0, 0.42, 0);
  for (const [x, z] of [[-0.26, -0.78], [0.26, -0.78], [-0.26, 0.78], [0.26, 0.78]]) {
    add(new THREE.CylinderGeometry(0.014, 0.014, 0.32, 6), steel, x, 0.25, z);
    const w = add(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 12), dark, x, 0.06, z); w.rotation.z = Math.PI / 2;
  }
  for (const x of [-0.26, 0.26]) add(new THREE.CylinderGeometry(0.014, 0.014, 0.58, 6), steel, x, 0.72, 0.86);
  const bar = add(new THREE.CylinderGeometry(0.016, 0.016, 0.56, 6), steel, 0, 1.0, 0.86); bar.rotation.z = Math.PI / 2;
  // 布：蓋住人之後才出現，一位一個鼓起來的形狀
  const stripe = canvasTex(128, 128, (x, w, h) => { x.fillStyle = '#f4f4ee'; x.fillRect(0, 0, w, h); x.fillStyle = '#1f7a55'; for (let i = 0; i < 4; i++) x.fillRect(i * 32, 0, 16, h); });
  stripe.wrapS = stripe.wrapT = THREE.RepeatWrapping; stripe.repeat.set(3, 1);
  const cloth = new THREE.Group(); cloth.visible = false; g.add(cloth);
  const cm = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.85 });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.3, 1.82), cm); sheet.position.set(0, 0.6, 0); cloth.add(sheet);
  for (const z of [-0.6, 0.62]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 6), cm); b.scale.set(1.3, 0.8, 1); b.position.set(0, 0.73, z); cloth.add(b); }
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.2), new THREE.MeshStandardMaterial({
    map: canvasTex(320, 128, (x, w, h) => { x.fillStyle = '#fffdf6'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1f6f54'; x.lineWidth = 8; x.strokeRect(6, 6, w - 12, h - 12); x.fillStyle = '#1f6f54'; x.font = `900 46px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('本行代為保管', w / 2, h / 2 + 3); }),
    roughness: 0.6, side: THREE.DoubleSide,
  }));
  sign.position.set(0.345, 0.6, 0); sign.rotation.y = Math.PI / 2; cloth.add(sign);
  const sign2 = sign.clone(); sign2.position.x = -0.345; sign2.rotation.y = -Math.PI / 2; cloth.add(sign2);
  // 拖把：平常插在車尾
  const mop = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.25, 6), std(0xc79a62)); stick.position.y = 0.66; mop.add(stick);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.1), std(0xe9e6de, 0.95)); head.position.y = 0.03; mop.add(head);
  mop.position.set(0.2, 0.44, 0.8); g.add(mop);
  g.userData = { cloth, mop, sheet };
  return g;
}

// 蓋在臉上的號碼牌：號碼加一個「已結案」章
function makeFaceTicket(number) {
  const tex = canvasTex(128, 176, (x, w, h) => {
    x.fillStyle = '#fffdf8'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#1f6f54'; x.font = `800 17px ${FONT}`; x.textAlign = 'center'; x.fillText('桂圓銀行 號碼牌', w / 2, 26);
    x.fillStyle = '#1d1d1b'; x.font = '900 46px sans-serif'; x.fillText(number > 100 ? `A${number}` : '臨櫃', w / 2, 84);
    x.save(); x.translate(w / 2, 130); x.rotate(-0.16); x.strokeStyle = x.fillStyle = '#d9141a'; x.lineWidth = 4; x.strokeRect(-48, -20, 96, 40); x.font = `900 25px ${FONT}`; x.textBaseline = 'middle'; x.fillText('已結案', 0, 2); x.restore();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.2), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, side: THREE.DoubleSide }));
  m.castShadow = false;
  return m;
}

export class Aftermath {
  constructor(mayhem, weapons) {
    this.m = mayhem; this.w = weapons; this.logN = {}; this.fear = new Fear(this);
    this.corpses = []; this.wet = []; this.cart = null; this.proxyGeo = new THREE.BoxGeometry(0.8, 0.5, 1.2);
    this.proxyMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
  }
  get s() { return this.m.s; }

  rebind() {
    if (this.s.crowd) this.s.crowd.bodies = () => this.boxes();
    for (const c of [...this.corpses]) this.#drop(c);
    for (const w of this.wet) w.parent?.remove(w);
    this.wet.length = 0;
    if (this.cart) { this.cart.parent?.remove(this.cart); this.cart.visible = false; }
    this.fear.reset(); this.job = null; this.press = null; this.drag = null; this.timers = []; this.clock = 0; this.fleeing = [];
    this.cops = { state: 'idle', t: 0, eta: 0, left: -999, siren: 0, late: false, seen: 0 };
    this.count = { names: [], ended: 0, kept: 0, hid: 0, shots: 0, visits: 0 };
    this.haulI = Math.floor(Math.random() * 8); this.bossI = 0; this.bossCd = 0; this.sayCd = 0; this.panicCd = 0; this.propCd = {}; this.newT = 0; this.refused = 0;
    this.keeper = '阿嬤'; this.tired = 0; this.patrolSaid = false; this.jamLogged = false; this.granny = null; this.logN = {};
    this.grannyProp?.parent?.remove(this.grannyProp); this.grannyProp = null;
  }

  later(t, fn) { this.#later(t, fn); } // fear.js 用
  #later(t, fn) { this.timers.push({ t, fn }); }
  #say(person, name, text, speaker, interrupt = true, o) { if (!person?.group?.parent) return null; return this.s.voice.say({ name, text, person, speaker, interrupt, fear: true, ...o }); } // fear：嚇到了也講得出來的話（fear.js）
  #name(c) { return c.abName ?? this.m.react.nameOf?.(c) ?? `A${c.number}`; }
  // 同一種事記到第三筆以後種類加 _more：事件簿照記，日報「今天幹的好事」只把前兩筆排在最上面，才不會整排都是同一件事
  #log(kind, text, extra) { const n = this.logN[kind] = (this.logN[kind] ?? 0) + 1; this.s.ledger.log(n > 2 && REPEATS.has(kind) ? kind + '_more' : kind, text, extra); }

  // ---------- 誰打不下去 ----------
  protects(t) {
    if (t.kind !== 'customer' && t.kind !== 'errand') return false;
    const c = t.customer, def = this.s.errand?.def;
    if (t.kind === 'errand') return !def?.canHit || !!def.scam || guardedLook(t.person._look) || guardedName(def.npc?.who);
    if (c.abOwner) return false; // 荒唐事件帶來的人：打得到，收場由那個事件接（absurd/index.js 的 #watchDead）
    return !!c.flattened || this.m.react.isFragileCust(c); // 誰是弱勢只有 guarded.js 說了算；已經被鐵門壓扁的也不用再補
  }
  // 對著弱勢的人按下去：打不出去。阿嬤、退休老師在旁邊就直接沒收。回傳要卡幾秒
  refuse(t, weapon) {
    const s = this.s, c = t.customer;
    this.refused++;
    const teacher = /老師/.test(c?.event?.who ?? '');
    if ((c?.event?.arch === 'grandma' || teacher) && c.pos.distanceTo(s.player.pos) < 5) {
      this.m.catches.cut(c); // 本來要丟回來、在罵你的，先騰出手
      c.person.setAction('angry_point');
      this.keeper = teacher ? '老師' : '阿嬤';
      this.#say(c.person, this.#name(c), teacher ? lines('teacher')[0] : lines('grandma')[this.refused % 2], teacher ? c.voice : 'grandma');
      this.m.sound.one('武器:被沒收', 'o_soft', undefined, { volume: 0.9, force: true });
      this.#later(3.6, () => { if (!c.dead && c.person.action === 'angry_point') c.person.setAction(c.state === 'at_window' ? 'idle' : c.idleAction ?? 'idle'); });
      // 東西真的在阿嬤手上：先舉起來給你看，手放下就跟著收到櫃檯底下
      this.grannyProp?.parent?.remove(this.grannyProp);
      const prop = this.grannyProp = this.w.models[weapon].clone(); prop.visible = true;
      prop.scale.multiplyScalar(1.5); prop.rotation.set(0, Math.PI / 2, 0.15); c.person.group.add(prop); this.granny = c; this.#holdProp();
      this.w.confiscate(CONFISCATE_SEC);
      s.hud.toast(`${WEAPONS[weapon].name}被${this.keeper}沒收了，${CONFISCATE_SEC} 秒後才會放回抽屜`, '', 3600);
      this.#log('wp_confiscate', `${this.#name(c)} 沒收行員的${WEAPONS[weapon].name}，代為保管`, { who: this.#name(c) });
      return 0;
    }
    s.hud.toast(WEAPONS[weapon].jam);
    this.m.sound.one('武器:卡住', 'o_click', undefined, { volume: 0.9, rate: 0.7, force: true });
    this.#later(0.25, () => this.m.sound.one('武器:卡住', 'sting_boing', undefined, { volume: 0.3, rate: 1.4, gap: 1 }));
    if (!this.jamLogged) { this.jamLogged = true; this.#log('wp_jam', '防身用品對著需要關懷的客人時故障，未造成影響'); }
    return JAM_SEC;
  }
  #holdProp() { // 跟著阿嬤的右手
    const prop = this.grannyProp, p = this.granny?.person, hand = p?._model?.arms?.[1]?.hand;
    if (!prop?.parent || !hand) return;
    hand.getWorldPosition(v2); prop.position.copy(p.group.worldToLocal(v2)); prop.position.y += 0.05; prop.position.z += 0.03;
  }
  returned() {
    if (this.w.unlocked) this.s.hud.toast(`${this.keeper}把防身用品放回抽屜了，${this.s.player.isTouch ? '按紅鍵上面那顆' : '按 H'}拔出來`, '', 3600);
    const c = this.granny; this.granny = null;
    this.grannyProp?.parent?.remove(this.grannyProp); this.grannyProp = null;
    if (c && !c.dead && this.s.crowd.list.includes(c)) { const T = this.keeper === '老師'; this.#say(c.person, this.#name(c), T ? lines('teacher')[1] : lines('grandma')[2], T ? c.voice : 'grandma'); }
  }

  // ---------- 打到人 ----------
  hit(t, h) {
    this.m.react.notice?.more.hit(); // 這幾秒讓給這一下，不要有別的事搶戲
    if (t.kind === 'customer') return this.#hitCustomer(t, h);
    if (t.kind === 'police' && this.s.police.chasing) return this.s.police.chase.hit(t.person, WEAPONS[h.weapon].tame ? 1 : 2);
    if (t.kind === 'police') { this.m.bodies.react(t.person, { zone: h.zone, power: 0.8, dir: h.dir, type: 'stagger', info: { ...this.m.infoOf(t), quiet: true } }); this.#log('police_hit', `${WEAPONS[h.weapon].name}打到員警身上`); return this.#caught('hit'); }
    return this.#hitStaff(t, h);
  }

  // 襄理、珮珮姐、警衛、外場的人：誇張倒地，過一下爬起來抱怨，不會死
  #hitStaff(t, h) {
    const s = this.s, m = this.m, p = t.person, info = m.infoOf(t);
    const who = t.kind === 'boss' ? '林襄理' : t.kind === 'coworker' ? '珮珮姐' : t.kind === 'guard' ? '警衛阿龍' : t.kind === 'trainee' ? '新進行員' : '外場的人';
    m.sound.vocal('yelp', info.female, h.at, { pitch: info.pitch });
    if (m.bodies.isDown(p)) { m.bodies.react(p, { zone: h.zone, power: h.power, dir: h.dir, info }); return; }
    const hard = !WEAPONS[h.weapon].tame && !(t.kind === 'guard' && this.job) ; // 推車推到一半的警衛只晃一下
    const stool = t.kind === 'coworker' && s.peipei.sitting; if (hard && stool) p.setAction('cower'); // 珮珮姐的圓凳固定在地上，轉不出去：從凳子上摔下來
    m.bodies.react(p, { zone: h.zone, power: hard ? 2 : 0.8, dir: h.dir, type: hard ? (/^sit/.test(p.action) && !stool ? 'chair' : 'flat') : null, info: { ...info, quiet: true, lie: hard ? STAFF_DOWN : undefined } }); // 坐著的連椅子一起轉出去
    if (t.kind === 'coworker' && hard) { s.peipei.hold = Math.max(s.peipei.hold ?? 0, STAFF_DOWN + 3); m.bodies.fumble?.(p, h.dir); }
    p.setExpression?.('shocked');
    const key = t.kind === 'boss' ? 'bossHit' : t.kind === 'coworker' ? 'peipeiHit' : t.kind === 'guard' ? 'guardHit' : null;
    this.staffN ??= {}; const n = this.staffN[t.kind] = (this.staffN[t.kind] ?? 0) + 1;
    if (key) this.#later(hard ? STAFF_DOWN + 1 : 1.2, () => { p.setExpression?.('angry'); this.#say(p, who, lines(key)[n % 2], L[key][0]); this.#later(3, () => p.setExpression?.('neutral')); });
    this.#log('wp_staff', `${who}遭${WEAPONS[h.weapon].name}${hard ? '擊倒，稍後自行起身' : '擊中，表示不滿'}`, { who });
  }

  #hitCustomer(t, h) {
    const m = this.m, c = t.customer, p = c.person, info = m.infoOf(t);
    if (c.dead) return;
    m.catches.cut(c); // 正在接、蓄力、罵你：那一段收掉
    if (WEAPONS[h.weapon].tame) return this.#whipped(t, h);
    c.wpHp = (c.wpHp ?? HP) - h.dmg;
    if (c.wpHp <= 0) return this.#kill(t, h);
    // 挨了一下還沒倒：嚇一大跳，轉身就走
    m.sound.vocal('yelp', info.female, h.at, { pitch: info.pitch });
    p.setExpression('shocked');
    m.bodies.react(p, { zone: h.zone, power: 0.8, dir: h.dir, type: h.zone === 'legs' ? 'hop' : 'stagger', info: { ...info, quiet: true } });
    if (Math.random() < 0.6) this.#later(0.5, () => { if (!c.dead) this.#say(p, this.#name(c), pick(lines('wounded')), c.voice, true, { hit: true, spice: 3, chance: 0.6, mood: 'scared', gone: () => c.dead }); });
    this.#later(1.0, () => { if (!c.dead) this.#flee(c); });
    this.#panic(h.at, { loud: false, victim: c });
    this.#report(WEAPONS[h.weapon].loud ? 'shot' : 'hurt');
  }

  // 小皮鞭：跳起來、轉圈、然後乖乖站好。連抽很多下才倒，倒了會自己爬起來
  #whipped(t, h) {
    const m = this.m, c = t.customer, p = c.person, info = m.infoOf(t), who = this.#name(c);
    if (this.clock - (c.whipAt ?? -99) > WHIP_RESET) c.whips = 0;
    c.whipAt = this.clock; c.whips = (c.whips ?? 0) + 1;
    m.sound.vocal(c.whips % 3 ? 'grunt' : 'yelp', info.female, h.at, { pitch: info.pitch });
    if (!c.whipLogged) { c.whipLogged = true; this.#log('wp_whip', `以小皮鞭提醒 ${who} 遵守排隊秩序`, { who }); }
    if (c.whips >= WHIP_DOWN) {
      c.whips = 0;
      m.bodies.react(p, { zone: 'body', power: 1.8, dir: h.dir, type: 'flat', info: { ...info, quiet: true } });
      this.#log('wp_whip_down', `${who} 經小皮鞭連續提醒後倒地休息，稍後自行起身`, { who });
      return;
    }
    if (m.bodies.busy(p) && c.whips % 2 === 0) { p.hit?.(h.dir, 0.4); return; }
    m.bodies.react(p, { zone: h.zone, power: 0.7, dir: h.dir, type: c.whips % 2 ? 'hop' : 'spin', info: { ...info, quiet: true } });
    p.setExpression('shocked');
    if (c.whips === 1 || Math.random() < 0.25) this.#later(0.5, () => { if (!c.dead) this.#say(p, who, pick(lines('whipped')), c.voice, true, { hit: true, spice: 2, chance: 0.5, mood: 'scared', gone: () => c.dead }); });
    // 排隊站好
    const mark = c.whipAt;
    this.#later(1.4, () => {
      if (c.dead || c.whipAt !== mark || !this.s.crowd.list.includes(c) || !['waiting', 'at_window', 'visitor'].includes(c.state)) return;
      p.setAction('salute'); p.setExpression('forced_smile');
      this.#later(2.2, () => { if (!c.dead && c.whipAt === mark && p.action === 'salute') { p.setAction(c.state === 'at_window' ? 'idle' : c.idleAction ?? 'idle'); p.setExpression('neutral'); } });
    });
  }

  // 倒下去，不會再起來
  #kill(t, h) {
    const s = this.s, m = this.m, c = t.customer, p = c.person, info = m.infoOf(t), who = this.#name(c);
    c.dead = true; s.ledger.dead.add(who); this.count.ended++; this.count.names.push(who);
    // 彩蛋：被轟飛的男客人約十次有一次喊威廉尖叫（錄音還沒載到就照原本的叫）
    const classic = h.fling && !info.female && Math.random() < 0.1 && s.audio.play?.('wilhelm', { at: h.at, volume: 0.9 })?.active !== false;
    if (!classic) m.sound.vocal('yelp', info.female, h.at, { pitch: info.pitch });
    if (this.count.ended === 1 || h.fling || h.zone === 'head') { s.slowmo = Math.max(s.slowmo, h.fling ? 0.5 : 0.36); s.audio.play?.('slowmo_in', { volume: 0.5 }); } // 慢動作倒地
    m.shake(0.2, 0.03, h.at); m.punch(h.fling ? 3 : 1.6);
    s.voice.say({ name: who, text: pick(lines('last')), person: p, speaker: c.voice, interrupt: true, tier: 'A', cut: true, mood: 'scared' }); // 臨終還在抱怨業務
    // 那筆業務結掉：窗口空出來，可以叫下一號（不算辦完）
    c.goTo = () => {}; // 之後誰再叫他走都不會動
    if (s.svc?.customer === c) s.react.k.endService({});
    const seat = c.sit > 0.5 ? c.seat : null;
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.path = []; c.onArrive = null; c.state = 'dead'; c.targetYaw = undefined;
    const i = s.crowd.list.indexOf(c); if (i >= 0) s.crowd.list.splice(i, 1);
    s.refreshTargets();
    // 身體：有的先轉一圈再倒、有的直接往後倒、腳被打到往前趴、霰彈槍整個人飛出去
    p.lookAt?.(null); p.setExpression('dizzy');
    const corpse = { c, p, who, number: c.number, state: 'fall', age: 0, live: 4, hidden: false, wanted: false, vel: null, proxy: null, ticket: null };
    // 往哪邊倒：順著被打的方向；坐著的人先站到座位前面、往前倒；會倒進櫃檯或牆裡的話改成往大廳裡倒
    const g = p.group.position, fd = v1.copy(h.dir).setY(0).clone(); if (fd.lengthSq() < 1e-4) fd.set(0, 0, -1); fd.normalize();
    if (seat) { if (c.sitAt) { g.x = c.sitAt.x; g.z = c.sitAt.z; } fd.set(Math.sin(seat.face ?? 0), 0, Math.cos(seat.face ?? 0)); }
    g.y = 0;
    const reach = (h.fling ? 3.2 : 0.5) + (p.height ?? 1.6);
    for (const a of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6, Math.PI]) { // 這個方向會倒進椅子、櫃檯或牆裡：換旁邊的方向
      const d = v2.copy(fd).applyAxisAngle(UP, a);
      if (!this.#lineFree(g.x + d.x * 0.3, g.z + d.z * 0.3, g.x + d.x * reach, g.z + d.z * reach, 0.22)) continue;
      fd.copy(d); break;
    }
    p.group.rotation.y = Math.atan2(-fd.x, -fd.z); // 臉朝打他的方向，往後倒（臉朝上，號碼牌才蓋得上去）
    const flat = () => {
      m.bodies.react(p, { zone: h.zone, power: h.power + 1, dir: fd, type: 'flat', info: { ...info, quiet: true, stay: true } });
      const st = m.bodies.active.get(p);
      if (st) st.anchor = p.group.position; // 之後搬他只要動這個位置
      m.bodies.pickups = m.bodies.pickups.filter((k) => k.person !== p); // 掉在地上的東西不會回來撿了
      p.setAction('idle'); p.setAction = () => {}; p.setExpression('sleepy'); p.setExpression = () => {};
      this.#later(0.7, () => this.#settle(corpse));
    };
    if (h.fling) { corpse.vel = fd.clone().multiplyScalar(7.5); corpse.hop = 0.45; flat(); }
    else if (!seat && Math.random() < 0.4) { m.bodies.react(p, { zone: h.zone, power: 1.4, dir: fd, type: 'spin', info: { ...info, quiet: true } }); this.#later(1.15, flat); }
    else flat();
    this.corpses.push(corpse);
    this.#log('wp_kill', `${who} 服務提前終止（${WEAPONS[h.weapon].name}）`, { who });
    this.#panic(h.at, { loud: !!WEAPONS[h.weapon].loud, victim: c });
    this.#report(WEAPONS[h.weapon].loud ? 'shot' : 'down');
    this.#bossLooks();
    if (!this.guardHint) { this.guardHint = true; this.#later(2.2, () => s.hud.toast(s.player.isTouch ? '點地上的人（或按綠色的「叫警衛」）叫警衛處理；按住可以拖走' : '看著地上的人按 E（或按 G）叫警衛處理；按住 E 可以拖走', '', 5200)); }
  }

  // 落地之後：號碼牌蓋在臉上，可以點
  #settle(corpse) {
    const p = corpse.p, s = this.s;
    if (!p.group.parent || corpse.state !== 'fall') return;
    corpse.state = 'floor';
    const head = p._model?.head;
    if (head) { const tk = corpse.ticket = makeFaceTicket(corpse.number); tk.position.set(0, -0.005, 0.13); tk.rotation.set(-0.08, 0, rnd(-0.3, 0.3)); head.add(tk); }
    this.m.sound.one('號碼牌蓋臉', 'o_paper_1', p.group.position, { volume: 0.7 });
    const proxy = corpse.proxy = new THREE.Mesh(this.proxyGeo, this.proxyMat);
    proxy.userData.interact = { id: 'wp:body', label: '叫警衛處理（按住＝拖走）' }; proxy.userData.corpse = corpse; proxy.userData.noCollide = true;
    s.scene.add(proxy); s.branch.interact.push(proxy);
    this.#place(corpse);
  }
  // 身體中心在哪（倒下去的方向上、離腳的位置大約半個身高）
  #center(corpse, out = new THREE.Vector3()) {
    const st = this.m.bodies.active.get(corpse.p), g = corpse.p.group.position;
    const d = st?.dir ?? v2.set(0, 0, -1), k = 0.3 + (corpse.p.height ?? 1.6) * 0.5;
    return out.set(g.x + d.x * k, g.y, g.z + d.z * k);
  }
  #place(corpse) { if (corpse.proxy) { this.#center(corpse, corpse.proxy.position); corpse.proxy.position.y += 0.25; const st = this.m.bodies.active.get(corpse.p); if (st) corpse.proxy.rotation.y = Math.atan2(st.dir.x, st.dir.z); } }
  // 把躺著的人轉到頭朝 yaw 那個方向（整個人連同倒下去的方向一起轉，姿勢不變）
  #turn(corpse, yaw) {
    const st = this.m.bodies.active.get(corpse.p); if (!st) return;
    const d = yaw - Math.atan2(st.dir.x, st.dir.z);
    corpse.p.group.rotation.y += d; st.dir.applyAxisAngle(UP, d);
  }
  // 這個點是不是空地（大廳裡、不在椅子紅龍機台的碰撞框裡）
  #free(x, z, pad = 0.3) {
    if (x < LOBBY.minX || x > LOBBY.maxX || z < LOBBY.minZ || z > LOBBY.maxZ) return false;
    for (const c of this.s.crowd.colliders ?? []) if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) return false;
    return true;
  }
  #lineFree(ax, az, bx, bz, pad) { for (let i = 0; i <= 6; i++) if (!this.#free(ax + (bx - ax) * i / 6, az + (bz - az) * i / 6, pad)) return false; return true; }
  #drop(corpse) {
    const s = this.s, i = this.corpses.indexOf(corpse); if (i >= 0) this.corpses.splice(i, 1);
    if (corpse.proxy) { s.scene.remove(corpse.proxy); const k = s.branch.interact.indexOf(corpse.proxy); if (k >= 0) s.branch.interact.splice(k, 1); }
    if (corpse.ticket) { corpse.ticket.removeFromParent(); corpse.ticket.geometry.dispose(); corpse.ticket.material.map.dispose(); corpse.ticket.material.dispose(); }
    this.m.bodies.active.delete(corpse.p);
    if (corpse.p.group.parent) { corpse.p.group.parent.remove(corpse.p.group); try { corpse.p.dispose?.(); } catch { /* 已經收掉了 */ } }
    if (this.drag === corpse) this.drag = null;
  }
  // 躺在地上的人各佔哪一塊（給 crowd.aroundBelts：員警、警衛推車、荒唐事件的人繞過去，不踩過去）
  boxes() {
    const out = [];
    for (const c of this.corpses) {
      if (c.state !== 'floor' && c.state !== 'fall') continue;
      const g = c.p.group.position, m = this.#center(c, v1), hx = m.x * 2 - g.x, hz = m.z * 2 - g.z;
      out.push({ minX: Math.min(g.x, hx) - 0.2, maxX: Math.max(g.x, hx) + 0.2, minZ: Math.min(g.z, hz) - 0.2, maxZ: Math.max(g.z, hz) + 0.2 });
    }
    return out;
  }
  // 別的推車（零錢那台）推過來：把躺在路上的人往旁邊頂開
  shove(at, r) {
    for (const c of this.corpses) {
      if (c.state !== 'floor') continue;
      const g = c.p.group.position, m = this.#center(c, new THREE.Vector3()), dx = (m.x - g.x) * 2, dz = (m.z - g.z) * 2;
      const k = THREE.MathUtils.clamp(((at.x - g.x) * dx + (at.z - g.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
      const ox = g.x + dx * k - at.x, oz = g.z + dz * k - at.z, d = Math.hypot(ox, oz) || 1e-3, push = r - d;
      if (push <= 0) continue;
      const a0 = Math.atan2(ox, oz), a = [0, 0.8, -0.8, 1.5, -1.5, 2.2, -2.2].map((q) => a0 + q).find((q) => { const x = Math.sin(q) * push, z = Math.cos(q) * push; return this.#free(m.x + x, m.z + z, 0.25) && Math.min(g.z, g.z + dz) + z > LOBBY.minZ; }) ?? 0; // 都沒空位（門口）：往大廳裡面推
      g.x = THREE.MathUtils.clamp(g.x + Math.sin(a) * push, LOBBY.minX, LOBBY.maxX); g.z = THREE.MathUtils.clamp(g.z + Math.cos(a) * push, LOBBY.minZ, LOBBY.maxZ);
      this.m.sound.one('頂開', 'cloth_rustle', g, { volume: 0.5, gap: 0.6 });
      this.#place(c);
    }
  }
  // 抓帳差的時候地上的人不能點：1 元跑過去才不會點到他們
  #unclick() { const L = this.s.branch.interact; for (const c of this.corpses) { const k = c.proxy ? L.indexOf(c.proxy) : -1; if (k >= 0) L.splice(k, 1); } }
  #seen(c) { return c.state !== 'gone' && !c.hidden && c.state !== 'cart'; }
  visible() { return this.corpses.filter((c) => this.#seen(c) || (c.state === 'cart' && !this.cart?.userData.cloth.visible)).length; }
  // 地上還有幾位等著處理（給 HUD 的按鈕）
  pending() { return this.corpses.filter((c) => (c.state === 'floor' || c.state === 'fall' || c.state === 'drag') && !c.hidden).length; }

  // ---------- 旁邊的人 ----------
  scareOff(c) { this.#flee(c); } // 給 notice.js：打烊後還一直被你拿武器指著的那位
  #flee(c) {
    const s = this.s;
    if (c.dead || (!c.flee && !s.crowd.list.includes(c)) || c.state === 'leaving' || c.state === 'leaving_out') return;
    if (c.flee) return c.flee(); // 不在人群名單裡的人（工程師）：自己知道怎麼走
    this.m.catches.cut(c);
    if (s.svc?.customer === c) { if (s.svc.arrived) s.ledger.log('left_chase', `${this.#name(c)} 辦到一半，被你嚇跑了`, { who: this.#name(c) }); s.react.k.endService({ angry: true }); } else s.crowd.leave(c, { angry: true });
    c.person.setExpression('shocked');
    this.fleeing.push(c);
  }
  #panic(at, { loud = true, victim = null } = {}) {
    const s = this.s, m = this.m, R = m.react;
    if (this.clock < this.panicCd && loud && !victim) return; // 連開好幾槍：大家只嚇一次
    this.panicCd = this.clock + 2.5;
    if (loud) m.sound.one('大廳驚呼', 'crowd_gasp', undefined, { volume: 0.5, gap: 4 });
    let talker = null;
    for (const c of [...s.crowd.list]) {
      if (c === victim || c.dead || c.flattened || R.isFragileCust(c) || c.informing || c.abOwner) continue; // 荒唐事件的人是來辦事的，不會被嚇走
      if (!['waiting', 'entering', 'visitor', 'called', 'at_window'].includes(c.state)) continue;
      const d = c.pos.distanceTo(at);
      if (!loud && d > 7) continue;
      const p = c.person, busy = c.state === 'called' || c.state === 'entering', again = !!c.wpSeen;
      c.wpSeen = true;
      const r = Math.random();
      if (again ? r < 0.22 : r < 0.34) { this.#later(rnd(0.1, 0.9), () => { if (!c.dead) { m.sound.vocal('yelp', c.voice !== 'm', c.pos, { volume: 0.7, pitch: rnd(0.9, 1.2) }); this.#flee(c); } }); continue; }
      if (busy) continue;
      if (again && !talker && r > 0.6) talker = c;
      const act = again ? (r < 0.7 ? 'cower' : 'hands_up') : r < 0.62 ? 'cower' : r < 0.74 ? 'film' : 'hands_up'; // 沒有人會照坐
      if (act === 'hands_up') talker ??= c;
      this.#later(rnd(0.15, 0.6), () => {
        if (c.dead || m.bodies.busy(p) || c.state === 'leaving' || c.state === 'leaving_out') return;
        p.setAction(act); if (act !== 'film') p.setExpression('shocked');
        this.#later(act === 'film' ? 6 : rnd(3.5, 6), () => { if (!c.dead && !this.fear.scared(c) && p.action === act) { p.setAction(c.state === 'at_window' ? 'idle' : c.idleAction ?? 'idle'); p.setExpression('neutral'); } });
      });
      if (act === 'film' && !talker && r > 0.62) talker = c;
    }
    // 其中一個開口：在意的是排隊
    if (talker && this.clock >= this.sayCd) {
      this.sayCd = this.clock + 7;
      const list = lines('witness'); let i = Math.floor(Math.random() * list.length);
      this.#later(rnd(1.6, 2.6), () => {
        if (talker.dead || !s.crowd.list.includes(talker) || talker.state === 'leaving_out') return;
        if (/他的號碼|少一個人|地上/.test(list[i]) && !this.visible()) i = 2; // 地上真的有人才問地上那位
        this.#say(talker.person, this.#name(talker), list[i], talker.voice, false);
        if (i === 0 && victim?.number && talker.state === 'waiting' && victim.number < talker.number) talker.turn = victim.number; // 接他的位置：下一個就叫他。號碼還是自己的，死人的號碼不能再有紀錄
      });
    }
    if (victim?.dead) this.#later(rnd(2, 3.5), () => this.#moveUp());
    // 珮珮姐偶爾補一句
    if (victim?.dead && Math.random() < 0.3 && this.clock >= (this.ppCd ?? 0)) { this.ppCd = this.clock + 40; this.#later(4.5, () => this.#say(s.coworker, '珮珮姐', lines('peipeiSee')[0], 'coworker', false)); }
  }
  // 有一位默默站起來，往前換到比較靠櫃檯的空位（少一個人排了）
  #moveUp() {
    const s = this.s, free = s.branch.anchors.seats.filter((q) => !q.taken).sort((a, b) => b.pos.z - a.pos.z)[0];
    if (!free) return;
    const c = s.crowd.list.filter((q) => q.state === 'waiting' && q.seat && !q.path.length && q.seat.pos.z < free.pos.z - 0.8 && !q.dead && !this.fleeing.includes(q) && !this.m.react.isFragileCust(q) && !this.m.bodies.busy(q.person)).sort((a, b) => a.seat.pos.z - b.seat.pos.z)[0];
    if (!c) return;
    c.seat.taken = null; c.seat = free; free.taken = c; this.count.movedUp = (this.count.movedUp ?? 0) + 1;
    c.goTo(s.crowd.route(c.pos, free.pos), () => { c.face(free.face); c.person.setAction(c.idleAction); });
  }
  // 後來才進門的人看到地上有人
  #newcomers() {
    const s = this.s;
    if (!this.corpses.some((c) => this.#seen(c))) return;
    for (const c of s.crowd.list) {
      if (c.wpNew || c.state !== 'entering' || c.pos.z < -12.6 || this.m.react.isFragileCust(c)) continue;
      c.wpNew = true; c.wpSeen = true;
      const r = Math.random();
      if (r < 0.2) { this.#later(0.6, () => this.#flee(c)); continue; }
      if (r < 0.6 && this.clock >= this.sayCd) { this.sayCd = this.clock + 6; this.#say(c.person, this.#name(c), pick(lines('newcomer')), c.voice, false, { fear: false }); }
    }
  }

  // 林襄理走出來看：在意的是業績和表單
  #bossLooks() {
    const s = this.s;
    if (s.bossAway || this.clock < this.bossCd) return;
    this.bossCd = this.clock + BOSS_GAP;
    this.#later(rnd(6, 9), () => {
      if (s.phase !== 'shift' || !this.corpses.length) { this.bossCd = 0; return; }
      const B = lines('boss'), i = this.bossI; this.bossI += 2;
      if (!s.react.bossComes('大廳有客人躺著', B[i % B.length], B[(i + 1) % B.length])) this.bossCd = this.clock + 15;
      else this.#log('wp_boss', '林襄理確認躺在大廳的客人不影響本季業績，要求下班前補結案單');
    });
  }

  // ---------- 子彈打到東西 ----------
  property(name) {
    if (this.clock < (this.propCd[name] ?? 0)) return;
    this.propCd[name] = this.clock + 25;
    this.#log('wp_property', `防身用品誤擊${SURFACE[name] ?? '設備'}，列入財產報修`);
  }
  // 開了一槍（很大聲）
  shot(weapon, at) {
    this.count.shots++; this.shotAt = this.clock; this.fear.shot(); if (this.count.shots === 1) { this.#log('wp_fire', `行員在營業廳開了一槍（${WEAPONS[weapon]?.name ?? '防身用品'}）`); this.fired = this.s.ledger.timeline.findLast((e) => e.kind === 'wp_fire'); } else if (this.fired) this.fired.text = `行員在營業廳開了 ${this.count.shots} 槍`; // 日報上那一行跟著改，不會開四槍只寫一槍
    this.#adopt();
    this.#panic(at, { loud: true });
    this.m.react.notice?.shot();
    if (this.s.police.chasing) return this.s.police.chase.shotFired();
    if (this.s.police.present) return this.#caught('saw');
    this.#report('shot');
  }

  // ---------- 報警、員警到場 ----------
  #fired() { return (this.shotAt ?? -1e4) > this.cops.left; } // 員警上次離開之後又開過槍
  // why：報案的人看到的是什麼。shot 聽到槍聲、down 有人倒在地上、hurt 有人被刀子刺到。同一趟裡挑最嚴重的講，沒開過槍就不會寫有槍聲
  #report(why = 'shot') {
    const s = this.s, k = this.cops;
    this.#adopt();
    if (s.police.chasing) return;
    if (s.police.present) return this.#caught(why === 'shot' ? 'saw' : 'fight');
    if (k.state !== 'onsite' && RANK.indexOf(why) > RANK.indexOf(k.why)) k.why = why;
    if (k.state !== 'idle' || s.phase !== 'shift') return;
    k.state = 'called'; k.t = rnd(...(this.#fired() ? SHOT_DELAY : REPORT_DELAY));
  }
  // 在員警面前開槍、對員警開槍
  #caught(why) {
    const s = this.s, k = this.cops;
    this.#adopt();
    if (s.phase !== 'shift') return;
    if (s.police.pursue(3, why === 'hit' ? '行員以防身用品攻擊到場員警' : why === 'fight' ? '員警當場看到行員對客人動手' : '員警當場看到行員開槍')) this.#onsite();
  }
  #onsite() { this.cops.state = 'onsite'; this.cops.seen = this.count.ended; }
  // 被警鈴叫來、正在陪搶匪等叫號的員警（absurd/robber.js）：看到你開槍就不陪了，由派出所那一套接手處理你
  #adopt() { const s = this.s; if (s.phase === 'shift' && !s.police.officers.length) { const list = s.absurd?.handOver() ?? []; if (list.length) s.police.adopt(list); } }
  get #told() { return REPORT[this.cops.why ?? 'shot']; }
  #inspect(force = false) {
    // 地上有人躺著、你手上還拿著武器：不是來問話的，拔槍衝進來。踏進門那一刻再看一次，已經乾淨就改成走過來看看
    const why = () => { const n = this.visible(); return n ? `有人報案，員警到場時大廳還躺著 ${n} 位` : this.w.cur ? `有人報案說${this.#told}，行員手上還拿著武器` : null; }, now = why();
    return now ? this.s.police.pursue(3, now, { why, calm: () => this.#lookAround(true) }) : this.#lookAround(force);
  }
  // 不是來抓人的：走進來看看
  #lookAround(force) {
    const s = this.s, shot = (this.cops.why ?? 'shot') === 'shot';
    return s.police.inspect((P) => {
      if (P.known && !this.visible()) { this.count.visits++; return P.again(`又有人報案，說${this.#told}`, shot); } // 今天來過了：警衛和珮珮姐那套不靈了
      this.count.visits++;
      this.#log('police_visit', `派出所員警到場：有人報案說${this.#told}`, { who: 'police', about: 'you' });
      const found = () => { P.say(0, lines('copFound')[0]); P.arrest(`員警於大廳發現待保管客人 ${this.visible()} 位`); };
      if (this.visible() > 0) return found();
      // 地上是乾淨的：巡一圈，警衛和珮珮姐幫忙裝沒事
      const g = s.guard, wet = this.wet.length > 0;
      P.seq([
        () => P.say(0, shot ? lines('copIn')[0] : this.count.visits > 1 ? '派出所。又是 3 號櫃檯。' : '手先放桌上，我看得到的地方。'),
        3.6,
        (next) => { let n = 0; const t = () => (s.voice.busy && n++ < 10 ? this.#later(0.4, t) : next()); t(); }, // 前一句還沒講完：鏡頭先不要轉過去
        (next) => { // 珮珮姐剛好也在講：排她後面，輪到他開口鏡頭才帶過去（flow：排久一點也要講，不然你看著他、他沒出聲）
          if (!this.job) { g.setAction('idle'); g.setAction('salute'); } const o = this.#say(g, '警衛阿龍', lines('guardCover')[0], 'guard', true, { flow: true }); let n = 0;
          const t = () => { if (o?.state === 'wait' && n++ < 40) return this.#later(0.2, t); if (o?.state === 'said') this.m.react.notice?.more.show(g, 2.4); next(); }; t();
        },
        (next) => P.walk(0, [new THREE.Vector3(-2.6, 0, -4.2), new THREE.Vector3(2.4, 0, -6.4)], next),
        () => { if (this.visible() > 0) found(); },
        () => P.say(0, lines('copWet')[0]),
        2.8,
        () => { if (wet) this.#say(g, '警衛阿龍', lines('guardCover')[1], 'guard'); this.#say(s.coworker, '珮珮姐', lines('peipeiCover')[this.count.visits % 2], 'coworker'); },
        3.4,
        () => { if (this.visible() > 0) return found(); P.say(0, this.w.cur || P.ran ? '' : lines('copOk')[0]); this.#log('wp_police_clean', '員警到場巡視，查無異狀（地板剛拖過）'); if (!this.job && g.action === 'salute') g.setAction('arms_crossed'); },
        3,
        () => P.leave(),
      ]);
    }, { force, spots: [new THREE.Vector3(0.6, 0, -5.6), new THREE.Vector3(1.7, 0, -6.3)] });
  }
  // shift.js 的提示條：警察快到了，還有幾具
  // 有人報警了，或員警還在：躲的地方這時候才點得到（chase.js）
  get expecting() { return this.cops.state !== 'idle'; }
  goal() {
    const cg = this.s.police.chase?.goal(); if (cg) return cg;
    const k = this.cops, here = this.s.police.present, n = this.visible();
    if (this.s.police.job?.leaving || (k.state === 'onsite' ? !here : k.state !== 'coming' || k.late || k.eta - this.clock > POLICE_WARN[n ? 1 : 0])) return null; // 員警轉身要走、還在門外等：先收掉
    const on = here ? '員警在看了' : '警察快到了', todo = this.corpses.some((c) => (c.state === 'floor' || c.state === 'fall') && !c.hidden && !c.wanted);
    const goal = todo ? `${on}，還有 ${n} 具沒處理` : n ? `${on}，警衛在搬了` : here ? '員警在巡，裝沒事' : '警察快到了，地上是乾淨的';
    return { goal, icon: '🚨', kind: 'alert', corner: true, onTap: todo ? () => this.callGuard(true) : null }; // corner：角落小條，不佔下一步的位置（shift.js）
  }
  facts() { const c = this.count, used = this.w.shots ?? 0; return c.ended || used ? { ...c, shots: used, left: this.visible() } : null; }

  // ---------- 叫警衛處理 ----------
  callGuard(byPlayer = false) {
    const s = this.s, list = this.corpses.filter((c) => (c.state === 'floor' || c.state === 'fall') && !c.hidden);
    if (!list.length) { if (byPlayer && this.corpses.length === 0) s.hud.toast('地上沒有需要處理的'); return false; }
    let fresh = 0;
    for (const c of list) if (!c.wanted) { c.wanted = true; fresh++; if (c.proxy) c.proxy.userData.interact.label = '警衛在路上了（按住＝自己拖走）'; }
    if (!this.job) this.job = { state: 'wait', t: 0, load: [] };
    if (byPlayer && fresh) { s.hud.toast(`叫警衛阿龍來處理（${list.length} 位）`); s.audio.play?.('walkie_talkie', { volume: 0.5 }); }
    return true;
  }
  #cartAt() { const g = this.s.guard.group; return v1.set(g.position.x + Math.sin(g.rotation.y) * 1.25, 0, g.position.z + Math.cos(g.rotation.y) * 1.25); }
  #go(points, cb, speed = CART_SPEED) { this.s.react.stage.move(this.s.guard, points, speed, cb, 'idle', { run: speed > 2.6 }); }
  #route(to) { const s = this.s, from = s.guard.group.position; return from.z < -1 && to.z < -1 ? s.crowd.route(from, to) : [to.clone()]; }
  #next() { return this.corpses.filter((c) => c.wanted && c.state === 'floor' && !c.hidden).sort((a, b) => a.p.group.position.distanceTo(this.s.guard.group.position) - b.p.group.position.distanceTo(this.s.guard.group.position))[0]; }
  #tickJob(dt) {
    const s = this.s, j = this.job, R = s.react, g = s.guard;
    if (!j) return;
    const cart = this.cart;
    if (cart?.visible) { // 車跟著警衛
      const at = this.#cartAt(); cart.position.set(at.x, 0, at.z); cart.rotation.y = g.group.rotation.y + Math.PI; // 把手在警衛這一邊
      j.load.forEach((c, i) => { // 車上的人跟著車
        const k = c.loadK = Math.min(1, (c.loadK ?? 0) + dt / LOAD_SEC), gp = c.p.group.position, H = (c.p.height ?? 1.6);
        const back = 0.3 + H * 0.5, yaw = cart.rotation.y;
        const tx = cart.position.x - Math.sin(yaw) * back, tz = cart.position.z - Math.cos(yaw) * back, ty = 0.46 + i * 0.22;
        if (k < 1) { gp.lerp(v2.set(tx, ty, tz), Math.min(1, dt * 9)); gp.y = ty * k + Math.sin(k * Math.PI) * 0.35; } else gp.set(tx, ty, tz);
        this.#turn(c, yaw);
      });
    }
    switch (j.state) {
      case 'wait': { // 等警衛手上的事忙完
        j.t -= dt; if (j.t > 0) return;
        j.t = 0.5;
        if (s.phase !== 'shift' && s.phase !== 'closing') { this.job = null; return; }
        if (R.guardBusy || this.m.bodies.busy(g) || !this.#next()) { if (!this.corpses.some((c) => c.wanted && !c.hidden && (c.state === 'floor' || c.state === 'fall'))) this.job = null; return; }
        R.guardBusy = true; j.t0 = this.clock;
        if (!this.cart) this.cart = makeCart();
        if (!this.cart.parent) s.scene.add(this.cart);
        this.cart.visible = true; this.cart.userData.cloth.visible = false; this.cart.userData.mop.position.set(0.2, 0.44, 0.8); this.cart.userData.mop.rotation.set(0, 0, 0);
        this.m.sound.one('推車', 'chair_roll', g.group.position, { volume: 0.8 });
        j.state = 'pick'; return;
      }
      case 'pick': { // 推去下一位旁邊
        const c = this.#next();
        if (!c || j.load.length >= CART_MAX) { j.state = j.load.length ? 'cover' : 'home'; j.t = 0; return; }
        // 站哪裡：人的旁邊找一個空位（警衛和車都不會卡進椅子、紅龍），離警衛現在最近的那一個
        const at = this.#center(c), gp = g.group.position;
        let stand = null, best = 1e9;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * Math.PI * 2, x = at.x + Math.sin(a) * 1.9, z = at.z + Math.cos(a) * 1.9;
          if (!this.#free(x, z, 0.5) || !this.#free(at.x + Math.sin(a) * 0.75, at.z + Math.cos(a) * 0.75, 0.42)) continue;
          const d = Math.hypot(x - gp.x, z - gp.z); if (d < best) { best = d; stand = new THREE.Vector3(x, 0, z); }
        }
        stand ??= new THREE.Vector3(THREE.MathUtils.clamp(at.x, LOBBY.minX, LOBBY.maxX), 0, THREE.MathUtils.clamp(at.z - 1.9, LOBBY.minZ, LOBBY.maxZ));
        j.face = at;
        j.state = 'going'; j.target = c;
        this.#go(this.#route(stand), () => { if (this.job === j) { g.group.rotation.y = Math.atan2(j.face.x - g.group.position.x, j.face.z - g.group.position.z); j.state = 'load'; j.t = 0; } });
        return;
      }
      case 'going': if (j.target.state !== 'floor' || j.target.hidden) { j.state = 'pick'; } return; // 被你拖走了
      case 'load': { // 搬上車，抱怨一句
        const c = j.target;
        if (j.t === 0) {
          if (c.state !== 'floor' || c.hidden) { j.state = 'pick'; return; }
          g.setAction('idle'); g.setAction('pick_up');
          c.state = 'cart'; c.loadK = 0; j.load.push(c); j.spot ??= this.#center(c).setY(0);
          if (c.proxy) { s.scene.remove(c.proxy); const k = s.branch.interact.indexOf(c.proxy); if (k >= 0) s.branch.interact.splice(k, 1); c.proxy = null; }
          const H = lines('haul'), REST = H.filter((_, i) => i !== 0 && i !== 5);
          const nth = this.count.kept + j.load.length; // 今天第幾位、這車第幾位：講得對得上才講
          this.#say(g, '警衛阿龍', nth === 3 ? H[0] : j.load.length === CART_MAX ? H[5] : REST[this.haulI++ % REST.length], 'guard');
          this.m.sound.one('搬上車', 'cloth_rustle', g.group.position, { volume: 0.8 });
          this.#later(LOAD_SEC * 0.8, () => this.m.sound.one('放上車', 'thud_body', this.cart.position, { volume: 0.6, rate: 1.2 }));
        }
        j.t += dt;
        if (j.t >= LOAD_SEC) { g.setAction('idle'); j.state = 'pick'; }
        return;
      }
      case 'cover': { // 蓋上綠白布、掛牌子
        if (j.t === 0) {
          const cl = cart.userData.cloth; cl.visible = true; cl.scale.set(1, 0.1, 1);
          cart.userData.sheet.scale.y = j.load.length > 1 ? 1.6 : 1; cart.userData.sheet.position.y = j.load.length > 1 ? 0.7 : 0.6;
          this.m.sound.one('蓋布', 'paper_flutter', cart.position, { volume: 0.7 });
          for (const c of j.load) c.p.group.visible = false; // 蓋住了，底下不用畫
        }
        j.t += dt; cart.userData.cloth.scale.y = Math.min(1, 0.1 + j.t / COVER_SEC * 0.9);
        if (j.t >= COVER_SEC) { j.state = 'mop'; j.t = 0; }
        return;
      }
      case 'mop': { // 順手拖地，放「小心地滑」
        const mop = cart.userData.mop;
        if (j.t === 0) { g.setAction('idle'); g.setAction('write'); this.m.sound.one('拖地', 'cloth_rustle', j.spot, { volume: 0.7, rate: 0.7 }); }
        j.t += dt;
        mop.position.set(-0.42 + Math.sin(j.t * 12) * 0.16, 0, 0.82); mop.rotation.set(0.32, 0, 0.12 + Math.sin(j.t * 12) * 0.12); // 警衛右手邊來回拖
        if (j.t >= MOP_SEC) {
          mop.position.set(0.2, 0.44, 0.8); mop.rotation.set(0, 0, 0);
          const sign = wetFloorSign(); sign.position.copy(j.spot); sign.rotation.y = rnd(0, 6.28); sign.traverse((o) => { o.userData.noCollide = true; });
          s.scene.add(sign); this.wet.push(sign);
          if (this.wet.length > MAX_WET) { const old = this.wet.shift(); old.parent?.remove(old); }
          this.m.sound.one('放立牌', 'sign_flop', j.spot, { volume: 0.5, rate: 1.3 });
          g.setAction('idle'); j.state = 'away';
          this.#go([...this.#route(BACK[0]), BACK[1].clone(), BACK[2].clone()], () => { if (this.job === j) { j.state = 'stow'; j.t = 0; } });
        }
        return;
      }
      case 'away': return;
      case 'stow': { // 推進後面：收進金庫
        const n = j.load.length;
        for (const c of j.load) { c.state = 'gone'; this.#drop(c); }
        j.load = []; j.spot = null; this.count.kept += n;
        cart.visible = false; cart.userData.cloth.visible = false;
        this.m.sound.one('金庫門', 's_metal_2', BACK[2], { volume: 0.8, rate: 0.6 });
        this.#log('wp_cart', `警衛阿龍代為保管客人 ${n} 位（今日累計 ${this.count.kept} 位）`, { who: '警衛阿龍' });
        j.took = this.clock - j.t0;
        (this.jobLog ??= []).push({ n, sec: +j.took.toFixed(1) });
        if (this.#next()) { cart.visible = true; j.t0 = this.clock; j.state = 'return'; this.#go([BACK[1].clone(), BACK[0].clone()], null); } // 還有人：推回大廳再跑一趟
        else j.state = 'home';
        return;
      }
      case 'return': if (!R.stage.moving(g)) j.state = 'pick'; return;
      case 'home': {
        if (cart) cart.visible = false;
        j.state = 'homing';
        const done = () => { g.setAction('arms_crossed'); g.group.rotation.y = -0.4; R.guardBusy = false; if (this.job === j) this.job = null; if (this.corpses.some((c) => c.wanted && c.state === 'floor' && !c.hidden)) this.job = { state: 'wait', t: 0.3, load: [] }; };
        if (g.group.position.z > -1) this.#go([BACK[1].clone(), BACK[0].clone(), ...s.crowd.route(BACK[0], GUARD_HOME)], done, 2.4); else this.#go(this.#route(GUARD_HOME), done, 2.2);
        return;
      }
    }
  }

  // ---------- 自己拖 ----------
  // 點到地上的人：按一下叫警衛，按住拖著走
  use(h) {
    if (h?.id?.startsWith('wp:hide:')) { this.s.police.chase?.hide(h.id.slice(8)); return true; }
    if (h?.id !== 'wp:body') return false;
    const corpse = h.obj?.userData.corpse; if (!corpse) return true;
    this.press = { corpse, t: 0 };
    return true;
  }
  release() {
    const pr = this.press; if (!pr) return false;
    this.press = null;
    if (this.drag) this.#letGo(); else this.callGuard(true);
    return true;
  }
  #letGo() {
    const c = this.drag, s = this.s; this.drag = null;
    if (!c || c.state !== 'drag') return;
    c.state = 'floor';
    const at = this.#center(c), plant = HIDE_PLANTS.some(([x, z]) => Math.hypot(at.x - x, at.z - z) < HIDE_R), back = at.z > 0.7;
    const was = c.hidden; c.hidden = plant || back;
    if (c.hidden && !was) { this.count.hid++; s.hud.toast(plant ? '塞到盆栽後面了，從門口看不到' : '拖到櫃檯後面了，從大廳看不到'); this.#log('wp_hide', `行員自行將 ${c.who} 移至${plant ? '盆栽後方' : '櫃檯後方'}存放`, { who: c.who }); }
    if (c.proxy) c.proxy.userData.interact.label = c.hidden ? '已經藏好了（按住＝再拖走）' : '叫警衛處理（按住＝拖走）';
    this.m.sound.one('放下', 'thud_body', at, { volume: 0.5 });
    this.#place(c);
  }

  // ---------- 每幀 ----------
  update(dt) {
    if (dt <= 0) return;
    const s = this.s, m = this.m;
    this.clock += dt;
    for (let i = this.timers.length - 1; i >= 0; i--) { const q = this.timers[i]; q.t -= dt; if (q.t <= 0) { this.timers.splice(i, 1); try { q.fn(); } catch (e) { console.error(e); } } }
    this.fear.tick(dt);
    // 逃跑的人：等他開始往外走再讓他用跑的
    for (let i = this.fleeing.length - 1; i >= 0; i--) {
      const c = this.fleeing[i];
      if (c.dead || !s.crowd.list.includes(c)) { this.fleeing.splice(i, 1); continue; }
      if (c.state === 'leaving_out') { c.speed = 3.3; c.running = true; c.person.setAction('run'); this.fleeing.splice(i, 1); }
    }
    // 躺著的人
    for (const c of [...this.corpses]) {
      const p = c.p;
      if (!p.group.parent) { this.#drop(c); continue; } // 被別的系統收掉了
      c.age += dt;
      if (c.vel) { // 霰彈槍：整個人飛出去，沿路掃倒紅龍
        const g = p.group.position; c.hop -= dt;
        g.x = THREE.MathUtils.clamp(g.x + c.vel.x * dt, LOBBY.minX, LOBBY.maxX); g.z = THREE.MathUtils.clamp(g.z + c.vel.z * dt, LOBBY.minZ, LOBBY.maxZ);
        g.y = Math.max(0, Math.sin(Math.max(0, c.hop) / 0.45 * Math.PI) * 0.5);
        m.breakables.pushAt(g, v2.copy(c.vel).normalize(), 0.5, 6);
        c.vel.multiplyScalar(Math.max(0, 1 - dt * 3.2));
        if (c.vel.lengthSq() < 0.3 && c.hop <= 0) { c.vel = null; g.y = 0; }
        c.live = Math.max(c.live, 1.5);
      }
      if (c.state === 'drag') { // 跟在你前面一步
        const pl = s.player, f = pl.forward(v1).setY(0).normalize(), g = p.group.position, ctr = this.#center(c, v2);
        const tx = pl.pos.x + f.x * 1.15, tz = pl.pos.z + f.z * 1.15, k = Math.min(1, dt * 8);
        g.x += (tx - ctr.x) * k; g.z += (tz - ctr.z) * k; g.y = 0.06;
        if ((c.scrape = (c.scrape ?? 0) - dt) <= 0 && pl.moving) { c.scrape = 0.5; m.sound.one('拖著走', 'cloth_rustle', g, { volume: 0.4, rate: 0.6 }); }
      }
      // 動作只算到落地後幾秒，之後整個人就停在那個姿勢（省效能）
      if (c.live > 0) { c.live -= dt; p.update(dt, this.clock); }
      if (c.proxy && (c.state === 'drag' || c.vel)) this.#place(c);
    }
    // 按住互動 → 拖
    if (this.press) {
      this.press.t += dt / (s.timeScale || 1);
      const c = this.press.corpse;
      if (!this.drag && this.press.t >= DRAG_HOLD && c.state === 'floor') {
        this.drag = c; c.state = 'drag'; c.hidden = false;
        if (!this.dragHint) { this.dragHint = true; s.hud.toast('拖著走，放開就放下。塞到盆栽後面或櫃檯後面，警察就看不到', '', 4800); }
      }
      if (!s.player.enabled) this.release();
    }
    if (s.phase === 'audit') this.#unclick();
    this.#holdProp();
    this.#tickJob(dt);
    if ((this.newT -= dt) <= 0) { this.newT = 0.7; this.#newcomers(); if (this.count.ended && s.crowd.waiting.length < REFILL_BELOW && s.nextArrival > REFILL[1]) s.nextArrival = rnd(...REFILL); }
    // 報警 → 員警在路上 → 到場
    const k = this.cops;
    // 例行來簽巡邏箱的員警：他只管簽名，地上的人不歸他管（真的有人報案的那一趟才會看）
    if (!this.patrolSaid && s.police.job?.type === 'patrol' && s.police.present && k.state !== 'onsite' && this.visible() > 0) {
      const o = s.police.officers[0];
      if (o?.group.parent && o.group.position.z < -8) { this.patrolSaid = true; this.#later(1.2, () => { if (s.police.job?.type === 'patrol') this.#say(o, '陳警員', lines('copPatrol')[0], 'police', false); }); }
    }
    if (s.phase !== 'shift') { if (k.state === 'called' || k.state === 'coming') k.state = 'idle'; }
    else if (k.state === 'called') {
      if ((k.t -= dt) <= 0) {
        k.state = 'coming'; k.siren = 0; k.late = false; k.lateT = 0;
        const n = this.count.ended - (k.seen ?? 0), base = policeEta(n);
        k.eta = this.#fired() ? this.clock + (this.tired ?? 0) + rnd(...SHOT_ETA) : Math.max(this.clock + (this.tired ?? 0) + rnd(...base), n > 0 ? 0 : k.left + POLICE_REVISIT);
        this.#log('wp_report', `民眾於騎樓撥打 110：${this.#told}`, { who: '民眾', why: k.why }); // 報案的人講的是他看到的
      }
    } else if (k.state === 'coming') {
      // 警笛由遠到近；第一聲就有兩個人先溜，最後一聲全大廳往門口看
      const left = k.eta - this.clock, S = SIREN[k.siren ?? 0];
      if (S && !k.late && left <= S[0]) {
        while (SIREN[(k.siren ?? 0) + 1] && left <= SIREN[(k.siren ?? 0) + 1][0]) k.siren = (k.siren ?? 0) + 1;
        const i = k.siren ?? 0; k.siren = i + 1; s.audio.play('police_siren_far', { at: { x: 4, y: 2, z: -16 - 14 * (2 - i) }, volume: SIREN[i][1] });
        const L = s.crowd.list.filter((c) => c.state === 'waiting' && !c.dead && !c.informing && !c.rage && !c.abOwner && !this.m.react.isFragileCust(c));
        if (i < 2) L.sort(() => Math.random() - 0.5).slice(0, 1).forEach((c) => this.#later(rnd(0.8, 2), () => this.#flee(c)));
        else for (const c of L) c.person.lookAt(new THREE.Vector3(0, 1.6, -14)), this.#later(4, () => c.person.lookAt(null));
      }
      // 到了。巡簽、來勸導的、來處理拍桌的員警剛好在：同一批人直接轉過來看槍聲的事；正在陪客人護鈔的、按警鈴的等他們辦完
      if (s.police.chasing) k.state = 'onsite'; else if (this.clock >= k.eta) {
        const talk = !!s.sceneplay && !s.sceneplay.over && !this.w.cur && this.clock - (this.shotAt ?? -99) > 10; // 有人正在窗口跟你講心事：警察先在門外等，不插嘴（你又開槍就不等）
        if (!talk && this.#inspect(['patrol', 'report', 'rowdy'].includes(s.police.job?.type) || (k.lateT ?? 0) > 40)) this.#onsite(); // 等別的員警辦完最多 40 秒，再久就直接進來：報了案一定會到
        else { k.late = true; k.eta = this.clock + 1.5; if (!talk) k.lateT = (k.lateT ?? 0) + 1.5; }
      }
    } else if (k.state === 'onsite' && !s.police.present && !s.police.job) { k.state = 'idle'; k.left = this.clock; k.why = null; }
  }

  // 測試、截圖工具用
  debug(cmd, arg) {
    if (cmd === 'eta') { const k = this.cops; if (k.state === 'idle' || k.state === 'called') { k.state = 'coming'; this.#log('wp_report', `民眾於騎樓撥打 110：${this.#told}`, { who: '民眾', why: k.why }); } if (k.state === 'coming') k.eta = this.clock + (arg ?? 0); return k.state; }
    if (cmd === 'state') return { cops: this.cops.state, eta: +(this.cops.eta - this.clock).toFixed(1), corpses: this.corpses.map((c) => ({ who: c.who, state: c.state, hidden: c.hidden, wanted: c.wanted })), job: this.job?.state ?? null, count: { ...this.count }, jobs: this.jobLog ?? [], visible: this.visible() };
  }
}
