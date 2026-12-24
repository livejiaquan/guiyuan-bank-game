// 把音效試聽頁打包成可以單獨放上網的靜態資料夾：node tools/build-audition.mjs [輸出資料夾=.preview/sfx-audition]
import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';
const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(process.argv[2] ?? path.join(root, '.preview/sfx-audition'));
await build({ root: path.join(root, 'tools'), base: './', publicDir: false, configFile: false, logLevel: 'warn', build: { outDir: out, emptyOutDir: false, rollupOptions: { input: path.join(root, 'tools/sfx-audition.html') } } });
fs.renameSync(path.join(out, 'sfx-audition.html'), path.join(out, 'index.html'));
fs.cpSync(path.join(root, 'public/sfx'), path.join(out, 'sfx'), { recursive: true });
console.log(`打包好了：${out}`);
