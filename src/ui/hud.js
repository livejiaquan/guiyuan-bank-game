// HTML 疊層：時鐘、號碼單、字幕、提示、面板、開場群組訊息、下班日報。沒有量表、沒有分數。
import { drawLogoBadge, FONT } from '../scene/textures.js';
import { STEP_DEFS, bizOf } from '../game/events.js';
import { fmtClock } from '../game/ledger.js';

const $ = (id) => document.getElementById(id);

const STEP_SVGS = {
  ask: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
  id: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="8" cy="12" r="2.2"/><line x1="13" y1="10" x2="19" y2="10"/><line x1="13" y1="14" x2="17" y2="14"/></svg>',
  computer: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
  count: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/></svg>',
  stamp: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M5 20h14"/><path d="M7 16h10l-1-4H8l-1 4z"/><path d="M12 12V6a2 2 0 1 0-4 0h8a2 2 0 1 0-4 0"/></svg>',
  passbook: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
  phone: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
  drawer: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="10" y1="8" x2="14" y2="8"/><line x1="10" y1="16" x2="14" y2="16"/></svg>',
  give: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>',
};

const GOAL_ARROW_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 8 16 12 12 16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>';
const GOAL_ALERT_SVG = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>';

export const ENDINGS = {
  legend: { title: '考績甲等', desc: '辦完的客人沒有一位客訴，帳也對。襄理在群組貼了你的照片，配字「大家學起來」。你只想回家睡覺。' },
  normal: { title: '準時下班', desc: '鐵門拉下來，帳對完，打卡。今天沒有奇蹟，也沒出大事。' },
  fund: { title: '自己買基金', desc: '協銷沒到，襄理「建議」你先從自己開始。這個月的薪水有一部分變成基金對帳單。' },
  guardian: { title: '派出所送來感謝狀', desc: '今天有幾筆錢差點被騙走，卡在你這個窗口沒匯出去。客人只覺得你很囉嗦。派出所說下禮拜來頒感謝狀，要拍照。' },
  overnight: { title: '抓帳抓到半夜', desc: '差的那筆錢一直沒找到。整間分行陪你翻傳票、翻垃圾桶，警衛大哥出去買了宵夜。' },
  viral: { title: '上了爆料社團', desc: '有人把影片貼上網，標題是「這家銀行的行員」。晚上總行公關打電話來，問影片裡那個人是不是你。' },
  fired: { title: '襄理叫你先回家', desc: '還沒三點半，你的抽屜已經清空了。襄理說明天人資會打給你。珮珮姐多了一個窗口要顧。' },
  arrested: { title: '去派出所做筆錄', desc: '警察很客氣，請你一起回派出所一趟。筆錄做到晚上八點，襄理在外面等到你出來。' },
  quit: { title: '不幹了', desc: '你推開後門走出去，外面太陽很大。手機一直震，你把它調成飛航模式。' },
};

// 考績：甲乙丙丁，只看今天的事實
export function grade(key, f) {
  if (key === 'arrested' || key === 'fired' || key === 'quit') return '丁';
  const c = f.complaints.length;
  if (c >= 2 || f.hurt > 0 || key === 'viral' || key === 'overnight') return '丙';
  if (key === 'legend' || (c === 0 && f.hits === 0 && f.served >= 14)) return '甲';
  return '乙';
}

const EMPTY_FACTS = { served: 0, complaints: [], cashDiff: null, cashNote: '', auditNotes: [], perf: 0, bossTalks: 0, bossLevel: 0, police: 0, alarms: 0, hits: 0, hurt: 0, filmed: 0, scams: 0, bento: 0, microwave: 0, cracker: 0, timeline: [] };
const factsOf = (s) => ({ ...EMPTY_FACTS, served: s.served ?? 0, perf: s.perf ?? 0, ...(s.facts ?? {}) });
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// 日報上的事實列：[欄位, 內容, 補充小字陣列, 是不是壞事]
function factRows(f) {
  const rows = [];
  rows.push(['辦完', `${f.served} 位`, [], false]);
  rows.push(['客訴', f.complaints.length ? `${f.complaints.length} 件` : '沒有', f.complaints.map((c) => `${fmtClock(c.min)} ${c.who ? c.who + ' ' : ''}${c.via && c.via !== '當場' ? '（' + c.via + '）' : ''}${c.text}`), f.complaints.length > 0]);
  const cash = f.cashDiff == null ? '還沒軋帳' : f.cashDiff === 0 ? '帳平' : `差 ${f.cashDiff} 元`;
  rows.push(['軋帳', cash, [f.cashDiff ? f.cashNote : '', ...f.auditNotes].filter(Boolean), !!f.cashDiff && f.cashNote === '沒找到']);
  rows.push(['協銷', `${f.perf} / 3`, [], false]);
  rows.push(['襄理', f.bossTalks ? `走出來 ${f.bossTalks} 次` : '沒為了你走出辦公室', [], f.bossTalks >= 3]);
  rows.push(['警察', f.police ? `來了 ${f.police} 次` : '沒來', f.alarms ? [`誤觸警鈴 ${f.alarms} 次`] : [], f.police > 0]);
  if (f.scams) rows.push(['攔下', `${f.scams} 筆沒有匯出去`, [], false]);
  const lunch = f.bento || f.microwave ? `吃了 ${f.bento} 口・微波 ${f.microwave} 次` : '一口都沒吃到';
  rows.push(['便當', lunch, f.cracker ? [`蘇打餅 ${f.cracker} 片`] : [], false]);
  return rows;
}

export class Hud {
  constructor() {
    this.app = $('app');
    this.toastBox = $('toasts');
    this.subTimer = 0;
      }

  view(v) { this.app.dataset.view = v; }

  drawLogo() {
    const c = $('logo'), g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    drawLogoBadge(g, 150, 180, 120);
    g.fillStyle = '#1d4a3c'; g.textBaseline = 'middle';
    g.font = `900 150px ${FONT}`; g.fillText('15:30', 300, 130);
    g.fillStyle = '#d7141a'; g.font = `900 104px ${FONT}`; g.fillText('鐵門後', 310, 270);
    // 鐵捲門條紋
    g.fillStyle = 'rgba(29,74,60,0.18)';
    for (let y = 60; y < 330; y += 22) g.fillRect(700, y, 170, 12);
  }

  // 以前的量表與分數都拿掉了。留著空函式，舊程式呼叫不會出錯。
  stats() {}
  score() {}
  combo() {}
  patience() {}
  deckBadges() {}

  clock(min, late) {
    $('clock').textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
    $('clock').parentElement.classList.toggle('late', !!late);
    const left = Math.max(0, Math.ceil(15 * 60 + 30 - min));
    $('clockSub').textContent = left > 0 ? `關門前 ${left} 分` : '鐵門拉下';
  }

  queue(served, waiting) { $('served').textContent = served; $('waiting').textContent = waiting; }

  task(svc) {
    const box = $('task');
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    delete $('taskSteps').dataset.audit;
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = bizOf(e);
    $('taskTitle').textContent = e.amount ? `NT$ ${e.amount}` : '';
    const row = $('taskSteps');
    row.innerHTML = svc.steps.map((st, i) => {
      const d = STEP_DEFS[st];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex && svc.arrived ? 'now' : '';
      const svg = cls === 'done' ? '' : (STEP_SVGS[st] ?? '');
      return `<span class="step ${cls}">${svg}${d.short ?? d.label}</span>`;
    }).join('');
    const b = $('taskBadge'); b.className = ''; b.textContent = '';
    this.#scrollSteps(row);
  }

  // 步驟固定一行：捲到現在這一步（左邊留一個剛辦完的），右邊還有沒露出來的就淡出
  #scrollSteps(box) {
    const cur = box.querySelector('.now') ?? box.querySelector('.step:not(.done)') ?? box.lastElementChild;
    const max = Math.max(0, box.scrollWidth - box.clientWidth);
    const prev = cur?.previousElementSibling;
    const x = Math.min(max, Math.max(0, (prev ?? cur)?.offsetLeft ?? 0));
    box.scrollLeft = x;
    box.classList.toggle('more', max - x > 4);
  }

  // 現在要做什麼（畫面上方導引列）。kind: '' | 'wait' | 'alert'
  goal(text, icon = '', kind = '', onTap = null) {
    const g = $('goal');
    this.goalTap = onTap;
    if (!g.dataset.wired) { g.dataset.wired = 1; g.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.goalTap?.(); }); }
    if (!text) { g.classList.add('hidden'); this.goalText = null; return; }
    const key = text + kind + (onTap ? 't' : '');
    if (this.goalText === key) return;
    this.goalText = key;
    $('goalText').textContent = text;
    $('goalIcon').innerHTML = kind === 'alert' ? GOAL_ALERT_SVG : GOAL_ARROW_SVG;
    g.className = kind + (kind === 'wait' ? '' : ' pulse') + (onTap ? ' tap' : '');
  }

  // 教學手指／畫面外箭頭：screen = {x, y, onScreen, angle}
  pointer(screen, showHand) {
    const gh = $('ghost'), ed = $('edge');
    if (!screen) { gh.classList.add('hidden'); ed.classList.add('hidden'); return; }
    if (screen.onScreen) {
      ed.classList.add('hidden');
      gh.classList.toggle('hidden', !showHand);
      gh.style.left = screen.x + 'px'; gh.style.top = screen.y + 'px';
    } else {
      gh.classList.add('hidden');
      ed.classList.remove('hidden');
      ed.style.left = (screen.x - 18) + 'px'; ed.style.top = (screen.y - 20) + 'px';
      ed.style.transform = `rotate(${screen.angle + Math.PI / 2}rad)`;
    }
  }

  // 流程小確認（點到的位置往上飄的一小行字）
  pop(x, y, text, kind = '') {
    const d = document.createElement('div');
    d.className = 'popnum ' + kind; d.textContent = text;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    $('pops').appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  // 15:30 抓帳：沿用感熱紙交易單顯示倒數
  audit(sec, where) {
    const box = $('task');
    box.classList.remove('hidden');
    $('taskNo').textContent = '軋帳';
    $('taskWho').textContent = `剩 ${Math.max(0, Math.ceil(sec))} 秒`;
    $('taskTitle').textContent = '帳不平';
    const steps = $('taskSteps');
    if (!steps.dataset.audit) { // 每一格都會進來，內容只放一次
      steps.dataset.audit = 1; steps.classList.remove('more'); steps.scrollLeft = 0;
      steps.innerHTML = `<span class="step now">找出差額</span><span class="step">地板、櫃檯下、垃圾桶</span>`;
    }
    const b = $('taskBadge'); b.className = 'safe'; b.textContent = where ? where : '';
  }

  hint(text, key = 'E') {
    const h = $('hint');
    if (!text) { h.classList.remove('on'); $('cross').classList.remove('on'); return; }
    h.innerHTML = `<kbd>${key}</kbd>${text}`;
    h.classList.add('on'); $('cross').classList.add('on');
  }

  toast(text, kind = '', ms = 2600) {
    const d = document.createElement('div');
    d.className = 'toast ' + kind; d.textContent = text;
    this.toastBox.appendChild(d);
    while (this.toastBox.children.length > 3) this.toastBox.firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }

  subtitle(who, text, seconds = 3) {
    $('subWho').textContent = who || '';
    $('subText').textContent = text;
    $('subtitle').classList.remove('hidden');
    this.subTimer = Math.max(2.2, seconds + 1.2);
  }

  // 以前是畫面中央的大字卡，現在只是一則普通通知
  caption(text, seconds = 2.4) { this.toast(text, '', seconds * 1000 + 600); }

  // 「丟」上面那張小標籤：現在按下去會丟什麼。空手時丟的是號碼牌。
  held(text) { const h = $('held'); h.classList.toggle('empty', !text); h.textContent = text || '號碼牌'; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
  }

  panel(html) { $('panel').innerHTML = html; }

  howtoHtml() {
    return `<h1>怎麼玩</h1>
      <p>你是 3 號櫃檯。按叫號，客人走過來，照左上那張單子一步一步辦：看證件、打電腦、點鈔、蓋章、把東西還給他。黃色圈圈是下一個要點的地方。</p>
      <p>桌上的東西都拿得起來，也都丟得出去。麥克風可以廣播，暫停受理的牌子可以立起來，抽屜可以開，隔壁 2 號是珮珮姐。你也可以走出櫃檯。</p>
      <p>沒有分數。你做了什麼，分行裡的人都看得到，後果自己會找上門。15:30 拉鐵門、軋帳，下班會拿到一張今天的日報。</p>
      <h3>操作</h3><p>手機：直接點畫面上的東西，左下搖桿走路，右下是櫃檯按鍵。<br>電腦：點一下畫面鎖定滑鼠，WASD 走路，左鍵或 E 拿和用，右鍵或 F 丟，按住 Q 自動走到下一步。</p>`;
  }

  endingHtml(key, s, unlocked) {
    const e = ENDINGS[key] ?? ENDINGS.normal;
    const f = factsOf(s);
    const cctv = s.cctvUrl
      ? `<figure class="cctv-box"><img src="${s.cctvUrl}" alt="3 號櫃檯監視器畫面" /><figcaption>CAM-03 監視器畫面</figcaption></figure>`
      : '';
    const rows = factRows(f).map(([k, v, sub, bad]) =>
      `<tr><th>${k}</th><td class="${bad ? 'bad' : ''}">${esc(v)}${sub.map((t) => `<small>${esc(t)}</small>`).join('')}</td></tr>`).join('');
    const li = (t) => `<li class="k-${t.kind}"><time>${fmtClock(t.min)}</time><span>${esc(t.text)}</span></li>`;
    const head = f.timeline.slice(0, 12), rest = f.timeline.slice(12);
    const log = f.timeline.length
      ? `<ol>${head.map(li).join('')}</ol>${rest.length ? `<details><summary>還有 ${rest.length} 件</summary><ol>${rest.map(li).join('')}</ol></details>` : ''}`
      : '<p class="none">今天沒有需要寫進日報的事。</p>';
    return `<div class="ending-card">
      <div class="rp-head"><span>桂圓銀行 雲朵路分行</span><span>3 號櫃檯 營業日報${s.chill ? '（襄理請假）' : ''}</span></div>
      <div class="rp-title"><div class="big">${e.title}</div><div class="rp-grade"><div><small>考績</small><b>${grade(key, f)}</b></div></div></div>
      <p>${e.desc}</p>
      ${cctv}
      <table class="rp-facts">${rows}</table>
      <div class="rp-log"><h3>今天的事</h3>${log}</div>
      <p class="rp-foot">下班紀錄 ${unlocked}/${Object.keys(ENDINGS).length}</p>
      <div class="row"><button class="primary" id="again">再上一班</button><button class="ghost" id="share">存成圖片</button></div>
    </div>`;
  }

  endingsListHtml(unlocked) {
    return `<h1>下班紀錄</h1><ul class="elist">${Object.entries(ENDINGS).map(([k, e]) =>
      `<li class="${unlocked.includes(k) ? '' : 'locked'}">${unlocked.includes(k) ? e.title : '？？？'}</li>`).join('')}</ul>
      <div class="row"><button class="ghost" id="closePanel">返回</button></div>`;
  }

  // 日報分享圖（9:16）：結局、考績、監視器畫面、事實、今天的事
  async shareImage(key, s) {
    const e = ENDINGS[key] ?? ENDINGS.normal;
    const f = factsOf(s);
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d');
    g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1d4a3c'; g.fillRect(0, 0, c.width, 330);
    for (let y = 24; y < 310; y += 40) { g.fillStyle = y % 80 ? '#22574a' : '#1a443a'; g.fillRect(0, y, c.width, 26); }
    drawLogoBadge(g, 170, 165, 105);
    g.textAlign = 'left'; g.fillStyle = '#ffd21f'; g.font = `900 40px ${FONT}`; g.fillText('3 號櫃檯 營業日報', 310, 120);
    g.fillStyle = '#fff'; g.font = `900 ${e.title.length > 7 ? 64 : 80}px ${FONT}`; g.fillText(e.title, 310, 225);
    // 考績章
    g.save(); g.translate(950, 190); g.rotate(-0.14);
    g.strokeStyle = '#ff6b6b'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 78, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ff8a8a'; g.textAlign = 'center'; g.font = `900 26px ${FONT}`; g.fillText('考績', 0, -34);
    g.font = `900 78px ${FONT}`; g.fillText(grade(key, f), 0, 44); g.restore();

    let y = 400;
    if (s.cctvUrl) {
      try {
        const img = new Image(); img.src = s.cctvUrl; await img.decode();
        g.fillStyle = '#111'; g.fillRect(74, 366, 932, 532);
        g.drawImage(img, 84, 376, 912, 512);
        y = 960;
      } catch { /* 沒有截圖就不放 */ }
    }
    g.textAlign = 'center'; g.fillStyle = '#333'; g.font = `700 36px ${FONT}`;
    y = wrap(g, e.desc, 540, y, 920, 52) + 70;

    const tiles = factRows(f).filter(([k]) => ['辦完', '客訴', '軋帳', '協銷', '襄理', '警察'].includes(k));
    tiles.forEach(([k, v], i) => {
      const x = 210 + (i % 3) * 330, ty = y + Math.floor(i / 3) * 170;
      g.fillStyle = '#eef3f0'; g.fillRect(x - 152, ty - 70, 304, 148);
      g.fillStyle = '#556'; g.font = `800 32px ${FONT}`; g.fillText(k, x, ty - 22);
      g.fillStyle = '#111'; g.font = `900 ${String(v).length > 6 ? 34 : 50}px ${FONT}`; g.fillText(String(v), x, ty + 40);
    });
    y += 340;
    g.textAlign = 'left'; g.font = `700 32px ${FONT}`;
    for (const t of f.timeline.slice(0, Math.max(0, Math.floor((1800 - y) / 50)))) {
      g.fillStyle = '#6b7a73'; g.fillText(fmtClock(t.min), 84, y);
      g.fillStyle = '#222'; g.fillText(t.text.length > 24 ? t.text.slice(0, 23) + '…' : t.text, 200, y);
      y += 50;
    }
    g.textAlign = 'center'; g.fillStyle = '#888'; g.font = `600 30px ${FONT}`; g.fillText('虛構銀行，與現實金融機構無關', 540, 1870);
    const a = document.createElement('a');
    a.download = `桂圓的一天-${e.title}.png`; a.href = c.toDataURL('image/png'); a.click();
  }

  // 開場：群組訊息一則則跳出來
  async playOpening(signal) {
    const body = $('chatBody'); body.innerHTML = '';
    const msgs = [
      { who: '林襄理', av: '#3a4b5c', text: '午安～下午人手不夠，櫃檯只開 2 號跟 3 號。' },
      { who: '珮珮姐', av: '#d7141a', text: '收到～我腰痛，2 號我慢慢來 🙏' },
      { who: '林襄理', av: '#3a4b5c', text: '@你 3 號櫃檯交給你。15:30 鐵門拉下前，大廳的客人都要辦完！服務熱忱！我們是一家人 ❤️' },
      { who: '警衛阿龍', av: '#2f5a8a', text: '門口又來五個' },
      { me: true, text: '……（深呼吸）上工。' },
    ];
    for (const m of msgs) {
      if (signal.aborted) return;
      const d = document.createElement('div');
      d.className = 'msg' + (m.me ? ' me' : '');
      d.innerHTML = m.me
        ? `<div class="bd"><p>${m.text}</p></div>`
        : `<div class="av" style="background:${m.av}">${m.who[0]}</div><div class="bd"><b>${m.who}</b>${m.sticker ? `<div class="sticker">${m.sticker}</div>` : `<p>${m.text}</p>`}</div>`;
      body.appendChild(d);
      await sleep(m.me ? 1300 : 1150, signal);
    }
    await sleep(1200, signal);
  }
}

function wrap(g, text, x, y, maxW, lh) {
  let line = '', yy = y;
  for (const ch of text) {
    if (g.measureText(line + ch).width > maxW) { g.fillText(line, x, yy); line = ch; yy += lh; } else line += ch;
  }
  if (line) g.fillText(line, x, yy);
  return yy;
}

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }); });
