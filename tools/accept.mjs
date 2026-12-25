// 整套驗收：把所有測試跑過一輪，每一支都從第一班跑一次、從第三班再跑一次（自己就會連玩三班的只跑一次）。
// 同時最多三支（--locks=a,b 就是兩支），每支各自先拿到鎖才開瀏覽器、跑完就放掉；長的測試切成一兩分鐘的小段，別的工作樹插得進來。
//   npx vite build --outDir 某處 && npx vite preview --outDir 某處 --port 5218 --strictPort --host 127.0.0.1
//   node tools/accept.mjs http://127.0.0.1:5218/   --only=hand,weapons（名字開頭）  --nth=1,3  --out=記錄資料夾  --list 只列出要跑什麼
// 結束印一張表；每一支完整的輸出在記錄資料夾。失敗就去看原因，不要重跑到過。
import { execSync, spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const v = process.argv.slice(2), opt = Object.fromEntries(v.filter((a) => a.startsWith('--')).map((a) => { const [k, ...r] = a.slice(2).split('='); return [k, r.join('=') || true]; }));
const base = v.find((a) => !a.startsWith('--')) ?? 'http://127.0.0.1:5218/', LOCK = process.env.LOCKS ?? '/tmp/claude-1000/guiyuan-lock', NTH = String(opt.nth ?? '1,3').split(',').map(Number);
// self：自己會連玩三班，不用再從第三班跑一次；plain：不開遊戲（不用鎖）
const T = [
  ['build', 'npx vite build --emptyOutDir --outDir "$(mktemp -d)"', { plain: true }], ['scene-logic', 'node tools/scene-logic.mjs', { plain: true }], ['ending-logic', 'node tools/ending-test.mjs', { plain: true }], ['check-scenes', 'node tools/check-scenes.mjs', { plain: true }], ['check-casting', 'node tools/check-casting.mjs', { plain: true }], ['voice-coverage', 'node tools/voice-coverage.mjs --default', { plain: true }], ...['recorded', 'nice-plan', 'flaw', 'verdict', 'case', 'deck'].map((n) => [n, `node tools/${n}-test.mjs`, { plain: true }]), ['nice-plan-new', 'NEW=1 node tools/nice-plan-test.mjs', { plain: true }], ['voice-keep', 'node tools/voice-keep.mjs', { plain: true }], ['check-actions', 'node tools/check-actions.mjs', { plain: true }], ['check-sfx', 'node tools/check-sfx.mjs', { plain: true }],
  ...['紅龍全站著', '推倒三根', '全部推倒'].map((n, i) => [`route-${n}`, `node tools/route-test.mjs --part=${i}`, { plain: true }]),
  ['hand-known', 'node tools/hand-test.mjs URL --only=known', { self: true }],
  ...['pc', 'phone'].flatMap((d) => [...[1, 2, 3].map((n) => [`hand-world-${d}-${n}`, `node tools/hand-test.mjs URL --only=world --device=${d} --part=${n}/3`, { self: true }]), ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`hand-all-${d}-${n}`, `node tools/hand-test.mjs URL --only=all --device=${d} --part=${n}/8`, { self: true }]), ...[1, 2, 3].map((n) => [`hand-random-${d}-${n}`, `node tools/hand-test.mjs URL --only=random --device=${d} --seeds=${n}`, { self: true }])]),
  ...['pc', 'phone'].flatMap((d) => [[`bullet-${d}`, `node tools/bullet-test.mjs URL --device=${d}`, { self: true }], ...[['櫃檯', '辦客人,拿著東西時客人走掉,丟印章和存摺,兩隻手換東西'], ['對手戲', '對手戲演完,對手戲走開,對手戲演到一半暫停'], ['奧客', '奧客衝進來,放倒一個人'], ['警察', '躲警察,被抓保釋']].map(([n, only]) => [`state-${d}-${n}`, `node tools/state-test.mjs URL --device=${d} --only=${only}`, { self: true }])]),
  ...['直', '橫'].flatMap((v) => [['滑動', 'drag,tap,mixup'], ['叫號', 'call'], ['選項', 'choice']].map(([n, only]) => [`finger-${v}-${n}`, `node tools/finger-test.mjs URL --view=${v} --only=${only}`, { self: true }])),
  ...['蓋章', '桌上', '大廳'].map((n) => [`prop-${n}`, `node tools/prop-test.mjs URL --only=${n}`, { self: true }]),
  ...['pc', 'phone'].map((d) => [`fresh-${d}`, `node tools/fresh-test.mjs URL --device=${d}`, { self: true }]),
  ['leave', 'node tools/leave-test.mjs URL', { self: true }],
  ['judge-guns', 'node tools/judge-test.mjs URL --only=guns', { self: true }], ...[1, 2, 3, 4].map((n) => [`judge-mash-${n}`, `node tools/judge-test.mjs URL --only=mash --part=${n}/4`, { self: true }]),
  ['gone', 'node tools/gone-test.mjs URL', { self: true }], ['ending-play-pc', 'node tools/ending-play.mjs URL OUTDIR good,mix,wild pc', { self: true }], ['ending-play-phone', 'node tools/ending-play.mjs URL OUTDIR good,mix,wild phone', { self: true }], ['ending-save', 'node tools/ending-save.mjs URL OUTDIR', { self: true }], ['right-hand', 'node tools/right-hand-test.mjs URL'], ['desk-pc', 'node tools/desk-test.mjs URL'], ['desk-phone', 'PHONE=1 node tools/desk-test.mjs URL'], ['swipe', 'node tools/swipe-test.mjs URL'], ['face', 'node tools/face-test.mjs URL'], ['goto', 'node tools/goto-test.mjs URL', { self: true }], ...['pc,phone', '廣播', '零錢袋'].map((n) => [`prompt-${n.split(',')[0]}`, `ONLY=${n} node tools/prompt-test.mjs URL`]), ['notice', 'node tools/notice-test.mjs URL'], ['moments', 'node tools/moments-test.mjs URL'], ['rush', 'node tools/rush-test.mjs URL'],
  ['restart', 'node tools/restart-test.mjs URL', { self: true }], ['touchtest', 'node tools/touchtest.mjs URL'], ['shift-sim-pc', 'DEVICE=pc node tools/shift-sim.mjs URL', { self: true }], ['shift-sim-phone', 'DEVICE=phone node tools/shift-sim.mjs URL', { self: true }], ['served-pc', 'DAYS=10 DEVICE=pc node tools/shift-sim.mjs URL', { self: true }], ['served-phone', 'DAYS=10 DEVICE=phone node tools/shift-sim.mjs URL', { self: true }], ...[1, 2, 3].flatMap((n) => [[`monkey-pc-${n}`, `node tools/monkey.mjs URL ${n}`, { self: true }], [`monkey-phone-${n}`, `PHONE=1 node tools/monkey.mjs URL ${n}`, { self: true }]]),
  // 日常組：判斷題（lend＝帳戶借人收款，蓋退件要算對）、客人和珮珮姐、鐵門；奧客夠不夠兇（16 局分八份，最後合起來算）
  ['decide-借帳戶', 'ONLY=lend node tools/decide-test.mjs URL'], ['decide-其他', 'ONLY=frozen,noid,docs,scam,assist,again,desk,queue,judge,stall,number node tools/decide-test.mjs URL'], ...['people', 'after', 'cast', 'lobby', 'staff'].map((n) => [`nice-${n}`, `ONLY=${n} node tools/nice-test.mjs URL`]), ['gate', 'node tools/gate-test.mjs URL'], ['skip', 'node tools/skip-test.mjs URL'],
  ...[1, 3, 5, 7, 9, 11, 13, 15].map((n) => [`rage-count-${n}`, `node tools/daily-report.mjs URL --runs 2 --first ${n} --jobs 1 --json OUTDIR-rage-${n}.json`, { self: true }]), ['rage-count', `node tools/daily-report.mjs --check --from ${[1, 3, 5, 7, 9, 11, 13, 15].map((n) => `OUTDIR-rage-${n}.json`).join(',')}`, { plain: true, last: true }],
  // 證件組：證件、單子、存摺是不是同一個人；瑕疵；要不要讓他辦；放行以後的後果；連玩五班記憶體
  ...['match', 'faults', 'desk', 'scam,weight', 'memory'].map((n) => [`papers-${n.split(',')[0]}`, `node tools/papers-test.mjs URL --only=${n}`, n === 'memory' ? { self: true } : {}]),
  // 記性組：做過的事有人記得、客人的口氣接得上、惡搞；追捕組：跑、躲、跑掉以後再來、瞄準、打得到誰
  ['guard', 'node tools/guard-test.mjs', { plain: true }], ['mood-swaps', 'node tools/mood-swaps.mjs', { plain: true }], ['pranks', 'PAR=2 node tools/pranks-test.mjs URL', { self: true }], ['memory', 'PAR=2 node tools/memory-test.mjs URL', { self: true }], ...[0, 50, 100, 150].map((n) => [`mood-people-${n}`, `PART=people N=50 FROM=${n} node tools/mood-test.mjs URL`, { self: true }]), ['mood-police', 'PART=police node tools/mood-test.mjs URL', { self: true }], ['first-words', 'node tools/first-words-test.mjs URL', { self: true }],
  ['chase-run', 'node tools/chase-test.mjs URL --only=run --runs=20', { self: true }], ['chase-hide', 'node tools/chase-test.mjs URL --only=desk,pantry,vault,seat,stare,twice', { self: true }], ['chase-other', 'node tools/chase-test.mjs URL --only=posts,climb,gate,holster,bolt,front,back,face,eta,full --each=3', { self: true }], ['aim', 'node tools/aim-test.mjs URL'], ['turn', 'node tools/turn-test.mjs URL'],
  ...['stack', 'aim', 'story,stay', 'scam', 'hints,keys'].map((n) => [`order-${n.split(',')[0]}`, `node tools/order-test.mjs URL --only=${n}`]), ['order-shift', 'node tools/order-test.mjs URL --only=shift', { self: true }], // 現場秩序組
  ['weapons', 'node tools/weapons-test.mjs URL'], ['melee', 'node tools/melee-test.mjs URL'], ['catch', 'node tools/catch-test.mjs URL'], ['combo', 'node tools/combo-test.mjs URL'], ['mix', 'node tools/mix-test.mjs URL'], ['rage', 'node tools/rage-test.mjs URL'], ['cross', 'node tools/cross-test.mjs URL'], ['police-stuck', 'node tools/police-stuck.mjs URL'], ['bail', 'JOBS=2 node tools/bail-test.mjs URL'], ['chill', 'node tools/chill-test.mjs URL'],
  ['absurd', 'node tools/absurd-test.mjs URL'], ['coin', 'node tools/coin-test.mjs URL'], ['wpc', 'node tools/wpc-test.mjs URL'], ['walk-紅龍', 'ONLY=紅龍0,紅龍1,紅龍2,紅龍3,任務 node tools/walk-test.mjs URL'], ['walk-格點', 'ONLY=格點0,格點1,格點2 node tools/walk-test.mjs URL'], ['scene', 'JOBS=2 node tools/scene-test.mjs URL'], ['scene-new', 'JOBS=2 NEW=1 ONLY=new node tools/scene-test.mjs URL', { self: true }], ['stage', 'node tools/stage-test.mjs URL'], ['scene-check', 'node tools/scene-check.mjs URL'], ['bubble', 'node tools/bubble-test.mjs URL'], ...[1, 2, 3, 4, 5, 6].map((n) => [`sync-${n}`, `JOBS=2 SHARD=${n}/6 node tools/sync-test.mjs URL`]), ['scene-voice', 'JOBS=2 node tools/scene-voice-test.mjs URL', { self: true }],
  ['pacing', 'node tools/pacing-test.mjs URL --jobs 2'], ['check-tts', 'node tools/check-tts.mjs URL'], ['loud', 'node tools/loud-test.mjs URL'], ['sfx', 'node tools/sfx-test.mjs URL', { self: true }], ['net', 'node tools/net-test.mjs URL', { self: true }], ...[1, 2, 3, 4].map((n) => [`chaos-${n}`, `node tools/chaos-test.mjs URL --voices --part=${n}/4`]), ['state-full', 'node tools/state-test.mjs URL --device=pc', { self: true }],
].filter(([n]) => !opt.only || String(opt.only).split(',').some((x) => n.startsWith(x)));
const jobs = T.flatMap(([name, cmd, o = {}]) => (o.self || o.plain ? [1] : NTH).map((nth) => ({ name: nth > 1 ? `${name}（從第 ${nth} 班）` : name, nth, cmd: cmd.replace('URL', base).replaceAll('OUTDIR', join(tmpdir(), `accept-shots-${process.pid}`)).replace(/node (?=tools)/, nth > 1 ? 'node --import ./tools/nth-shift.mjs ' : 'node '), plain: o.plain, last: o.last })));
if (opt.list) { for (const j of jobs) console.log(`${j.name.padEnd(26)} ${j.cmd}`); process.exit(0); }
// 開跑前先核對網址上的就是現在這份原始碼：埠可能被別的工作樹佔著，那樣整套都會測到別人的版本
if (!opt.any) {
  const dir = mkdtempSync(join(tmpdir(), 'accept-build-')), name = (t) => /index-[\w-]+\.js/.exec(t)?.[0];
  execSync(`npx vite build --emptyOutDir --outDir "${dir}"`, { stdio: 'ignore' });
  const want = name(readFileSync(join(dir, 'index.html'), 'utf8')), got = name(await fetch(base).then((r) => r.text()).catch(() => ''));
  if (want !== got) { console.log(`✗ 版本不對：${base} 上是 ${got ?? '沒有回應或不是打包版'}，現在的原始碼打包出來是 ${want}。重新打包、換一個沒人用的埠再跑（真的要測別的版本加 --any）`); process.exit(2); }
  console.log(`版本對：${got}`);
}
const OUT = typeof opt.out === 'string' ? opt.out : mkdtempSync(join(tmpdir(), 'accept-')); mkdirSync(OUT, { recursive: true }); console.log(`${jobs.length} 項，記錄在 ${OUT}`);
const run = (j, lock) => new Promise((done) => {
  const file = join(OUT, `${j.name.replace(/[（） ]/g, '_')}.txt`), out = createWriteStream(file), cmd = `NTH=${j.nth} timeout 1500 sh -c '${j.cmd}'`; let t0 = Date.now();
  const p = lock ? spawn('flock', [join(LOCK, lock), 'sh', '-c', `echo "@@開始"; ${cmd}`]) : spawn('sh', ['-c', cmd]);
  p.stdout.on('data', (d) => { if (String(d).includes('@@開始')) t0 = Date.now(); out.write(d); }); p.stderr.on('data', (d) => out.write(d)); // 等鎖的時間不算
  p.on('close', (code) => { out.end(() => { const text = readFileSync(file, 'utf8'), last = text.trim().split('\n').filter((l) => /✗|FAIL|PASS|種問題|全過|錯誤/.test(l)); Object.assign(j, { code, sec: Math.round((Date.now() - t0) / 1000), note: (last.find((l) => /✗|FAIL/.test(l)) ?? last.at(-1) ?? '').trim().slice(0, 110), file }); console.log(`${code === 0 ? '✓' : code === 124 ? '⏱' : '✗'} ${j.name}　${j.sec} 秒　${j.note}`); done(); }); });
});
const queue = jobs.filter((j) => !j.plain); for (const j of jobs.filter((x) => x.plain && !x.last)) await run(j);
// 所有測試加起來最多開 6 頁：開太多，機器忙不過來，量時間的測試就不準。沒列的算 2 頁；一支自己就要 6 頁的輪到它時別支先等
const PAGES = [[/^(melee|mix|cross|restart|bubble|check-tts|scene-check|decide|police-stuck|sfx|goto|swipe)/, 3], [/^(chase|aim|turn|first-words|papers|monkey|bullet|state|hand-known|touchtest|right-hand|desk|face|weapons|wpc|absurd|chill|shift-sim|rage-count|gate|prop)/, 1], [/^(leave|finger|fresh|hand|judge|sync|served|scene|bail|pacing|chaos|prompt|nice|gone)/, 2], [/^(rage|loud|stage|coin)/, 5], [/^(moments|skip)/, 4], [/^(catch|combo|notice|rush|net)/, 6]];
const pages = (n) => (/^(leave|finger|fresh)/.test(n) ? 2 : PAGES.find(([re]) => re.test(n))?.[1] ?? 2), MAX = +(opt.pages ?? 6); let used = 0; const line = [];
const enter = (n) => new Promise((ok) => { line.push([n, ok]); step(); }), step = () => { while (line.length && (!used || used + line[0][0] <= MAX)) { const [n, ok] = line.shift(); used += n; ok(); } };
await Promise.all(String(opt.locks ?? 'a,b,c').split(',').map(async (l) => { while (queue.length) { const j = queue.shift(), n = pages(j.name); await enter(n); await run(j, l); used -= n; step(); } }));
for (const j of jobs.filter((x) => x.last)) await run(j); // 要等前面都跑完才算得出來的
const bad = jobs.filter((j) => j.code !== 0);
writeFileSync(join(OUT, 'result.md'), `| 項目 | 結果 | 秒 | 重點 |\n|---|---|---|---|\n${jobs.map((j) => `| ${j.name} | ${j.code === 0 ? '過' : j.code === 124 ? '超過時間' : '沒過'} | ${j.sec} | ${j.note.replaceAll('|', '／')} |`).join('\n')}\n`);
console.log(`\n${jobs.length} 項，${bad.length} 項沒過${bad.length ? `：${bad.map((j) => j.name).join('、')}` : ''}\n表格：${join(OUT, 'result.md')}`);
process.exit(bad.length ? 1 : 0);
