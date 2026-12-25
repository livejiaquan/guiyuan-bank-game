// 一班裡真的講出口的每一句，有沒有錄音。掛在本來就會整班玩完的測試上（monkey、shift-sim、ending-play），不用另外跑。
// 沒有錄音的句子會落到瀏覽器代唸，iPhone 上等於沒聲音。預設設定 0 句例外；網址加 ?new=1（連沒錄音的新句子一起上場）只列出來，不算錯。
//   const V = await watchVoices(page);   開頁面之後叫一次（goto 前後都可以）
//   const { n, miss } = await V.end();   收尾時拿：講了幾句、哪幾句沒有錄音
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(import.meta.dirname, '../public/voices');
const HOOK = () => {
  if (window.__voiced) return; const L = window.__voiced = { n: 0, on: false, keys: {}, miss: {} };
  const t = setInterval(() => {
    const v = window.__game?.shift?.voice; if (!v?.play) return; clearInterval(t); L.on = true;
    const play = v.play; // 真的出聲的那一格：被總管擠掉、沒講出來的不算
    v.play = function (o) {
      // 照 play() 自己挑到的那個檔記，不要另外再挑一次（群組是隨機挑的）
      let key = o.key ?? null, text = o.text, first = true; const pick = this.pickKey, find = this.keyForText;
      this.pickKey = (...a) => { const r = pick.apply(this, a); if (r && !o.key && first) { first = false; key = r.key; text ??= r.text; } return r; };
      this.keyForText = (...a) => { const k = find.apply(this, a); if (!o.key && !o.group && first) { first = false; key = k; } return k; };
      let out; try { out = play.call(this, o); } finally { this.pickKey = pick; this.keyForText = find; }
      text = (key && this.manifest[key]?.text) ?? text ?? '';
      if (!/[\p{L}\p{N}]/u.test(text.replace(/（[^）]*）/g, ''))) return out; // 只有停頓或動作，本來就沒有聲音
      L.n++; if (key && this.manifest[key]) L.keys[key] = text;
      else { const id = `${(o.name ?? '').replace(/A\d+/g, 'A幾號') || '？'}（${o.speaker || o.person?.voiceId || '?'}）：${text.replace(/A\d+/g, 'A幾號')}`; L.miss[id] = (L.miss[id] ?? 0) + 1; }
      return out;
    };
  }, 20);
};

export async function watchVoices(page) {
  await page.addInitScript(HOOK); await page.evaluate(HOOK).catch(() => {});
  return {
    async end() {
      const r = await page.evaluate(() => ({ ...window.__voiced, all: /[?&]new=1(&|$)/.test(location.search) })), miss = Object.entries(r.miss).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}（${n} 次）`);
      for (const [k, t] of Object.entries(r.keys)) if (!existsSync(join(DIR, `${k}.mp3`))) miss.push(`清單有、檔案不在：${k}　${t}`);
      return { n: r.n, on: r.on, all: r.all, miss, bad: r.all ? [] : [...miss.map((m) => `沒有錄音：${m}`), ...(r.on && r.n ? [] : ['語音記錄沒有掛上去，或一整班沒有人講話'])] };
    },
  };
}
export const voiceLine = (r) => `講出口 ${r.n} 句，沒有錄音 ${r.miss.length} 種${r.all ? '（?new=1，只列出來）' : ''}${r.miss.length ? `：\n  ${r.miss.slice(0, 40).join('\n  ')}` : ''}`;
