// 有些測試要在頁面裡用遊戲自己的函式（算路線、列出事件名稱）：import('/src/scene/nav.js')。
// 開發伺服器本來就有這些檔；打包版沒有，這裡當場把那個檔包好給頁面，同一支測試就能測線上版那一份。
// 只能拿純計算的函式和常數：包出來的是另一份，跟遊戲正在跑的那一份不共用狀態。
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), cache = new Map();
export const bundle = (path) => { if (!cache.has(path)) cache.set(path, build({ entryPoints: [root + path.replace(/^\//, '')], bundle: true, format: 'esm', write: false, logLevel: 'silent', loader: { '.css': 'empty', '.png': 'dataurl', '.svg': 'dataurl' }, define: { 'import.meta.env.BASE_URL': '"/"', 'import.meta.env.DEV': 'false' } }).then((r) => r.outputFiles[0].text)); return cache.get(path); };
export async function fromSrc(page, base) {
  const r = await fetch(new URL('/src/main.js', base)).catch(() => null); if (/javascript/.test(r?.headers.get('content-type') ?? '')) return; // 開發伺服器：不用幫
  await page.route((u) => u.origin === new URL(base).origin && /^\/src\/.*\.js$/.test(u.pathname), async (route) => route.fulfill({ contentType: 'text/javascript', body: await bundle(new URL(route.request().url()).pathname) }));
}
