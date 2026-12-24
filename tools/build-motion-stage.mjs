// 把動作展示頁包成一個 html（程式和用到的語音都在裡面），雙擊就能開，也可以傳到手機。
// node tools/build-motion-stage.mjs [輸出檔]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { build } from 'esbuild';
const out = process.argv[2] ?? 'dist-motion/motion-stage.html';
const src = readFileSync('tools/motion-stage.js', 'utf8'), voices = {};
for (const key of new Set(src.match(/'(?:t_[a-z0-9]+|cust_[a-z0-9_]+)'/g).map((s) => s.slice(1, -1)))) voices[key] = 'data:audio/mpeg;base64,' + readFileSync(`public/voices/${key}.mp3`).toString('base64');
const { outputFiles } = await build({ entryPoints: ['tools/motion-stage.js'], bundle: true, minify: true, format: 'iife', write: false, target: 'es2022', define: { 'import.meta.env.BASE_URL': '""' } }).catch(() => process.exit(1));
const js = outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = readFileSync('tools/motion-stage.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, () => `<script>window.__voices=${JSON.stringify(voices)}</script>\n<script>${js}</script>`);
mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, html);
console.log(out, (html.length / 1e6).toFixed(2) + ' MB', Object.keys(voices).length + ' 句語音');
