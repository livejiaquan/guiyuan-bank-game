// 準星（或手指）底下是哪一個東西。
// 手指比滑鼠粗：沒點準就往旁邊找一圈（滑鼠也找，但只找現在這一步要的）；疊在一起的時候，現在這一步要的那個優先（印章被麥克風的桿子擋住也點得到印章）。
import * as THREE from 'three';

const REACH = 2.5, REACH_MAN = 2.9, REACH_COIN = 3.6; // 1 元在地上：對準了就好，不用再走近兩步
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

// 從畫面上這一點射出去，最近的是誰。only：只找這個 id
function probe(s, L, x, y, only) {
  s.ray.setFromCamera(nd.set(x, y), s.camera); s.ray.far = only === 'coin' ? REACH_COIN : REACH;
  let best = null;
  for (const h of s.ray.intersectObjects(only ? L.only ??= L.objs.filter((o) => idOf(o) === only) : L.objs, true)) {
    let o = h.object; while (o && !o.userData.interact) o = o.parent;
    if (!o || !shown(o) || (only && o.userData.interact.id !== only)) continue;
    best = { id: o.userData.interact.id, label: o.userData.interact.label, obj: o, dist: h.distance }; break;
  }
  for (const [id, p] of L.men) {
    if (only && only !== id) continue;
    const head = sphere(s.ray.ray, p.getHeadPosition(v), 0.34), body = sphere(s.ray.ray, v.copy(p.group.position).setY(1.0), 0.38);
    const dist = Math.min(head ?? 99, body ?? 99);
    if (dist < REACH_MAN && (!best || dist < best.dist)) best = { id, obj: p, dist, head: head !== null };
  }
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

// want：現在這一步要點的東西（shift.want）。fat：手指點的
export function pickAt(s, x = 0, y = 0, fat = false) {
  s.camera.updateMatrixWorld();
  const L = { objs: [...s.branch.interact, ...s.dynamic, ...(s.errand?.hits ?? []), ...(s.react.mayhem.loose?.() ?? []), ...(s.react.pranks?.objs() ?? [])], men: [['coworker', s.coworker]] };
  if (s.svc?.customer.state === 'at_window') L.men.unshift(['customer', s.svc.customer.person]);
  if (!s.bossAway && !(s.lunch.nearPantry && !s.lunch.done && !s.lunch.boxTaken)) L.men.push(['boss', s.boss]); // 在弄便當：襄理擋在前面，按 E 還是微波、吃
  if (s.errand?.npc) L.men.push(['errand', s.errand.npc.person]);
  const want = s.want; let hit = probe(s, L, x, y); if (hit && hit.id !== want && hidden(s, hit, x, y)) hit = null;
  if (hit?.id === want && want) return hit;
  const ring = (n, fn) => { for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + i * 0.4, r = fn(x + Math.cos(a) * FAT[i] * 2 / innerWidth, y + Math.sin(a) * FAT[i] * 2 / innerHeight); if (r) return r; } return null; };
  if (want) { const w = probe(s, L, x, y, want), near = w ? null : ring(fat ? 3 : 2, (a, b) => probe(s, L, a, b, want)); if (w && !(want === 'customer' && /^(stamp|reject_stamp)$/.test(hit?.id))) return w; /* 客人站在章的後面：直接點章就是要拿章 */ if (near && !(hit?.obj.geometry && near.obj.geometry && off(s, hit, x, y) < off(s, near, x, y))) return near; } // 手指正中別的東西（單子和證件擺在一起）：點哪個就是哪個
  if (fat && hit?.id === 'mic') { const n = ring(EASY, (a, b) => { const h = probe(s, L, a, b); return h && /stamp$/.test(h.id) && h.obj.geometry && off(s, h, x, y) < 16 ? h : null; }); if (n) return n; } // 麥克風的桿子就在印章旁邊：手指離印章中心不到 16px，就是要點印章，不是要廣播
  return hit ?? (fat ? ring(EASY, (a, b) => { const h = probe(s, L, a, b); return h && !STRICT.test(h.id) && !hidden(s, h, a, b) ? h : null; }) : null);
}
