// notice-test.mjs 的截圖：SHOTS=資料夾 node tools/notice-test.mjs [url]
export default async function shots({ open, dir, mkdirSync }) {
  mkdirSync(dir, { recursive: true });
  const tall = !!process.env.TALL, page = await open('', tall ? { width: 390, height: 844 } : { width: 960, height: 540 }), want = process.env.PICK?.split(','); // TALL=1：手機直式
  const snap = async (name, f, a) => {
    if (want && !want.includes(name)) return;
    const info = await page.evaluate(f, a);
    await page.evaluate(() => { const g = window.__game; g.camera.fov = innerWidth < innerHeight ? 78 : 70; g.camera.updateProjectionMatrix(); g.renderer.render(g.scene, g.camera); g.shift.afterRender?.(g.renderer.domElement); });
    await page.waitForTimeout(150); await page.screenshot({ path: `${dir}/${name}.png` }); console.log(name, JSON.stringify(info ?? ''));
  };
  const fill = `for (let i = 0; i < 60 && s.crowd.list.filter((c) => c.state === 'waiting' && !c.path.length).length < 6; i++) await T.go(1);`;
  await snap('1-窗口客人-手槍', async () => { await T.fresh(); const c = await T.guest(); T.hold('pistol'); await T.go(2.2, () => T.aim(c.person)); return T.N.people.get(c.person)?.did; });
  await snap('2-窗口奧客-手槍', async () => { await T.fresh(); const c = await T.guest(true); T.hold('pistol'); await T.go(3.6, () => T.aim(c.person)); return T.N.people.get(c.person)?.did; });
  await snap('3-阿嬤-霰彈槍', async () => { const s = await T.fresh(); const c = s.debugArch('grandma'); T.N.clear(); T.hold('shotgun'); await T.go(2.6, () => T.aim(c.person)); return T.N.people.get(c.person)?.did; });
  await snap('4-大廳-霰彈槍', new Function(`return (async () => { const s = await T.fresh(); ${fill} T.N.clear(); T.at(2.2, -2.2); T.hold('shotgun'); const g = window.__game; await T.go(7, () => { g.player.yaw = 0.25; g.player.pitch = 0.0; }); return s.crowd.list.map((c) => [T.N.people.get(c.person)?.did, c.person.action]); })()`));
  await snap('5-珮珮姐滑開-手槍', async () => { const s = await T.fresh(); T.at(-0.4, 1.8); T.hold('pistol'); await T.go(4.2, () => T.aim(s.coworker, 0.45)); return [T.N.people.get(s.coworker)?.did, s.coworker.group.position.x]; });
  await snap('6-珮珮姐舉手-手槍', async () => { const s = await T.fresh(); T.at(-1.4, 1.6); T.hold('pistol'); await T.go(1.6, () => T.aim(s.coworker)); return T.N.people.get(s.coworker)?.did; });
  await snap('7-襄理躲桌子後面', async () => { const s = await T.fresh(); T.at(-5.6, 1.6); T.hold('shotgun'); await T.go(4.4, () => { T.aim(s.boss); window.__game.player.pitch = -0.12; }); return [T.N.people.get(s.boss)?.did, s.boss.action, s.boss.group.position.y]; });
  await snap('7b-襄理探頭（近）', async () => { const s = await T.fresh(); T.at(-6.2, 2.5); T.hold('shotgun'); await T.go(5.6, () => { const P = window.__game.player; P.yaw = Math.atan2(6.95 - 6.2, -(4.2 - 2.5)) + 0.12; P.yaw = Math.atan2(-(-7.0 + 6.2), -(4.2 - 2.5)); P.pitch = -0.42; }); return [T.N.people.get(s.boss)?.did, s.boss.action, s.boss.group.position.y]; });
  await snap('8-阿龍對著他', async () => { const s = await T.fresh(); T.at(1.7, -9.8); T.hold('shotgun'); await T.go(1.8, () => T.aim(s.guard)); return T.N.people.get(s.guard)?.did; });
  await snap('9-員警喝令', async () => { const s = await T.fresh(), pol = s.police; T.at(0, 1.05); pol.inspect(() => {}, { force: true }); for (let i = 0; i < 60 && !(pol.present && pol.officers[0]?.group.position.z > -7); i++) await T.go(0.5); T.hold('pistol'); await T.go(1.6, () => T.aim(pol.officers[0])); return [pol.standoff, pol.officers.map((o) => o.action)]; });
  await snap('10-珮珮姐吃霰彈', async () => { const s = await T.fresh(); T.at(-1.2, 2.2); const w = s.coworker; T.aim(w); T.W.after.hit({ kind: 'coworker', person: w }, { weapon: 'shotgun', zone: 'body', power: 2.4, dir: new w.group.position.constructor(-1, 0, 0), at: w.group.position.clone() }); await T.go(1.6, () => { T.aim(w); window.__game.player.pitch = -0.35; }); return w.action; });
  await snap('11-連丟第四下', new Function(`return (async () => { const s = await T.fresh(); ${fill} const c = s.debugArch('uncle'); await T.go(1); for (let i = 0; i < 4; i++) { s.debugHit('stamp', c); await T.go(i < 3 ? 1.6 : 1.4, () => { window.__game.player.yaw = 0; window.__game.player.pitch = -0.02; }); } return [c.hits, s.crowd.list.map((x) => x.person.action)]; })()`));
  await snap('12-珮珮姐滑椅子', async () => { const s = await T.fresh(), M = T.N.more; let n = 0; await T.go(100, () => { s.nextArrival = 9; if (s.pace) s.pace.item = null; const w = s.coworker.group.position; T.at(0, 1.4); if (M.stats.tour) { window.__game.player.yaw = Math.atan2(-(w.x - 0), -(w.z - 1.4)); window.__game.player.pitch = -0.2; n++; } if (n > 14) throw 'stop'; }).catch(() => {}); return [M.stats.tour, s.coworker.action, s.absurd.rocket.pos.toArray()]; });
  if (page.errs.length) console.log('錯誤', page.errs.slice(0, 4));
  await page.close();
}
