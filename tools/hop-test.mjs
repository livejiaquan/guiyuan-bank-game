// 平常（沒人追）對著櫃檯一直走：翻到大廳、再翻回來；窗口有人不翻；輕輕碰一下不翻；翻完警察來追照樣能玩。
// node tools/hop-test.mjs [網址]
import { args, launch, openGame } from './play-kit.mjs';
const { base } = args(), b = await launch(); let bad = 0;
const check = (n, ok, more) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${n}　${more === undefined ? '' : JSON.stringify(more)}`); };
for (const touch of [false, true]) {
  const G = await openGame(b, { base, seed: 5, touch }), page = G.page, who = touch ? '手機' : '電腦';
  await page.evaluate(async () => {
    await K.fresh(); K.calm(); K.s.nagTimer = 1e6;
    window.push = async (sec) => { const P = K.P; if (P.isTouch) P.stick.y = -1; else P.keys.w = true; await K.run(sec); P.stick.y = 0; P.keys.w = false; await K.run(1); return +P.pos.z.toFixed(2); };
    window.stand = async (x, z, out) => { K.P.pos.set(x, 0, z); K.P.guideT = 0; K.P.yaw = out ? 0 : Math.PI; K.P.pitch = 0; await K.run(0.1); };
  });
  const r = await page.evaluate(async () => {
    const o = {}, s = K.s; await stand(-5.2, 1.0, true); o.碰一下 = await push(0.45); await stand(-5.2, 1.0, true); o.翻出去 = await push(2.2); o.高度 = +s.camera.position.y.toFixed(2);
    await stand(-5.2, -1.0, false); o.翻回來 = await push(2.2); o.事件簿 = s.ledger.timeline.filter((e) => e.kind === 'counter_hop').length; return o;
  });
  check(`${who}　碰一下不翻`, r.碰一下 > 0, r.碰一下); check(`${who}　一直走就翻到大廳`, r.翻出去 < -0.5, r); check(`${who}　翻得回來、事件簿只寫一次`, r.翻回來 > 0.5 && r.事件簿 === 1);
  const q = await page.evaluate(async () => {
    const s = K.s; const c = s.debugArch('office'); await K.until(() => s.svc?.arrived, 20); await stand(c.person.group.position.x, 1.0, true); const z = await push(2.2);
    await stand(-5.2, 1.0, true); K.P.keys.w = !K.P.isTouch; if (K.P.isTouch) K.P.stick.y = -1; await K.until(() => K.ch.run.climb, 4); const mid = !!K.ch.run.climb; await K.run(0.2); s.police.pursue(2, '測試'); await K.run(0.4); K.P.keys.w = false; K.P.stick.y = 0; await K.run(1);
    return { 窗口有人: z, 翻到一半被追: mid, z: +K.P.pos.z.toFixed(2), 在追: !!s.police.chasing, 卡住: Math.abs(K.P.pos.z) < 0.7 && !K.ch.run.climb, 錯: K.errors };
  });
  check(`${who}　窗口有人就不翻到他身上`, q.窗口有人 > 0, q.窗口有人); check(`${who}　翻到一半警察來追：不會卡在櫃檯裡`, q.翻到一半被追 && !q.卡住 && !q.錯.length, q);
}
console.log(bad ? `${bad} 項沒過` : '全部通過'); await b.close(); process.exit(bad ? 1 : 0);
