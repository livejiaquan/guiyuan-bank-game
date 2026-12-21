// HTML 疊層：數值、任務卡、字幕、提示、名場面字卡、面板、開場群組訊息、結局卡。
import { drawLogoBadge, FONT } from '../scene/textures.js';
import { STEP_DEFS, bizOf } from '../game/events.js';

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
  legend: { title: '傳奇桂圓', desc: '帳平、沒客訴、流程一步都沒漏。主管在群組貼了你的照片，配字「大家學起來」。你只想睡覺。' },
  normal: { title: '準時下班的普通人', desc: '鐵門拉下，帳也平了。今天沒有奇蹟，也沒有災難。這就是最好的一天。' },
  fund: { title: '自己買基金的人', desc: '業績掛蛋，襄理「建議」你先從自己開始。你的薪水轉身變成一張基金對帳單。' },
  fsc: { title: '金管會之友', desc: '客訴信多到可以裝訂成冊。金管會來函，主管約談，你的名字在總行也很有名了。' },
  overnight: { title: '抓帳到天亮', desc: '差的那 1 元始終沒找到。整間分行陪你翻傳票、翻垃圾桶，警衛大哥幫你買了早餐。' },
  quit: { title: '爽快離職', desc: '你推開後門，陽光很刺眼。手機狂震，你把它調成飛航模式。' },
  snap: { title: '理智斷線', desc: '最後一根稻草是一句「你們很涼欸」。你站起來，把整捲號碼牌撒向大廳。' },
  legendFantasy: { title: '鐵門後的傳說', desc: '你今天做了所有櫃員只敢想的事，而且是真的做了。監視器全都錄下來，總行的群組炸了一整晚。' },
  guardian: { title: '阻詐守門人', desc: '你攔下了三筆差點被騙走的錢。阿嬤不知道你救了她，只覺得你很囉嗦。這樣就好。' },
};

// 星等：業績和客訴決定
export function stars(s) {
  const sc = s.score ?? 0;
  return sc >= 8000 && s.complaint < 40 ? 3 : sc >= 4000 ? 2 : 1;
}

function nextStarHint(s) {
  const st = stars(s), sc = s.score ?? 0;
  if (st === 3) return '三星櫃員。明天襄理會叫你帶新人（你不想）。';
  if (st === 2) return sc < 8000 ? `再 ${(8000 - sc).toLocaleString()} 好評分就三星：辦快一點、連續好評有加成` : '客訴壓到 40 以下就三星';
  return `再 ${(4000 - sc).toLocaleString()} 好評分拿第二顆星：照黃色提示辦，越快小費越多`;
}

export class Hud {
  constructor() {
    this.app = $('app');
    this.toastBox = $('toasts');
    this.subTimer = 0;
    this.capTimer = 0;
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

  stats(s) {
    const set = (bar, val, v, hiBad) => {
      $(bar).style.width = Math.max(0, Math.min(100, v)) + '%';
      $(val).textContent = Math.round(v);
      if (!hiBad) $(bar).style.background = v < 25 ? '#e2403a' : v < 50 ? '#f0a020' : '#2fb36d';
    };
    set('sanBar', 'sanVal', s.san, false);
    set('riskBar', 'riskVal', s.complaint, true);
    set('funBar', 'funVal', s.fun, true);
    // 數值變了：在那一條旁邊跳 +N／-N，玩家才知道剛剛發生什麼
    const prev = this.prevStats; this.prevStats = { san: s.san, complaint: s.complaint, fun: s.fun };
    if (!prev) return;
    for (const [k, id, goodUp] of [['san', 'sanVal', true], ['complaint', 'riskVal', false], ['fun', 'funVal', true]]) {
      const d = Math.round(s[k] - prev[k]);
      if (Math.abs(d) < 2) continue;
      const r = $(id).getBoundingClientRect();
      this.pop(r.right + 22, r.top + r.height / 2, (d > 0 ? '+' : '') + d, (d > 0) === goodUp ? 'good small' : 'bad small');
    }
  }

  clock(min, late) {
    $('clock').textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
    $('clock').parentElement.classList.toggle('late', !!late);
    const left = Math.max(0, Math.ceil(15 * 60 + 30 - min));
    $('clockSub').textContent = left > 0 ? `關門前 ${left} 分` : '鐵門拉下';
  }

  queue(served, waiting) { $('served').textContent = served; $('waiting').textContent = waiting; }

  deckBadges(bentoBites = 3, perf = 0) {
    const b = $('bentoBadge'), d = $('dmBadge');
    if (b) b.textContent = bentoBites > 0 ? `×${bentoBites}` : '空盒';
    if (d) d.textContent = perf >= 3 ? '達標' : `${perf}/3`;
  }

  task(svc) {
    const box = $('task');
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = bizOf(e);
    $('taskTitle').textContent = e.amount ? `NT$ ${e.amount}` : '';
    $('taskSteps').innerHTML = svc.steps.map((st, i) => {
      const d = STEP_DEFS[st];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex && svc.arrived ? 'now' : '';
      const svg = cls === 'done' ? '' : (STEP_SVGS[st] ?? '');
      return `<span class="step ${cls}">${svg}${d.short ?? d.label}</span>`;
    }).join('');
    const b = $('taskBadge'); b.className = ''; b.textContent = '';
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

  // 跳數字（點到的位置往上飄）
  pop(x, y, text, kind = '') {
    const d = document.createElement('div');
    d.className = 'popnum ' + kind; d.textContent = text;
    d.style.left = x + 'px'; d.style.top = y + 'px';
    $('pops').appendChild(d);
    setTimeout(() => d.remove(), 1200);
  }

  combo(n) {
    const c = $('combo');
    if (n < 2) { c.classList.add('hidden'); return; }
    c.textContent = `連續好評 ×${n}`;
    c.classList.remove('hidden', 'pop'); void c.offsetWidth; c.classList.add('pop');
  }

  score(v) {
    const el = $('score');
    const old = +el.textContent.replace(/,/g, '') || 0;
    el.textContent = Math.round(v).toLocaleString();
    if (v !== old) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
  }

  // 15:30 抓帳：沿用感熱紙交易單顯示倒數
  audit(sec, where) {
    const box = $('task');
    box.classList.remove('hidden');
    $('taskNo').textContent = '軋帳';
    $('taskWho').textContent = `剩 ${Math.max(0, Math.ceil(sec))} 秒`;
    $('taskTitle').textContent = '帳務不平，找出差額才能下班';
    $('taskSteps').innerHTML = `<span class="step now">聽硬幣聲或攔截同事</span><span class="step">巡視地板、櫃檯下、垃圾桶</span>`;
    const b = $('taskBadge'); b.className = 'safe'; b.textContent = where ? where : '';
    this.patience(sec / 75);
  }

  patience(v) {
    const b = $('patienceBar');
    b.style.width = Math.max(0, v * 100) + '%';
    b.style.background = v < 0.25 ? '#e2403a' : v < 0.55 ? '#f0a020' : '#2fb36d';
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
    while (this.toastBox.children.length > 4) this.toastBox.firstChild.remove();
    setTimeout(() => d.remove(), ms);
  }

  subtitle(who, text, seconds = 3) {
    $('subWho').textContent = who || '';
    $('subText').textContent = text;
    $('subtitle').classList.remove('hidden');
    this.subTimer = Math.max(2.2, seconds + 1.2);
  }

  caption(text, seconds = 2.4) {
    $('capText').textContent = text;
    const c = $('caption');
    c.classList.add('hidden'); void c.offsetWidth; c.classList.remove('hidden');
    $('tint').classList.add('on');
    this.capTimer = seconds;
  }

  held(text) { const h = $('held'); h.classList.toggle('hidden', !text); h.textContent = text ? '手持物件：' + text : ''; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
    if (this.capTimer > 0) { this.capTimer -= dt; if (this.capTimer <= 0) { $('caption').classList.add('hidden'); $('tint').classList.remove('on'); } }
  }

  panel(html) { $('panel').innerHTML = html; }

  howtoHtml() {
    return `<h1>操作說明</h1>
      <h3>怎麼上班（跟抓包）</h3><p>點紅色叫號鈕叫客人，照號碼單一步步辦完。<b>小心客人拿「超市買菜會員卡」當證件，或把憑條金額塗黑亂改！</b>抓包時拿起紅色的<b>【退件章】</b>蓋在單據上（或直接蓋他額頭！）退回。</p>
      <h3>桌面白目神器</h3><p>
      ・<b>🎤 全行廣播麥克風</b>：公開廣播處刑愛嗆聲的奧客（大廳會鼓掌），沒客人時廣播還能勸退排隊民眾去按 ATM、或公開虧珮珮姐買面膜。<br>
      ・<b>👉 請洽 2 號立牌</b>：遇到不想辦的奧客，直接甩鍋推去隔壁 2 號櫃檯讓珮珮姐跟對決。<br>
      ・<b>🍱 阿宏排骨便當</b>：偷吃回理智；當著奧客或襄理的面啃排骨會引發暴怒，吃剩的三色豆便當盒還能拿去丟人。<br>
      ・<b>💳 信用卡／基金 DM</b>：塞給客人衝業績（免得下班自己買基金）；塞給穿拖鞋的隱藏億萬大戶有奇效，塞給暴躁奧客會被揉爛丟回來。<br>
      ・<b>🔥 桂圓覺醒</b>：爽度集滿 100 觸發 8 秒無雙——免客訴、丟號碼牌變散彈連發、點工作站一鍵秒辦！</p>
      <h3>手機／電腦操作</h3><p>手機直接點畫面上的東西，右下紅鈕丟東西；電腦滑鼠點畫面鎖定，WASD 走路、左鍵或 E 互動、右鍵或 F 丟東西、按住 Q 自動走到下一步。</p>`;
  }

  rapSheet(s) {
    const bits = [];
    if (s.flawsCaught) bits.push(`識破買菜卡／塗改單 ${s.flawsCaught} 件`);
    if (s.roasts) bits.push(`全行廣播處刑 ${s.roasts} 次`);
    if (s.shoves) bits.push(`甩鍋給珮珮姐 ${s.shoves} 次`);
    if (s.bentoEaten) bits.push(`偷啃排骨便當 ${s.bentoEaten} 口`);
    if (s.dmSold) bits.push(`硬塞協銷成交 ${s.dmSold} 筆`);
    if (s.fakesCaught) bits.push(`挑出偽鈔 ${s.fakesCaught} 張`);
    if (s.fantasyCount) bits.push(`物理反擊 ${s.fantasyCount} 次`);
    return bits.length ? bits.join('・') : '全程乖乖當社畜，一下都沒造反';
  }

  endingHtml(key, s, unlocked) {
    const e = ENDINGS[key];
    const cctv = s.cctvUrl
      ? `<figure class="cctv-box"><img src="${s.cctvUrl}" alt="分行監視器外流畫面" /><figcaption>📹 總行稽核室調閱畫面</figcaption></figure>`
      : '';
    return `<div class="ending-card">
      <div class="stamp">${s.chill ? '舒壓模式' : '今日結算'}</div>
      <div class="stars">${'★'.repeat(stars(s))}<i>${'★'.repeat(3 - stars(s))}</i></div>
      <div class="big">${e.title}</div>
      <p>${e.desc}</p>
      ${cctv}
      <div class="rap-sheet">📋 今日戰報：${this.rapSheet(s)}</div>
      <div class="ending-stats main">
        <div>好評分<b>${(s.score ?? 0).toLocaleString()}</b></div><div>辦完客人<b>${s.served}</b></div><div>客訴<b>${Math.round(s.complaint)}</b></div><div>協銷業績<b>${s.perf ?? 0}/3</b></div>
      </div>
      <p class="next">${nextStarHint(s)}</p>
      <details class="more"><summary>詳細數字</summary><div class="ending-stats">
        <div>最高連續好評<b>×${s.bestCombo ?? 0}</b></div><div>抓包假單／偽鈔<b>${(s.flawsCaught ?? 0) + (s.fakesCaught ?? 0)}</b></div><div>攔下詐騙<b>${s.scamsStopped}</b></div>
        <div>理智<b>${Math.round(s.san)}</b></div><div>反擊次數<b>${s.fantasyCount}</b></div><div>主管好感<b>${Math.round(s.boss)}</b></div>
      </div></details>
      <p style="font-size:13px;color:#667">已解鎖結局 ${unlocked}/${Object.keys(ENDINGS).length}</p>
      <div class="row"><button class="primary" id="again">再上一班</button><button class="ghost" id="share">下載監視器結局卡</button></div>
    </div>`;
  }

  endingsListHtml(unlocked) {
    return `<h1>結局紀錄</h1><ul class="elist">${Object.entries(ENDINGS).map(([k, e]) =>
      `<li class="${unlocked.includes(k) ? '' : 'locked'}">${unlocked.includes(k) ? '✅ ' + e.title : '🔒 ？？？'}</li>`).join('')}</ul>
      <div class="row"><button class="ghost" id="closePanel">返回</button></div>`;
  }

  // 結局卡分享圖（9:16 含黑白監視器外流畫面＋白目戰報）
  async shareImage(key, s) {
    const e = ENDINGS[key];
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d');
    g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1d4a3c'; g.fillRect(0, 0, c.width, 360);
    for (let y = 24; y < 340; y += 40) { g.fillStyle = y % 80 ? '#22574a' : '#1a443a'; g.fillRect(0, y, c.width, 26); }
    drawLogoBadge(g, 190, 180, 115);
    g.textAlign = 'left'; g.fillStyle = '#ffd21f'; g.font = `900 46px ${FONT}`; g.fillText('15:30 鐵門後：桂圓的一天', 340, 145);
    g.fillStyle = '#fff'; g.font = `900 84px ${FONT}`; g.fillText(e.title, 340, 245);

    let yCursor = 430;
    if (s.cctvUrl) {
      try {
        const img = new Image();
        img.src = s.cctvUrl;
        await img.decode();
        g.save();
        g.fillStyle = '#111'; g.fillRect(74, 394, 932, 532);
        g.drawImage(img, 84, 404, 912, 512);
        g.restore();
        yCursor = 985;
      } catch { /* fallback without image */ }
    } else {
      yCursor = 500;
    }

    g.textAlign = 'center';
    g.fillStyle = '#333'; g.font = `700 40px ${FONT}`;
    wrap(g, e.desc, 540, yCursor, 920, 56);

    const rapY = yCursor + 150;
    g.fillStyle = '#fff3c8'; g.fillRect(74, rapY, 932, 130);
    g.strokeStyle = '#d7141a'; g.lineWidth = 6; g.strokeRect(74, rapY, 932, 130);
    g.fillStyle = '#b5121b'; g.font = `900 34px ${FONT}`;
    wrap(g, '📋 今日戰報：' + this.rapSheet(s), 540, rapY + 52, 880, 46);

    const rows = [
      ['好評分', (s.score ?? 0).toLocaleString()], ['辦完客人', s.served], ['客訴風險', Math.round(s.complaint)],
      ['反擊次數', s.fantasyCount], ['阻詐成功', s.scamsStopped], ['協銷業績', `${s.perf ?? 0}/3`],
    ];
    const gridTop = rapY + 235;
    rows.forEach(([k, v], i) => {
      const x = 210 + (i % 3) * 330, y = gridTop + Math.floor(i / 3) * 185;
      g.fillStyle = '#eef3f0'; g.fillRect(x - 148, y - 78, 296, 156);
      g.fillStyle = '#556'; g.font = `800 36px ${FONT}`; g.fillText(k, x, y - 24);
      g.fillStyle = '#111'; g.font = `900 66px ${FONT}`; g.fillText(String(v), x, y + 46);
    });
    g.fillStyle = '#888'; g.font = `600 32px ${FONT}`; g.fillText('虛構銀行，與現實金融機構無關', 540, 1855);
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
}

const sleep = (ms, signal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }); });
