import * as THREE from 'three';
import { grab } from '../load.js';
import { featurePatch, featurePrint, getFaceAtlas, makeStampMaterial } from './faces.js';
import { facePatch } from './head.js';
import { resolveLook } from './looks.js';
import { buildActionProps, buildModel, joint, makeParts, HIP_Y, HEAD_Y, SHOULDER_X, SHOULDER_Y, UPPER_ARM, LOWER_ARM, THIGH, SHIN } from './model.js';
import { GAITS, actionExpressions, cutPose, freeArm, locomote, rest, samplePose, settlePose, sittingDrop, supported } from './motion.js';

export { ARCHETYPES } from './looks.js';

// 換動作時舊姿勢收掉的快慢（大約 4 / SETTLE 秒看不出來）
const SETTLE = 15;
const LEG = THIGH + SHIN;
const ANKLE_Y = HIP_Y - LEG;
const CHEST_PIVOT = 0.20; // 胸椎從腰上面多高的地方開始彎
const smooth = value => { const t = Math.min(1, Math.max(0, value)); return t * t * (3 - 2 * t); };
const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// 說話的肢體動作、站著的小動作、被打的平衡反應：整包延後載入（performance.js），載好之前照基本動作演
let acting = null, asked = null;
export function loadActing() {
  return (asked ??= grab(() => import('./performance.js'), { tries: 5 }).then(module => { acting = module; }, () => { asked = null; }));
}

const HIT_TIME = 1.5;
const DOWN = new THREE.Vector3(0, -1, 0);
const MAX_YAW = THREE.MathUtils.degToRad(70);
const MAX_PITCH = THREE.MathUtils.degToRad(30);
const clamp = THREE.MathUtils.clamp;
const CLOSED_EYES = new Set(['happy', 'dizzy', 'crying', 'sleepy']);
// 可以被額外轉動、彈動的部位（給 hit() 之類的反應用）
const RIG_PARTS = ['head', 'torso', 'hips', 'armL', 'armR', 'legL', 'legR'];
const SPRING = 130;
const DAMPING = 8;
const euler = new THREE.Euler();
const yxz = new THREE.Euler(0, 0, 0, 'YXZ');
const HANGING = ['umbrella', 'bag', 'sack', 'drink'];
const quat = new THREE.Quaternion();
const quat2 = new THREE.Quaternion();
const basis = new THREE.Matrix4();
const axisX = new THREE.Vector3(), axisY = new THREE.Vector3(), axisZ = new THREE.Vector3();
const basisQ = new THREE.Quaternion();
const matrix = new THREE.Matrix4();
const point = new THREE.Vector3();
// 手上會隨動作出現的小東西（手機、號碼牌、筆…）：被打掉之後到換下一個動作前都不再出現
const POSE_PROPS = ['phone', 'ticket', 'pen', 'snack', 'cup'];
let featureGeometry;

// 整個人最上層的節點。算完位置之後才檢查有沒有穿進擋住的東西（櫃檯），
// 所以不管是自己的動作、被打的反應還是別人疊上去的傾倒，都擋得住。
class Root extends THREE.Bone {
  updateMatrix() {
    super.updateMatrix();
    this.person?._keepOut(this.matrix);
  }
}

class Person {
  constructor(opts) {
    const look = resolveLook(opts);
    const seed = opts.seed ?? 0;
    this.group = new THREE.Group();
    this.group.name = opts.archetype ?? opts.role ?? 'customer';
    this.height = look.height;
    this.radius = 0.274 * look.width;
    this._phase = ((seed >>> 0) % 163) * 0.39;
    this._width = look.width;
    this._look = look;
    this._offset = new Root();
    this._offset.person = this;
    this.group.add(this._offset);
    this._visual = joint(this._offset);
    this._parts = makeParts();
    this._atlas = getFaceAtlas();
    const feature = look.feature && { patch: (featureGeometry ??= featurePatch()), print: featurePrint(look.feature) };
    this._model = buildModel(this._parts, this._visual, look, this._atlas, feature);
    this._pose = { ...rest };
    this._lastPose = { ...rest };
    this._nextPose = { ...rest };
    this._off = { ...rest };
    this._vel = { ...rest };
    this._cut = false;
    this._lastDt = 0;
    this._action = 'idle';
    this._actionTime = 0;
    this._clock = 0;
    this._expression = this._atlas.expressions.has(look.expression) ? look.expression : 'neutral';
    this._actionExpression = null;
    this._mouthOpen = 0;
    this._actionMouth = 0;
    this._target = new THREE.Vector3();
    this._hasTarget = false;
    this._yaw = 0;
    this._pitch = 0;
    this._hitAge = HIT_TIME;
    this._hitStrength = 0;
    this._hitDirection = new THREE.Vector3();
    this._aim = new THREE.Vector3();
    this._armRay = new THREE.Vector3();
    this._elbowPole = new THREE.Vector3();
    this._upperDir = new THREE.Vector3();
    this._segment = new THREE.Vector3();
    this._stamps = [];
    this._stampIndex = 0;
    this._castShadow = true;
    this._walk = { phase: this._phase, half: 0, side: 0, weight: 0, run: false, stance: 0.62, push: 0, bank: 0, moving: false,
      feet: [0, 1].map(() => ({ x: 0, y: 0, z: 0, pitch: 0, down: true })) };
    // 兩隻腳現在踩在哪裡（世界座標）。u 是正在跨的那一步的進度，-1 是踩著
    this._feet = [0, 1].map(() => ({ x: NaN, z: 0, yaw: 0, y: 0, pitch: 0, u: -1, tx: 0, tz: 0, from: { x: 0, z: 0, yaw: 0, y: 0, pitch: 0 }, ax: 0, ay: 0, az: 0, turn: 0, reach: 1 }));
    // 身體離開站的位置多遠（踉蹌、往前逼一步、轉身踱步），腳會自己跟著踩
    this.shift = { x: 0, z: 0, yaw: 0 };
    this._elbow = [new THREE.Vector3(), new THREE.Vector3()];
    this._handAt = [new THREE.Vector3(), new THREE.Vector3()];
    this._speed = this._pushX = this._pushZ = 0;
    this._last = new THREE.Vector3(NaN);
    this._step = new THREE.Vector3();
    this._blink = 1 + (seed % 7) * 0.5;
    this.rig = Object.fromEntries(RIG_PARTS.map(part => [part, {
      rotation: new THREE.Vector3(), // 你自己設、自己歸零的額外旋轉（弧度）
      bounce: new THREE.Vector3(),   // nudge() 推出來的彈動，會自己晃幾下停下來
      velocity: new THREE.Vector3(),
    }]));
    this._rigActive = false;
    this.sitHeight = 0;
    this._carried = new Set();
    this._lost = new Set();
    this._dropped = [];
    this._bare = false;
    // 擋住這個人的東西：{ x, z, d, top }。x、z 是水平的單位方向（指向擋住的那一邊），
    // 世界座標裡 x·X + z·Z > d 而且高度低於 top 的地方是實心的（例：櫃檯 { x: 0, z: 1, d: -0.55, top: 1.11 }）。
    // 身體任何一段要進去時，整個人會被往回推。沒有就設 null。
    this.barrier = null;
    this._spine = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    this._spineReady = false;
    this._rigOut = Object.fromEntries(RIG_PARTS.map(part => [part, new THREE.Vector3()]));

    // 綁骨架時手腳都是直的；綁完才擺成站姿
    const bounds = new THREE.Box3().setFromObject(this._visual, true);
    this._parts.mergeRigid(this._model.phone);
    this._body = this._parts.buildBody(this._visual, bounds);
    this._parts.showPiece(this._body, 'under', false);
    samplePose(this._pose, 'idle', 0, 0, 1, this._phase, look);
    this._pose.lift = this._pose.sway = this._pose.shoulder = this._pose.chX = 0;
    this._applyLimbs(this._pose);
    for (const key in this._off) this._off[key] = this._vel[key] = 0;
    this._actionProps = buildActionProps(this._parts, this._model, look);
    this._scaleY = look.height / bounds.max.y;
    this._depth = 0.92 + look.width * 0.08;
    this._backDepth = -bounds.min.z * this._depth;
    this._visual.scale.set(look.width, this._scaleY, this._depth);
    this._stars = joint(this._model.head);
    for (let i = 0; i < 3; i++) {
      this._parts.dynamicMesh(this._stars, 'star', i === 1 ? '#ffc94b' : '#ffe788', 0, 0, 0, 0.050, 0.050);
    }
    this._stars.visible = false;
    this._refreshFace();
  }

  setExpression(name) {
    if (name === 'talk' || !this._atlas.expressions.has(name)) return;
    this._expression = name;
    this._actionExpression = null;
    this._refreshFace();
  }

  // ---- 說話 ----
  // 開口：身體照情緒動起來。mood：furious angry complain plead smug polite scared whisper cheerful neutral；
  // seconds 講多久、text 台詞、target 看著誰（座標、另一個 person，或有 position 的東西；沒給就照原本看的方向）
  speak({ mood = 'neutral', seconds, text = '', target = null, first } = {}) { // first：第一招用哪個手勢
    if (this._disposed) return;
    loadActing();
    this._talk = { mood, seconds: seconds > 0 ? seconds : Math.max(1.2, text.length * 0.2), text: String(text ?? ''), target, first, t: 0, heard: this._talk?.t < 0.3 ? this._talk.heard : null };
  }
  // 講完或被打斷：手收回來
  hush() { if (this._talk) this._talk.over = true; }
  // 這句話的錄音開始播了（voice.js 呼叫）：動作的重音對準聲音的重音。沒有先 speak() 的話，照現在的表情自己演
  hear(buffer) {
    if (this._disposed) return;
    if (!this._talk || this._talk.over || this._talk.heard) this.speak({ mood: null, seconds: buffer?.duration });
    this._talk.heard = { buffer, at: this._talk.t };
  }
  sync(t) { const k = this._talk; if (k?.heard && !k.over) k.t = Math.max(k.t, k.heard.at + t); }
  // ---- 被打的反應（mayhem/bodies.js 呼叫）----
  // 站得住的：踉蹌、扶一下、站穩瞪回去。dir 世界方向、S 力道 0～1、type flinch｜stagger｜hop。演技還沒載好回 false，那邊用自己的舊做法
  // room：{ far 能退多遠, grab 可以扶的地方（世界座標）, bump 被擋住 }，bodies.js 先算好
  reel(type, dir, S, zone, room) {
    if (!acting || this._pose.sit > 0.3) return false;
    const y = this.group.rotation.y, c = Math.cos(y), s = Math.sin(y);
    acting.startReel(this, type, dir.x * c - dir.z * s, dir.x * s + dir.z * c, S, zone, room);
    return true;
  }
  // 倒下去的：state 見 performance.js 的 fall()，每格更新；null 是起來了。回傳整個人該傾斜幾度
  tumble(state) {
    if (!acting) return null;
    if (!state !== !this._fall) { this._cut = true; if (state) { this._reel = this._lame = null; if (this._talk) this._talk.over = true; } }
    this._fall = state;
    return state ? acting.fallTilt(state) : 0;
  }
  floorY(...args) { return acting.floorY(this, ...args); }
  // 現在在演什麼（展示頁用）
  get doing() { return this._fall ? '倒地' : this._reel ? this._reel.type : this._show?.name ?? this._habit?.name ?? ''; }

  setMouth(open) {
    this._mouthAt = this._clock;
    this._mouthOpen = Number.isFinite(open) ? clamp(open, 0, 1) : 0;
    this._applyMouth();
  }

  setAction(name) {
    if (name === this._action || !supported.has(name)) return;
    this._cut = true;
    this._lost.clear();
    this._action = name;
    this._actionTime = 0;
    this._actionExpression = actionExpressions.get(name) ?? null;
    this._refreshFace();
  }

  setShadow(cast) {
    this._castShadow = cast;
    this.group.traverse(node => {
      if (node.isMesh) node.castShadow = cast;
    });
  }

  lookAt(worldVec3) {
    this._hasTarget = worldVec3 != null;
    if (this._hasTarget) this._target.copy(worldVec3);
  }

  hit(dirVec3, strength = 1) {
    // 這一下實際多重（紙片輕、印章重）由 mayhem/bodies.js 先算好放在 hitScale，用一次就清掉
    if (this.hitScale !== undefined) { strength *= this.hitScale; this.hitScale = undefined; }
    if (this._disposed || !Number.isFinite(strength) || strength <= 0) return;
    this._hitStrength = clamp(strength, 0, 3);
    this._hitAge = 0;
    this.group.updateWorldMatrix(true, false);
    this._aim.setFromMatrixPosition(this.group.matrixWorld).add(dirVec3);
    this.group.worldToLocal(this._aim);
    this._hitDirection.set(this._aim.x, 0, this._aim.z);
    if (this._hitDirection.lengthSq() < 1e-7) this._hitDirection.set(0, 0, -1);
    this._hitDirection.normalize();
    this._stars.visible = true;
    this._orbitStars();
    this._refreshFace();
  }

  // 讓某個部位彈一下：part 是 head、torso、hips、armL、armR、legL、legR；x、y、z 是角速度（弧度／秒）
  nudge(part, x = 0, y = 0, z = 0) {
    const joint = this.rig[part];
    if (!joint || this._disposed) return;
    joint.velocity.x += x; joint.velocity.y += y; joint.velocity.z += z;
    this._rigActive = true;
  }

  // 手上拿東西：docs 存摺夾憑條、envelope 公文袋、umbrella 雨傘、bag 環保袋（以上左手）、sack 零錢袋、drink 手搖飲（右手）。
  // on = false 收起來（放到櫃檯上、被打掉）
  carry(name, on = true) {
    const prop = this._actionProps.carry[name];
    if (!prop) return;
    prop.visible = on;
    on ? this._carried.add(name) : this._carried.delete(name);
  }
  has(accessory) { return this._look.accessories.has(accessory); }
  // carry() 拿著的東西現在是不是還在手上
  holding(name) { return this._carried.has(name); }
  // 手的位置（世界座標）。side：1 右手、-1 左手。接住丟過來的東西時，東西就擺在這裡
  getHandPosition(target = new THREE.Vector3(), side = 1) {
    return this._model.arms[side < 0 ? 0 : 1].hand.getWorldPosition(target);
  }

  // 現在頭上戴的：'cap' 帽子、'helmet' 安全帽、'wig' 假髮；沒有（或已經被打掉）是 null
  get headwear() { return this._bare ? null : this._look.headwear ?? null; }

  // 頭上那頂被打飛：頭上的消失，露出底下的頭（帽子、安全帽底下是頭髮，假髮底下是地中海）。
  // 回傳一個一模一樣的 Mesh（沒有掛在任何東西底下，位置、角度、大小就是還在頭上的樣子，原點在帽子底部中間），
  // 拿去丟就好；userData.headwear 是哪一種。本來就沒戴或已經掉了回 null。
  // 幾何是這個人的，他被 dispose() 時一起收掉，不要自己 dispose。
  detachHeadwear() {
    const type = this.headwear;
    if (!type || this._disposed) return null;
    const loose = this._parts.loosePiece('headwear');
    if (!loose) return null;
    this._bare = true;
    this._parts.showPiece(this._body, 'headwear', false);
    this._parts.showPiece(this._body, 'under', true);
    const mesh = new THREE.Mesh(loose.geometry, this._body.material);
    loose.bone.updateWorldMatrix(true, false);
    matrix.makeTranslation(loose.offset.x, loose.offset.y, loose.offset.z).premultiply(loose.bone.matrixWorld);
    matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = this._castShadow;
    mesh.name = type;
    mesh.userData.headwear = type;
    return mesh;
  }

  // 把被打掉的那一頂戴回去（撿回來、換場景）。真的有戴回去回 true
  attachHeadwear() {
    if (!this._bare || this._disposed) return false;
    this._bare = false;
    this._parts.showPiece(this._body, 'under', false);
    this._parts.showPiece(this._body, 'headwear', true);
    // 假髮自己戴回去會歪一點
    if (this._look.headwear === 'wig') (this._hairWas?.[1] ?? this._parts.loosePiece('headwear').bone.rotation).set(0.05, 0.4, -0.13); // 額頭有章：先不蓋住
    return true;
  }

  // 手上的東西全部掉出來：carry() 拿著的那些，加上這個動作正拿在手上的手機、號碼牌、筆、零食、杯子。
  // 手上的會消失，回傳各自一模一樣的 Mesh 陣列（沒有掛在任何東西底下，位置、角度、大小就是還在手上的樣子，
  // 原點在底部中間、最薄的那一面朝下，放在地上是平的）；userData.carry 是名字。沒東西回空陣列。
  // carry() 拿著的要用 carry(名字, true) 或 restoreCarried() 才會回到手上；手機那幾種換下一個動作就會再拿出來。
  dropCarried() {
    const out = [];
    if (this._disposed) return out;
    this.group.updateWorldMatrix(true, true);
    const { carry } = this._actionProps;
    for (const name of [...this._carried]) {
      const mesh = this._loose(name, carry[name]);
      this.carry(name, false);
      if (!mesh) continue;
      this._dropped.push(name);
      out.push(mesh);
    }
    for (const name of POSE_PROPS) {
      const prop = name === 'phone' ? this._model.phone : this._actionProps[name];
      if (!prop?.visible || this._lost.has(name)) continue;
      const mesh = this._loose(name, prop);
      this._lost.add(name);
      prop.visible = false;
      if (mesh) out.push(mesh);
    }
    return out;
  }

  // 剛剛掉的東西全部回到手上
  restoreCarried() {
    for (const name of this._dropped) this.carry(name, true);
    this._dropped.length = 0;
    this._lost.clear();
  }

  _loose(name, prop) {
    const source = prop?.children.find(child => child.isMesh);
    if (!source) return null;
    let loose = (this._looseProps ??= new Map()).get(name);
    if (!loose) {
      // 最薄的那個方向轉成朝上，原點移到底部中間
      source.geometry.computeBoundingBox();
      const size = source.geometry.boundingBox.getSize(point);
      const flat = new THREE.Matrix4();
      if (size.x < size.y && size.x <= size.z) flat.makeRotationZ(Math.PI / 2);
      else if (size.z < size.y) flat.makeRotationX(-Math.PI / 2);
      const geometry = source.geometry.clone().applyMatrix4(flat);
      geometry.computeBoundingBox();
      const box = geometry.boundingBox;
      const shift = new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
      geometry.applyMatrix4(shift);
      loose = { geometry, back: shift.multiply(flat).invert() };
      this._looseProps.set(name, loose);
    }
    const mesh = new THREE.Mesh(loose.geometry, source.material);
    matrix.multiplyMatrices(source.matrixWorld, loose.back).decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.castShadow = this._castShadow;
    mesh.name = name;
    mesh.userData.carry = name;
    return mesh;
  }

  // 現在走多快（公尺／秒），依實際移動量出來
  get speed() { return this._speed; }
  get action() { return this._action; }
  // 走路風格的名字（motion.js 的 GAITS）
  get gait() { return this._look.gait ?? 'normal'; }

  // big：蓋一個大的橫方框，整個額頭都是；瀏海（假髮）被推到後面，字才不會被頭髮、眼鏡擋住
  stampFace(text = '退件', color = '#d9141a', big = false) {
    if (this._disposed) return;
    if (this._stamps.length === 3) this._disposeStamp(this._stamps.shift());
    const index = this._stampIndex++;
    const slot = index % 3;
    const material = makeStampMaterial(String(text), color, index, big);
    const masked = this._look.accessories.has('mask');
    const patch = big ? facePatch([0, -0.006, 0.007][slot], [0.073, 0.075, 0.071][slot], 0.114, 0.062, [0.07, -0.11, 0.02][slot], 0.004 + slot * 0.001) : facePatch([-0.037, 0.037, 0][slot], [0.045, 0.035, masked ? 0.063 : -0.066][slot],
      0.061, 0.057, [0.24, -0.29, 0.13][slot], 0.006 + slot * 0.001);
    const stamp = this._parts.mesh(this._model.head, patch, material, 0, 0, 0, 1, 1, 1);
    stamp.castShadow = this._castShadow;
    stamp.userData.big = big;
    this._stamps.push(stamp);
    if (big) this._pushHair(true);
  }

  // 頭髮往後推，露出額頭；擦掉的時候順手撥回來
  _pushHair(on) {
    const hair = this._model.head.userData.hair;
    if (!hair || !on === !this._hairWas) return;
    if (on) { this._hairWas = [hair.position.clone(), hair.rotation.clone()]; hair.rotation.set(-0.72, 0, 0); hair.position.set(0, 0.014, -0.006); }
    else { hair.position.copy(this._hairWas[0]); hair.rotation.copy(this._hairWas[1]); this._hairWas = null; }
  }

  _disposeStamp(stamp) {
    stamp.removeFromParent();
    stamp.geometry.dispose();
    stamp.material.map.dispose();
    stamp.material.dispose();
  }

  clearStamps() {
    for (const stamp of this._stamps) this._disposeStamp(stamp);
    this._stamps.length = 0;
    this._stampIndex = 0;
    this._pushHair(false);
  }

  getHeadPosition(target = new THREE.Vector3()) {
    return this._model.head.getWorldPosition(target);
  }

  _refreshFace() {
    const expression = this._hitAge < HIT_TIME * (this._reel ? 0.3 : 1) ? 'dizzy' : this._face2 ?? this._actionExpression ?? this._expression;
    this._face = this._atlas.expressions.get(expression);
    this._mad = expression === 'furious' || expression === 'angry';
    this._model.eyes.geometry = this._face.eyes;
    this._applyMouth();
  }

  _applyMouth() {
    const open = Math.max(this._mouthOpen, this._actionMouth);
    const talking = open > 0.025;
    this._model.mouth.geometry = talking
      ? this._atlas[this._mad ? 'shoutMouths' : 'talkMouths'][Math.round(open * 23)]
      : this._face.mouth;
  }

  _orbitStars() {
    const age = this._hitAge;
    for (const [i, star] of this._stars.children.entries()) {
      const angle = i * Math.PI * 2 / 3 + age * 8;
      star.position.set(0.154 * Math.cos(angle), 0.154 + 0.024 * Math.cos(angle * 2), 0.138 * Math.sin(angle));
      star.rotation.set(0, Math.sin(angle) * 0.65, -angle);
    }
  }

  _applyArm(i, pose, dt) {
    const side = i ? 1 : -1, k = i ? 'r' : 'l';
    const { upper, lower, hand } = this._model.arms[i];
    const target = this._armRay.set(pose[k + 'x'], pose[k + 'y'], pose[k + 'z']);
    // 手舉高、往前伸的時候肩膀跟著抬、跟著往前
    upper.position.set(side * SHOULDER_X, SHOULDER_Y + pose.shoulder + pose[k + 'Sh'] + 0.014 * smooth((target.y - 0.42) / 0.45),
      0.035 * smooth((target.z - 0.22) / 0.3));
    acting?.aimNow(this, i, target, upper.position, dt); // 指人：用這一格的身體方向重新瞄準
    if (this._desk) this._liftHand(target);
    // 手再快也有極限（每秒 9 公尺，差不多是出拳）
    const was = this._handAt[i];
    if (dt > 0 && was.lengthSq()) { const d = target.distanceTo(was), most = 9 * dt; if (d > most) target.lerpVectors(was, target, most / d); }
    was.copy(target);
    const ray = target.sub(upper.position);
    // 手從肩膀旁邊經過時從外側繞，不穿過肩膀（太近的話手臂會一格之內整隻翻面）
    const tight = 0.017 - ray.y ** 2 - ray.z ** 2;
    if (tight > 0) ray.x = side * Math.max(side * ray.x, Math.sqrt(tight));
    const extra = this._rigSum(side < 0 ? 'armL' : 'armR');
    if (extra) ray.applyEuler(euler.set(extra.x, extra.y, extra.z));
    const reach = ray.length();
    if (reach < 1e-5) ray.set(0, -1, 0);
    else ray.multiplyScalar(1 / reach);
    const distance = clamp(reach, 0.12, UPPER_ARM + LOWER_ARM - 0.001);
    const along = (UPPER_ARM ** 2 - LOWER_ARM ** 2 + distance ** 2) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, UPPER_ARM ** 2 - along ** 2));
    // Solve the elbow from two limb lengths, bending down and outward.
    const out = pose[k + 'Pole'];
    const pole = this._elbowPole.set(side * (0.60 + out), -0.85 + 0.75 * out, -0.32 - 0.25 * out);
    // 手肘比手慢一拍
    const slow = this._elbow[i];
    if (dt > 0 && slow.lengthSq()) pole.lerp(slow, Math.exp(-dt * 16));
    slow.copy(pole);
    // 手剛好伸往手肘要去的方向時，手肘改往後彎，不然會左右翻
    pole.z -= 0.9 * smooth((ray.dot(pole) / pole.length() - 0.72) / 0.22) * pole.length();
    pole.addScaledVector(ray, -ray.dot(pole));
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1).addScaledVector(ray, -ray.z);
    pole.normalize();
    lower.position.copy(upper.position).addScaledVector(ray, along).addScaledVector(pole, bend);
    hand.position.copy(upper.position).addScaledVector(ray, distance);
    const over = this._upperDir.subVectors(lower.position, upper.position).normalize();
    upper.quaternion.setFromUnitVectors(DOWN, over);
    const fore = this._segment.subVectors(hand.position, lower.position).normalize();
    // 前臂從上臂接著彎過去，不各自從垂下的方向算：各算各的會差一個扭轉，手往外攤、躺在地上時手肘會縮成一點，像斷掉
    lower.quaternion.setFromUnitVectors(over, fore).multiply(upper.quaternion);

    // 手腕：照舊的動作給的是絕對角度；W 是跟著前臂走的程度（虎口朝手肘彎的那一邊，再翻掌、再彎）
    const legacy = pose.palmX + pose.slap * Math.PI / 2;
    if (i) quat.setFromEuler(euler.set(legacy + pose.rightPalmX - pose.phone * 0.28, -pose.ear * 1.25, pose.rightPalmZ - pose.ear * 0.25));
    else quat.setFromEuler(euler.set(legacy, 0, pose.leftPalmZ));
    const w = clamp(pose[k + 'W'], 0, 1);
    if (w > 0.002) {
      // 指人：食指對著目標，不一定跟前臂同一直線（performance.js 的 aim）
      const at = this._pointAt;
      if (at && at.i === i && at.k > 0) fore.lerp(at.dir, at.k).normalize();
      axisY.copy(fore).negate();
      axisX.copy(pole).addScaledVector(fore, -fore.dot(pole));
      if (axisX.lengthSq() < 1e-6) axisX.set(side, 0, 0);
      axisX.normalize().multiplyScalar(side);
      axisZ.crossVectors(axisX, axisY).normalize();
      quat2.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ))
        .multiply(basisQ.setFromEuler(yxz.set(pose[k + 'Flex'], side * pose[k + 'Turn'], 0)));
      quat.slerp(quat2, w);
    }
    // 手腕再比手慢半拍
    if (dt > 0 && w > 0.5) hand.quaternion.slerp(quat, 1 - Math.exp(-dt * 34));
    else hand.quaternion.copy(quat);
    this._applyHand(this._model.arms[i], side, pose[k + 'Curl'], Math.max(pose[k + 'Index'], i ? Math.max(pose.point, pose.pick) : 0), pose, i);
  }

  // 手指：curl 0 張開、1 握拳；index 1 是食指伸直（指人）
  _applyHand(arm, side, curl, index, pose, i) {
    if (i) curl = Math.max(curl, 0.95 * Math.max(pose.point, pose.pick), 0.5 * pose.phone, 0.45 * Math.max(pose.pen, pose.snack, pose.cup));
    else curl = Math.max(curl, 0.55 * Math.max(pose.ticket, pose.book));
    curl = clamp(curl, -0.15, 1);
    const { thumb, index: finger, rest: others } = arm;
    others.base.rotation.set(curl * 1.55, 0, 0);
    others.tip.rotation.x = curl * 1.75;
    const own = curl * (1 - clamp(index, 0, 1));
    finger.base.rotation.set(own * 1.50 + 0.04 * index, 0, -side * 0.10 * (1 - curl));
    finger.tip.rotation.x = own * 1.70;
    thumb.rotation.set(0.75 * Math.max(0, curl), 0, side * (0.95 * Math.max(0, curl - 0.2) - 0.25 * (1 - curl)));
    if (i) thumb.position.y = -0.026 + pose.scroll * 0.013 * pose.phone;
  }

  // 手伸到櫃檯那邊時不穿過檯面：手（世界座標）低於檯面就抬到檯面上。_desk 是站在櫃檯前時胸口那根骨頭的反矩陣
  _liftHand(target) {
    const b = this.barrier, at = axisX.copy(target).applyMatrix4(this._model.chest.matrixWorld);
    const inside = b.x * at.x + b.z * at.z - b.d;
    if (inside < -0.25) return;
    const floor = b.top + 0.035 - Math.max(0, -inside) * 4; // 還沒到檯邊就開始抬，不會到了才彈上去
    if (at.y < floor) { at.y = floor; target.copy(at.applyMatrix4(this._desk)); }
  }

  _applyLimbs(pose, dt = 0) {
    const { chest, phone, legs } = this._model;
    const near = this.barrier && !pose.sit && this._feet[0].x === this._feet[0].x
      && this.barrier.x * this._last.x + this.barrier.z * this._last.z > this.barrier.d - 0.95;
    if (near) {
      this.group.updateMatrixWorld();
      this._desk = (this._deskMatrix ??= new THREE.Matrix4()).copy(chest.matrixWorld).invert();
    } else this._desk = null;
    this._applyArm(0, pose, dt);
    this._applyArm(1, pose, dt);
    phone.visible = pose.phone > 0.4 && !this._lost.has('phone');
    phone.rotation.x = -0.28 - (1 - pose.ear) * 0.26 + pose.filming * 0.74;
    phone.scale.setScalar(1 + pose.filming * 0.26);
    this._legs(legs, pose, dt);
  }

  // 腿：先決定兩隻腳踩在世界的哪裡，再從髖部解大腿和膝蓋的角度。踩著的腳不跟著身體滑，
  // 身體移開太多、轉身、被推，就換一隻腳跨過去。坐著、跳舞、躺平（free）照姿勢裡的角度擺。
  _legs(legs, pose, dt) {
    const { hips } = this._model, walk = this._walk, feet = this._feet;
    const sx = this._width, sz = this._depth;
    const free = clamp(Math.max(pose.free, pose.sit, pose.fall ? 1 : 0, pose.flatten), 0, 1);
    const gx = this._last.x, gz = this._last.z, yaw = this.group.rotation.y, B = this.shift;
    const placed = gx === gx;
    const cos = Math.cos(yaw), sin = Math.sin(yaw), face = yaw + B.yaw, bc = Math.cos(B.yaw), bs = Math.sin(B.yaw);
    for (let i = 0; i < 2 && placed; i++) {
      const side = i ? 1 : -1, F = feet[i], W = walk.feet[i], other = feet[1 - i];
      const toe = side * (0.13 + pose.spread * 0.5) * (walk.moving ? 0.5 : 1);
      let lx, lz;
      if (walk.moving) { lx = (side * (0.066 + LEG * Math.sin(pose.spread)) + W.x) * sx; lz = W.z * sz; }
      else {
        // 站著：兩腳跟肩膀差不多寬，一腳前一腳後差一點點
        lx = side * (0.105 + LEG * Math.sin(pose.spread)) * sx; lz = side * 0.022 * Math.sin(this._phase * 3) * sz;
        [lx, lz] = [lx * bc + lz * bs + B.x + (this._lead?.x ?? 0), -lx * bs + lz * bc + B.z + (this._lead?.z ?? 0)]; // _lead：踉蹌時腳要踩到身體前面去接住
      }
      const x = gx + cos * lx + sin * lz, z = gz - sin * lx + cos * lz;
      const away = Math.hypot(F.x - x, F.z - z);
      if (!(away < 1.1) || free > 0.98) {
        F.x = F.tx = x; F.z = F.tz = z; F.yaw = face + toe; F.y = F.pitch = 0; F.u = -1;
      } else if (walk.moving) {
        F.u = -1;
        if (W.down) {
          // 踩著：釘在原地。差太多（急轉、被人擠開）才讓一點
          const slip = away - 0.15;
          if (slip > 0) { F.x += (x - F.x) * slip / away; F.z += (z - F.z) * slip / away; }
          F.y *= Math.exp(-dt * 30);
        } else {
          const keep = Math.exp(-dt * 13);
          F.x = x + (F.x - F.tx) * keep; F.z = z + (F.z - F.tz) * keep;
          F.yaw += wrap(face + toe - F.yaw) * (1 - keep);
          F.y += (W.y - F.y) * (1 - Math.exp(-dt * 40));
        }
        F.pitch += (W.pitch - F.pitch) * (1 - Math.exp(-dt * 40));
      } else {
        const twist = Math.abs(wrap(face + toe - F.yaw));
        const R = this._reel, going = R && R.t < R.run ? R.big : 0, hurry = R ? 0.62 + 0.18 * going : 1; // 被重擊：步子少而大
        if (F.u < 0 && dt > 0) {
          const settling = walk.weight > 0.05 || F.y > 0.004 || Math.abs(F.pitch) > 0.03;
          const need = away / (settling ? 0.035 : R ? 0.06 + 0.20 * going : 0.115) + twist / 0.42;
          const theirs = Math.hypot(other.x - other.tx, other.z - other.tz);
          if (F.y > 0.004 || (need > 1 && (other.u < 0 || other.u > 0.85) && (away + twist * 0.2 >= theirs - 1e-4 || other.u >= 0))) {
            F.u = 0; Object.assign(F.from, { x: F.x, z: F.z, yaw: F.yaw, y: F.y, pitch: F.pitch });
            F.high = Math.min(going ? 0.17 : 0.13, 0.03 + 0.16 * away + 0.03 * twist);
          }
        }
        if (F.u >= 0) {
          F.u = Math.min(1, F.u + dt / ((0.24 + 0.16 * Math.min(1, away)) * hurry));
          const e = smooth(F.u), f = F.from;
          F.x = f.x + (x - f.x) * e; F.z = f.z + (z - f.z) * e;
          F.yaw = f.yaw + wrap(face + toe - f.yaw) * e;
          F.y = f.y * (1 - e) + F.high * Math.sin(Math.PI * F.u);
          F.pitch = f.pitch * (1 - e) + 2.2 * F.high * Math.sin(2 * Math.PI * F.u) * (F.u < 0.5 ? 1 : 0.6);
          if (F.u >= 1) { F.u = -1; F.y = F.pitch = 0; }
        } else { F.y *= Math.exp(-dt * 30); F.pitch *= Math.exp(-dt * 20); }
      }
      F.tx = x; F.tz = z;
      const lame = this._lame; // 腿被打到，縮起來單腳跳
      const lift = lame ? (lame.i === i ? lame.y : 0) + lame.hop : 0;
      // 世界 → 模型座標（扣掉身體的偏移）
      const wx = F.x - gx, wz = F.z - gz;
      const ax = cos * wx - sin * wz - B.x - this._pushX, az = sin * wx + cos * wz - B.z - this._pushZ;
      F.turn = wrap(F.yaw - face);
      const extra = i ? pose.rightFoot : pose.leftFoot; // 點腳、踮腳
      const roll = F.pitch + extra * (1 - free);
      // 踮腳、腳跟著地的時候腳踝繞著前腳掌或腳跟轉
      const rise = roll >= 0 ? 0.11 * Math.sin(roll) - 0.10 * (1 - Math.cos(roll)) : 0.06 * Math.sin(-roll) - 0.10 * (1 - Math.cos(roll));
      const push = roll >= 0 ? 0.11 * (1 - Math.cos(roll)) + 0.10 * Math.sin(roll) : -0.06 * (1 - Math.cos(roll)) + 0.10 * Math.sin(roll);
      F.ax = (ax * bc - az * bs) / sx + Math.sin(F.turn) * push; F.az = (ax * bs + az * bc) / sz + Math.cos(F.turn) * push + (lame?.i === i ? lame.z : 0);
      F.ay = ANKLE_Y + (F.y + lift) / this._scaleY + rise; F.roll = roll;
    }
    // 腳踩得太開搆不到的時候，身體自己降低一點
    if (placed && free < 0.98) for (const F of feet) {
      if (F.u >= 0 || this._lame?.i === feet.indexOf(F)) continue;
      const i = F === feet[0] ? -1 : 1, h2 = (F.ax - pose.hipX - i * 0.089) ** 2 + (F.az - pose.hipZ) ** 2;
      const most = F.ay + Math.sqrt(Math.max(0.04, (LEG * 0.998) ** 2 - h2));
      if (hips.position.y > most) hips.position.y += (most - hips.position.y) * (1 - free);
    }
    quat.copy(hips.quaternion).invert();
    for (let i = 0; i < 2; i++) {
      const { leg, knee, ankle } = legs[i], side = i ? 1 : -1, F = feet[i];
      const extra = this._rigSum(i ? 'legR' : 'legL');
      const fa = i ? pose.rightLeg : pose.leftLeg, fk = i ? pose.rightKnee : pose.leftKnee, fb = pose.spread * side + (i ? pose.rightSide : pose.leftSide);
      let a = fa, b = fb, k = fk;
      const mix = placed ? free : 1;
      if (mix < 0.999) {
        const d = axisX.set(F.ax, F.ay, F.az);
        if (mix > 0) { // 坐下、站起來的中間：腳從踩著的地方移到坐姿的位置
          const c = THIGH + SHIN * Math.cos(fk), n = SHIN * Math.sin(fk);
          axisY.set(c * Math.sin(fb), -c * Math.cos(fb), -n);
          const ca = Math.cos(fa), sa = Math.sin(fa);
          axisY.set(axisY.x + side * 0.089, axisY.y * ca - axisY.z * sa, axisY.y * sa + axisY.z * ca).add(hips.position);
          d.lerp(axisY, mix);
        }
        d.sub(hips.position).applyQuaternion(quat); d.x -= side * 0.089;
        const far = clamp(d.length(), 0.12, LEG - 0.0005);
        k = Math.PI - Math.acos(clamp((THIGH ** 2 + SHIN ** 2 - far * far) / (2 * THIGH * SHIN), -1, 1));
        const c = THIGH + SHIN * Math.cos(k), n = SHIN * Math.sin(k);
        b = Math.asin(clamp(d.x / d.length() * far / c, -0.9, 0.9));
        a = Math.atan2(d.z, -d.y) * -1 - Math.atan2(n, c * Math.cos(b));
      }
      leg.rotation.set(a + (extra?.x ?? 0), extra?.y ?? 0, b + (extra?.z ?? 0));
      knee.rotation.x = k;
      // 腳掌貼平地面，再加上踮腳那一下；free 的時候照舊：大致朝前
      quat2.setFromEuler(euler.set(-(a + k) * 0.78 + (i ? pose.rightFoot : pose.leftFoot), 0, 0));
      if (mix < 0.999) {
        ankle.quaternion.copy(hips.quaternion).multiply(leg.quaternion).multiply(knee.quaternion).invert()
          .multiply(basisQ.setFromEuler(yxz.set(F.roll, F.turn, 0)));
        if (mix > 0) ankle.quaternion.slerp(quat2, mix);
      } else ankle.quaternion.copy(quat2);
    }
  }

  _applyActionProps(pose) {
    const { watch, pen, snack, key, cup, recordingScreen, salute, ticket, carry } = this._actionProps;
    carry.docs.visible = this._carried.has('docs') || pose.book > 0.5;
    const lost = this._lost;
    ticket.visible = pose.ticket > 0.5 && !lost.has('ticket');
    // 掛著的東西永遠垂直往下
    for (const name of HANGING) {
      const prop = carry[name];
      if (prop.visible) prop.quaternion.copy(prop.parent.getWorldQuaternion(quat).invert()).multiply(this.group.getWorldQuaternion(quat));
    }
    if (watch) watch.visible = pose.watch > 0.5;
    pen.visible = pose.pen > 0.5 && !lost.has('pen');
    snack.visible = pose.snack > 0.5 && !lost.has('snack');
    key.visible = pose.pickedUp > 0.5;
    cup.visible = pose.cup > 0.5 && !lost.has('cup');
    cup.rotation.x = pose.cupTilt;
    recordingScreen.visible = pose.filming > 0.5 && !lost.has('phone');
    salute.visible = pose.salute > 0.65;
  }

  _applyHead(pose, dt) {
    const head = this._model.head;
    let yaw = pose.turn - pose.chY;
    let pitch = pose.nod - this._look.lean * 0.62;
    head.position.set(0, HEAD_Y - 0.25 * Math.abs(pose.jut), 0.012 + pose.jut);
    const target = this._gaze ?? (this._hasTarget ? this._target : null);
    if (target) {
      yaw = pose.turn;
      const direction = head.parent.worldToLocal(this._aim.copy(target)).sub(head.position);
      const horizontal = Math.hypot(direction.x, direction.z);
      if (direction.lengthSq() > 1e-9) {
        const side = Math.atan2(direction.x, direction.z); // 在正後方時不看，免得左右甩頭
        yaw += side * smooth((Math.PI - Math.abs(side)) / 0.8);
        pitch -= Math.atan2(direction.y, horizontal);
      }
    }
    const follow = 1 - Math.exp(-dt * 16);
    this._yaw += clamp((clamp(yaw, -MAX_YAW, MAX_YAW) - this._yaw) * follow, -9 * dt, 9 * dt);
    this._pitch += (clamp(pitch, -MAX_PITCH, MAX_PITCH) - this._pitch) * follow;
    const extra = this._rigSum('head');
    head.rotation.set(this._pitch + (extra?.x ?? 0), this._yaw + (extra?.y ?? 0), pose.tilt + (extra?.z ?? 0), 'YXZ');
  }

  update(dt, t) {
    if (this._disposed || !Number.isFinite(dt) || dt < 0) return;
    this._clock += dt;
    this._actionTime += dt;
    const pose = this._pose;
    const next = this._nextPose;
    samplePose(next, acting?.baseAction(this) ?? this._action, this._actionTime, t ?? this._clock, this._scaleY, this._phase, this._look);
    this._measure(dt);
    const held = this._carried;
    // 存摺、公文袋拿在身體前面（那隻手有別的動作要做的時候就跟著動作）
    if ((held.has('docs') || held.has('envelope')) && freeArm(next, 'l')) {
      next.lx = -0.110; next.ly = 0.150; next.lz = 0.200;
    }
    locomote(next, this._walk, this._look);
    if (acting && !this._acted) this._acted = this._cut = true; // 剛載好：從站著慢慢接過去
    if (acting) acting.perform(this, next, dt, t ?? this._clock);
    else if (this._clock > 1) loadActing();
    // 上一格的樣子留著算速度；換動作的那一格把差距記下來，之後慢慢收掉
    if (this._cut) { cutPose(this._off, this._vel, pose, this._lastPose, next, this._lastDt); this._cut = false; this._easing = true; }
    Object.assign(this._lastPose, pose);
    this._lastDt = dt;
    if (this._easing) this._easing = settlePose(pose, next, this._off, this._vel, dt, this._settle ?? SETTLE);
    else Object.assign(pose, next);
    this._springs(dt);

    const { hips, torso, chest } = this._model;
    const B = this.shift;
    const squash = pose.flatten;
    const fall = pose.fall;
    const fallLift = -Math.sin(fall) * this._backDepth;
    // 坐著時屁股剛好在椅面上：sitHeight 是椅面離地多高（沒設就用模型自己的坐高）
    const seat = this.sitHeight ? (this.sitHeight - 0.432 * this._scaleY) * Math.min(1, pose.sit) : 0;
    this._offset.position.set(B.x, fallLift + seat, B.z);
    this._offset.rotation.set(fall, B.yaw, 0, 'YXZ');
    this._visual.scale.set(this._width * (1 + squash * 0.37), this._scaleY * (1 - squash * 0.90),
      this._depth * (1 + squash * 0.55));
    hips.position.set(pose.hipX, HIP_Y + (pose.lift - sittingDrop(pose.sit)) * (1 - squash) + (this._lame?.hop ?? 0) / this._scaleY, pose.hipZ);
    const bend = this._rigSum('torso');
    torso.rotation.set(pose.lean + (bend?.x ?? 0), pose.twist + (bend?.y ?? 0), pose.sway + (bend?.z ?? 0));
    const tip = this._rigSum('hips');
    hips.rotation.set(tip?.x ?? 0, pose.hipYaw + (tip?.y ?? 0), pose.hipRoll + (tip?.z ?? 0));
    chest.rotation.set(pose.chX, pose.chY, pose.chZ);
    chest.position.set(0, -CHEST_PIVOT, 0).applyQuaternion(chest.quaternion).add(axisY.set(0, CHEST_PIVOT, 0));
    if (this.barrier) this._traceSpine(); // 先算好會被櫃檯推開多少，腿才知道要往哪裡踩
    this._applyLimbs(pose, dt);
    this._applyActionProps(pose);
    if (this._actionMouth !== pose.mouth) {
      this._actionMouth = pose.mouth;
      this._applyMouth();
    }

    if (this._hitAge < HIT_TIME) {
      this._hitAge = Math.min(HIT_TIME, this._hitAge + dt);
      const age = this._hitAge;
      const fade = (1 - age / HIT_TIME) ** 2 * this._hitStrength;
      const travel = Math.sin(age / HIT_TIME * Math.PI) * fade * 0.56;
      const wobble = Math.cos(age * 27) * fade * 0.27;
      // 平衡反應（performance.js）接手的時候，身體怎麼晃由它決定，這裡只管星星
      if (!this._reel && !this._fall) {
        this._offset.position.x += this._hitDirection.x * travel;
        this._offset.position.z += this._hitDirection.z * travel;
        this._offset.position.y += Math.abs(Math.sin(age * 13)) * fade * 0.10;
        torso.rotation.x += this._hitDirection.z * wobble;
        torso.rotation.z -= this._hitDirection.x * wobble;
      }
      this._stars.visible = age < HIT_TIME;
      if (this._stars.visible) this._orbitStars();
      else this._refreshFace();
    }

    this._applyHead(pose, dt);
    // 眨眼
    this._blink -= dt;
    if (this._blink < 0) this._blink = this._model.lids.visible ? 2.2 + ((this._clock * 7.3 + this._phase) % 3.6) : 0.11;
    this._model.lids.visible = this._blink < 0.11 && !CLOSED_EYES.has(this._actionExpression ?? this._expression) && this._hitAge >= HIT_TIME;
    this._body.boundingBox = null;
    if (this.barrier) this._traceSpine();
  }

  // 腳底、髖、脖子、頭頂在 _offset 座標裡的位置（照這一格的姿勢）
  _traceSpine() {
    const { hips, torso, chest, head } = this._model;
    const size = this._visual.scale;
    const [, hip, neck, top] = this._spine;
    hip.copy(hips.position);
    quat.copy(hips.quaternion).multiply(torso.quaternion);
    neck.copy(head.position).applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(quat).add(hip);
    quat.multiply(chest.quaternion).multiply(head.quaternion);
    top.set(0, 0.135, 0).applyQuaternion(quat).add(neck);
    hip.multiply(size); neck.multiply(size); top.multiply(size);
    this._spineReady = true;
  }

  // 身體有哪一段進到 barrier 裡，就把整個人沿著反方向推出來。local 是 _offset 剛算好的矩陣
  _keepOut(local) {
    const b = this.barrier;
    this._pushX = this._pushZ = 0;
    if (!b || !this._spineReady || this._disposed) return;
    // 離得夠遠就不用算（整個人躺平也碰不到）
    const g = this.group.matrixWorld.elements;
    const l = local.elements;
    const rootX = g[0] * l[12] + g[4] * l[13] + g[8] * l[14] + g[12];
    const rootZ = g[2] * l[12] + g[6] * l[13] + g[10] * l[14] + g[14];
    if (b.x * rootX + b.z * rootZ < b.d - this.height - 0.6) return;
    const world = matrix.multiplyMatrices(this.group.matrixWorld, local);
    const R = 0.12;
    const limit = b.top + R;
    let need = 0;
    let ax = 0, ay = 0, az = 0;
    for (let i = 0; i < this._spine.length; i++) {
      point.copy(this._spine[i]).applyMatrix4(world);
      const { x, y, z } = point;
      if (i > 0 && (y < limit || ay < limit)) {
        // 這一段低於檯面的部分裡，最靠裡面的那一點
        let fa = ay < limit ? b.x * ax + b.z * az : -Infinity;
        let fb = y < limit ? b.x * x + b.z * z : -Infinity;
        if ((ay < limit) !== (y < limit)) {
          const k = (limit - ay) / (y - ay);
          const cut = b.x * (ax + (x - ax) * k) + b.z * (az + (z - az) * k);
          fa = Math.max(fa, cut); fb = Math.max(fb, cut);
        }
        need = Math.max(need, Math.max(fa, fb) + R - b.d);
      }
      ax = x; ay = y; az = z;
    }
    if (need <= 0) return;
    // 世界方向 → 上一層（group）的座標：只轉不縮放
    const wx = -b.x * need, wz = -b.z * need;
    l[12] += this._pushX = g[0] * wx + g[2] * wz;
    l[14] += this._pushZ = g[8] * wx + g[10] * wz; // 腳不跟著被推（_legs 會扣掉）
  }

  // 量這一格實際移動了多少，換算成步伐：走多快腳就邁多大，所以腳不滑
  _measure(dt) {
    const walk = this._walk;
    const step = this._step;
    this.group.getWorldPosition(step);
    const last = this._last;
    const jumped = !(last.x === last.x) || dt <= 0;
    const dx = step.x - last.x, dz = step.z - last.z;
    last.copy(step);
    let distance = jumped ? 0 : Math.hypot(dx, dz);
    if (distance > 8 * dt + 0.02) distance = 0; // 被瞬間搬到別的地方
    const speed = dt > 0 ? distance / dt : 0;
    this._speed += (speed - this._speed) * (1 - Math.exp(-dt * 12));
    walk.speed = this._speed;
    const pose = this._pose;
    const moving = this._speed > 0.12 && !pose.sit && !pose.fall && !pose.pickedUp;
    const start = moving && !walk.moving;
    walk.moving = moving;
    walk.weight += ((moving ? 1 : 0) - walk.weight) * (1 - Math.exp(-dt * (moving ? 9 : 7)));
    // 加速往前傾、煞車往後坐、轉彎往裡面靠
    const yaw = this.group.rotation.y, turn = dt > 0 && !jumped ? wrap(yaw - this._lastYaw) / dt : 0;
    this._lastYaw = yaw;
    const gain = 1 - Math.exp(-dt * 7);
    const push = clamp((this._speed - (this._slowSpeed ?? 0)) * 0.13, -0.10, 0.11);
    this._slowSpeed = (this._slowSpeed ?? 0) + (this._speed - (this._slowSpeed ?? 0)) * (1 - Math.exp(-dt * 4));
    walk.push += (push - walk.push) * gain;
    walk.bank += (clamp(turn, -3, 3) * Math.min(1.6, this._speed) * 0.034 - walk.bank) * gain;
    if (walk.weight < 0.004 && !moving) { walk.weight = 0; return; }
    // 起步：從剛好要抬腳的地方開始，先抬離前面比較遠的那隻腳
    if (start && walk.weight < 0.3) walk.phase = walk.stance - 0.02 + (this._feet[1].az < this._feet[0].az ? 0.5 : 0);
    const style = GAITS[this._look.gait] ?? GAITS.normal;
    walk.run = this._action === 'run' || this._speed > 2.6;
    // 跑步有騰空，腳踩地的時間比例比較短
    walk.stance += ((walk.run ? 0.40 : 0.62) - walk.stance) * (1 - Math.exp(-dt * 8));
    // 步幅（一隻腳踩地時身體前進多遠，世界單位）跟著速度變
    const leg = 0.777 * this._scaleY;
    const v = this._speed;
    const stride = (walk.run ? Math.min(0.95, 0.34 + 0.15 * v) : Math.min(0.74, 0.22 + 0.30 * v)) * style.stride * leg / 0.74;
    if (distance > 1e-6) {
      // 身體朝向和移動方向不一樣的時候（側身、倒退），腳往實際移動的方向邁
      const forward = (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / distance;
      const sideways = (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / distance;
      const blend = 1 - Math.exp(-dt * 14);
      walk.half += (forward * stride / 2 / this._depth - walk.half) * blend;
      walk.side += (sideways * stride / 2 / this._width - walk.side) * blend;
      walk.phase += walk.stance * distance / stride;
    }
  }

  _rigSum(part) {
    if (!this._rigActive) return null;
    const joint = this.rig[part];
    return this._rigOut[part].addVectors(joint.rotation, joint.bounce);
  }

  _springs(dt) {
    let active = false;
    for (const part of RIG_PARTS) {
      const { rotation, bounce, velocity } = this.rig[part];
      if (bounce.lengthSq() + velocity.lengthSq() > 1e-7) {
        const steps = Math.max(1, Math.ceil(dt / 0.017));
        const h = dt / steps;
        for (let k = 0; k < steps; k++) {
          velocity.addScaledVector(bounce, -SPRING * h).multiplyScalar(Math.max(0, 1 - DAMPING * h));
          bounce.addScaledVector(velocity, h);
        }
        active = true;
      } else {
        bounce.set(0, 0, 0); velocity.set(0, 0, 0);
      }
      active ||= rotation.lengthSq() > 0;
    }
    this._rigActive = active;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.clearStamps();
    this.group.removeFromParent();
    this.group.clear();
    this._body.skeleton.dispose();
    this._parts.release();
    for (const loose of this._looseProps?.values() ?? []) loose.geometry.dispose();
    this._looseProps?.clear();
    this._offset.person = null;
    this._hasTarget = false;
  }
}

export function createPerson(opts = {}) {
  return new Person(opts);
}
