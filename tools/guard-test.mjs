// 會動手的人一定打得到、打不到的人一定不會動手（規則只有一套：src/game/guarded.js）。
// 抽 200 班的客人，每一位都拿遊戲裡真的 rage.can()（會不會發飆）和 cleanup.protects()（武器打不打得到）來問，兩邊的答案不能打架。
// 好人被惹到翻臉（daily.js 的 snap、turned）、對手戲談崩（war_）、帶朋友回來算帳的，也各問一次。
// 人不用真的畫出來：長相用 looks.js 算，跟 crowd.js 生客人用同一份資料。
// node tools/guard-test.mjs [網址，要是 vite dev 或打包好的] [--n 200]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
const N = +(process.argv[process.argv.indexOf('--n') + 1] || 0) || 200, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'guard-')), out = path.join(dir, 'all.mjs');
// 純 Node：把用到的幾支打成一包。會碰到瀏覽器的（畫布、聲音）只有載入、沒有執行
await build({ stdin: { contents: `export { EventDeck } from './src/game/events.js'; export { resolveLook } from './src/characters/looks.js'; export { Rage } from './src/game/rage.js'; export { Aftermath } from './src/game/mayhem/cleanup.js'; export { Reactions } from './src/game/reactions.js'; export { lookOf } from './src/scene-play/cast.js'; export { recastDelivery } from './src/game/crowd.js';`, resolveDir: process.cwd(), loader: 'js' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' }, loader: { '.json': 'json' }, external: ['*.mp3'] });
const el = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : el()), apply: () => el(), set: () => true });
globalThis.fetch = async () => ({ ok: true, json: async () => JSON.parse(fs.readFileSync('public/data/events.json', 'utf8')) });
globalThis.location ??= { search: '' }; globalThis.document ??= el(); globalThis.window ??= globalThis; globalThis.localStorage ??= { getItem: () => null, setItem() {} }; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.innerWidth ??= 1280; globalThis.innerHeight ??= 720; globalThis.addEventListener ??= () => {};
const M = await import(pathToFileURL(out)), D = new M.EventDeck(); await D.load('x');

// 一位客人：欄位跟 crowd.js 的 Customer 一樣，只有人的模型換成算好的長相
let seed = 1000;
const person = (e) => { const who = e.who ?? '', female = e.look?.female ?? (/阿嬤|阿姨|老闆娘|媽媽|會計姐|護理師/.test(who) || (!/大叔|阿伯|大哥|老闆|業務/.test(who) && Math.random() < 0.45)); return { event: e, number: 101, state: 'waiting', path: [], voice: e.arch === 'grandma' ? 'grandma' : female ? 'f' : 'm', person: { _look: M.resolveLook({ seed: e.seed ?? seed++, archetype: e.arch ?? 'uncle', who, look: { ...e.look, female, ...(e.protected && { wig: false }) } }) } }; };
const s = { crowd: { list: [] }, rusher: null, errand: null }, R = Object.create(M.Reactions.prototype); R.traits = new Map(); R.s = s;
const rage = Object.create(M.Rage.prototype); Object.assign(rage, { r: R, s, off: false });
const after = Object.create(M.Aftermath.prototype); after.m = { react: R, s };
const ask = (c) => { s.crowd.list = [c]; const r = { can: !!rage.can(c), safe: after.protects({ kind: 'customer', customer: c, person: c.person }) }; R.traits.clear(); return r; };

let n = 0, can = 0, safe = 0, snapped = 0; const clash = [], count = {};
const check = (c, how) => { const a = ask(c); n++; can += a.can; safe += a.safe; if (a.can && a.safe) clash.push(`${how}：${c.event.who || c.label}（${c.person._look.feature ?? c.person._look.build}）`); if (a.can) count[c.event.who || c.label] = (count[c.event.who || c.label] ?? 0) + 1; return a; };
for (let k = 0; k < N; k++) {
  D.newShift(); D.usedCores.clear();
  for (let i = 0; i < 38; i++) {
    const e = M.recastDelivery(D.draw({ late: i > 26, at: Math.max(0, i - 8) / 30 })), c = person(e); check(c, '抽客人');
    if (!e.kind) continue;
    c.turned = true; snapped += check(c, '好人看不下去站起來').can; c.turned = false; // 站起來替別人出頭的
    if (e.kind === 'normal') check({ ...c, event: { ...e, kind: undefined, was: 'normal', emo: '一臉不耐煩' } }, '好人被你弄到翻臉');
  }
}
// 對手戲：談崩會動手的角色，長相和稱呼都打得到
const wars = [];
for (const f of fs.readdirSync('src/data/scenes')) {
  const d = JSON.parse(fs.readFileSync(`src/data/scenes/${f}`)), npc = d.cast?.npc; if (!npc || !Object.values(d.nodes ?? {}).some((x) => /^(war|back)_/.test(x.end?.outcome ?? ''))) continue;
  const base = D.events.find((e) => e.arch === (npc.look?.arch ?? 'uncle') && !e.protected && !/眼眶|快哭/.test(e.emo)), c = person({ ...base, who: '', look: M.lookOf(npc), ...(npc.safe && { protected: true }) }); c.label = npc.name; wars.push(npc.name);
  const a = check(c, `對手戲 ${d.id}`); if (a.safe || !a.can) clash.push(`對手戲 ${d.id}：${npc.name} 會動手，${a.safe ? '武器打不到' : '卻進不了發飆'}`);
}
for (const arch of ['uncle', 'delivery', 'student', 'auntie', 'office', 'rich', 'accountant']) { const c = person({ arch, who: '一起來的朋友', emo: '裝沒事', cat: '', visitor: true }); c.state = 'visitor'; c.label = 'A115'; const a = check(c, `帶回來的朋友 ${arch}`); if (a.safe) clash.push(`帶回來的朋友 ${arch} 打不到`); }

fs.rmSync(dir, { recursive: true });
let bad = 0; const line = (ok, name, info) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${info}`); };
line(!clash.length, `${N} 班、問了 ${n} 次：會動手又打不到的 0 位`, `${clash.length} 位${clash.length ? '，例如 ' + [...new Set(clash)].slice(0, 6).join('、') : ''}`);
line(can > n * 0.1, '會動手的人沒有因此變少到不見', `會動手 ${can}、打不到 ${safe}、好人站出來 ${snapped}`);
line(!Object.keys(count).some((w) => /阿嬤|阿公|阿伯|老師|抱小孩|移工/.test(w)), '會動手的人裡沒有長輩的稱呼', Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${v}`).join('、'));
line(wars.length > 15, '談崩會動手的對手戲都打得到', `${wars.length} 段`);
console.log(bad ? `${bad} 項沒過` : '全部通過'); process.exitCode = bad ? 1 : 0;
