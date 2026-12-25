// 今天分行裡真的發生了什麼。沒有理智、爽度這種量表，只有事實：
// 幾點誰做了什麼、誰看到了、之後會有什麼後果找上門。
// 結局、珮珮姐的態度、警察會不會來，全部從這裡的事實算出來。

const AFTER = /^(wp_|police|scene|obj|break|corpse)/; // 人倒下之後還可以記的：收屍、報案、現場

export class Ledger {
  constructor(clock) {
    this.clock = clock; // () => 現在幾點（分鐘，14:00 = 840）
    this.reset();
  }

  reset() {
    this.timeline = []; // { min, kind, text, who }
    this.dead = new Set(); // 倒下不會再起來的人（號碼）：之後不會再有他說的話、他的客訴
    this.counts = {}; // kind -> 次數
    this.names = {}; // A108 → 證件上的名字，日報用
    this.complaints = []; // { min, text, who, via }
    this.queue = []; // 延後的後果 { at, fn, label }
    this.nextCustomer = []; // 下一位客人到窗口時觸發
    this.auditHooks = []; // 15:30 軋帳時觸發
    this.listeners ??= []; // (entry) => void，珮珮姐、襄理、警察都可以訂閱；reset 不清掉，訂一次整場有效
  }

  get now() { return this.clock(); }

  // 記一筆今天發生的事。kind 用英文小寫（throw_hit、bento_bite、shove…），text 是結算時給人看的一句話。
  log(kind, text = '', extra = {}) {
    if (this.dead.has(extra.who) && !AFTER.test(kind)) return null;
    const e = { min: this.now, kind, text, ...extra };
    this.timeline.push(e);
    this.counts[kind] = (this.counts[kind] ?? 0) + 1;
    for (const fn of this.listeners) { try { fn(e); } catch (err) { console.error(err); } }
    return e;
  }

  count(kind) { return this.counts[kind] ?? 0; }
  on(fn) { this.listeners.push(fn); }

  // 一件真的客訴。via：'當場'、'0800'、'意見表'、'爆料'、'報警'
  complaint(text, { who = '', via = '當場', ...tag } = {}) {
    if (this.dead.has(who)) return null;
    if (via === '當場' && who && this.here?.(who) === false) via = '0800'; // 人已經走了：不會是當場講的
    const c = { min: this.now, text, who, via, ...tag };
    this.complaints.push(c);
    this.log('complaint', `${who ? who + ' ' : ''}${via === '當場' ? '當場客訴' : '透過' + via + '客訴'}：${text}`, { who, via });
    return c;
  }

  // 幾分鐘（遊戲時間）之後才找上門的後果
  later(gameMinutes, fn, label = '') {
    this.queue.push({ at: this.now + gameMinutes, fn, label });
  }

  // 下一位客人走到窗口時（fn 收到 svc）
  onNextCustomer(fn) { this.nextCustomer.push(fn); }
  fireNextCustomer(svc) {
    const list = this.nextCustomer; this.nextCustomer = [];
    for (const fn of list) { try { fn(svc); } catch (err) { console.error(err); } }
  }

  // 軋帳時才算的帳（例如傳票上的滷汁）
  atAudit(fn) { this.auditHooks.push(fn); }
  fireAudit() {
    const list = this.auditHooks; this.auditHooks = [];
    return list.map((fn) => { try { return fn(); } catch (err) { console.error(err); return null; } }).filter(Boolean);
  }

  tick() {
    const now = this.now;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.queue[i].at <= now) {
        const q = this.queue.splice(i, 1)[0];
        try { q.fn(); } catch (err) { console.error(err); }
      }
    }
  }

  // 結算用：把時間排好
  get report() {
    return [...this.timeline].sort((a, b) => a.min - b.min);
  }
}

// 誰看到了。每個在場的客人身上記 saw[act] 次數，輪到他時態度會不一樣。
// loud = 整個大廳都聽得到（廣播、警鈴、鐵門）；否則只有距離內的人看到。
export function witness(crowd, act, pos, { radius = 9, loud = false, except = null } = {}) {
  const seen = [];
  for (const c of crowd.list) {
    if (c === except) continue;
    if (c.state !== 'waiting' && c.state !== 'entering' && c.state !== 'at_window') continue;
    if (!loud && pos && Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) > radius) continue;
    c.saw ??= {};
    c.saw[act] = (c.saw[act] ?? 0) + 1;
    seen.push(c);
  }
  return seen;
}

export const fmtClock = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
