// 開槍之後，大廳的人要怕多久：最後一槍起 FEAR 秒，維持蹲著、舉手，要出去的用跑的；窗口那位也一樣，不會像沒事一樣繼續講他的事。
// 閒聊的話直接不講；流程一定要講的（你問了他要答）先留著，等他緩過來再講。生氣的奧客、荒唐事件的人照自己的規則；長輩和需要保護的人不演抱頭，只是擔心地看著你。
export const FEAR = 20;
const HELD = /^(cower|hands_up|run|walk|stunned|flattened|salute)$/, HERE = /^(waiting|visitor|at_window|entering|called)$/;

export class Fear {
  constructor(after) { this.a = after; this.reset(); }
  reset() { this.until = 0; this.who = new Set(); }
  get s() { return this.a.s; }
  get on() { return this.a.clock < this.until; }
  shot() { this.until = this.a.clock + FEAR; }

  // 這位客人現在是不是該怕
  scared(c) {
    if (!this.on || !c || c.dead || c.flattened || c.rage || c.abOwner || c.informing || c === this.a.granny || !HERE.test(c.state)) return false;
    return !(this.s.sceneplay?.on && this.s.sceneplay.p === c.person); // 對手戲中的人歸對手戲管
  }
  // 這句話能不能講（talk/director.js 問）：'drop' 不講、'hold' 晚點講、null 照講
  mutes(o) {
    if (!this.on || !o.person || o.fear || o.hit || o.own) return null;
    const c = this.s.crowd.list.find((x) => x.person === o.person);
    return this.scared(c) || (c?.rage && !o.speaker) ? // 在鬧的人：罵人的話照罵（那些都有指定語氣），辦事的客套話不講
      (o.flow ? 'hold' : 'drop') : null;
  }

  tick(dt) {
    const s = this.s, m = this.a.m, seen = s.react.notice?.people;
    if (!this.on) { if (this.who.size) this.#calm(); return; }
    for (const c of s.crowd.list) {
      const p = c.person;
      if (/^leaving/.test(c.state) && !c.running && !c.rage && !c.abOwner && !m.react.isFragileCust(c) && !this.a.fleeing.includes(c)) { this.a.fleeing.push(c); p.setExpression('shocked'); continue; } // 辦完要走的：用跑的
      if (!this.scared(c) || seen?.get(p)?.lvl === 2 || m.bodies.busy(p)) continue; // 槍口正對著他：舉手、求饒歸 notice.js
      if (c.path.length) { if (!this.who.has(c)) { this.who.add(c); p.setExpression('shocked'); } continue; }
      if (m.react.isFragileCust(c)) { // 抓著胸口看你，不會十秒後就在看手錶
        if (!this.who.has(c)) { this.who.add(c); p.setExpression('shocked'); this.a.later(2.5, () => { if (this.on && this.who.has(c) && !c.dead) p.setExpression('nervous'); }); }
        if (!/nice_worry$/.test(p.action)) p.setAction((p.action.startsWith('sit') ? 'sit_' : '') + 'nice_worry');
        p.lookAt(s.camera.position); continue;
      }
      if (p.action === 'film' && (c.filmT = (c.filmT ?? 6) - dt) > 0) continue; // 錄影的錄幾秒，再有一槍就蹲下
      if (HELD.test(p.action)) { this.who.add(c); continue; }
      this.who.add(c); p.setAction('cower'); p.setExpression('shocked');
    }
  }
  // 安靜了：一個一個慢慢站起來
  #calm() {
    const s = this.s, list = [...this.who]; this.who.clear();
    for (const c of list) this.a.later(0.3 + Math.random() * 3, () => {
      const p = c.person; if (this.on || c.dead || !s.crowd.list.includes(c)) return;
      if (s.sceneplay?.p !== p) p.lookAt(null);
      if (c.filmT !== undefined) c.filmT = undefined;
      if (/^(cower|hands_up)$/.test(p.action) && !c.rage) p.setAction(c.state === 'at_window' ? (s.svc?.customer === c && s.svc.scamPhone && !s.svc.phoneSmashed ? 'phone' : 'idle') : c.idleAction ?? 'idle');
      if (/nice_worry$/.test(p.action)) p.setAction(p.action.startsWith('sit_') ? 'sit' : 'idle');
      p.setExpression('nervous'); this.a.later(4, () => { if (!c.dead && !this.on && !c.rage) p.setExpression('neutral'); });
    });
  }
}
