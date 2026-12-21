// HTML 疊層：數值、任務卡、字幕、提示、名場面字卡、面板、開場群組訊息、結局卡。
import { drawLogoBadge, FONT } from '../scene/textures.js';
import { STEP_DEFS } from '../game/events.js';

const $ = (id) => document.getElementById(id);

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

  task(svc) {
    const box = $('task');
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = e.who;
    $('taskTitle').textContent = e.title + (e.amount ? `・${e.amount}` : '');
    $('taskSteps').innerHTML = svc.steps.map((st, i) => {
      const d = STEP_DEFS[st];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex && svc.arrived ? 'now' : '';
      return `<span class="step ${cls}">${cls === 'done' ? '' : d.icon}${d.short ?? d.label}</span>`;
    }).join('');
    const b = $('taskBadge');
    if (e.protected && e.cat === '關懷提問與阻詐') { b.className = 'can'; b.textContent = '📵 可以砸詐團手機'; }
    else if (e.protected) { b.className = 'safe'; b.textContent = '😇 不能欺負'; }
    else { b.className = 'can'; b.textContent = '😈 可以反擊'; }
  }

  // 現在要做什麼（畫面上方大字）。kind: '' | 'wait' | 'alert'
  goal(text, icon = '👆', kind = '', onTap = null) {
    const g = $('goal');
    this.goalTap = onTap;
    if (!g.dataset.wired) { g.dataset.wired = 1; g.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.goalTap?.(); }); }
    if (!text) { g.classList.add('hidden'); this.goalText = null; return; }
    const key = text + kind + (onTap ? 't' : '');
    if (this.goalText === key) return;
    this.goalText = key;
    $('goalText').textContent = text; $('goalIcon').textContent = icon;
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

  // 15:30 抓帳：沿用任務卡顯示倒數
  audit(sec, where) {
    const box = $('task');
    box.classList.remove('hidden');
    $('taskNo').textContent = '抓帳';
    $('taskWho').textContent = `剩 ${Math.max(0, Math.ceil(sec))} 秒`;
    $('taskTitle').textContent = '帳差 1 元，找到才能下班';
    $('taskSteps').innerHTML = `<span class="step now">👂 跟著叮聲走</span><span class="step">🔍 看地上、櫃檯下、垃圾桶</span>`;
    const b = $('taskBadge'); b.className = 'safe'; b.textContent = where ? '💡 ' + where : '';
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

  held(text) { const h = $('held'); h.classList.toggle('hidden', !text); h.textContent = text ? '✋ 手上：' + text : ''; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
    if (this.capTimer > 0) { this.capTimer -= dt; if (this.capTimer <= 0) { $('caption').classList.add('hidden'); $('tint').classList.remove('on'); } }
  }

  panel(html) { $('panel').innerHTML = html; }

  howtoHtml() {
    return `<h1>操作說明</h1>
      <h3>怎麼上班</h3><p>畫面上方的黃色大字就是「現在要做的事」，發光的東西就是下一個要點的。點紅色叫號鈕叫客人，照號碼單一步步辦完。越快辦完小費越多，連續好評有加成。</p>
      <h3>走出櫃檯</h3><p>大廳偶爾出狀況：阿嬤補摺卡住、叫號機卡紙、ATM 前有人講詐騙電話、有人插隊。從右邊員工通道走出去處理（手機直接點那個人或機器就會自己走過去）。</p>
      <h3>手機</h3><p>直接點畫面上的東西。手指在空白處拖曳可以轉頭，左下搖桿可以走路（通常用不到）。右下紅鈕把手上的東西丟出去。</p>
      <h3>電腦</h3><p>先點一下畫面鎖定滑鼠。WASD 走路、滑鼠轉頭、左鍵或 E 點東西、右鍵或 F 丟東西。按住 Q 自動走到下一步。Esc 暫停。</p>
      <h3>忍不住的時候</h3><p>號碼牌、印章、存摺都能丟。印章拿在手上點客人的臉，可以直接蓋上去。按金色服務鈴叫襄理出來面對。點鈔機按住會噴錢。15:29 有人衝進來，右邊柱子上有鐵捲門開關。<br>反擊很爽，但客訴會漲。阿嬤、移工、快哭出來的人不能欺負；詐騙電話可以。</p>
      <h3>珮珮姐</h3><p>隔壁 2 號櫃檯的老鳥一直在滑手機。丟中她，她會不甘願地幫你一下。</p>`;
  }

  endingHtml(key, s, unlocked) {
    const e = ENDINGS[key];
    return `<div class="ending-card">
      <div class="stamp">${s.chill ? '舒壓模式' : '今日結算'}</div>
      <div class="stars">${'★'.repeat(stars(s))}<i>${'★'.repeat(3 - stars(s))}</i></div>
      <div class="big">${e.title}</div>
      <p>${e.desc}</p>
      <div class="ending-stats main">
        <div>好評分<b>${(s.score ?? 0).toLocaleString()}</b></div><div>辦完客人<b>${s.served}</b></div><div>客訴<b>${Math.round(s.complaint)}</b></div><div>攔下詐騙<b>${s.scamsStopped}</b></div>
      </div>
      <p class="next">${nextStarHint(s)}</p>
      <details class="more"><summary>詳細數字</summary><div class="ending-stats">
        <div>最高連續好評<b>×${s.bestCombo ?? 0}</b></div><div>抓到偽鈔<b>${s.fakesCaught ?? 0}</b></div><div>外場支援<b>${s.errands ?? 0}</b></div>
        <div>理智<b>${Math.round(s.san)}</b></div><div>反擊次數<b>${s.fantasyCount}</b></div><div>主管好感<b>${Math.round(s.boss)}</b></div>
      </div></details>
      <p style="font-size:13px;color:#667">已解鎖結局 ${unlocked}/${Object.keys(ENDINGS).length}</p>
      <div class="row"><button class="primary" id="again">再上一班</button><button class="ghost" id="share">下載結局卡</button></div>
    </div>`;
  }

  endingsListHtml(unlocked) {
    return `<h1>結局紀錄</h1><ul class="elist">${Object.entries(ENDINGS).map(([k, e]) =>
      `<li class="${unlocked.includes(k) ? '' : 'locked'}">${unlocked.includes(k) ? '✅ ' + e.title : '🔒 ？？？'}</li>`).join('')}</ul>
      <div class="row"><button class="ghost" id="closePanel">返回</button></div>`;
  }

  // 結局卡分享圖（9:16）
  shareImage(key, s) {
    const e = ENDINGS[key];
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
    const g = c.getContext('2d');
    g.fillStyle = '#fbfbf7'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#1d4a3c'; g.fillRect(0, 0, c.width, 520);
    for (let y = 40; y < 500; y += 44) { g.fillStyle = y % 88 ? '#22574a' : '#1a443a'; g.fillRect(0, y, c.width, 30); }
    drawLogoBadge(g, 540, 300, 170);
    g.textAlign = 'center'; g.fillStyle = '#d7141a'; g.font = `900 64px ${FONT}`; g.fillText('15:30 鐵門後', 540, 640);
    g.fillStyle = '#1d4a3c'; g.font = `900 120px ${FONT}`; g.fillText(e.title, 540, 800);
    g.fillStyle = '#333'; g.font = `600 44px ${FONT}`;
    wrap(g, e.desc, 540, 900, 900, 62);
    const rows = [['服務', s.served], ['理智', Math.round(s.san)], ['客訴', Math.round(s.complaint)], ['反擊次數', s.fantasyCount], ['阻詐', s.scamsStopped], ['主管好感', Math.round(s.boss)]];
    rows.forEach(([k, v], i) => {
      const x = 200 + (i % 3) * 340, y = 1260 + Math.floor(i / 3) * 200;
      g.fillStyle = '#eef3f0'; g.fillRect(x - 150, y - 90, 300, 170);
      g.fillStyle = '#667'; g.font = `800 40px ${FONT}`; g.fillText(k, x, y - 30);
      g.fillStyle = '#111'; g.font = `900 76px ${FONT}`; g.fillText(String(v), x, y + 50);
    });
    g.fillStyle = '#999'; g.font = `600 34px ${FONT}`; g.fillText('虛構銀行，與現實金融機構無關', 540, 1820);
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
