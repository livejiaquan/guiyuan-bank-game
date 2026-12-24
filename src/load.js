// 延後載入的分塊和資料都從這裡抓：失敗就隔一下再試（0.5、1、2、4、8 秒…），網路一恢復馬上再試。
// tries 不給就一直試到成功；有退路的（合成音、基本動作、跳過那段戲）才給上限，用完就丟錯誤讓呼叫的人走退路。
export const net = { onFail: null }; // onFail(第幾次)：標題畫面拿來告訴玩家網路不穩

export async function grab(get, { tries = Infinity } = {}) {
  for (let n = 1; ; n++) {
    try { return await get(); } catch (e) {
      net.onFail?.(n);
      if (n >= tries) throw e;
      if (n === 1) console.warn('[load] 沒抓到，等一下再試', e);
      await pause(Math.min(8000, 250 * 2 ** n));
      // vite 同一個樣式檔只抓一次：剛剛失敗的換成新的標籤，再抓一遍
      for (const l of document.querySelectorAll('link[rel=stylesheet]')) if (!l.sheet) l.replaceWith(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: l.href, crossOrigin: l.crossOrigin }));
    }
  }
}

const pause = (ms) => new Promise((done) => {
  const go = () => { clearTimeout(t); removeEventListener('online', go); done(); };
  const t = setTimeout(go, ms); addEventListener('online', go);
});
