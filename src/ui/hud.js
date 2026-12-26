// HTML 疊層：時鐘、號碼單、字幕、提示、面板、開場群組訊息。沒有量表、沒有分數。下班日報在 report.js。
import { STEP_DEFS, bizOf, amountOf } from '../game/events.js';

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


export class Hud {
  constructor() {
    this.app = $('app');
    this.toastBox = $('toasts');
    this.subTimer = 0;
      }

  view(v) { this.app.dataset.view = v; }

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
    if ($('taskSteps').dataset.audit) { delete $('taskSteps').dataset.audit; document.querySelector('#kCall span').textContent = '叫號'; } // 軋帳那顆「不找了」：單子一收就變回「叫號」
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = bizOf(e);
    $('taskTitle').textContent = amountOf(e) ? `NT$ ${amountOf(e)}` : '';
    const row = $('taskSteps');
    row.innerHTML = svc.steps.map((st, i) => {
      const d = STEP_DEFS[st];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex && svc.arrived ? 'now' : '';
      const svg = cls === 'done' ? '' : (STEP_SVGS[st] ?? '');
      return `<span class="step ${cls}">${svg}${svc.labels?.[st] ?? e.labels?.[st] ?? d.short ?? d.label}</span>`;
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
    if (!text) { g.classList.add('hidden'); this.goalText = null; return; }
    const key = text + kind + (onTap ? 't' : '');
    if (this.goalText === key) return;
    this.goalText = key;
    $('goalText').textContent = text;
    $('goalIcon').innerHTML = kind === 'alert' ? GOAL_ALERT_SVG : GOAL_ARROW_SVG;
    g.className = kind + (kind === 'wait' ? '' : ' pulse') + (onTap ? ' tap' : '');
  }

  // 旁邊的小條：重要、但不能一直佔著「現在要做什麼」的事（警察在路上）
  aside(text, onTap = null) {
    const a = $('aside'); this.asideTap = onTap;
    if (this.asideText === text) return; this.asideText = text;
    a.classList.toggle('hidden', !text); a.textContent = text ?? '';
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

  // 換場景（被追、上銬、警車、派出所、回銀行、軋帳、下班）：上一場掛著的字一律先收，新的場景自己再貼（shift.js #sweep）
  sweep() {
    this.goal(null); this.aside(null); this.hint(null); this.pointer(null);
    for (const d of [...this.toastBox.children]) if (performance.now() - (d.born ?? 0) > 300) d.remove(); // 剛貼的是新場景的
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
      steps.innerHTML = `<span class="step now">找出差額</span><span class="step">不找了：按${document.body.classList.contains('touch') ? '「不找了」' : ' 1'}</span>`;
      document.querySelector('#kCall span').textContent = '不找了';
    }
    const b = $('taskBadge'); b.className = 'safe'; b.textContent = where ? where : '';
  }

  // y：從上面算幾 px（對著人的時候在下巴下面），沒給就在準星下面
  hint(text, key = 'E', y = 0) {
    const h = $('hint');
    $('cross').classList.toggle('man', !!text && y > 0);
    if (!text) { h.classList.remove('on'); $('cross').classList.remove('on'); return; }
    h.style.top = y ? `${y.toFixed(0)}px` : '';
    h.innerHTML = `<kbd>${key}</kbd>${text}`;
    h.classList.add('on'); $('cross').classList.add('on');
  }

  toast(text, kind = '', ms = 2600) {
    const d = document.createElement('div');
    d.className = 'toast ' + kind; d.textContent = text; d.born = performance.now();
    this.toastBox.appendChild(d);
    while (this.toastBox.children.length > 3) this.toastBox.firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }

  subtitle(who, text, seconds = 3) {
    $('subWho').textContent = who || '';
    $('subText').textContent = text;
    $('subtitle').classList.remove('hidden');
    this.subTimer = Math.max(2.2, seconds + 1.2); this.subLine = null; // 跟著哪一句收（talk/bubbles.js）
  }

  // 換班：上一班最後一句的字幕馬上收掉
  subtitleOff() { this.subTimer = 0; this.subLine = null; $('subtitle').classList.add('hidden'); $('subWho').textContent = $('subText').textContent = ''; }

  // 以前是畫面中央的大字卡，現在只是一則普通通知
  caption(text, seconds = 2.4) { this.toast(text, '', seconds * 1000 + 600); }

  // 「丟」上面那張小標籤：現在按下去會丟什麼。空手時丟的是號碼牌。
  held(text, low = false, eat = null) { const h = $('held'); h.classList.toggle('eat', !!eat); h.onclick = eat; h.classList.toggle('empty', !text); h.classList.toggle('low', !!low); h.textContent = text || '號碼牌'; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
  }

  // kind：'report'（日報：內容自己捲、按鈕固定在下面）、'passbook'（下班紀錄）
  panel(html, kind = '') { const p = $('panel'); p.className = 'panel' + (kind ? ' ' + kind : ''); p.innerHTML = html; p.scrollTop = 0; }

  // 三步＋按鍵表：只寫你手上這台的操作。參考 Overcooked、Papers, Please 的操作說明：先給流程，再一鍵配一個動作，不寫成段落
  howtoHtml() {
    const touch = document.body.classList.contains('touch'), k = (s) => s.split(' ').map((x) => `<kbd>${x}</kbd>`).join('');
    const table = (rows) => `<dl class="how-keys">${rows.map(([key, text]) => `<div><dt>${key}</dt><dd>${text}</dd></div>`).join('')}</dl>`;
    return `<h1>怎麼玩</h1>
      <ol class="how-steps"><li><b>叫號</b>客人走過來</li><li><b>照號碼牌辦</b>黃圈是下一步</li><li><b>東西還他</b>再叫下一位</li></ol>
      <p>桌上的東西都能拿、都能丟，對著櫃檯一直走就會翻到大廳。沒有分數，但大家都看得到你做了什麼。</p>
      <div class="how-cols"><section><h3>操作</h3>${table(touch ? [['點一下', '拿、用、跟人講話'], ['左下搖桿', '走路'], ['右邊滑動', '轉頭'], ['<i class="red"></i>紅色大鍵', '丟出手上的東西'], ['黃色便利貼', '點了自動走到下一步']]
    : [[k('W A S D'), '走路（先點一下畫面）'], [k('左鍵 E'), '拿、用、跟人講話'], [k('右鍵 F'), '丟出手上的東西'], [`按住${k('Q')}`, '自動走到下一步'], [`${k('1')}～${k('5')}`, '叫號、廣播、暫停、抽屜、請洽 2 號'], [k('Esc'), '暫停']])}</section>
      <section><h3>防身用品</h3>${table(touch ? [['紅色大鍵', '出手'], ['旁邊小鍵', '換彈、換一把、收起來']]
    : [[k('左鍵 F'), '出手'], [k('右鍵'), '按住瞄準'], [k('R'), '換彈'], [`滾輪${k('Tab')}`, '換一把'], [k('H'), '收起來、拔出來']])}</section></div>`;
  }

  // 開場：群組訊息一則則跳出來
  async playOpening(signal, msgs) {
    const body = $('chatBody'); body.innerHTML = '';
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

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }); });
