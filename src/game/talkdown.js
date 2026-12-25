// 奧客要衝進櫃檯之前：先撂話、手指著側門瞪你幾秒，你有一次機會用說的讓他坐回去。rage.js 的 #storm 叫它。
// 參考 RDR2 的對峙（同一顆鍵可以安撫、也可以挑釁）、GTA 店員先警告才動手。選項用跟招呼、對手戲同一套泡泡（scene-play/choices.js）。
// 講好聽的有用，但他嘴上不會認輸；講難聽的、或什麼都不講，他就進來了。你講的話全部是已經錄好的（從劇本借）。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices } from '../scene-play/choices.js';
import { TALK } from './talk-lines.js';

export const TALK_WAIT = 7; // 幾秒不講話，他就進來
const pick = (L) => L[Math.floor(Math.random() * L.length)];

export class TalkDown {
  constructor(rage) { this.g = rage; this.s = rage.s; this.rig = { face: new THREE.Vector3(), size: 0.2 }; this.r = null; this.ui = null; }

  start(r) {
    const s = this.s; if (this.r || s.sceneplay || s.bail?.ui || this.g.r.greet?.on) return false;
    this.g.r.greet?.end();
    const boss = !s.bossAway && s.bossState === 'office' && !s.bossBusy;
    this.list = [pick(TALK.nice), ...(boss ? TALK.boss : []), pick(TALK.rude)]; this.kind = ['nice', ...(boss ? ['boss'] : []), 'rude'];
    Object.assign(this, { r, t: 0, on: true, out: null });
    s.voice.prefetch(this.list.map(([, text, key, seconds]) => { s.voice.manifest[key] ??= { text, seconds }; return key; }));
    this.ui = new Choices(s, this); this.ui.show(this.list.map(([label]) => ({ label }))); document.body.classList.add('greeting');
    return true;
  }
  pick(i) {
    if (!this.on || !this.list[i]) return;
    const [, text, key] = this.list[i], s = this.s; this.on = false; this.out = this.kind[i]; this.t = 0; this.ui.chosen(i);
    s.voice.say({ name: '你', speaker: 'self', key, text, own: true, tier: 'A', flow: true, cut: true, mood: this.out === 'rude' ? 'complain' : 'polite' });
  }
  // 回傳 null：還在等；'nice'、'boss'、'rude'、'silent'：有結果了
  tick(dt) {
    if (!this.r) return 'silent';
    this.r.p.getHeadPosition(this.rig.face); this.t += dt; this.ui.tick(dt);
    if (this.on) { if (this.ui.left) this.ui.left(TALK_WAIT - this.t); else this.ui.fade?.(this.t / TALK_WAIT); if (this.t < TALK_WAIT) return null; this.end(); return 'silent'; }
    if (this.t < 1.2 || (this.s.director.cur?.own && this.t < 4.5)) return null; // 讓你把話講完
    const out = this.out; this.end(); return out;
  }
  end() {
    if (!this.r) return; const D = this.s.director, o = D.cur; if (o?.own && !o.scene && !o.chase) D.cutOff(o);
    this.r = null; this.on = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null;
  }
}
