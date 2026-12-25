// 下班日報（面板和分享圖）、下班紀錄存摺。跟著上班那一包載入，不佔首屏。字怎麼選在 report-text.js，選結局在 game/endings.js。
import { FONT } from '../scene/textures.js';
import { fmtClock } from '../game/ledger.js';
import { ENDINGS, grade } from '../game/endings.js';
import { factRows, sections, niceLine, servedLine, memoText, isOops, rocDate } from './report-text.js';
export { recall, openingMsgs } from './report-text.js';

const SERIF = '"Songti TC","Noto Serif TC","Noto Serif CJK TC","PMingLiU",serif';
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
// 事件簿用號碼記人（A108），日報印出來的時候在每一行的第一個號碼後面補上他證件上的名字
const named = (f, t) => String(t).replace(/A\d+/, (a) => (f.names?.[a] ? `${a} ${f.names[a]}` : a));
const place = (s) => `雲朵路分行・3 號櫃檯${s.chill ? '・襄理請假' : ''}`;

export function endingHtml(key, s, unlocked) {
  const e = ENDINGS[key], f = s.facts, { help, nice, top, also, rest } = sections(f), who = (t) => esc(named(f, t));
  const li = (t) => `<li class="${isOops(t) ? 'bad' : ''}"><time>${fmtClock(t.min)}</time><span>${who(t.text)}</span></li>`;
  const helped = help.map((t) => `<li><time>${fmtClock(t.min)}</time><span><em>${t.tag}</em>${who(t.text)}</span></li>`).join('') + `<li><time></time><span><em>辦好</em>${esc(servedLine(f))}</span></li>`;
  const rows = factRows(f).map(([k, v, sub, bad]) => `<tr><th>${k}</th><td class="${bad ? 'bad' : ''}">${esc(v)}${sub.map((t) => `<small>${who(t)}</small>`).join('')}</td></tr>`).join('');
  return `<div class="ending-card">
    <div class="rp-scroll">
      <div class="rp-head"><b>桂圓銀行 營業日報</b><span>${place(s)}</span></div>
      <div class="rp-title">
        <div class="rp-what"><small>今天的下場</small><div class="big">${e.title}</div></div>
        <div class="rp-grade"><small>考績</small><b>${grade(key, f)}</b><i>${rocDate()}</i></div>
      </div>
      <p class="rp-desc">${esc(s.story)}</p>
      <div class="rp-log rp-help"><h3>今天幫到的人</h3><ol>${helped}</ol></div>
      <div class="rp-nice"><b>今天對你好的人</b>${niceLine(f, nice).map((t) => `<p>${who(t)}</p>`).join('')}</div>
      ${s.cctvUrl ? `<figure class="cctv-box"><img src="${s.cctvUrl}" alt="監視器畫面：${esc(s.cctvCaption)}" /><figcaption>CAM-03　${esc(s.cctvCaption)}</figcaption></figure>` : ''}
      <div class="rp-log"><h3>今天幹的好事</h3>${top.length ? `<ol>${top.map(li).join('')}</ol>` : '<p class="none">沒有。東西都還在桌上。</p>'}${also.length ? `<h3>店裡還發生</h3><ol>${also.map(li).join('')}</ol>` : ''}</div>
      <div class="rp-desk">
        <div class="rp-memo"><b>2 號櫃檯留的</b>${esc(memoText(f))}</div>
        <div class="rp-sign"><div>經辦<i>桂圓</i></div><div>覆核</div></div>
      </div>
      <table class="rp-facts">${rows}</table>
      ${rest.length ? `<details class="rp-more"><summary>其他紀錄 ${rest.length} 件</summary><ol>${rest.map(li).join('')}</ol></details>` : ''}
      <p class="rp-foot">下班紀錄 ${unlocked}/${Object.keys(ENDINGS).length}</p>
    </div>
    <div class="rp-saved" id="saved" role="status" hidden></div>
    <div class="rp-actions"><button class="primary" id="again">再上一班</button><button class="ghost" id="share">存成圖片</button></div>
  </div>`;
}

// 下班紀錄：存摺內頁。上過的班印出來，還沒遇到的寫一句提示
export function endingsListHtml(unlocked) {
  const all = Object.entries(ENDINGS);
  const rows = all.map(([k, e], i) => {
    const on = unlocked.includes(k);
    return `<tr class="${on ? '' : 'locked'}"><td>${String(i + 1).padStart(2, '0')}</td><td>${on ? e.title : `？？？<small>${e.hint}</small>`}</td><td>${on ? '<i>已登摺</i>' : '未登摺'}</td></tr>`;
  }).join('');
  return `<div class="pb-head"><b>下班紀錄</b><span>桂圓銀行　綜合存款存摺</span></div>
    <table class="pb"><thead><tr><th>行次</th><th>摘要</th><th>備註</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="pb-foot">已登摺 ${unlocked.length} 筆，共 ${all.length} 筆</p>
    <div class="row"><button class="ghost" id="closePanel">返回</button></div>`;
}

// 分享圖（9:16）：跟畫面上那張日報同一套樣子，順序也一樣，先寫幫到誰
export async function drawReport(key, s) {
  const e = ENDINGS[key], f = s.facts, { help, nice, top } = sections(f, 8);
  const W = 1080, H = 1920, GREEN = '#1d6a50', INK = '#1b2420', RED = '#c9281d', BAD = '#a51d15', GREY = '#6b675c', L = 64;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e3'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(29,106,80,0.07)'; for (let y = 200; y < H - 60; y += 60) g.fillRect(60, y, W - 120, 2); // 表單橫線
  g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = GREEN;
  g.font = `900 46px ${SERIF}`; g.fillText('桂圓銀行　營業日報', L, 112);
  g.textAlign = 'right'; g.font = `700 28px ${FONT}`; g.fillText(place(s), W - L, 110);
  g.fillRect(60, 134, W - 120, 6);
  // 下場＋考績章：章蓋在右上角，底緣到 y≈363；標題 7 個字以上縮小、內文從 y=406 起，都不會被章壓到
  g.textAlign = 'left'; g.fillStyle = GREY; g.font = `700 32px ${FONT}`; g.fillText('今天的下場', L, 214);
  g.fillStyle = INK; g.font = `900 ${e.title.length >= 7 ? 86 : 104}px ${SERIF}`; g.fillText(e.title, 60, 322);
  g.save(); g.translate(908, 246); g.rotate(-0.19); g.globalAlpha = 0.88;
  g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 112, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 98, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'center'; g.font = `900 26px ${FONT}`; g.fillText('考　績', 0, -58);
  g.font = `900 104px ${SERIF}`; g.fillText(grade(key, f), 0, 44);
  g.font = `800 22px ${FONT}`; g.fillText(rocDate(), 0, 82); g.restore();
  g.textAlign = 'left'; g.fillStyle = '#33403a'; g.font = `600 33px ${FONT}`;
  let y = wrap(g, s.story, L, 406, W - 2 * L, 47) + 34;
  // 照片在左，「今天對你好的人」在右
  let img = null; if (s.cctvUrl) { try { img = new Image(); img.src = s.cctvUrl; await img.decode(); } catch { img = null; } }
  const pw = 520, ph = Math.round(pw * 9 / 16), box = img ? { x: 672, w: W - L - 672, h: ph + 40 } : { x: 60, w: W - 120, h: 150 };
  if (img) {
    g.save(); g.translate(L + pw / 2 + 10, y + ph / 2 + 18); g.rotate(-0.02);
    g.shadowColor = 'rgba(0,0,0,0.3)'; g.shadowBlur = 24; g.shadowOffsetY = 9; g.fillStyle = '#fff'; g.fillRect(-pw / 2 - 14, -ph / 2 - 14, pw + 28, ph + 70);
    g.shadowColor = 'transparent'; g.drawImage(img, -pw / 2, -ph / 2, pw, ph);
    g.fillStyle = '#555'; g.textAlign = 'center'; g.font = `700 25px ${FONT}`; g.fillText(fit(g, s.cctvCaption, pw), 0, ph / 2 + 38); g.restore();
  }
  g.fillStyle = 'rgba(255,253,246,0.9)'; g.strokeStyle = GREEN; g.lineWidth = 3; g.fillRect(box.x, y, box.w, box.h); g.strokeRect(box.x, y, box.w, box.h);
  g.fillStyle = GREEN; g.font = `900 30px ${SERIF}`; g.fillText('今天對你好的人', box.x + 20, y + 46);
  g.fillStyle = INK; g.font = `700 29px ${FONT}`;
  { const max = Math.floor((box.h - 66) / 42); let ls = breakLines(g, named(f, niceLine(f, nice)[0]), box.w - 40); if (ls.length > max) { ls = ls.slice(0, max); ls[max - 1] = `${ls[max - 1].slice(0, -1)}…`; } ls.forEach((t, i) => g.fillText(t, box.x + 20, y + 92 + i * 42)); }
  y += (img ? ph + 98 : box.h + 30);
  // 兩段清單：一件事最多兩行，放不下就少列一件
  const gy = H - 490, lh = 45, rowsFit = () => Math.max(0, Math.floor((gy - 24 - y) / lh)), cut = W - L - 180;
  const list = (title, items, room) => {
    g.textAlign = 'left'; g.fillStyle = GREEN; g.font = `900 34px ${SERIF}`; g.fillText(title, L, y + 34); g.fillRect(60, y + 46, W - 120, 3); y += 88; g.font = `700 30px ${FONT}`;
    let used = 0;
    for (const t of items) {
      let ls = breakLines(g, named(f, t.text), cut); if (ls.length > 2) ls = [ls[0], fit(g, ls.slice(1).join(''), cut)];
      if (used + ls.length > room) continue;
      g.fillStyle = GREY; g.fillText(t.min == null ? t.tag : fmtClock(t.min), L, y); g.fillStyle = isOops(t) ? BAD : INK;
      for (const ln of ls) { g.fillText(ln, 180, y); y += lh; } used += ls.length;
    }
    y -= 8;
  };
  const total = rowsFit() - 4, mine = [...help, { tag: '辦好', text: servedLine(f) }];
  const forTop = Math.min(top.length ? 4 : 1, Math.floor(total / 2));
  list('今天幫到的人', mine.length > 1 ? [mine.at(-1), ...help] : mine, Math.max(1, total - forTop));
  list('今天幹的好事', top.length ? top : [{ tag: '', text: '沒有。東西都還在桌上。' }], Math.max(1, rowsFit() - 2));
  // 表格：六格
  const cw = (W - 120) / 3, ch = 104, tiles = factRows(f).filter(([k]) => ['辦完', '客訴', '軋帳', '協銷', '襄理', '警察'].includes(k));
  g.strokeStyle = GREEN; g.lineWidth = 3;
  tiles.forEach(([k, v, , bad], i) => {
    const x = 60 + (i % 3) * cw, ty = gy + Math.floor(i / 3) * ch;
    g.fillStyle = 'rgba(255,253,246,0.85)'; g.fillRect(x, ty, cw, ch); g.strokeRect(x, ty, cw, ch);
    g.fillStyle = GREEN; g.font = `700 24px ${FONT}`; g.fillText(k, x + 16, ty + 34);
    g.fillStyle = bad ? BAD : INK; g.font = `900 ${String(v).length > 7 ? 30 : 40}px ${FONT}`; g.fillText(String(v), x + 16, ty + 84);
  });
  // 便條
  g.save(); g.translate(L, H - 270); g.rotate(-0.025);
  g.shadowColor = 'rgba(0,0,0,0.28)'; g.shadowBlur = 20; g.shadowOffsetY = 8;
  g.fillStyle = '#ffe169'; g.fillRect(0, 0, 640, 198); g.shadowColor = 'transparent';
  g.fillStyle = '#6a5a12'; g.font = `700 24px ${FONT}`; g.fillText('2 號櫃檯留的', 24, 38);
  g.fillStyle = '#2a2410'; g.font = `800 31px ${FONT}`; wrap(g, memoText(f), 24, 82, 592, 42);
  g.restore();
  // 經辦章
  g.save(); g.translate(900, H - 170); g.rotate(0.14); g.globalAlpha = 0.88;
  g.strokeStyle = RED; g.fillStyle = RED; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 56, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'center'; g.font = `900 36px ${SERIF}`; g.fillText('桂圓', 0, 13); g.restore();
  g.textAlign = 'center'; g.fillStyle = '#8a8678'; g.font = `600 26px ${FONT}`;
  g.fillText('15:30 鐵門後：桂圓的一天｜虛構銀行，與現實金融機構無關', W / 2, H - 34);
  return c;
}

// 「存成圖片」。圖在日報打開的時候就先畫好：手機的分享要在手指點下去的當下開，等畫完再開會被系統擋
export function wireSave(key, s, { btn, box, touch }) {
  const name = `桂圓的一天-${ENDINGS[key].title}.png`;
  let made = null, busy = false, url = null;
  const make = () => (made ??= drawReport(key, s).then((c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('圖沒有畫出來'))), 'image/png'))).catch((e) => { made = null; throw e; }));
  setTimeout(() => make().catch(() => {}), 500);
  const tell = (text, bad = false) => {
    box.hidden = false; box.classList.toggle('bad', bad); box.innerHTML = `${url ? `<img src="${url}" alt="日報圖片" />` : ''}<p>${esc(text)}</p><button class="ghost" aria-label="關掉">好</button>`;
    box.querySelector('button').onclick = () => { box.hidden = true; };
  };
  btn.onclick = async () => {
    if (busy) return; busy = true; const label = btn.textContent; btn.textContent = '畫圖中…';
    try {
      const blob = await make(); url ??= URL.createObjectURL(blob);
      const file = new File([blob], name, { type: 'image/png' });
      if (touch && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: '桂圓的一天' }); tell('交給你選的 App 了。想再存一份，長按這張圖也可以。'); }
        catch (e) { tell(e?.name === 'AbortError' ? '你按了取消，圖還沒存。長按這張圖可以直接存。' : '手機不給分享。長按這張圖，選「儲存影像」。'); }
      } else {
        const a = document.createElement('a'); a.download = name; a.href = url; document.body.append(a); a.click(); a.remove();
        tell(touch ? `已經開始下載：${name}。沒看到的話，長按這張圖也可以存。` : `開始下載了：${name}，在「下載」資料夾`);
      }
    } catch (e) { console.error(e); tell('圖沒有畫出來，再按一次試試。', true); }
    busy = false; btn.textContent = label;
  };
  return () => { if (url) URL.revokeObjectURL(url); };
}

// 折行：一串數字、英數（100、A101、1,200,000）不拆開；句號、逗號不放行首，寧可讓這一行多一個字
function breakLines(g, text, maxW) {
  const lines = []; let line = '';
  for (const tok of String(text).match(/[0-9A-Za-z.,:]+|[\s\S]/gu) ?? []) {
    if (line && g.measureText(line + tok).width > maxW && !'。，、！？」）'.includes(tok)) { lines.push(line); line = tok; } else line += tok;
  }
  if (line) lines.push(line);
  return lines;
}
function wrap(g, text, x, y, maxW, lh) {
  const lines = breakLines(g, text, maxW);
  lines.forEach((ln, i) => g.fillText(ln, x, y + i * lh));
  return y + Math.max(0, lines.length - 1) * lh;
}
function fit(g, text, w) { let t = String(text); if (g.measureText(t).width <= w) return t; while (t.length > 2 && g.measureText(`${t}…`).width > w) t = t.slice(0, -1); return `${t}…`; }
