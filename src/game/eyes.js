// 鏡頭什麼時候自己帶到誰臉上：叫的人走過來、等你開口、他道謝、有人送東西來。
// 只是「請你看一下」：手指或滑鼠一動就停手，搖桿、WASD、按住 Q 也都比它大。真的轉頭在 player.js（watch）。
import * as THREE from 'three';

const NEAR = 3.4;   // 電腦：走到離窗口幾公尺才開始帶（手機畫面窄，叫了號就跟著他）
const STAY = 2.4;   // 站定之後至少看他幾秒，才帶去看證件
const BYE = 2.6;    // 辦完了，看他道謝、轉身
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

  // 手機：電腦螢幕、螢幕上貼的便條字太小，拉近讓你讀 sec 秒。滑一下、換了客人就放掉
  peek(what = 'monitor', sec = 3) {
    const s = this.s, mon = s.branch.anchors.monitor.mesh; if (!s.isTouch || s.away || s.inScene || s.bail || s.react.rage?.hot) return;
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
      this.svc = svc; this.t = 0; this.mine = this.seen = false;
      if (old && touch) this.held = old.dead || old.person._fall || old.rage ? { person: null, t: 2 } : { person: old.person, t: BYE, bye: true }; // 倒在地上的：鏡頭不動就好
    }
    if (svc) {
      if (!svc.arrived) return touch || svc.customer.pos.distanceTo(s.branch.anchors.custSpot) < NEAR ? svc.customer.person : null;
      this.held = null; this.t += dt;
      if (!this.seen) { svc.customer.person.getHeadPosition(v).project(s.camera); this.seen = v.z < 1 && Math.abs(v.x) < 0.75; }
      if (this.t > 0.6 && this.seen && P.gazeT > 0) this.mine = true; // 看到他了、你又自己轉開：這位就不再帶
      if (this.mine) return null;
      const ask = s.react.greet?.on, talk = s.director.cur?.person === svc.customer.person && this.t < 5;
      return ask || this.t < (touch ? STAY : 1) || (touch && talk) ? svc.customer.person : null;
    }
    const h = this.held; if (!h) return null;
    if (h.person && s.director.cur?.person === h.person) h.t = Math.max(h.t, 0.5); // 話還沒講完
    if ((h.t -= dt) <= 0 || (h.total = (h.total ?? 0) + dt) > 6 || (h.person && (!h.person.group.parent || h.person.group.position.distanceTo(P.pos) > 5.5))) this.held = null;
    return h.person ?? false;
  }

  tick(dt) {
    if (this.zoom && this.#peek(dt)) return;
    const s = this.s, P = s.player, g = this.who;
    if (g) {
      if ((g.t -= dt) <= 0 || !g.person.group.parent || s.inScene || s.bail || s.police?.holding) { this.who = null; P.watch = null; } else {
        if (P.guideT > 0 && P.guideT < 5) P.guideT = 0;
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
