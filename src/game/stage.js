// 小舞台：讓人走位、等幾秒、一步一步演完一段戲。反應表和警察都靠這個。
// 時間一律跟著遊戲的 dt 走（暫停、測試快轉都不會亂）。

// 新動作還沒做出來時先用舊的頂著：先設備援，再設新動作（不存在的名字 setAction 會忽略）
export const act = (person, name, fallback = 'idle') => { person.setAction(fallback); person.setAction(name); };

export class Stage {
  constructor() { this.reset(); }

  reset() {
    this.timers = [];
    this.movers = [];
    this.watchers = [];
  }

  // 幾秒後做一件事。回傳的物件可以 cancel()
  later(sec, fn) {
    const tm = { t: sec, fn, dead: false, cancel() { this.dead = true; } };
    this.timers.push(tm);
    return tm;
  }

  // 讓一個人（不是 Customer，例如警衛、警察）沿著點走。Customer 請用他自己的 goTo。
  move(person, points, speed = 1.4, cb = null, after = 'idle', { run = false } = {}) {
    this.movers = this.movers.filter((m) => m.person !== person);
    person.setAction(run ? 'run' : 'walk');
    // route：有設的話（警察那一組設成繞過紅龍），把要走的點先交給它排過
    const m = { person, path: this.route?.(person.group.position, points) ?? points.map((p) => p.clone()), speed, cb, after };
    this.movers.push(m);
    return m;
  }

  stop(person) { this.movers = this.movers.filter((m) => m.person !== person); }
  moving(person) { return this.movers.some((m) => m.person === person); }

  // 盯著玩家看幾秒
  watch(person, sec) {
    const w = this.watchers.find((x) => x.person === person);
    if (w) w.t = Math.max(w.t, sec); else this.watchers.push({ person, t: sec });
  }

  // 一段戲：steps 裡放數字（等幾秒）或函式。函式有宣告參數 (next) 的，要自己呼叫 next() 才往下演。
  seq(steps) {
    const h = { dead: false, cancel() { this.dead = true; } };
    let i = 0;
    const next = () => {
      if (h.dead) return;
      while (i < steps.length) {
        const st = steps[i++];
        if (typeof st === 'number') { this.later(st, next); return; }
        if (st.length > 0) { st(next); return; }
        try { st(); } catch (e) { console.error(e); }
        if (h.dead) return;
      }
    };
    next();
    return h;
  }

  tick(dt, eye) {
    for (let i = this.timers.length - 1; i >= 0; i--) {
      const tm = this.timers[i];
      if (tm.dead) { this.timers.splice(i, 1); continue; }
      tm.t -= dt;
      if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.error(e); } }
    }
    for (let i = this.watchers.length - 1; i >= 0; i--) {
      const w = this.watchers[i]; w.t -= dt;
      if (w.t <= 0) { w.person.lookAt(null); this.watchers.splice(i, 1); } else if (eye) w.person.lookAt(eye);
    }
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const m = this.movers[i], g = m.person.group, tg = m.path[0];
      if (!tg) { this.movers.splice(i, 1); continue; }
      const dx = tg.x - g.position.x, dz = tg.z - g.position.z, d = Math.hypot(dx, dz);
      if (d < 0.08) {
        m.path.shift();
        if (!m.path.length) {
          this.movers.splice(i, 1);
          m.person.setAction(m.after);
          try { m.cb?.(); } catch (e) { console.error(e); }
        }
      } else {
        const st = Math.min(d, m.speed * dt);
        g.position.x += (dx / d) * st; g.position.z += (dz / d) * st;
        let dy = Math.atan2(dx, dz) - g.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        g.rotation.y += dy * Math.min(1, dt * 10);
      }
    }
  }
}

// 讓一個人轉向某個點
export function faceTo(person, target) {
  const g = person.group.position;
  person.group.rotation.y = Math.atan2(target.x - g.x, target.z - g.z);
}
