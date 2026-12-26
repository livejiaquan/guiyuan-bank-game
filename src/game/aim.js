// 準星（或手指）底下是哪一個東西。
// 手指比滑鼠粗：沒點準就往旁邊找一圈（滑鼠也找，但只找現在這一步要的）；疊在一起的時候，現在這一步要的那個優先（印章被麥克風的桿子擋住也點得到印章）。
import * as THREE from 'three';

const REACH = 2.5, REACH_MAN = 2.9, REACH_COIN = 3.6, REACH_SHOUT = 4.8; // SHOUT：站在紅龍外面鬧的，喊得到就能跟他講話。 // 1 元在地上：對準了就好，不用再走近兩步
const FAT = [9, 18, 27];       // 手指：往外找幾圈（px）。27px 大約是半個指腹
const EASY = 2;                // 不是這一步要的，只幫忙找到第幾圈
const STRICT = /^(call|mic|shove_sign|pause_sign|gate_switch|alarm_btn|back_door|boss_bell|dm_rack|wp:.*)$/; // 點錯會出事的：要真的點在上面
const v = new THREE.Vector3(), oc = new THREE.Vector3(), nd = new THREE.Vector2();

// 這個人在畫面上的下巴和胸口（px）：準星的圈、「E 說話」都放在臉的下面，不要蓋到他的表情
export const CHIN = 0.21, CHEST = 0.36; // 從頭的中心往下幾公尺
const w = new THREE.Vector3();
export function belowFace(camera, person) {
  const at = person.getHeadPosition(w), y = at.y, px = (h) => { const q = v.set(at.x, y - h, at.z).project(camera); return [(q.x * 0.5 + 0.5) * innerWidth, (-q.y * 0.5 + 0.5) * innerHeight]; };
  camera.updateMatrixWorld(); const [x, chest] = px(CHEST); return { x, chest, chin: px(CHIN)[1] };
}

export const idOf = (o) => { for (let q = o; q; q = q.parent) if (q.userData?.interact) return q.userData.interact.id; let id = null; o?.traverse?.((q) => { id ??= q.userData.interact?.id ?? null; }); return id; };
const shown = (o) => { for (let q = o; q; q = q.parent) if (q.visible === false) return false; return true; }; // 拿在手上而藏起來的（印章）不能再點到

function sphere(ray, c, r) {
  oc.copy(ray.origin).sub(c);
  const b = oc.dot(ray.direction), h = b * b - oc.lengthSq() + r * r;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 0 ? t : null;
}

// 這條線指著誰：頭一顆球、身體一根照他姿勢歪的膠囊，跟看得到的樣子差不多胖。
// 真的指在身上的（s < 1）先挑最前面那個；都沒指到，才挑離準星最近的，不是挑站最前面的（旁邊的人才不會替他挨）
const a_ = new THREE.Vector3(), b_ = new THREE.Vector3(), q_ = new THREE.Vector3();
function onMan(ray, p, loose = 0) { // 回傳 { s 離他多遠（1＝身體邊緣）, t 多遠 }；loose：差這麼多公尺以內也算
  const h = p.getHeadPosition(b_), g = a_.copy(p.group.position), H = Math.sqrt(ray.distanceSqToPoint(h)); g.y += 0.15;
  const th = q_.copy(h).sub(ray.origin).dot(ray.direction); h.y -= 0.22; if (h.y < g.y) h.y = g.y + 0.01; const B = Math.sqrt(ray.distanceSqToSegment(g, h, q_)), tb = q_.sub(ray.origin).dot(ray.direction), r = Math.max(0.17, (p.radius ?? 0.27) * 0.8);
  const s = Math.min(H / 0.15, B / r); return (th > 0 || tb > 0) && (s < 1 || Math.min(H - 0.15, B - r) < loose) ? { s, t: Math.max(0.05, (H / 0.15 < B / r ? th : tb) - 0.15) } : null;
}
// men：[{ p 人 }]。exact：再用真的模型比一次（按下去、丟出去那一刻才做，伸出來的手腳也算他的）
export function manOn(ray, men, { loose = 0, far = 14, exact = false } = {}) {
  const L = []; for (const m of men) { if (!m.p?.group.visible) continue; const k = onMan(ray, m.p, exact ? Math.max(loose, 0.35) : loose); if (k && k.t < far) L.push({ ...m, ...k }); }
  if (exact && L.length) {
    const rc = R_; rc.ray.copy(ray); rc.near = 0; rc.far = far; let best = null;
    for (const m of L) { m.p.group.updateWorldMatrix(true, true); const h = rc.intersectObject(m.p.group, true).find((x) => !x.object.isSprite && x.object.material?.opacity !== 0 && shown(x.object)); if (h && (!best || h.distance < best.t)) best = { ...m, s: 0, t: h.distance, on: true }; }
    if (best) return best;
  }
  const on = L.filter((m) => m.s < 1); return (on.length ? on.sort((x, y) => x.t - y.t) : L.sort((x, y) => x.s - y.s))[0] ?? null;
}
const R_ = new THREE.Raycaster();
// 場上每個看得到的人。id：customer 正在辦的、heckler 在鬧的（都能講話），someone 其他人（點到他就是點到他，不會穿過去算在後面的人身上）
function menOf(s) {
  const L = [{ id: 'coworker', p: s.coworker, reach: REACH_MAN }], eye = s.camera.position, now = s.svc?.customer;
  for (const c of s.crowd.list) {
    if (c.dead || c.flattened || c.state === 'outside' || Math.hypot(c.pos.x - eye.x, c.pos.z - eye.z) > 5.4) continue;
    const id = c === now && c.state === 'at_window' ? 'customer' : c.rage && c.rage.mode !== 'exit' ? 'heckler' : 'someone'; L.push({ id, p: c.person, c, reach: id === 'heckler' ? REACH_SHOUT : id === 'customer' ? REACH_MAN : 5.4 });
  }
  if (!s.bossAway && !(s.lunch.nearPantry && !s.lunch.done && !s.lunch.boxTaken)) L.push({ id: 'boss', p: s.boss, reach: REACH_MAN }); // 在弄便當：襄理擋在前面，按 E 還是微波、吃
  if (s.errand?.npc) L.push({ id: 'errand', p: s.errand.npc.person, reach: REACH_MAN });
  for (const p of [s.guard, ...(s.police?.officers ?? [])]) L.push({ id: 'someone', p, reach: 5.4 });
  return L;
}

// 從畫面上這一點射出去，最近的是誰。only：只找這個 id
function probe(s, L, x, y, only) {
  s.ray.setFromCamera(nd.set(x, y), s.camera); s.ray.far = only === 'coin' ? REACH_COIN : REACH;
  let best = null;
  for (const h of s.ray.intersectObjects(only ? L.only ??= L.objs.filter((o) => idOf(o) === only) : L.objs, true)) {
    let o = h.object; while (o && !o.userData.interact) o = o.parent;
    if (!o || !shown(h.object) || (only && o.userData.interact.id !== only)) continue;
    best = { id: o.userData.interact.id, label: o.userData.interact.label, obj: o, dist: h.distance }; break;
  }
  // 人：頭和胸口外面多留一圈比較好點；兩個人的圈疊在一起時，看線真的指著誰
  const near = L.men.filter((m) => { if (only === 'customer' && m.id === 'someone') return false; const head = sphere(s.ray.ray, m.p.getHeadPosition(v), 0.34), body = sphere(s.ray.ray, v.copy(m.p.group.position).setY(1.0), 0.38); m.dist = Math.min(head ?? 99, body ?? 99); m.head = head !== null; return m.dist < m.reach && (m.id !== 'someone' || onMan(s.ray.ray, m.p)); });
  let m = near.length > 1 || (L.exact && near.length) ? manOn(s.ray.ray, near, { loose: 0.3, exact: L.exact }) ?? near.sort((x, y) => x.dist - y.dist)[0] : near[0];
  if (L.exact && !best && !m?.on) { const w = manOn(s.ray.ray, L.men, { exact: true }); if (w?.on && w.t < w.reach && (only !== 'customer' || w.id !== 'someone')) m = { ...w, dist: w.t, head: false }; } // 指著他伸出來的手、手肘：上面那兩顆球沒包到他，會算成隔壁那位或沒指到人。後面沒有桌上的東西才這樣找
  if (m && best && !only && /^(boss|coworker)$/.test(m.id) && m.dist < best.dist) { const k = manOn(s.ray.ray, [m], { exact: true }); if (!(k?.on && k.t < best.dist)) m = null; } // 準星正對著桌上的東西，襄理、珮珮姐只是站在旁邊（人外面多留的那一圈碰到）：算東西，身體真的擋住才算他。不然襄理出來站你右手邊，防身用品抽屜看得到卻點不到
  if (m && (!only || only === m.id) && (!best || m.dist < best.dist)) best = { id: m.id, obj: m.p, c: m.c, dist: m.dist, head: m.head };
  return best;
}

// 這一點離那樣東西的中心多遠（px）
const off = (s, h, x, y) => {
  const g = h.obj.geometry; if (!g.boundingBox) g.computeBoundingBox();
  g.boundingBox.getCenter(v).applyMatrix4(h.obj.matrixWorld).project(s.camera); return Math.hypot((v.x - x) * innerWidth, (v.y - y) * innerHeight) / 2;
};

// 被電腦螢幕擋住、看不到的東西：點螢幕就是點螢幕，不會穿過去立起後面的「暫停受理」牌
const hidden = (s, h, x, y) => {
  if (!h.obj.geometry) return false; const mon = s.branch.anchors.monitor?.mesh; if (!mon) return false;
  s.ray.setFromCamera(nd.set(x, y), s.camera); s.ray.far = h.dist - 0.01; const b = s.ray.intersectObject(mon, true).length > 0; s.ray.far = REACH; return b;
};

// want：現在這一步要點的東西（shift.want）。fat：手指點的。exact：真的要按下去了，人用模型比
export function pickAt(s, x = 0, y = 0, fat = false, exact = fat) {
  s.camera.updateMatrixWorld();
  const L = { objs: [...s.branch.interact, ...s.dynamic, ...(s.errand?.hits ?? []), ...(s.react.mayhem.loose?.() ?? []), ...(s.react.pranks?.objs() ?? [])], men: menOf(s), exact };
  const want = s.want; let hit = probe(s, L, x, y); if (hit && hit.id !== want && hidden(s, hit, x, y)) hit = null;
  if (hit?.id === want && want) return hit;
  const ring = (n, fn) => { for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + i * 0.4, r = fn(x + Math.cos(a) * FAT[i] * 2 / innerWidth, y + Math.sin(a) * FAT[i] * 2 / innerHeight); if (r) return r; } return null; };
  if (hit?.c) { // 滑鼠：線沒有真的碰到他身上（只碰到外面多留的那一圈），旁邊就是黃圈圈著的證件，算證件，不是「說話」
    const look = (a, b) => probe(s, L, a, b, want), two = want && !fat && ring(2, look), n = two || (want && ring(3, look)); if (!n?.obj.isObject3D) return hit; if (fat || two) return n; // 滑鼠離它 18px 以內就在黃圈裡面，他的手剛好伸過來也算它
    s.ray.setFromCamera(nd.set(x, y), s.camera); return manOn(s.ray.ray, [{ p: hit.obj }], { exact: true })?.on ? hit : n; } // 真的指著某個人：就是他，不要往旁邊找。只有這一步要點的證件、單子、印章例外：它們在人前面，手指差一點點還是要點它
  if (want) { const w = probe(s, L, x, y, want), near = w ? null : ring(fat ? 3 : 2, (a, b) => probe(s, L, a, b, want)); if (w && !(want === 'customer' && /^(stamp|reject_stamp)$/.test(hit?.id))) return w; /* 客人站在章的後面：直接點章就是要拿章 */ if (near && !(hit?.obj.geometry && near.obj.geometry && off(s, hit, x, y) < off(s, near, x, y))) return near; } // 手指正中別的東西（單子和證件擺在一起）：點哪個就是哪個
  if (fat && hit?.id === 'mic') { const n = ring(EASY, (a, b) => { const h = probe(s, L, a, b); return h && /stamp$/.test(h.id) && h.obj.geometry && off(s, h, x, y) < 16 ? h : null; }); if (n) return n; } // 麥克風的桿子就在印章旁邊：手指離印章中心不到 16px，就是要點印章，不是要廣播
  return hit ?? (fat ? ring(EASY, (a, b) => { const h = probe(s, L, a, b); return h && !STRICT.test(h.id) && !hidden(s, h, a, b) ? h : null; }) : null);
}
