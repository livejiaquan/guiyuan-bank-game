// HTML 疊層：數值、任務卡、字幕、提示、幻想字卡、面板、開場群組訊息、結局卡。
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
  legendFantasy: { title: '鐵門後的傳說', desc: '你今天做了所有櫃員只敢想的事。沒人相信，因為監視器剛好那天壞了。' },
  guardian: { title: '阻詐守門人', desc: '你攔下了三筆差點被騙走的錢。阿嬤不知道你救了她，只覺得你很囉嗦。這樣就好。' },
};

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
  }

  clock(min, late) {
    $('clock').textContent = `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.floor(min % 60)).padStart(2, '0')}`;
    $('clock').parentElement.classList.toggle('late', !!late);
  }

  queue(served, waiting) { $('served').textContent = served; $('waiting').textContent = waiting; }

  task(svc) {
    const box = $('task');
    if (!svc) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const e = svc.event;
    $('taskNo').textContent = 'A' + svc.customer.number;
    $('taskWho').textContent = `${e.who}・${e.emo}`;
    $('taskTitle').textContent = e.title + (e.amount ? `（${e.amount}）` : '');
    $('taskSteps').innerHTML = svc.steps.map((s, i) => {
      const d = STEP_DEFS[s];
      const cls = i < svc.stepIndex ? 'done' : i === svc.stepIndex ? 'now' : '';
      return `<li class="${cls}">${d.icon} ${d.label}</li>`;
    }).join('');
    const ch = [];
    if (e.protected) {
      if (e.cat === '關懷提問與阻詐') ch.push(`<div class="chip fantasy">😈 幻想：電話那頭是詐團——砸掉他的手機</div>`);
      else ch.push(`<div class="chip safe">😇 這位不能欺負，好好辦</div>`);
    } else {
      ch.push(`<div class="chip fantasy">😈 幻想：${e.choices.fantasy?.text ?? '丟號碼牌'}</div>`);
    }
    ch.push(`<div class="chip lazy">😴 擺爛：${e.choices.lazy_or_risky?.text ?? '放暫停服務牌'}</div>`);
    $('taskChips').innerHTML = ch.join('');
  }

  // 15:30 抓帳：沿用任務卡顯示倒數
  audit(sec, where) {
    const box = $('task');
    box.classList.remove('hidden');
    $('taskNo').textContent = '抓帳';
    $('taskWho').textContent = `剩 ${Math.max(0, Math.ceil(sec))} 秒`;
    $('taskTitle').textContent = '帳差 1 元，找到才能下班';
    $('taskSteps').innerHTML = `<li class="now">👂 跟著「叮」的聲音走</li><li>🔍 低頭看地上、櫃檯下、垃圾桶</li>${where ? `<li class="now">💡 ${where}</li>` : ''}`;
    $('taskChips').innerHTML = '';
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

  held(text) { const h = $('held'); h.classList.toggle('hidden', !text); h.textContent = text ? '手上：' + text : ''; }

  update(dt) {
    if (this.subTimer > 0) { this.subTimer -= dt; if (this.subTimer <= 0) $('subtitle').classList.add('hidden'); }
    if (this.capTimer > 0) { this.capTimer -= dt; if (this.capTimer <= 0) { $('caption').classList.add('hidden'); $('tint').classList.remove('on'); } }
  }

  panel(html) { $('panel').innerHTML = html; }

  howtoHtml() {
    return `<h1>操作說明</h1>
      <h3>電腦</h3><p>WASD 移動、滑鼠轉頭（先點一下畫面）。左鍵或 E 操作，右鍵或 F 丟手上的東西（沒拿東西就丟號碼牌）。按住 Q 自動走到下一步。點鈔機按住不放會超頻。Esc 暫停。</p>
      <h3>手機</h3><p>左下搖桿移動，右半邊滑動轉頭。黃鈕操作、紅鈕丟東西、Q 鈕按住自動走。</p>
      <h3>怎麼上班</h3><p>按桌上的紅色叫號鈕叫下一號。照右邊任務卡一步步辦完，客人就會滿意離開。客人等太久會拍桌、會客訴。</p>
      <h3>忍不住的時候</h3><p>號碼牌、印章、存摺都能丟。印章拿在手上點客人的臉，可以直接蓋上去。按金色服務鈴叫襄理出來面對。點鈔機按住會噴錢。15:29 有人衝進來，右邊柱子上有鐵捲門開關。<br>反擊很爽，但客訴會漲。阿嬤、移工、快哭出來的人不能欺負；詐騙電話可以。</p>
      <h3>珮珮姐</h3><p>隔壁 2 號櫃檯的老鳥一直在滑手機。丟中她，她會不甘願地幫你一下。</p>`;
  }

  endingHtml(key, s, unlocked) {
    const e = ENDINGS[key];
    return `<div class="ending-card">
      <div class="stamp">${s.chill ? '舒壓模式' : '今日結算'}</div>
      <div class="big">${e.title}</div>
      <p>${e.desc}</p>
      <div class="ending-stats">
        <div>服務<b>${s.served}</b></div><div>理智<b>${Math.round(s.san)}</b></div><div>客訴<b>${Math.round(s.complaint)}</b></div>
        <div>幻想反擊<b>${s.fantasyCount}</b></div><div>阻詐<b>${s.scamsStopped}</b></div><div>主管好感<b>${Math.round(s.boss)}</b></div>
      </div>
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
    const rows = [['服務', s.served], ['理智', Math.round(s.san)], ['客訴', Math.round(s.complaint)], ['幻想反擊', s.fantasyCount], ['阻詐', s.scamsStopped], ['主管好感', Math.round(s.boss)]];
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
      { who: '林襄理', av: '#3a4b5c', text: '各位午安～今天中午人比較多，大家辛苦了👍' },
      { who: '林襄理', av: '#3a4b5c', text: '下午 1、4、5 號窗口要支援總行盤點，櫃檯就 2 號跟 3 號。應該不會太忙。' },
      { who: '珮珮姐', av: '#d7141a', text: '收到～我腰有點痛，我坐 2 號慢慢來' },
      { who: '珮珮姐', av: '#d7141a', sticker: '🙏' },
      { me: true, text: '大廳已經坐滿了……' },
      { who: '林襄理', av: '#3a4b5c', text: '服務熱忱！微笑！我們是一家人 ❤️' },
      { who: '警衛阿龍', av: '#2f5a8a', text: '門口又來五個' },
    ];
    for (const m of msgs) {
      if (signal.aborted) return;
      const d = document.createElement('div');
      d.className = 'msg' + (m.me ? ' me' : '');
      d.innerHTML = m.me
        ? `<div class="bd"><p>${m.text}</p></div>`
        : `<div class="av" style="background:${m.av}">${m.who[0]}</div><div class="bd"><b>${m.who}</b>${m.sticker ? `<div class="sticker">${m.sticker}</div>` : `<p>${m.text}</p>`}</div>`;
      body.appendChild(d);
      await sleep(m.me ? 1500 : 1250, signal);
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
