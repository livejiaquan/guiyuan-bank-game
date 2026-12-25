// 正在被騙的那筆，做到「電話」這一步：直接問你要不要讓他辦，兩個選項寫清楚會發生什麼事。
// 沒選就一直等：他不會自己走掉，也不會有誰替你選。自己去拿話機、拿章蓋下去也可以，跟按選項是同一件事（shift.js 的 settle）。
// 選了什麼記在事件簿，日報寫得出來。
// TODO(待真櫃員校對)：關懷提問之後是先照會主管、先打 165 還是先請派出所到場，各行順序不同；這裡合成一通電話。
import * as THREE from 'three';
import '../scene-play/scene.css';
import { Choices } from '../scene-play/choices.js';
import { bizOf } from './events.js';
import { dollars } from './casebook.js';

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
  // 你讓他辦了：165 先來電話（verdict.js 的 late），十幾分鐘後他自己回來。阿嬤那種是女兒來。
  // 他是被騙的人：不罵他、不笑他，你能做的是把那筆查清楚、陪他打 165。
  // TODO(待真櫃員校對)：錢已經被領走之後，櫃檯能做的是照會收款行、陪同報案還是請他自己打 165。
  back(svc) {
    const s = this.s, c = svc.customer, e = svc.event, who = this.r.nameOf(c), sum = e.amount ? `那筆 ${e.amount}` : '那筆錢', kin = c.voice === 'grandma', out = /匯/.test(bizOf(e)) ? '匯' : '領';
    s.ledger.later(10 + Math.random() * 4, () => {
      if (s.phase !== 'shift' || s.minutes > 15 * 60 + 24) return; // 快關門了：軋帳的時候電話會打來
      const left = dollars(svc.acct.balance.replace('NT$ ', '')) - dollars(e.amount ?? '');
      const b = s.crowd.arrive({ id: e.id, cat: '開戶與帳戶狀態', cas: 'after', back: true, protected: true, calm: true, emo: '眼眶紅紅的', biz: '查帳', amount: e.amount, choices: e.choices, steps: ['computer', 'phone'], goals: { computer: '點鍵盤，查那筆錢去哪了', phone: '點電話，一起打 165' },
        facts: [`${out}出去：今天，3 號櫃檯核准`, '165 通報：錢已經被領走'],
        ...(kin ? { who: '阿嬤的女兒', arch: 'auntie', look: { female: true }, open: '我要找你主管喔！我真的會報警喔！', acct: { balance: '－（查的是媽媽的帳戶）', tag: '往來等級：一般戶' } }
          : { who: e.who, arch: e.arch, look: { ...e.look, female: c.voice === 'f' }, seed: c.born.seed, open: c.voice === 'f' ? '是不是我哪裡弄錯了？你跟我說沒關係。' : '是不是我哪裡寫錯了？', acct: { ...svc.acct, balance: `NT$ ${Math.max(0, left).toLocaleString('en-US')}` } }) });
      if (!kin) b.number = c.number;
      const text = `${kin ? `${who} 的女兒來找你` : `${who} 回來找你`}：${sum}已經被領走，追不回來`; s.hud.toast(text, 'bad', 6000); s.ledger.log('bad_ok_back', text, { who, boss: 2 });
    }, 'bad_ok_back');
  }
  end() { this.on = false; document.body.classList.remove('greeting'); this.ui?.dispose(); this.ui = null; }
}
