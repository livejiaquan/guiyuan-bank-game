// 正在被騙的那筆，做到「電話」這一步：直接問你要不要讓他辦，兩個選項寫清楚會發生什麼事。
// 沒選就一直等：他不會自己走掉，也不會有誰替你選。自己去拿話機、拿章蓋下去也可以，跟按選項是同一件事（shift.js 的 settle）。
// 選了什麼記在事件簿，日報寫得出來。
// TODO(待真櫃員校對)：關懷提問之後是先照會主管、先打 165 還是先請派出所到場，各行順序不同；這裡合成一通電話。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices } from '../scene-play/choices.js';
import { bizOf } from './events.js';

export class Halt {
  constructor(react) { this.r = react; this.s = react.s; this.on = false; this.rig = { face: new THREE.Vector3(), size: 0.2 }; }

  // 輪到選了沒：手上拿著章、正在看單子、有別的大事的時候先收起來，忙完再問
  get due() {
    const s = this.s, v = s.svc, k = s.held?.kind;
    return !!v?.arrived && v.verdict?.id === 'scam' && s.step === 'phone' && !v.judged && !v.waitPolice && !v.customer.dead && !v.customer.rage?.mode && !s.police.helping?.(v) && s.phase === 'shift' && !s.away && !s.look && !s.sceneplay && !s.bail
      && k !== 'stamp' && k !== 'reject_stamp' && !s.desk.busy && !s.police.chasing && !s.react.greet?.ui && !s.react.stall?.on && !s.react.rage?.talk?.on && !s.react.notice?.frozen;
  }

  tick(dt) {
    if (!this.due) { if (this.ui) this.end(); return; }
    const s = this.s, c = s.svc.customer;
    if (!this.ui) {
      const biz = bizOf(s.svc.event), verb = /匯/.test(biz) ? '讓他匯' : /提|領/.test(biz) ? '讓他領' : '讓他辦';
      this.on = true; this.ui = new Choices(s, this); this.ui.show([{ label: `${verb}，蓋核准` }, { label: '先擋下來，打 165、派出所' }]);
      document.body.classList.add('greeting');
    }
    c.person.getHeadPosition(this.rig.face); this.ui.tick(dt);
  }

  pick(i) { if (!this.on) return; const svc = this.s.svc; this.end(); this.s.settle(svc, i === 0); }
  end() { this.on = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null; }
}
