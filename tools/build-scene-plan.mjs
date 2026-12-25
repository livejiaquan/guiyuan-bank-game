// 從對手戲劇本抽出「排程要看的」那幾欄（kind: nice 是正向劇本），給節奏總管用（src/data/scene-plan.json）。劇本改了就重跑一次。
// node tools/build-scene-plan.mjs [劇本資料夾=src/data/scenes]
import fs from 'node:fs';
import path from 'node:path';
const dir = process.argv[2] ?? 'src/data/scenes', out = [];
// 秒數估法跟 tools/check-scenes.mjs 一樣的精神：一秒約 4.3 字，每句停一下，每次選擇想 2 秒
const sec = (t) => t.replace(/<[^>]*>|（.*?）/g, '').length / 4.3 + 0.3;
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), N = d.nodes, ways = [];
  if (d.weight === 0) continue; // 引擎自己的測試劇本，不排進遊戲
  const walk = (id, t) => {
    const n = N[id]; t += (n.lines ?? []).reduce((s, l) => s + sec(l.say ?? l.text), 0);
    if (n.end) return ways.push(t);
    for (const c of n.choices ?? []) walk(c.to, t + 2 + sec(c.say ?? ''));
    if (n.silence) walk(n.silence, t + 8); if (n.to) walk(n.to, t);
  };
  for (const at of new Set([d.start, ...(d.starts ?? []).map((x) => x[1])])) walk(at, 0); ways.sort((a, b) => a - b);
  out.push(Object.fromEntries(Object.entries({
    id: d.id, w: d.weight ?? 1, sec: Math.round(ways[Math.floor(ways.length * 0.6)]), arc: d.arc ?? undefined, needs: d.needs?.length ? d.needs : undefined, slot: d.slot, with: d.with, kind: d.kind, new: fs.existsSync(`public/voices/scenes/${d.id}.json`) ? undefined : 1,
  }).filter(([, v]) => v !== undefined)));
}
fs.writeFileSync('src/data/scene-plan.json', '[\n' + out.map((o) => '  ' + JSON.stringify(o)).join(',\n') + '\n]\n');
console.log(`${out.length} 段，估 ${Math.min(...out.map((o) => o.sec))}～${Math.max(...out.map((o) => o.sec))} 秒`);
