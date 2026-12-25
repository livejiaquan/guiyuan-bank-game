// 結局之後的事：存成圖片看得到結果（電腦下載、手機分享／取消／不給分享）、下班紀錄的提示、再上一班的開場訊息會換而且提到上一班。
// 走玩家的路（標題 → 打卡上班 → 開場訊息），只有收班用 endNow 直接收。
// node tools/ending-save.mjs [url] [輸出資料夾] [pc,phone]
import fs from 'node:fs';
import { launch } from './play-kit.mjs';
const base = process.argv[2] ?? 'http://localhost:5173/', out = process.argv[3] ?? 'shots', devs = (process.argv[4] ?? 'pc,phone').split(',');
fs.mkdirSync(out, { recursive: true }); let bad = 0;
const check = (name, ok, got = '') => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${name}　${typeof got === 'string' ? got : JSON.stringify(got)}`); };
const browser = await launch();
await Promise.all(devs.map(async (dev) => {
  const touch = dev === 'phone', ctx = await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true } : { viewport: { width: 1280, height: 720 }, acceptDownloads: true });
  const page = await ctx.newPage(), errs = []; page.setDefaultTimeout(60000); page.on('pageerror', (e) => { if (!/pointer lock/i.test(e.message)) errs.push(e.message); });
  if (touch) await page.addInitScript(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async (o) => { const how = window.__how ?? 'ok'; window.__shared.push(o.files?.[0]?.size ?? 0); if (how !== 'ok') throw new DOMException('x', how); }; });
  const press = async (sel) => (touch ? page.locator(sel).tap() : page.locator(sel).click()), text = (sel) => page.evaluate((q) => document.querySelector(q)?.innerText.replace(/\s+/g, ' ').trim() ?? '', sel);
  // 開場訊息：等到「我」的那一句出現就整串讀下來，再按略過
  const opening = async () => { await page.waitForFunction(() => document.querySelector('#chatBody .msg.me'), null, { polling: 100 }); const t = await text('#chatBody'); return t; };
  const go = async () => { await page.evaluate(() => document.getElementById('skip').click()); await page.waitForFunction(() => window.__game.state() === 'play' && window.__game.shift?.react?.mayhem?.weapons, null, { polling: 100 }); };
  const end = async (key, f) => { await page.evaluate(([k, src]) => { const s = window.__game.shift; new Function('s', src)(s); s.endNow(k); }, [key, f]); await page.waitForFunction(() => window.__game.state() === 'ending', null, { polling: 100 }); await page.waitForTimeout(700); };
  await page.goto(base + '?quality=low', { waitUntil: 'load' }); await press('#begin');
  const first = await opening(); await go();
  await end('fired', "s.s.served = 4; s.ledger.log('scam_stopped', 'A102 那筆 30 萬沒有匯出去', { who: 'A102' });");
  check(`${dev}：沒有大事也有照片（櫃檯的你）`, await page.evaluate(() => !!document.querySelector('.cctv-box img')), await text('.cctv-box figcaption'));
  // 存圖
  if (touch) {
    await press('#share'); await page.waitForSelector('#saved:not([hidden])'); check('手機：分享出去', (await page.evaluate(() => window.__shared[0])) > 20000, await text('#saved p'));
    await page.evaluate(() => { window.__how = 'AbortError'; }); await press('#saved button'); await press('#share'); await page.waitForFunction(() => /取消/.test(document.querySelector('#saved p')?.innerText ?? '')); check('手機：按了取消會說還沒存', true, await text('#saved p'));
    await page.evaluate(() => { window.__how = 'NotAllowedError'; }); await press('#saved button'); await press('#share'); await page.waitForFunction(() => /不給分享/.test(document.querySelector('#saved p')?.innerText ?? '')); check('手機：不給分享會教你長按', !!(await page.$('#saved img')), await text('#saved p'));
  } else {
    const [d] = await Promise.all([page.waitForEvent('download'), press('#share')]); await page.waitForSelector('#saved:not([hidden])');
    // snap 版的 Chromium 把下載檔放在自己的 /tmp，外面讀不到：看瀏覽器說有沒有失敗，圖的內容從頁面拿
    const fail = await d.failure(), png = Buffer.from(await page.evaluate(async () => { const b = await (await fetch(document.querySelector('#saved img').src)).arrayBuffer(); let t = ''; for (const x of new Uint8Array(b)) t += String.fromCharCode(x); return btoa(t); }), 'base64');
    fs.writeFileSync(`${out}/share-pc.png`, png); check('電腦：瀏覽器下載成功', !fail && png.length > 20000, `${d.suggestedFilename()}（${Math.round(png.length / 1024)} KB）　${await text('#saved p')}${fail ?? ''}`);
  }
  await page.screenshot({ path: `${out}/saved-${dev}.png` }); await press('#saved button');
  // 下班紀錄：沒拿到的只給提示，不寫名字
  const lock = await page.evaluate(() => { const g = window.__game; void g; return document.querySelector('.rp-unlocked, .pb, details')?.innerText?.slice(0, 80) ?? ''; }); void lock;
  // 再上一班：訊息要換、要提到上一班
  await press('#again'); const second = await opening(); check(`${dev}：第二班的開場訊息換了`, second !== first, second.slice(0, 160)); check(`${dev}：提到上一班被叫回家`, /人資/.test(second)); await page.screenshot({ path: `${out}/opening2-${dev}.png` }); await go();
  await end('quit', 's.s.served = 1;'); await press('#again'); const third = await opening(); check(`${dev}：第三班又不一樣，提到從後門走掉`, /後門/.test(third) && third !== second, third.slice(0, 160)); await go();
  // 標題的下班紀錄
  await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => /2\/9/.test(document.getElementById('endingCount')?.textContent ?? ''), null, { polling: 100 });
  await page.evaluate(() => document.getElementById('endingCount').closest('button').click()); await page.waitForFunction(() => /？？？/.test(document.getElementById('panel')?.innerText ?? ''), null, { polling: 100 });
  const book = await text('#panel'); check(`${dev}：拿到 2 種，另外 7 種只有提示`, (book.match(/？？？/g) ?? []).length === 7 && /襄理叫你先回家/.test(book) && !/考績甲等/.test(book), book.slice(0, 200)); await page.screenshot({ path: `${out}/book-${dev}.png` });
  check(`${dev}：沒有 JS 錯誤`, !errs.length, errs.slice(0, 3)); await ctx.close();
}));
await browser.close(); console.log(bad ? `沒過 ${bad} 項` : '通過'); process.exit(bad ? 1 : 0);
