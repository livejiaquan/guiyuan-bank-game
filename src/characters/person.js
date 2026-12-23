import * as THREE from 'three';
import { featurePatch, featurePrint, getFaceAtlas, makeStampMaterial } from './faces.js';
import { facePatch } from './head.js';
import { resolveLook } from './looks.js';
import { buildActionProps, buildModel, joint, makeParts, HIP_Y, SHOULDER_Y, UPPER_ARM, LOWER_ARM } from './model.js';
import { ACTIONS, GAITS, actionExpressions, blendPose, freeArm, locomote, rest, samplePose, sittingDrop } from './motion.js';

export { ARCHETYPES } from './looks.js';

const BLEND_TIME = 0.2;
const HIT_TIME = 1.5;
const DOWN = new THREE.Vector3(0, -1, 0);
const MAX_YAW = THREE.MathUtils.degToRad(70);
const MAX_PITCH = THREE.MathUtils.degToRad(30);
const clamp = THREE.MathUtils.clamp;
const supportedActions = new Set([...ACTIONS, 'sit']);
const CLOSED_EYES = new Set(['happy', 'dizzy', 'crying', 'sleepy']);
// 可以被額外轉動、彈動的部位（給 hit() 之類的反應用）
const RIG_PARTS = ['head', 'torso', 'hips', 'armL', 'armR', 'legL', 'legR'];
const SPRING = 130;
const DAMPING = 8;
const euler = new THREE.Euler();
const HANGING = ['umbrella', 'bag', 'sack', 'drink'];
const quat = new THREE.Quaternion();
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
    this._fromPose = { ...rest };
    this._nextPose = { ...rest };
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
    this._segment = new THREE.Vector3();
    this._stamps = [];
    this._stampIndex = 0;
    this._castShadow = true;
    this._walk = { phase: this._phase, half: 0, side: 0, weight: 0, run: false, stance: 0.62 };
    this._speed = 0;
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
    this._pose.lift = this._pose.sway = 0;
    this._applyLimbs(this._pose);
    Object.assign(this._fromPose, this._pose);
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

  setMouth(open) {
    this._mouthOpen = Number.isFinite(open) ? clamp(open, 0, 1) : 0;
    this._applyMouth();
  }

  setAction(name) {
    if (name === this._action || !supportedActions.has(name)) return;
    Object.assign(this._fromPose, this._pose);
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
    if (this._look.headwear === 'wig') this._parts.loosePiece('headwear').bone.rotation.set(0.05, 0.4, -0.13);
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

  stampFace(text = '退件', color = '#d9141a') {
    if (this._disposed) return;
    if (this._stamps.length === 3) this._disposeStamp(this._stamps.shift());
    const index = this._stampIndex++;
    const slot = index % 3;
    const material = makeStampMaterial(String(text), color, index);
    const masked = this._look.accessories.has('mask');
    const patch = facePatch([-0.037, 0.037, 0][slot], [0.045, 0.035, masked ? 0.063 : -0.066][slot],
      0.061, 0.057, [0.24, -0.29, 0.13][slot], 0.006 + slot * 0.001);
    const stamp = this._parts.mesh(this._model.head, patch, material, 0, 0, 0, 1, 1, 1);
    stamp.castShadow = this._castShadow;
    this._stamps.push(stamp);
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
  }

  getHeadPosition(target = new THREE.Vector3()) {
    return this._model.head.getWorldPosition(target);
  }

  _refreshFace() {
    const expression = this._hitAge < HIT_TIME ? 'dizzy' : this._actionExpression ?? this._expression;
    this._face = this._atlas.expressions.get(expression);
    this._model.eyes.geometry = this._face.eyes;
    this._applyMouth();
  }

  _applyMouth() {
    const open = Math.max(this._mouthOpen, this._actionMouth);
    const talking = open > 0.025;
    this._model.mouth.geometry = talking
      ? this._atlas.talkMouths[Math.round(open * (this._atlas.talkMouths.length - 1))]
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

  _applyArm(arm, side, x, y, z) {
    const { upper, lower, hand } = arm;
    const ray = this._armRay.set(x, y, z).sub(upper.position);
    const extra = this._rigSum(side < 0 ? 'armL' : 'armR');
    if (extra) ray.applyEuler(euler.set(extra.x, extra.y, extra.z));
    const reach = ray.length();
    if (reach < 1e-5) ray.set(0, -1, 0);
    else ray.multiplyScalar(1 / reach);
    const distance = clamp(reach, 0.006, UPPER_ARM + LOWER_ARM - 0.001);
    const along = (UPPER_ARM ** 2 - LOWER_ARM ** 2 + distance ** 2) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, UPPER_ARM ** 2 - along ** 2));
    // Solve the elbow from two limb lengths, bending down and outward.
    const pole = this._elbowPole.set(side * 0.60, -0.85, -0.32);
    pole.addScaledVector(ray, -ray.dot(pole));
    if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1).addScaledVector(ray, -ray.z);
    pole.normalize();
    lower.position.copy(upper.position).addScaledVector(ray, along).addScaledVector(pole, bend);
    hand.position.copy(upper.position).addScaledVector(ray, distance);
    upper.quaternion.setFromUnitVectors(DOWN, this._segment.subVectors(lower.position, upper.position).normalize());
    lower.quaternion.setFromUnitVectors(DOWN, this._segment.subVectors(hand.position, lower.position).normalize());
  }

  _applyLimbs(pose) {
    const { arms, legs, phone } = this._model;
    arms[0].upper.position.y = arms[1].upper.position.y = SHOULDER_Y + pose.shoulder;
    this._applyArm(arms[0], -1, pose.lx, pose.ly, pose.lz);
    this._applyArm(arms[1], 1, pose.rx, pose.ry, pose.rz);
    arms[1].thumb.position.y = -0.023 + pose.scroll * 0.013 * pose.phone;
    const wristPitch = pose.palmX + pose.slap * Math.PI / 2;
    arms[0].hand.rotation.set(wristPitch, 0, pose.leftPalmZ);
    arms[1].hand.rotation.set(wristPitch + pose.rightPalmX - pose.phone * 0.28,
      -pose.ear * 1.25, pose.rightPalmZ - pose.ear * 0.25);
    const finger = arms[1].finger;
    finger.visible = pose.point + pose.pick > 0.35;
    finger.position.y = -0.080 * pose.point + 0.026 * pose.pick;
    finger.position.z = 0.065 * pose.point + 0.021 * pose.pick;
    finger.rotation.x = pose.point * Math.PI / 2 - pose.pick * 0.60;
    phone.visible = pose.phone > 0.4 && !this._lost.has('phone');
    phone.rotation.x = -0.28 - (1 - pose.ear) * 0.26 + pose.filming * 0.74;
    phone.scale.setScalar(1 + pose.filming * 0.26);
    for (let i = 0; i < legs.length; i++) {
      const { leg, knee, ankle } = legs[i];
      const extra = this._rigSum(i === 0 ? 'legL' : 'legR');
      leg.rotation.set((i === 0 ? pose.leftLeg : pose.rightLeg) + (extra?.x ?? 0), extra?.y ?? 0,
        pose.spread * (i === 0 ? -1 : 1) + (i === 0 ? pose.leftSide : pose.rightSide) + (extra?.z ?? 0));
      knee.rotation.x = i === 0 ? pose.leftKnee : pose.rightKnee;
      // 走路時腳掌貼平地面，再加上離地那一下的勾腳
      ankle.rotation.x = -(leg.rotation.x + knee.rotation.x) * (0.78 + 0.22 * pose.flat)
        + (i === 0 ? pose.leftFoot : pose.rightFoot);
    }
  }

  _applyActionProps(pose) {
    const { watch, pen, snack, key, cup, recordingScreen, salute, ticket, carry } = this._actionProps;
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
    let yaw = pose.turn;
    let pitch = pose.nod - this._look.lean * 0.62;
    if (this._hasTarget) {
      const direction = head.parent.worldToLocal(this._aim.copy(this._target)).sub(head.position);
      const horizontal = Math.hypot(direction.x, direction.z);
      if (direction.lengthSq() > 1e-9) {
        yaw += Math.atan2(direction.x, direction.z);
        pitch -= Math.atan2(direction.y, horizontal);
      }
    }
    const follow = 1 - Math.exp(-dt * 16);
    this._yaw += (clamp(yaw, -MAX_YAW, MAX_YAW) - this._yaw) * follow;
    this._pitch += (clamp(pitch, -MAX_PITCH, MAX_PITCH) - this._pitch) * follow;
    const extra = this._rigSum('head');
    head.rotation.set(this._pitch + (extra?.x ?? 0), this._yaw + (extra?.y ?? 0), pose.tilt + (extra?.z ?? 0), 'YXZ');
  }

  update(dt, t) {
    if (this._disposed || !Number.isFinite(dt) || dt < 0) return;
    this._clock += dt;
    this._actionTime += dt;
    const pose = this._pose;
    samplePose(this._nextPose, this._action, this._actionTime, t ?? this._clock, this._scaleY, this._phase, this._look);
    blendPose(pose, this._fromPose, this._nextPose, Math.min(1, this._actionTime / BLEND_TIME));
    this._measure(dt);
    const held = this._carried;
    // 存摺、公文袋拿在身體前面（那隻手有別的動作要做的時候就跟著動作）
    if ((held.has('docs') || held.has('envelope')) && freeArm(pose, 'l')) {
      pose.lx = -0.110; pose.ly = 0.150; pose.lz = 0.200;
    }
    locomote(pose, this._walk, this._look);
    this._springs(dt);

    const { hips, torso } = this._model;
    const squash = pose.flatten;
    const fall = pose.fall;
    const fallLift = -Math.sin(fall) * this._backDepth;
    // 坐著時屁股剛好在椅面上：sitHeight 是椅面離地多高（沒設就用模型自己的坐高）
    const seat = this.sitHeight ? (this.sitHeight - 0.432 * this._scaleY) * Math.min(1, pose.sit) : 0;
    this._offset.position.set(0, fallLift + seat, 0);
    this._offset.rotation.set(fall, 0, 0);
    this._visual.scale.set(this._width * (1 + squash * 0.37), this._scaleY * (1 - squash * 0.90),
      this._depth * (1 + squash * 0.55));
    hips.position.y = HIP_Y + (pose.lift - sittingDrop(pose.sit)) * (1 - squash);
    const bend = this._rigSum('torso');
    torso.rotation.set(pose.lean + (bend?.x ?? 0), pose.twist + (bend?.y ?? 0), pose.sway + (bend?.z ?? 0));
    const tip = this._rigSum('hips');
    hips.rotation.set(tip?.x ?? 0, tip?.y ?? 0, tip?.z ?? 0);
    this._applyLimbs(pose);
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
      this._offset.position.x = this._hitDirection.x * travel;
      this._offset.position.z = this._hitDirection.z * travel;
      this._offset.position.y += Math.abs(Math.sin(age * 13)) * fade * 0.10;
      torso.rotation.x += this._hitDirection.z * wobble;
      torso.rotation.z -= this._hitDirection.x * wobble;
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
    const { hips, torso, head } = this._model;
    const size = this._visual.scale;
    const [, hip, neck, top] = this._spine;
    hip.copy(hips.position);
    quat.copy(hips.quaternion).multiply(torso.quaternion);
    neck.copy(head.position).applyQuaternion(quat).add(hip);
    quat.multiply(head.quaternion);
    top.set(0, 0.135, 0).applyQuaternion(quat).add(neck);
    hip.multiply(size); neck.multiply(size); top.multiply(size);
    this._spineReady = true;
  }

  // 身體有哪一段進到 barrier 裡，就把整個人沿著反方向推出來。local 是 _offset 剛算好的矩陣
  _keepOut(local) {
    const b = this.barrier;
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
    l[12] += g[0] * wx + g[2] * wz;
    l[13] += g[4] * wx + g[6] * wz;
    l[14] += g[8] * wx + g[10] * wz;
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
    walk.weight += ((moving ? 1 : 0) - walk.weight) * (1 - Math.exp(-dt * (moving ? 9 : 7)));
    if (walk.weight < 0.004 && !moving) { walk.weight = 0; return; }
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
      const yaw = this.group.rotation.y;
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
