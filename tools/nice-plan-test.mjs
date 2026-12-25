// 節目表的正向劇情：一班至少 1 段、最多 2 段，兩段奧客戲中間盡量夾一段，連續三班不會都沒有珮珮姐的正向戲。
// 不開瀏覽器：把 pacing.js 打包起來，塞一個假的分行，連抽 N 班看節目表。
// node tools/nice-plan-test.mjs [班數] [另一份 scene-plan.json]　　NEW=1 …：連還沒錄音的對手戲一起排（遊戲網址 ?new=1）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), N = +(process.argv[2] ?? 3000), other = process.argv[3];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nice-plan-'));
await build({ root: ROOT, configFile: false, logLevel: 'error', publicDir: false, plugins: other ? [{ name: 'plan', enforce: 'pre', load: (id) => (id.endsWith('scene-plan.json') ? fs.readFileSync(other, 'utf8') : null) }] : [],
  build: { outDir: dir, emptyOutDir: false, minify: false, lib: { entry: path.join(ROOT, 'src/game/pacing.js'), formats: ['es'], fileName: () => 'pacing.mjs' } } });
const store = {}; globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }; globalThis.location = { search: process.env.NEW ? '?new=1' : '' };
const { start, isNice } = await import(path.join(dir, 'pacing.mjs')), SCENES = JSON.parse(fs.readFileSync(other ?? path.join(ROOT, 'src/data/scene-plan.json'), 'utf8')).filter((d) => process.env.NEW || !d.new);
const pp = (x) => isNice(x) && (x.with === 'peipei' || /^peipei/.test(x.id)), canPp = SCENES.some((d) => pp(d) && d.slot !== 'lunch');
const c = { 1: 0, 2: 0, bad: 0 }, n = { 3: 0, 4: 0 }; let pairs = 0, back = 0, gap = 0, worst = 0, forced = 0, flags = [], same = 0; const recent = [];
for (let i = 0; i < N; i++) {
  const s = { minutes: 14 * 60, secPerMin: 6.6, phase: 'shift', player: { pos: { x: 0, z: 1 } }, ledger: { on() {} }, bossState: 'office', bossAway: Math.random() < 0.1, peipei: { state: 'phone' }, police: { calls: [] }, crowd: { list: [] }, lunch: {}, svc: {},
    react: { mayhem: { catches: { acts: [] } } }, absurd: { names: Math.random() < 0.15 ? ['goat', 'clock'] : ['robber', 'goat'], active: [], cue() {} }, playScene: async () => 'ok' };
  const p = start(s); p.off = false; p.tick(0.01);
  const L = p.plan.filter((x) => x.type === 'scene'), k = L.filter(isNice).length; if (k < 1 || k > 2) c.bad++; else c[k]++; n[L.length] = (n[L.length] ?? 0) + 1;
  { const key = L.map((x) => x.id).sort().join(); if (recent.includes(key)) { same++; if (process.env.SHOW) console.log(i, key, JSON.stringify(L.map((x) => [x.id, isNice(x), x.needs ?? 0, x.slot ?? ''])), 'combos', p.story.combos?.length, p.story.combos?.indexOf(key, 1)); } recent.unshift(key); recent.length = Math.min(recent.length, 9); }
  for (let j = 1; j < L.length; j++) { pairs++; if (!isNice(L[j]) && !isNice(L[j - 1])) back++; }
  // 當作全部演完：記錄下來、旗標也給（下一段故事線才抽得到）
  if (L.some(pp)) gap = 0; else gap++; worst = Math.max(worst, gap); if (p.story.noPeipei >= 2) forced++;
  const S = p.story; for (const x of L) S.seen[x.id] = (S.seen[x.id] ?? 0) + 1; S.last = L.map((x) => x.id); S.carry = []; if (L.some(pp)) S.sawPeipei = true;
  flags = [...new Set([...flags, ...SCENES.flatMap((d) => (Math.random() < 0.2 ? d.needs ?? [] : []))])]; if (Math.random() < 0.05) flags = []; S.flags = flags; store['guiyuan.story'] = JSON.stringify(S);
}
fs.rmSync(path.join(dir, 'pacing.mjs')); fs.rmdirSync(dir);
console.log(`${N} 班：正向 1 段 ${c[1]}、2 段 ${c[2]}、不合規 ${c.bad}；對手戲段數 ${JSON.stringify(n)}`);
console.log(`相鄰兩段都是奧客：${back}／${pairs}（${(back / pairs * 100).toFixed(0)}%）；最久連續 ${worst} 班沒有珮珮姐正向戲${canPp ? '' : '（這份節目表只有茶水間那段，排不進來，不檢查）'}，補排 ${forced} 班`);
console.log(`跟前 9 班的組合一模一樣：${same} 班`);
const ok = !c.bad && !same && (!canPp || worst <= 2); console.log(ok ? '通過' : '沒過'); process.exitCode = ok ? 0 : 1;
