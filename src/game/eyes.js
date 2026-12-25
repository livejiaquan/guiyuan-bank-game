// 鏡頭什麼時候自己帶到誰臉上：叫的人走過來、等你開口、他道謝、有人送東西來。
// 只是「請你看一下」：手指或滑鼠一動就停手，搖桿、WASD、按住 Q 也都比它大。真的轉頭在 player.js（watch）。
import * as THREE from 'three';

const NEAR = 3.4;   // 電腦：走到離窗口幾公尺才開始帶（手機畫面窄，叫了號就跟著他）
const STAY = 2.4;   // 站定之後至少看他幾秒，才帶去看證件
const BYE = 2.6;    // 辦完了，看他道謝、轉身
const EYE = 1.62;   // 跟 player.js 一樣
// 手機一個畫面裝下臉和東西，依序試：[視野, 左右留幾 px, 下面留給字幕幾 px, 頭上留給對話泡泡幾 px]
const TALL = [[78, 72, 78, 48], [78, 54, 78, 48], [83, 54, 78, 48], [83, 54, 78, 0], [88, 52, 78, 0], [88, 50, 30, 0]], WIDE = [[70, 72, 8, 0], [78, 60, 8, 0], [83, 60, 4, 0]]; // 下面至少留 30 px：貼著按鍵會點到按鍵
const v = new THREE.Vector3();

export class Eyes {
  constructor(shift) { this.s = shift; this.svc = null; this.t = 0; this.held = null; this.busy = false; }

  // 有人做了值得看的事（送橘子、鞠躬、道謝）：看他 sec 秒。給別的檔案用
  face(person, sec = 2.5) { if (person && !(this.held?.t > sec)) this.held = { person, t: sec }; }

  // 有人從畫面外推你、打你：轉過去看一眼是誰。自己在轉視角、在跑的時候不搶（player.js 的 watch 本來就讓路）
  glance(person, sec = 1.7) { // 轉過去最久要一秒，留半秒以上看清楚臉
    person.getHeadPosition(v).project(this.s.camera);
    if (v.z > 1 || Math.abs(v.x) > 0.8 || Math.abs(v.y) > 0.8) this.who = { person, t: sec };
  }

  // 手機：他的臉和下一個要點的東西，一個畫面裝得下就一起看，不用等他講完才轉。盡量少離開他的臉，不夠寬就把視野放大一點（fov）。
  // 真的裝不下（電話、長手機的點鈔機）回 null。key＝哪一位的哪一步：同一步用同一種擺法，他晃一下鏡頭不會跟著跳
  // item 可以是一個位置，也可以是好幾個（例如 [核准章, 退件章]）：全部跟臉一起裝進來
  frame(item, face, key) {
    const tall = innerWidth < innerHeight, tries = tall ? TALL : WIDE, d = this.s.branch.anchors.playerSpot, P = this.s.player.pos;
    if (Math.hypot(P.x - d.x, P.z - d.z) > 0.3) { this.fit = null; return null; } // 還沒站回位子：到了再算
    if (this.fit?.key !== key) this.fit = { key, i: 0, out: null, no: false };
    for (let i = this.fit.i; i < tries.length && !this.fit.no; i++) { const out = this.#solve(item, face, tall, ...tries[i]); if (out) { this.fit.i = i; return this.fit.out = out; } if (this.fit.out) break; }
    if (!this.fit.out) this.fit.no = true; // 剛好在邊緣的：這一步決定了就不改
    return this.fit.out;
  }
  #solve(item, face, tall, fov, mx, up, say) {
    const P = this.s.player, W = innerWidth, H = innerHeight, f = H / 2 / Math.tan(fov / 114.592), C = THREE.MathUtils.clamp;
    const L = [item].flat().map((m) => [m.x - P.pos.x, m.y - EYE, m.z - P.pos.z]), F = [face.x - P.pos.x, face.y - EYE, face.z - P.pos.z], R = 0.15 / Math.hypot(...F) * f;
    const boxI = [mx, W - mx, 48 + Math.min(120, H * 0.2), H - Math.min(178, H * 0.32) - up], boxF = [R + 6, W - R - 6, (tall ? 138 : 84) + say + R, H * 0.62]; // 上面是便利貼、下面是按鍵
    let yaw = Math.atan2(-F[0], -F[2]), pitch = Math.atan2(F[1], Math.hypot(F[0], F[2])) - (tall ? 0.14 : 0.04);
    for (let i = 0; i < 40; i++) {
      let ok = true;
      for (const q of [...L, F]) {
        const b = q === F ? boxF : boxI;
        const c = Math.cos(yaw), s = Math.sin(yaw), go = -q[0] * s - q[2] * c, cp = Math.cos(pitch), sp = Math.sin(pitch), dep = go * cp + q[1] * sp; if (dep < 0.1) return null;
        const x = W / 2 + f * (q[0] * c - q[2] * s) / dep, y = H / 2 - f * (q[1] * cp - go * sp) / dep, ex = x - C(x, b[0], b[1]), ey = y - C(y, b[2], b[3]);
        if (Math.abs(ex) > 1.5 || Math.abs(ey) > 1.5) ok = false;
        yaw -= ex / f; pitch -= ey / f;
      }
      if (ok) return { yaw, pitch, fov };
    }
    return null;
  }

  // 手機：電腦螢幕、螢幕上貼的便條字太小，拉近讓你讀 sec 秒。滑一下、換了客人就放掉
  peek(what = 'monitor', sec = 3) {
    const s = this.s, mon = s.branch.anchors.monitor.mesh; if (!s.isTouch || s.away || s.inScene || s.bail || s.react.rage?.hot) return;
    s.player.gazeT = 0; // 你自己點的：剛剛有轉過頭也照樣拉近
    const cam = s.camera, memo = what === 'memo', o = memo ? s.branch.anchors.memo : mon;
    this.zoom = { t: sec, svc: s.svc, at: o.getWorldPosition(new THREE.Vector3()), w: memo ? 0.17 : cam.aspect < 1 ? 0.35 : 0.6 }; // 直式：整台螢幕本來就快塞滿了，拉近中間有字的那一塊
  }
  #peek(dt) {
    const s = this.s, P = s.player, z = this.zoom, cam = s.camera;
    if ((z.t -= dt) <= 0 || P.gazeT > 0 || z.svc !== s.svc || s.away || s.inScene || s.bail || s.react.rage?.hot) { this.zoom = null; cam.userData.fovOverride = undefined; P.watch = null; return false; }
    this.busy = true; if (P.guideT > 0 && P.guideT < 5) { P.guideT = 0; s.lastGoalKey = null; }
    P.watch = { at: z.at, desk: null, drop: 0.02 };
    const d = cam.position.distanceTo(z.at), base = cam.aspect < 1 ? 78 : 70; // 寬度剛好塞滿畫面
    cam.userData.fovOverride = Math.min(base, Math.atan(Math.max(z.w / cam.aspect, z.w * 0.72) / 2 / d) * 114.6);
    return true;
  }

  #off() {
    const s = this.s, R = s.react.rage;
    return s.away || s.inScene || s.sceneplay?.on || s.bail || s.police?.holding || !/shift|closing/.test(s.phase) || R?.hot || s.lunch.nearPantry;
  }

  // 現在要看誰的臉；null＝隨便玩家
  #who(dt) {
    const s = this.s, svc = s.svc, touch = s.isTouch, P = s.player;
    if (svc !== this.svc) {
      const old = this.svc?.arrived ? this.svc.customer : null;
      this.svc = svc; this.t = 0; this.mine = this.seen = this.asked = false;
      if (old && touch) this.held = old.dead || old.person._fall || old.rage ? { person: null, t: 2 } : { person: old.person, t: BYE, bye: true }; // 倒在地上的：鏡頭不動就好
    }
    if (svc) {
      if (!svc.arrived) return touch || svc.customer.pos.distanceTo(s.branch.anchors.custSpot) < NEAR ? svc.customer.person : null;
      this.held = null; this.t += dt;
      if (!this.seen) { svc.customer.person.getHeadPosition(v).project(s.camera); this.seen = v.z < 1 && Math.abs(v.x) < 0.75; }
      if (this.t > 0.6 && this.seen && P.turnT < 1) this.mine = true; // 看到他了、你又自己轉開：這位就不再帶
      if (this.mine) return null;
      const ask = s.react.greet?.on, talk = s.director.cur?.person === svc.customer.person && this.t < 5;
      if (ask || svc.stepIndex > 0) this.asked = true;
      if (touch && this.asked && !ask) return null; // 打過招呼、或已經辦到下一步：不用再單獨看他。他再講話，只等那一句（shift.js 的 #hearing）
      return ask || this.t < (touch ? STAY : 1) || (touch && talk && !s.both) ? svc.customer.person : null;
    }
    const h = this.held; if (!h) return null;
    if (h.person && s.director.cur?.person === h.person) h.t = Math.max(h.t, 0.5); // 話還沒講完
    if ((h.t -= dt) <= 0 || (h.total = (h.total ?? 0) + dt) > 6 || (h.person && (!h.person.group.parent || h.person.group.position.distanceTo(P.pos) > 5.5))) this.held = null;
    return h.person ?? false;
  }

  tick(dt) {
    if (this.zoom && this.#peek(dt)) return;
    const s = this.s, P = s.player, g = this.who;
    if (s.look && s.isTouch && s.svc?.arrived && !this.#off()) { // 手機拿著證件：他的臉放在畫面上面四分之一，下面留給證件和單子，才能比是不是同一個人
      this.busy = true; if (P.guideT > 0 && P.guideT < 5) P.guideT = 0;
      P.watch = (this.lw ??= { at: new THREE.Vector3(), desk: s.branch.anchors.playerSpot, drop: 0.38 }); s.svc.customer.person.getHeadPosition(P.watch.at); return;
    }
    if (g) {
      if ((g.t -= dt) <= 0 || !g.person.group.parent || s.inScene || s.bail || s.police?.holding) { this.who = null; P.watch = null; } else {
        if (P.guideT > 0 && P.guideT < 5) { P.guideT = 0; s.lastGoalKey = null; }
        this.busy = true; P.watch = (this.gw ??= { at: new THREE.Vector3(), desk: null, quick: 2 }); g.person.getHeadPosition(P.watch.at); return;
      }
    }
    const who = this.#off() ? null : this.#who(dt);
    this.busy = who != null && who !== undefined;
    if (!who) { P.watch = null; return; }
    if (P.guideT > 0 && P.guideT < 5) { P.guideT = 0; s.lastGoalKey = null; } // 被我打斷的「看下一步」：看完人再補
    P.watch = (this.w ??= { at: new THREE.Vector3(), desk: null });
    who.getHeadPosition(v); P.watch.at.copy(v);
    P.watch.desk = s.isTouch && s.svc ? s.branch.anchors.playerSpot : null; // 手機：順便站回窗口正中間，臉才不會被螢幕擋住
  }
}
