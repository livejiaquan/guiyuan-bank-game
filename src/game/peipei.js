// 2 號櫃檯的珮珮姐：十年資深櫃員、分行地頭蛇。
// 她有自己的一天（辦客人、滑團購、講電話、倒水、吃零食、跑廁所），
// 有一本人情帳（你對她做過什麼，一筆一筆記著、會慢慢淡掉），
// 講話是規則比對：發生了什麼事、第幾次、襄理在不在、她現在對你的態度，條件最多的那句贏。
// 畫面上不顯示任何數值；她怎麼看你，只能從她做的事看出來。
import * as THREE from 'three';
import { whoIs } from './who.js';
import { createPerson } from '../characters/person.js';
import { prepPerson } from './quality.js';
import { makeDrinkBag } from './props.js';
import { Walker } from './walk.js';
import { WINDOWS_X, COUNTER_TOP } from '../scene/branch.js';

const X2 = WINDOWS_X[1];
const SEAT = new THREE.Vector3(X2, 0, 1.15);
const W2 = new THREE.Vector3(X2, 0, -1.05);
const W3 = new THREE.Vector3(WINDOWS_X[2], 0, -1.05);
const SIDE_YAW = Math.PI - 0.9; // 側身朝 3 號
const WIN_YAW = Math.PI; // 面向自己的窗口
const WATER = new THREE.Vector3(4.55, 0, 3.6);
const DOOR = new THREE.Vector3(8.35, 0, 2.6);

const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = (arr) => arr[Math.floor(Math.random() * arr.length)];
const HOT = /聲音越來越大|理直氣壯|一臉不耐煩/;
const SOFT = /眼眶紅紅的|快哭出來/, HER = { speaker: 'coworker' };

// ---------- 一串對話：過幾秒開口、誰接話 ----------
export class Talk {
  constructor(shift) { this.s = shift; this.reset(); }
  reset() { this.q = []; this.log = []; }

  who(w) {
    const s = this.s;
    if (!w || w === 'peipei') return { person: s.coworker, name: '珮珮姐' };
    if (w.dead) return null; // 話還在排隊、人已經倒了：不講
    if (w === 'guard') return { person: s.guard, name: '警衛阿龍' };
    if (w === 'boss') return s.bossAway ? null : { person: s.boss, name: '林襄理' }; // 請假那天他的台詞整句略過
    if (w === 'you') return { person: null, name: '你' };
    if (w === 'cust') { const c = s.svc?.arrived ? s.svc.customer : null; return c ? { person: c.person, name: whoIs(c) } : null; }
    if (w === 'waiting') { const l = s.crowd.list.filter((c) => c.state === 'waiting'); const c = l.length ? pickOne(l) : null; return c ? { person: c.person, name: whoIs(c) } : null; }
    if (w.person && w.number !== undefined) return { person: w.person, name: whoIs(w) }; // Customer
    if (w.person !== undefined || w.name) return w;
    return null;
  }

  // 誰先講、要不要等空檔，由 game/director.js 決定。這裡只管「過幾秒才開口」和「有人接話」。
  // urgent：不等別人講完。tier：直接指定 A／B／C。then：這句真的講出來了，才會有人接。
  say(who, text, { delay = 0, urgent = false, group = null, ttl = 7, then = null, key = null, display = null, tier, force, mood, after = null } = {}) {
    this.q.push({ who, text, delay, urgent, group, ttl, then, key, display, tier, force, mood, after });
  }

  tick(dt) {
    for (let i = 0; i < this.q.length; i++) {
      const it = this.q[i], prev = it.after?.state;
      if (prev === 'wait') continue; // 接話的人：等前一句輪到
      if (prev === 'dropped') { this.q.splice(i--, 1); continue; }
      if (it.delay > 0) { it.delay -= dt; continue; }
      if (!it.urgent && this.s.react.mayhem.catches?.tense) { if ((it.ttl -= dt) <= 0) this.q.splice(i--, 1); continue; } // 對丟的時候大家都屏住氣
      this.q.splice(i--, 1);
      const w = this.who(it.who);
      if (!w) continue;
      const p = w.person, o = { person: p, name: w.name, interrupt: it.urgent, ttl: it.ttl, tier: it.tier, force: it.force, mood: it.mood, gone: () => it.who?.dead || (p && !p.group.parent),
        ...(it.group ? { group: it.group } : { text: it.text, key: it.key, display: it.display }) };
      this.s.voice.say(o);
      if (o.state === 'dropped') continue;
      this.log.push({ min: this.s.minutes, name: w.name, text: it.display ?? it.text ?? `[${it.group}]` });
      const len = Math.min(4.5, 0.6 + (it.text?.length ?? 14) * 0.19);
      if (it.then) for (const n of it.then) this.say(n.who, n.say, { delay: len + (n.delay ?? 0.3), ttl: 9, after: o, tier: 'B', force: true });
      break; // 一次只開口一句
    }
  }
}

// ---------- 她的台詞規則 ----------
// on：發生的事（多半就是 ledger 的 kind）。when：條件，全部符合才算，符合越多條越優先。
// say：台詞（陣列就輪流）。then：有人接話（'ref' = 相關的那位客人）。once：講過就不再講。fb：有預錄語音的群組。
const R = (on, when, say, extra = {}) => ({ on, when, say: Array.isArray(say) ? say : [say], ...extra });
const ge = (k) => (n) => n >= k;
const RULES = [
  // --- 你丟東西 ---
  R('throw_hit', { n: 1 }, '……你剛剛是丟客人嗎？'),
  R('throw_hit', { n: 2 }, '你再丟，等一下 0800 就打來了。', { then: [{ who: 'guard', say: '唉……我什麼都沒看到。' }] }),
  R('throw_hit', { n: ge(3) }, ['欸你夠了喔，我這邊客人都在看。', '被客訴銀行就先輸一半，你自己寫報告。']),
  R('throw_hit', { boss: true, n: ge(1) }, '（小聲）襄理在看啦！'),
  R('throw_hit', { mood: 'warm', n: 1 }, '（小聲）丟得好，那個我上次也想丟。', { once: true }),
  R('hit_me', {}, ['我記住了喔。', '你等一下就不要求我幫你。']),
  R('hit_me', { mood: 'warm' }, '欸！很痛餒！……算了，看在珍奶的份上。', { once: true }),
  R('hit_me', { n2: ge(3) }, '襄理～3 號又在丟我啦！', { act: 'tattle' }),
  // --- 廣播 ---
  R('mic_roast', {}, ['你用廣播講這個？全分行都聽到了啦。', '這個有錄音餒，你知道吧。']),
  R('mic_roast', { boss: true }, '襄理在後面，你還廣播。'),
  R('mic_peipei', {}, ['你廣播我團購？！', '誰准你講的！'], { then: [{ who: 'waiting', say: '面膜還有嗎？我也要跟。' }] }),
  R('mic_peipei', { n: ge(2) }, '好，你很會講。等一下襄理問，你自己去講。', { act: 'tattle' }),
  // --- 重的 ---
  R('hurt', {}, ['欸！你對人家這樣？人家是老客人餒！', '你今天是怎樣？那個我從小姐辦到現在的客人。'], { act: 'tattle' }),
  R('filmed', {}, '完了，被錄了，等一下就上爆料公社。', { then: [{ who: 'guard', say: '這個我擋不住喔。' }] }),
  R('complaint', { n: 1 }, '被客訴銀行就先輸一半，通常道歉先啦。'),
  R('complaint', { n: ge(2) }, ['又一張？你今天報告要寫到幾點。', '客訴單我看襄理抽屜放不下了。']),
  R('complaint', { mood: 'warm', n: 1 }, '不要理他啦，有些客人讓他自然流失就可以了。'),
  R('police_visit', {}, '學長來簽巡邏箱了，你乖一點。', { once: true }),
  R('alarm_false', {}, '誰按的警鈴？！……你喔？', { then: [{ who: 'boss', say: '誤觸、誤觸，不好意思不好意思……' }] }),
  R('boss_talk', { mood: 'warm' }, '不要理他，他自己一問三不知，機器嗶嗶他眼睛都不看就刷下去。'),
  R('boss_talk', {}, ['他剛剛唸你什麼？', '我就說你皮要繃緊一點。']),
  // --- 你正常辦事 ---
  R('served', { n: 1 }, '不錯嘛，第一個沒被罵。', { once: true }),
  R('served', { n: 4 }, '欸不要辦那麼快，襄理會以為我們很閒。', { once: true }),
  R('served', { n: 8 }, '還這麼有精神，年輕真好。', { once: true }),
  // --- 午餐 ---
  R('growl', { n: 1 }, '又沒吃喔？保全大哥訂的便當還在後面茶水間啦，牌子擺一下自己去微波。'),
  R('growl', { n: 1 }, ['你肚子那個聲音，我以為是補摺機。便當在後面，牌子立著去吃。', '後面有便當，襄理訂的，他說那個算福利。牌子擺著快去。']),
  R('growl', { n: ge(2), mood: 'warm' }, '去吃啦，牌子擺著，我幫你看一下。'),
  R('growl', { n: ge(2) }, ['肚子叫那麼大聲，客人都聽到了。', '我進銀行才知道什麼叫胃食道逆流，你慢慢就懂。']),
  R('pause_sign', { mood: 'cold' }, '事情沒做完吃什麼飯？我們以前都是三點半以後才吃。', { act: 'dump' }),
  R('pause_sign', { mood: 'warm' }, '去去去，十分鐘喔，我幫你看著。'),
  R('pause_sign', {}, ['現在才要吃喔？便當都放到變晚餐了。', '快去快回，等一下繳費的又一堆。']),
  R('pause_sign', { boss: true }, '（小聲）襄理還在外面你就擺牌子，膽子很大餒。'),
  R('microwave', { n: 1 }, '誰在微波排骨？好香喔。'),
  R('microwave', { n: ge(2) }, ['又微波？我四年來便當平均要微波兩次，你會習慣的。', '微波第幾次了？那塊排骨都可以當鞋墊了。']),
  R('cracker', {}, ['櫃檯不能吃東西喔，耐不住餓去倉庫吞。', '蘇打餅喔？我抽屜有蝦餅，等一下分你。']),
  R('cracker', { boss: true }, '（小聲）吞下去！襄理出來了！'),
  R('bento_done', {}, ['吃完啦？十分鐘硬塞，胃藥我抽屜有。', '嘴巴擦一下，有飯粒。']),
  // --- 你人不在座位 ---
  R('cover', {}, ['他去補傳票，馬上回來喔。', '不好意思喔，他去後面拿個章，一下下。']),
  R('callout', {}, ['3 號人又不見了喔？', '欸 3 號！客人在等！']),
  R('boss_out', {}, ['（小聲）欸，襄理出來了。', '（小聲）來了來了，坐好。']),
  R('boss_cover', {}, '襄理，他去補傳票啦，我叫他去的。', { then: [{ who: 'boss', say: '……喔。補快一點。' }] }),
  R('boss_tattle', {}, '他喔？在後面吃便當啦。', { then: [{ who: 'boss', say: '營業時間吃便當？叫他馬上給我回來。' }] }),
  // --- 請洽 2 號 ---
  R('shove_kind', {}, ['來來來，這邊，我幫妳用。', '沒關係沒關係，這邊坐，我慢慢幫你看。']),
  R('shove_recv', { mood: 'warm' }, ['好啦，我這邊先幫你收。這邊請。', '來，這邊我幫你看。']),
  R('shove_recv', { mood: 'flat' }, ['蛤？又來？……好啦這邊啦。', '這個也要我？……先生你等我一下。']),
  R('shove_recv', { mood: 'flat', busy: true }, '欸我手上還有一個餒！……你先排後面。'),
  R('shove_recv', { mood: 'cold' }, ['這個 3 號就可以辦，回去回去。', '我這邊不收喔，3 號自己處理。'], { then: [{ who: 'ref', say: ['你們在踢皮球喔？！', '剛剛那個叫我來，你又叫我回去？'] }] }),
  R('shove_third', {}, '你今天推幾個過來了？林襄理～3 號都在推客人啦！', { act: 'tattle', then: [{ who: 'ref', say: '到底誰要幫我辦？' }] }),
  R('shove_done', {}, ['好了，慢走喔。', '這樣就好了，下次直接來 2 號。'], { then: [{ who: 'ref', say: ['還是 2 號比較快。', '謝謝喔，2 號小姐人很好。'] }] }),
  R('shove_away', {}, ['2 號又沒人！你叫我去哪？', '隔壁是空的欸，你要我跟空氣辦喔？'], { to: 'ref' }),
  R('dump', {}, ['先生，這個 3 號比較快喔，你去 3 號。', '這個業務 3 號比較熟，麻煩你到隔壁。'], { then: [{ who: 'ref', say: ['2 號叫我來這邊。', '隔壁說你比較快，那就你了。'], delay: 2.4 }] }),
  R('takeover', {}, ['先生這邊我幫你看，來。', '好了好了，這邊，我幫你處理。'], { then: [{ who: 'you', say: '（小聲）……謝了。', delay: 1.2 }] }),
  // --- 她自己的事 ---
  R('tea_offer', {}, '欸，下午茶要不要跟？珍奶半糖少冰，我要結單了喔。'),
  R('tea_join', {}, ['好，算你一杯，五十五。', '收到，珍奶一杯，錢到了再給。']),
  R('tea_pass', {}, '不跟喔？好啦，一行兩制，樓上訂樓上的。'),
  R('tea_arrive', { joined: true }, '來了來了！3 號，你的珍奶，五十五記得給我。', { then: [{ who: 'guard', say: '我的無糖綠咧？' }, { who: 'peipei', say: '在袋子裡啦，自己拿。' }] }),
  R('tea_arrive', { joined: false }, '來了來了！……啊你沒跟齁，下次啦。', { then: [{ who: 'guard', say: '我的無糖綠咧？' }] }),
  R('share_ask', {}, '欸，那個蘇打餅分我一片。'),
  R('share_yes', {}, ['謝啦，等一下蝦餅分你。', '夠意思。']),
  R('warned', {}, ['喔！謝啦。', '收到收到。']),
  R('boss_phone', {}, '我在對帳啦，手機是在算利息。', { then: [{ who: 'boss', say: '……珮珮，手機收起來。' }] }),
  R('back_thanks', {}, ['欸謝啦，剛剛那個是我客人齁？我記著。', '不好意思，肚子痛。剛剛那個你幫我收了喔？謝啦。']),
  R('back_recall', {}, '來來來這邊，我回來了。'),
  R('orphan1', {}, ['小姐？2 號的人咧？', '2 號的人去哪了？'], { to: 'ref' }),
  R('orphan2', {}, ['2 號的人不見了，你幫我辦一下啦。', '我辦到一半她就走了欸，你接一下。'], { to: 'ref' }),
  R('leave_mid', {}, ['等我一下喔，我去後面拿個東西。', '你先坐，我去問一下主管。']),
  R('serve_chat', {}, ['你媳婦生了沒？上次不是說預產期快到了。', '這張要蓋大小章喔，會計沒跟你講？', '新鈔沒有了啦，過年前再來。', '你那個定存下個月到期，要不要續？'], { then: [{ who: 'ref', say: ['有啦有啦。', '啊我不知道啊，你幫我看。', '你們 2 號最好了。'] }] }),
  R('serve_slow', {}, ['等一下喔，系統在轉。', '這個要主管刷卡，我按一下。']),
  R('gossip_10', {}, '今天 10 號喔，等一下繳費的會很多，你皮繃緊一點。', { once: true }),
  R('gossip_mystery', {}, '欸，聽說今天總行有神秘客，會偷拍流程，你自己小心。', { once: true }),
  R('gossip_330', {}, '三點了。等一下三點半鐵門拉下來，才是真的上班。', { once: true }),
  R('gossip_audit', {}, '帳先對一對啦，差一塊你就不用下班了。差額能被九整除就是你打錯位。', { once: true }),
  R('line', {}, ['喂？面膜到了喔？我下班去拿。', '喂？對啦我在上班，你便當自己熱一下。', '那個團購我 +2，對，一樣放警衛室。']),
  R('snack', {}, ['這包蝦餅團購的，一箱十二包。', '（喀滋喀滋）']),
  R('makeup', {}, ['我補個口紅，等一下有個 VIP。', '這冷氣吹到我臉都乾了。']),
  R('water', {}, ['我去裝個水。', '口渴，我去後面一下。']),
  R('toilet', {}, ['我去一下洗手間，幫我看一下。', '我肚子怪怪的，離開一下。']),
  R('idle', {}, [null], { fb: 'coworker_nag' }),
  R('poke', { n: 1 }, '幹嘛？'),
  R('poke', { n: 2 }, '我在處理很重要的事，等一下。'),
  R('poke', { n: ge(3) }, ['你一直戳我幹嘛啦！', '有事講，不要戳。']),
  R('poke', { n: 1, mood: 'warm' }, ['怎麼了？客人又怎樣？', '要我幫你看什麼？']),
  R('poke', { n: ge(1), mood: 'cold' }, ['不要跟我講話。', '……（裝沒聽到）']),
  R('poke', { n: ge(1), mood: 'flat', busy: true }, '我有客人，等一下。'),
  // --- 她嘴巴以外的那一面（同一件事、條件一樣多，w 大的比較常講；錄好的舊句子都還在） ---
  // 換條件也說得通的舊句子（都錄好了）
  R('throw_hit', { n: 1 }, '（小聲）丟得好，那個我上次也想丟。', { once: true }), R('poke', { n: 1 }, ['怎麼了？客人又怎樣？', '要我幫你看什麼？'], { w: 2 }), R('boss_talk', {}, '不要理他，他自己一問三不知，機器嗶嗶他眼睛都不看就刷下去。'),
  R('growl', { n: ge(2) }, '去吃啦，牌子擺著，我幫你看一下。', { w: 2, mind: true }), R('pause_sign', {}, '去去去，十分鐘喔，我幫你看著。', { w: 2, mind: true }), R('complaint', { n: ge(1) }, '不要理他啦，有些客人讓他自然流失就可以了。', { w: 2 }),
  R('throw_hit', { n: 1 }, '手滑齁？我幫你跟他說是手滑。', { w: 2 }),
  R('throw_hit', { n: 2 }, '來，深呼吸。丟完這張就好了喔。', { w: 2 }),
  R('throw_hit', { n: ge(3) }, '你今天是不是沒睡好？等一下你去後面，我幫你顧十分鐘。', { w: 2, mind: true }),
  R('hit_me', {}, '欸，那個留著丟襄理啦。', { w: 2 }),
  R('mic_roast', {}, '講得好，就是音量再小一點點。', { w: 2 }),
  R('complaint', { n: 1 }, '客訴單我幫你寫，我範本有十七種。', { w: 2 }),
  R('complaint', { n: ge(2) }, '沒關係啦，我當年一天七張，現在還不是坐在這。', { w: 3 }),
  R('boss_talk', {}, '他唸你的，聽前三個字就好，後面都一樣。', { w: 3 }),
  R('served', { n: 6 }, '你今天手很順餒，我都不用加班了。', { once: true }),
  R('growl', { n: 1 }, '肚子在叫喔？便當在後面，去啦，我幫你看著。', { w: 2, mind: true }),
  R('growl', { n: ge(2) }, '我抽屜有蘇打餅，先墊一下，不要硬撐。', { w: 3 }),
  R('pause_sign', {}, '去吃啦，排骨那個是你的，我有寫名字。這邊我看著。', { w: 3, mind: true }),
  R('microwave', { n: ge(2) }, '便當蓋子開一個角，才不會又冷掉。', { w: 2 }),
  R('cracker', {}, '吃啦，我幫你擋著，屑屑擦掉就好。', { w: 3 }),
  R('bento_done', {}, '有吃飽嗎？沒飽我這邊還有一包蝦餅。', { w: 2 }),
  R('poke', { n: 1 }, '怎麼了，哪裡卡住？', { w: 3 }),
  R('poke', { n: 2 }, '講啊，我在聽，只是手在忙。', { w: 2 }),
  R('poke', { n: ge(3) }, '好好好，我看我看，你螢幕轉過來。', { w: 3 }),
  R('idle', {}, ['我客人送的茶葉，等一下泡給你喝。', '你喝水了沒？', '這個面膜買十送二，多的兩片給你。', '我這疊快弄完了，等一下分我一點。'], { w: 3 }),
];
export const RULE_COUNT = RULES.length;
// 她什麼時候真的會出聲（其他時候用眼神、搖頭、嘆氣）：
//   回你的話、正在處理被你推過來的客人：一定講
//   你做了很誇張的事、她的東西被碰、有用的提醒：等空檔講，同一件事 4 分鐘內不再提
//   剩下的都是閒聊：大多不講
const REPLY = /^(poke|tea_join|share_|warned|shove_|dump|takeover|cover$|boss_(out|cover|tattle)|orphan|back_|leave_mid)/;
const WORTH = /^(throw_hit|hit_me|mic_|hurt|filmed|alarm_false|police_visit|growl|gossip_(10|330|audit)|tea_offer|tea_arrive|callout|complaint)$/;
const CHAT_ODDS = 0.12;
const STOOL = { y: 0.59, z: 1.25 }; // 圓凳的椅面高度和前後位置（scene/branch.js 的櫃員椅）
const SITTING = new Set(['scroll', 'ticket', 'peek', 'rummage', 'check_watch', 'phone', 'sigh', 'talk', 'arms_crossed', 'desk_type', 'type', 'eat', 'drink', 'idle']);
const CHAT_MAX = 1; // 沒人問她、她自己要講的評論，一班最多幾句（幫忙的不算，peipei-help.js）

// 珮珮姐這邊每次出發都講好速度（沒講就 1.35）；怎麼走在 walk.js，跟襄理、客人共用
class Mover extends Walker {
  constructor(person) { super(person); this.speed = 1.35; }
  go(points, cb, after = 'idle', speed = 1.35) { this.speed = speed; super.go(points, cb, after); }
}

export class Peipei {
  constructor(shift, kit) {
    this.s = shift;
    this.k = kit; // { handOff }：把 3 號正在辦的客人交出來
    this.p = shift.coworker;
    this.mv = new Mover(this.p);
    this.#stool();
    for (const r of RULES) r.dead = false;
  }

  // 她的位子有一張圓凳（場景裡固定的）。人在位子上：坐得下的動作就坐著做，要站起來的就往前站一步，不會站在凳子裡面
  #stool() {
    const p = this.p, raw = p.setAction.bind(p);
    p.setAction = (a, ...more) => {
      const sit = this.home && (a === 'sit_type' || SITTING.has(a.replace(/^sit_/, '')));
      this.sitting = sit; p.sitHeight = sit ? STOOL.y : 0;
      return raw(sit && !a.startsWith('sit_') ? `sit_${a}` : a, ...more);
    };
  }
  // 人在自己的位子那一塊、沒有在走路、也沒有被對手戲借走
  get home() { const g = this.p.group.position; return this.p.group.visible && !this.p._fall && !this.mv.path.length && !/^(scene|toilet|gone)$/.test(this.state) && Math.abs(g.x - SEAT.x) < (this.slide ? 1.3 : 0.2) && g.z > 0.7 && g.z < 1.5; }
  #settle(dt) { if (!this.home) { if (this.sitting) this.p.setAction('idle'); return; } const g = this.p.group.position, z = this.sitting ? STOOL.z : STOOL.z - 0.42; g.z += (z - g.z) * Math.min(1, dt * 6); }

  // start() 裡 ledger.reset() 之後呼叫（ledger.reset 會清掉訂閱）
  reset() {
    const s = this.s;
    for (const r of RULES) r.dead = false;
    this.memories = []; // { key, v, until }
    this.used = new Map(); // 台詞陣列 → 下一句輪到第幾句
    this.heard = {}; // on → 次數
    this.told = new Map(); // on → 幾秒之後才能再提
    this.state = 'phone'; this.t = 0; this.dur = rnd(6, 10);
    this.cust = null; // 2 號窗口現在的客人
    this.line2 = []; // 2 號排隊的人（被你請過來的）
    this.orphan = null; // 她離開時被晾在 2 號的人
    this.offer = null; // { kind, t }
    this.pokes = 0; this.pokeT = 0;
    this.shoves = 0; this.hitsOnMe = 0;
    this.minding = 0; this.chat = 0; this.joined = false; this.teaAsked = false; this.askedShare = false;
    this.payback = false; this.dumped = 0;
    this.flinch = 0; this.hold = 0; this.bark = rnd(10, 16);
    this.wantToilet = false; this.gone = false; this.last = null;
    this.timers = [];
    this.agenda = [
      { at: 14 * 60 + 3, on: 'gossip_10' },
      { at: 14 * 60 + 7, wait: 'tea', fn: () => this.#offerTea() },
      { at: 14 * 60 + 17, fn: () => { this.wantToilet = true; } },
      { at: 14 * 60 + 24, on: 'gossip_mystery' },
      { at: 15 * 60, on: 'gossip_330' },
      { at: 15 * 60 + 4, fn: () => { this.wantToilet = true; } },
      { at: 15 * 60 + 18, on: 'gossip_audit' },
    ];
    this.warnedHer = false; this.bossSeen = false;
    this.bossWas = 'office'; this.awayT = 0; this.awayStage = 0; this.takeCd = 40; this.closed = false;
    this.sweep();
    this.p.group.visible = true;
    this.p.group.position.copy(SEAT); this.p.group.rotation.y = SIDE_YAW; this.mv.path = []; this.mv.yaw = SIDE_YAW;
    this.p.setAction('phone'); this.p.setExpression('bored');
    // 主線的 ledger.reset() 不清訂閱、舊版會清：兩種都只訂一次
    this.onLedger ??= (e) => this.#onLedger(e);
    if (!s.ledger.listeners?.includes(this.onLedger)) s.ledger.on(this.onLedger);
  }

  // ---------- 人情帳 ----------
  remember(key, v, minutes = 30, stack = 3) {
    const now = this.s.minutes;
    const same = this.memories.filter((m) => m.key === key && m.until > now);
    if (same.length >= stack) same.sort((a, b) => a.until - b.until)[0].until = now + minutes; // 疊滿了就只是記更久
    else this.memories.push({ key, v, until: now + minutes });
  }
  get score() { const now = this.s.minutes; return this.memories.reduce((a, m) => a + (m.until > now ? m.v : 0), 0); }
  get mood() { const v = this.score; return v >= 16 ? 'warm' : v <= -16 ? 'cold' : 'flat'; }
  get minds() { return this.mood === 'warm' || (this.mood !== 'cold' && this.s.minutes < this.minding); } // 你不在的時候會不會幫你擋
  get present() { return this.p.group.visible && !['toilet', 'water', 'return', 'closed'].includes(this.state) && !this.mv.moving; }
  get busy() { return !!this.cust && (this.state === 'serve' || this.state === 'calling'); }
  get bossOut() { return (this.s.bossState ?? 'office') !== 'office'; }
  get playerAway() { const d = this.s.branch.anchors.playerSpot, p = this.s.player.pos; return Math.hypot(p.x - d.x, p.z - d.z) > 1.6; }

  // ---------- 規則比對 ----------
  #match(on, facts) {
    let best = [], bestScore = -1;
    for (const r of RULES) {
      if (r.on !== on || r.dead || (r.act === 'tattle' && this.s.bossAway) || (!r.fb && !r.to && !r.say.some((t) => this.s.spoken.has(t, HER)))) continue; // 襄理請假：沒有人可以告狀
      let ok = true, sc = 0;
      for (const k in r.when) {
        const want = r.when[k], got = facts[k];
        if (typeof want === 'function' ? !want(got ?? 0) : want !== got) { ok = false; break; }
        sc++;
      }
      if (!ok) continue;
      if (sc > bestScore) { best = [r]; bestScore = sc; } else if (sc === bestScore) best.push(r);
    }
    { const old = (r) => !r.fb && [r.say].flat().every((t) => this.s.director.stale(t)), f = best.filter((r) => !old(r)); if (f.length) best = f; } // 上一班講過的先不用
    let x = Math.random() * best.reduce((n, r) => n + (r.w ?? 1), 0); return best.find((r) => (x -= r.w ?? 1) <= 0) ?? best.at(-1) ?? null; // w：條件一樣多的時候，哪一句比較常講
  }

  // 講一句（照規則）。ref：規則裡的 'ref' 指誰（通常是相關的那位客人）
  say(on, extra = {}, { ref = null, urgent = false, delay = 0, count = true } = {}) {
    if (count) this.heard[on] = (this.heard[on] ?? 0) + 1;
    const facts = { n: this.heard[on] ?? 0, mood: this.mood, boss: this.bossOut, busy: this.busy, joined: this.joined, ...extra };
    const r = this.#match(on, facts);
    if (!r) return null;
    const reply = REPLY.test(on), now = this.s.director?.now ?? 0;
    if (!reply && (WORTH.test(on) || r.act ? now < (this.told.get(on) ?? -1) : Math.random() > CHAT_ODDS)) {
      // 不出聲：剛剛唸過了，該告的狀、該推的客人照樣，用表情帶過
      if (r.act === 'tattle') this.#tattle();
      if (r.act === 'dump') this.payback = true;
      this.#glance(on, delay);
      return r;
    }
    if (!reply && !r.once && !r.act && !r.to && this.chat >= CHAT_MAX) { this.#glance(on, delay); return r; } // 主動講的一班就這麼多：剩下的用眼神
    if (!reply && (!WORTH.test(on) || /^gossip/.test(on)) && !r.act && !r.to && !r.fb && [r.say].flat().every((t) => this.s.director.stale(t))) { this.#glance(on, delay); return r; } // 閒聊的上一班才講過：這一班不重講
    if (!reply) this.chat++;
    this.told.set(on, now + 240);
    const lead = { tier: r.to ? undefined : reply ? (urgent ? 'A' : 'B') : WORTH.test(on) || r.act ? 'B' : 'C', force: reply };
    if (r.once) r.dead = true;
    const fix = (w) => (w === 'ref' ? ref : w);
    const line = (all) => { const own = all.filter((t) => this.s.spoken.has(t, HER)), arr = own.length ? own : all, i = (this.used.get(all) ?? Math.floor(Math.random() * arr.length)) % arr.length; this.used.set(all, i + 1); const D = this.s.director; return !D || !D.stale(arr[i]) ? arr[i] : D.fresh(arr)[0] ?? arr[i]; };
    const then = (r.then ?? []).map((n) => ({ who: fix(n.who), say: Array.isArray(n.say) ? line(n.say) : n.say, delay: n.delay })).filter((n) => n.who);
    const who = r.to ? fix(r.to) : 'peipei';
    if (!who) return r;
    if (r.fb) this.s.talk.say(who, null, { group: r.fb, delay, urgent, then, ...lead });
    else this.s.talk.say(who, line(r.say), { delay, urgent, then, ...lead });
    if (r.act === 'tattle') this.#tattle();
    if (r.act === 'dump') this.payback = true;
    if (r.mind) this.minding = this.s.minutes + 12; // 說了幫你看著就真的會看著
    return r;
  }

  // 不講話的反應：看你一眼、搖頭；很扯的事就把椅子轉過來瞪你；聊天類的只是抬頭看一下
  #glance(on, delay = 0) {
    if (!this.present || this.flinch > 0) return;
    const big = WORTH.test(on), bad = big || /^(boss_talk|cracker|microwave)$/.test(on);
    if (!bad && Math.random() < 0.6) return;
    this.after(Math.min(delay, 1.6), () => {
      if (!this.present) return;
      const p = this.p, was = this.mv.yaw;
      p.lookAt?.(this.s.camera.position);
      if (bad) for (let i = 0; i < 4; i++) this.after(0.25 + i * 0.28, () => p.nudge?.('head', 0, i % 2 ? 3.2 : -3.2, 0)); // 搖頭
      if (big && this.state === 'phone') { // 椅子轉過來
        const at = this.s.camera.position;
        this.mv.yaw = Math.atan2(at.x - p.group.position.x, at.z - p.group.position.z);
        p.setAction('arms_crossed'); p.setExpression(this.mood === 'warm' ? 'smug' : 'angry');
        this.hold = Math.max(this.hold, 3);
      }
      this.after(2.6, () => {
        p.lookAt?.(null);
        if (big && this.state === 'phone' && p.action.endsWith('arms_crossed')) { this.mv.yaw = was; p.setAction('phone'); p.setExpression('bored'); }
      });
    });
  }

  #tattle() {
    this.s.ledger.log('peipei_tattle', '珮珮姐跟襄理告狀', { boss: 2 });
    this.p.setExpression('angry');
  }

  // ---------- 別人做的事（ledger）→ 她的反應 ----------
  #onLedger(e) {
    const s = this.s;
    if (s.phase !== 'shift' && s.phase !== 'closing') return;
    const me = e.who === 'coworker' || /珮珮/.test(e.who ?? '') || e.target === 'coworker';
    switch (e.kind) {
      case 'throw_hit':
        if (me) {
          this.hitsOnMe++; this.remember('hit_me', -18, 40); this.flinch = 3.5;
          this.say('hit_me', { n2: this.hitsOnMe }, { delay: 3.2 });
        } else if (this.present && Math.random() < 0.8) this.say('throw_hit', {}, { delay: 3.4 });
        else this.heard.throw_hit = (this.heard.throw_hit ?? 0) + 1;
        break;
      case 'mic_peipei': this.remember('mic_me', -15, 40); this.p.setExpression('furious'); this.flinch = 3; this.say('mic_peipei', {}, { delay: 2.6 }); break;
      case 'mic_roast': if (this.present) this.say('mic_roast', {}, { delay: 4.5 }); break;
      case 'hurt': this.remember('hurt_regular', -25, 60, 2); this.say('hurt', {}, { delay: 3.5 }); break;
      case 'filmed': if (this.present) this.say('filmed', {}, { delay: 4 }); break;
      case 'complaint': if (this.present) this.say('complaint', {}, { delay: 5 }); break;
      case 'police_visit': if (this.present && !this.s.police.chasing) this.say('police_visit', {}, { delay: 3 }); break;
      case 'alarm_false': this.say('alarm_false', {}, { delay: 2.5 }); break;
      case 'boss_talk': if (this.present) this.say('boss_talk', {}, { delay: 9 }); break;
      case 'served': if (this.present && !this.busy) this.say('served', {}, { delay: 2.5 }); else this.heard.served = (this.heard.served ?? 0) + 1; break;
      case 'growl': if (this.present) this.say('growl', {}, { delay: 1.6 }); break;
      case 'pause_sign': if (e.up && this.present) this.say('pause_sign', {}, { delay: 1.2 }); break;
      case 'microwave': if (this.present) this.say('microwave', {}, { delay: 3 }); break;
      case 'cracker': if (this.present && !this.offer) this.say('cracker', {}, { delay: 1.4 }); break;
      case 'bento_done': if (this.present) this.say('bento_done', {}, { delay: 6 }); break;
    }
  }

  // ---------- 你點她 ----------
  label() {
    if (this.offer?.kind === 'tea') return '跟一杯珍奶';
    if (this.offer?.kind === 'share') return '分她一片蘇打餅';
    if (this.bossOut && this.state === 'phone' && !this.warnedHer) return '提醒她襄理出來了';
    return '叫珮珮姐';
  }

  onPoke() {
    const s = this.s;
    if (!this.p.group.visible) return;
    if (this.offer) {
      const o = this.offer; this.offer = null;
      if (o.kind === 'tea') {
        this.joined = true; this.remember('tea', 12, 70);
        s.ledger.log('tea_join', '跟了珮珮姐的下午茶團購（珍奶半糖少冰）');
        s.player.playHands('press');
        return this.say('tea_join', {}, { urgent: true });
      }
      if (o.kind === 'share') {
        if (!s.lunch?.giveCracker?.()) return this.say('poke', { n: 1 }, { urgent: true, count: false });
        this.remember('share', 10, 45);
        s.ledger.log('share_snack', '分了一片蘇打餅給珮珮姐');
        this.p.setAction('idle'); this.p.setAction('eat'); this.hold = 5;
        return this.say('share_yes', {}, { urgent: true });
      }
    }
    // 襄理出來了、她還在滑手機：點她＝提醒她
    if (this.bossOut && this.state === 'phone' && !this.warnedHer) {
      this.warnedHer = true; this.remember('warned', 10, 45);
      s.ledger.log('warn_peipei', '襄理出來時提醒珮珮姐把手機收起來');
      this.p.setAction('idle'); this.p.setAction('sit_type'); this.p.setExpression('neutral');
      this.hold = 8;
      return this.say('warned', {}, { urgent: true });
    }
    if (this.pokeT > 0) this.pokes++; else this.pokes = 1;
    this.pokeT = 12;
    if (this.pokes >= 4) this.remember('poked', -3, 15, 4);
    this.#notice();
    this.say('poke', { n: this.pokes }, { urgent: true, count: false });
  }

  // 點她一定有反應：看你一眼，沒在忙就再加一個動作（話講過了、有人在講話的時候也看得出來她有聽到）
  // 你抓到一張有問題的單子：她沒講話，看你一眼、點個頭
  saw() { if (this.present && !this.busy && this.hold <= 0 && this.flinch <= 0) { this.p.lookAt(this.s.camera.position.clone()); this.after(2.4, () => this.p.lookAt(null)); this.p.nudge?.('head', 0.3, 0, 0); } }
  #notice() {
    if (this.flinch > 0) return;
    this.p.lookAt(this.s.camera.position.clone()); this.after(2.4, () => this.p.lookAt(null));
    if (!this.present || this.busy || this.hold > 0) return;
    const was = this.p.action; this.p.setAction('idle'); this.p.setAction(['peek', 'sigh', 'arms_crossed'][Math.min(2, this.pokes - 1)]); this.p.setExpression(this.pokes > 2 ? 'angry' : 'bored');
    this.after(2.2, () => { if (this.present && !this.busy && this.state === 'phone') this.p.setAction('phone'); else if (this.p.action !== was && !this.busy) this.p.setAction('idle'); });
  }

  // ---------- 請洽 2 號 ----------
  // 回傳 false：請不過去（她不在位子上、或客人不肯走），客人原地抱怨
  tryShove(svc) {
    const s = this.s, c = svc.customer;
    if (svc.event?.arch === 'rusher' || c === s.rusher) { s.talk.say(c, '我不要去 2 號！我就要在這裡辦！', { urgent: true }); return false; }
    if (!this.present) {
      this.say('shove_away', {}, { ref: c, urgent: true });
      s.ledger.log('shove_fail', `叫 ${whoIs(c)} 去 2 號，可是 2 號沒人`);
      c.person.setAction('angry_point'); c.person.setExpression('angry');
      return false;
    }
    return true;
  }

  receive(c, { takeover = false } = {}) {
    const s = this.s;
    if (!takeover) this.shoves++;
    const fragile = !!c.event?.protected || c.event?.arch === 'grandma' || SOFT.test(c.event?.emo ?? '');
    c.state = 'w2'; c.path = [];
    const spot = this.cust && this.cust !== c ? new THREE.Vector3(X2 + 0.62, 0, -1.75) : W2.clone();
    const mid = new THREE.Vector3((c.pos.x + spot.x) / 2, 0, -1.95);
    c.person.lookAt(null);
    if (!takeover) c.person.setExpression(fragile ? 'sad' : 'angry');
    if (!takeover) s.ledger.log('shove', `把 ${whoIs(c)} 請去 2 號櫃檯`, { who: whoIs(c) });
    c.goTo([mid, spot], () => {
      c.face(0);
      if (takeover) return this.#accept(c, 'takeover');
      if (fragile) return this.#accept(c, 'kind');
      const n = this.shoves, mood = this.mood;
      if (n >= 3) { this.say('shove_third', {}, { ref: c, urgent: true }); this.remember('shoved', -12, 40); return this.#bounce(c); }
      this.say('shove_recv', { mood }, { ref: c, urgent: true, count: false });
      if (mood === 'cold') { this.remember('shoved', -8, 30); return this.#bounce(c); }
      if (mood === 'warm') this.remember('shoved', -9, 30);
      else { this.remember('shoved', -15, 35); this.payback = true; }
      this.#accept(c, mood);
    });
  }

  #accept(c, how) {
    if (how === 'kind') this.say('shove_kind', {}, { ref: c, urgent: true });
    c.shoved = how;
    if (this.cust && this.cust !== c) { this.line2.push(c); c.person.setAction('arms_crossed'); return; }
    this.#beginServe(c, rnd(15, 21));
  }

  // 她不收：客人被趕回 3 號，變成下一個要叫的人
  #bounce(c) {
    const s = this.s;
    c.bounced = true;
    this.flinch = 3; this.p.setAction('angry_point');
    this.after(2.6, () => {
      if (c.state !== 'w2') return;
      c.person.setExpression('furious');
      this.#sendTo3(c, [new THREE.Vector3(W3.x - 0.9, 0, -1.9), new THREE.Vector3(W3.x + 0.55, 0, -1.75)]);
      s.ledger.log('bounce', `珮珮姐不收，${whoIs(c)} 又被趕回 3 號`, { who: whoIs(c) });
      s.ledger.complaint('被 2 號、3 號踢皮球', { who: whoIs(c), via: '當場' });
      if (!this.cust) this.#idle();
    });
  }

  // 從 2 號走到 3 號窗口旁邊站著，到了就變成下一個要叫的人
  #sendTo3(c, pts) {
    c.state = 'to3'; // 走過去這段不讓別的系統把他叫走
    c.goTo(pts, () => { c.face(0); c.person.setAction('arms_crossed'); this.#makeNext(c); });
  }

  // 讓某位客人變成 3 號下一個叫到的人（號碼最小的先叫，他插到最前面）
  #makeNext(c) {
    const s = this.s;
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.state = 'waiting'; c.standing = true;
    c.turn = Math.min(...s.crowd.list.filter((o) => o !== c && (o.state === 'waiting' || o.state === 'entering')).map((o) => o.turn ?? o.number), c.number) - 0.5; // 只排到最前面，號碼牌不換：同一個號碼一班只能是同一個人
  }

  // ---------- 2 號窗口 ----------
  #callOwn() {
    const s = this.s;
    const q = s.crowd.list.filter((c) => c.state === 'waiting' && c !== s.rusher && !c.standing && c.turn === undefined && !c.event?.protected && !c.event?.early && c !== s.react?.daily?.job?.c).sort((a, b) => a.number - b.number); // 正在幫你撿東西的人不叫；turn：排到 3 號最前面的也不叫
    const c = q[1]; // 最前面那位留給 3 號
    if (!c) return false;
    if (c.seat) { c.seat.taken = null; c.seat = null; }
    c.state = 'w2'; c.own2 = true;
    s.audio.play('queue_chime', { at: { x: X2, y: 3, z: -0.3 } }); s.audio.play('number_beep', { at: { x: X2, y: 3, z: -0.3 }, volume: 0.7 });
    s.branch.leds?.lobby?.draw(`A${c.number}`, '請至 2 號櫃檯');
    s.talk.say({ person: null, name: '叫號廣播' }, `來賓，A${c.number}號，請到，2號櫃檯。`, { delay: 0.7, ttl: 4, gone: () => this.cust !== c || this.state !== 'calling', key: `call2_${c.number}`, display: `來賓 A${c.number} 號，請到 2 號櫃檯` });
    c.goTo(s.crowd.pathToWindow(c.pos, W2), () => { c.face(0); c.w2at = true; });
    this.cust = c; this.#enter('calling', 22);
    this.p.setAction('idle'); this.mv.yaw = WIN_YAW;
    return true;
  }

  // 主動收走大廳裡的一位（peipei-help.js）。dur：她要辦多久；rest：後面接著辦的（迴光返照）。回傳有沒有收成
  take(c, dur, rest = []) {
    if (this.cust || !this.present || c.state !== 'waiting') return false;
    const s = this.s, go = (o, spot) => { if (o.seat) { o.seat.taken = null; o.seat = null; } o.state = 'w2'; o.helped = true; o.serveDur = dur; o.goTo(s.crowd.pathToWindow(o.pos, spot), () => { o.face(0); if (spot === W2) o.w2at = true; }); };
    go(c, W2); rest.forEach((o, i) => { go(o, new THREE.Vector3(X2 + 0.62 + 0.15 * i, 0, -1.75 - 0.75 * i)); this.line2.push(o); });
    s.branch.leds?.lobby?.draw(`A${c.number}`, '請至 2 號櫃檯');
    this.cust = c; this.#enter('calling', 24); this.p.setAction('idle'); this.mv.yaw = WIN_YAW;
    return true;
  }

  #beginServe(c, dur) {
    this.cust = c; c.w2at = true;
    this.#enter('serve', dur);
    this.mv.yaw = WIN_YAW;
    this.p.setAction('idle'); this.p.setAction('sit_type'); this.p.setExpression('neutral');
    this.serveTick = rnd(4, 7);
  }

  #finishServe() {
    const s = this.s, c = this.cust;
    this.cust = null;
    if (c && c.state === 'w2') {
      if (c.shoved) { this.say('shove_done', {}, { ref: c }); s.ledger.log('shove_done', `${whoIs(c)} 在 2 號辦完了`); }
      else s.ledger.log('w2_served', '');
      c.person.setExpression('happy');
      s.crowd.leave(c);
    }
    if (!this.#serveQueued()) this.#idle();
  }

  // 2 號有人排著（被你請過來的）就接下一位；沒人排回傳 false
  #serveQueued() {
    const nx = this.line2.shift();
    if (!nx || nx.state !== 'w2') return false;
    nx.goTo([W2], () => { nx.face(0); }); this.#beginServe(nx, nx.serveDur ?? rnd(14, 20));
    return true;
  }

  // 把她手上的客人指去 3 號
  #dump() {
    const s = this.s, c = this.cust;
    if (!c || c.shoved) return false;
    this.payback = false; this.dumped++;
    this.cust = null;
    this.say('dump', {}, { ref: c, urgent: true });
    this.flinch = 3; this.p.setAction('angry_point');
    this.#enter('dumping', 3);
    this.after(2.4, () => {
      if (c.state === 'w2') {
        this.#sendTo3(c, [new THREE.Vector3(X2 + 1.2, 0, -1.9), new THREE.Vector3(W3.x - 0.6, 0, -1.75)]); c.dumped = true;
        s.ledger.log('peipei_dump', `珮珮姐把她的客人 ${whoIs(c)} 指來 3 號`, { who: whoIs(c) });
      }
      // 她手上空了：有人排在 2 號就接著辦，不然排隊的人會被晾到她下次自己叫號
      if (!this.#serveQueued()) this.#idle();
    });
    return true;
  }

  // ---------- 下午茶團購 ----------
  #offerTea() {
    if (this.teaAsked) return;
    if (!this.present || this.busy || this.s.phase !== 'shift') { this.agenda.push({ at: this.s.minutes + 1.5, wait: 'tea', fn: () => this.#offerTea() }); return; }
    this.teaAsked = true;
    this.offer = { kind: 'tea', t: 16 };
    this.say('tea_offer', {}, { urgent: true });
    const come = () => (this.s.phase !== 'shift' || this.s.ok('delivery') ? this.#delivery() : this.s.ledger.later(0.2, come));
    this.s.ledger.later(rnd(11, 14), come);
  }

  // 外送員和那袋飲料收走（開班、換班）
  sweep() {
    if (this.delivery) { this.s.scene.remove(this.delivery.person.group); this.delivery = null; }
    if (this.bag) { this.s.scene.remove(this.bag); this.bag = null; }
  }
  #delivery() {
    const s = this.s;
    if (s.phase !== 'shift' || this.delivery) return;
    if (s.branch.anchors.gate.state.open < 0.5) { s.ledger.later(1, () => this.#delivery()); return; }
    const person = prepPerson(createPerson({ seed: 4242, role: 'delivery_drinks' }));
    person.voiceId = 'young';
    person.group.position.set(1.5, 0, -19);
    s.scene.add(person.group);
    const mv = new Mover(person);
    const a = s.branch.anchors;
    const bag = makeDrinkBag(6);
    bag.position.set(0.3, 0.78, 0.12);
    person.group.add(bag);
    this.delivery = { person, mv, bag };
    s.audio.play('door_chime', { at: { x: 0, y: 2.5, z: -13.8 }, volume: 0.6 });
    mv.go([a.entrance, new THREE.Vector3(X2 + 0.5, 0, -6), new THREE.Vector3(X2 + 0.75, 0, -1.2)], () => {
      mv.yaw = 0;
      s.talk.say({ person, name: '外送員' }, '外送～2 號珮珮訂的，六杯！', { urgent: true });
      s.witness('tea', person.group.position, { radius: 8 });
      // 袋子放上 2 號櫃檯
      person.group.remove(bag);
      bag.position.set(X2 + 0.5, COUNTER_TOP + 0.055, -0.12);
      s.scene.add(bag); this.bag = bag;
      this.flinch = 4; this.p.setExpression('happy'); this.mv.yaw = WIN_YAW;
      this.say('tea_arrive', { joined: this.joined }, { delay: 2.2 });
      s.ledger.log('tea_arrive', this.joined ? '下午茶外送到了，你那杯珍奶放在桌上' : '下午茶外送到了，沒有你的份');
      this.after(4.5, () => {
        if (this.joined && a.teaCup) a.teaCup.visible = true;
        bag.position.set(X2 + 0.55, COUNTER_TOP + 0.055, 0.3);
        if (!this.cust) { this.hold = 5; this.p.setAction('idle'); this.p.setAction('drink'); }
        s.talk.say('waiting', pickOne(['上班時間訂飲料喔……', '我也好想喝。', '他們還有下午茶欸。']), { delay: 2.5, ttl: 6 });
      });
      this.after(3, () => {
        mv.go([new THREE.Vector3(X2 + 0.5, 0, -6), a.entrance, a.outside, new THREE.Vector3(10, 0, -19)], () => {
          s.scene.remove(person.group); person.dispose?.(); this.delivery = null;
        }, 'idle', 1.7);
      });
    }, 'idle', 1.7);
  }

  // ---------- 狀態機 ----------
  #enter(state, dur) { this.state = state; this.t = 0; this.dur = dur; }
  after(sec, fn) { this.timers.push({ t: sec, fn }); }

  #idle() {
    this.#enter('phone', rnd(7, 13));
    this.mv.yaw = SIDE_YAW;
    this.p.setAction('phone'); this.p.setExpression('bored');
  }

  #next() {
    const s = this.s;
    if (s.phase !== 'shift') return this.#idle();
    const waiting = s.crowd.list.filter((c) => c.state === 'waiting' && !c.standing).length;
    const opts = [
      { id: 'call', w: waiting >= 3 && s.ok('call2') ? (this.wantToilet || this.payback ? 30 : 5) : 0 },
      { id: 'phone', w: 1.6 },
      { id: 'line', w: 1.1 },
      { id: 'snack', w: 0.9 },
      { id: 'water', w: this.seated ? 0 : 0.8 },
      { id: 'makeup', w: 0.5 },
    ].filter((o) => o.w > 0 && (o.id === 'call' || o.id !== this.last));
    let r = Math.random() * opts.reduce((a, o) => a + o.w, 0), id = opts[0].id;
    for (const o of opts) { r -= o.w; if (r <= 0) { id = o.id; break; } }
    this.last = id;
    switch (id) {
      case 'call': if (!this.#callOwn()) this.#idle(); break;
      case 'line':
        this.#enter('line', rnd(8, 11)); this.p.setAction('phone'); this.p.setAction('talk'); this.p.setExpression('happy');
        s.audio.play('phone_buzz', { at: { x: X2, y: 1.2, z: 1 }, volume: 0.6 });
        this.say('line', {}, { delay: 1 });
        break;
      case 'snack':
        this.#enter('snack', rnd(5, 7)); this.p.setAction('idle'); this.p.setAction('eat');
        s.audio.play('drawer_open', { at: { x: X2, y: 0.9, z: 1 } }); s.audio.play('cracker_crunch', { at: { x: X2, y: 1.3, z: 1 } });
        if (Math.random() < 0.6) this.say('snack', {}, { delay: 1.5 });
        break;
      case 'makeup':
        this.#enter('makeup', rnd(5, 7)); this.p.setAction('idle'); this.p.setExpression('smug');
        if (Math.random() < 0.6) this.say('makeup', {}, { delay: 0.8 });
        break;
      case 'water': this.#goWater(); break;
      default: this.#idle();
    }
  }

  #goWater() {
    this.#enter('water', 99);
    if (Math.random() < 0.7) this.say('water', {});
    this.mv.go([new THREE.Vector3(X2, 0, 2.5), new THREE.Vector3(WATER.x, 0, 2.9), WATER], () => {
      this.mv.yaw = 0; this.p.setAction('idle'); this.p.setAction('drink');
      this.after(4, () => {
        if (this.state !== 'water') return;
        this.mv.go([new THREE.Vector3(WATER.x, 0, 2.9), new THREE.Vector3(X2, 0, 2.5), SEAT], () => this.#idle());
      });
    });
  }

  // 對手戲借她過來講話（src/scene-play/）：走到 path 的最後一點、轉向 face。正在忙就回 false
  borrow(path, face, cb) {
    if (this.busy || this.offer || !this.present || this.state === 'closed' || this.state === 'scene' || this.s.react?.daily?.help.ace) return false; // 迴光返照正要開始：這一分鐘不外借
    this.#enter('scene', 1e9); this.p.setExpression('neutral');
    this.mv.go(path, () => { this.mv.yaw = face; cb(); }, 'idle', 1.6);
    return true;
  }
  giveBack(path) { if (this.state === 'scene') this.mv.go([...path, SEAT], () => this.#idle(), 'idle', 1.2); }

  #goToilet() {
    const s = this.s;
    this.wantToilet = false;
    const c = this.cust;
    this.orphan = c ? { c, t: 0, stage: 0 } : null;
    this.cust = null;
    this.say(c ? 'leave_mid' : 'toilet', {}, { urgent: true });
    this.#enter('toilet', rnd(26, 32));
    this.after(1.6, () => {
      if (this.state !== 'toilet') return;
      this.mv.go([new THREE.Vector3(X2, 0, 2.5), new THREE.Vector3(7.6, 0, 2.6), DOOR], () => { this.p.group.visible = false; this.gone = true; }, 'idle', 1.8);
    });
    if (c) s.ledger.log('peipei_away', `珮珮姐辦到一半離開座位，${whoIs(c)} 被晾在 2 號`);
  }

  #backFromToilet() {
    const s = this.s;
    this.p.group.visible = true; this.gone = false;
    this.p.group.position.copy(DOOR);
    this.#enter('return', 99);
    this.mv.go([new THREE.Vector3(7.6, 0, 2.6), new THREE.Vector3(X2, 0, 2.5), SEAT], () => {
      const o = this.orphan; this.orphan = null;
      if (o?.c.took3) {
        this.remember('covered_her', 15, 60);
        s.ledger.log('cover_peipei', `幫珮珮姐收了她的客人 ${whoIs(o.c)}`);
        this.#idle();
        return this.say('back_thanks', {}, { urgent: true });
      }
      if (o && s.crowd.list.includes(o.c) && (o.c.state === 'w2' || o.c.state === 'to3' || (o.c.state === 'waiting' && o.c.standing))) {
        const c = o.c;
        this.say('back_recall', {}, { urgent: true });
        if (c.state !== 'w2') { c.state = 'w2'; c.standing = false; c.w2at = false; c.goTo([new THREE.Vector3(X2 + 1.2, 0, -1.9), W2], () => c.face(0)); }
        return this.#beginServe(c, rnd(10, 14));
      }
      this.#idle();
    }, 'idle', 1.7);
  }

  tick(dt, t) {
    const s = this.s;
    if (s.phase === 'audit' || s.phase === 'ended') return; // 軋帳時她歸結局那段管
    if (s.phase === 'closing' && !this.closed) {
      this.closed = true;
      // 鐵門拉下：手上的客人趕快結束，人回到位子上
      for (const c of [this.cust, ...this.line2, this.orphan?.c].filter(Boolean)) if (s.crowd.list.includes(c) && c.state === 'w2') s.crowd.leave(c);
      this.cust = null; this.line2 = []; this.orphan = null; this.offer = null; this.timers = [];
      this.p.group.visible = true; this.mv.path = []; this.p.group.position.copy(SEAT); this.mv.yaw = SIDE_YAW;
      this.#enter('closed', 1e9); this.p.setAction('phone');
    }
    this.mv.tick(dt); this.#settle(dt);
    { const d = this.delivery; if (d) { d.mv.tick(dt); d.person.update(dt, t); } }
    for (let i = this.timers.length - 1; i >= 0; i--) { const tm = this.timers[i]; tm.t -= dt; if (tm.t <= 0) { this.timers.splice(i, 1); try { tm.fn(); } catch (e) { console.error(e); } } }
    if (this.flinch > 0) this.flinch -= dt;
    if (this.hold > 0) this.hold -= dt;
    if (this.pokeT > 0) this.pokeT -= dt;
    if (this.offer) { this.offer.t -= dt; if (this.offer.t <= 0) { const k = this.offer.kind; this.offer = null; if (k === 'tea') this.say('tea_pass', {}); } }
    if (this.state === 'closed' || this.state === 'scene') return;

    // 行程（幾點會講什麼、做什麼）
    for (let i = this.agenda.length - 1; i >= 0; i--) {
      const a = this.agenda[i];
      if (s.minutes < a.at || (!a.on && a.wait && !s.ok(a.wait))) continue;
      if (a.on && (!this.present || s.voice.busy || this.offer || !s.ok('gossip'))) { if (s.minutes > a.at + 6) this.agenda.splice(i, 1); continue; }
      this.agenda.splice(i, 1);
      if (a.on) this.say(a.on, {}); else a.fn();
    }

    this.#watchBoss();
    this.#watchYou(dt);
    this.#watchOrphan(dt);

    this.t += dt;
    switch (this.state) {
      case 'phone': case 'line': case 'snack': case 'makeup':
        if (this.state === 'phone') {
          this.bark -= dt;
          if (this.bark <= 0 && !s.voice.busy && this.flinch <= 0 && !this.offer) { this.bark = rnd(60, 90); this.say('idle', {}); s.audio.play('phone_buzz', { at: { x: X2, y: 1.2, z: 1 }, volume: 0.5 }); }
        }
        if (this.t >= this.dur && this.flinch <= 0 && this.hold <= 0 && !this.offer) this.#next();
        break;
      case 'calling':
        if (!this.cust || !s.crowd.list.includes(this.cust) || this.cust.state !== 'w2' || this.t > this.dur) { this.cust = null; this.#idle(); }
        else if (this.cust.w2at) this.#beginServe(this.cust, this.cust.serveDur ?? rnd(24, 34));
        break;
      case 'serve': {
        const c = this.cust;
        if (!c || !s.crowd.list.includes(c) || c.state !== 'w2') { this.cust = null; this.#finishServe(); break; } // 客人被你丟跑了之類
        this.serveTick -= dt;
        if (this.serveTick <= 0) {
          this.serveTick = rnd(6, 9);
          const snd = pickOne(['keyboard', 'keyboard', 'stamp', 'counting_machine', 'paper']);
          s.audio.play(snd, { at: { x: X2, y: 1.1, z: 0.4 }, volume: 0.7 });
          if (!c.shoved && !c.helped && Math.random() < 0.45) this.say(Math.random() < 0.7 ? 'serve_chat' : 'serve_slow', {}, { ref: c });
        }
        // 你請過客人去找她，她找機會還你一筆
        if (this.payback && this.t > 5 && !c.shoved && !c.helped && s.ok('dump')) { this.#dump(); break; }
        // 辦到一半跑洗手間
        if (this.wantToilet && this.t > 6 && !c.shoved && !c.helped && !this.line2.length && s.ok('toilet')) { this.#goToilet(); break; }
        if (this.t >= this.dur) this.#finishServe();
        break;
      }
      case 'toilet':
        if (this.t >= this.dur && this.gone) this.#backFromToilet();
        break;
    }
  }

  // 襄理出來：態度好她會先小聲示警；你不在位子上，她幫你擋或出賣你
  #watchBoss() {
    const s = this.s, st = s.bossState ?? 'office';
    if (st === this.bossWas) return;
    const was = this.bossWas; this.bossWas = st;
    if (was === 'office' && st !== 'office') {
      this.warnedHer = false; this.bossSeen = false;
      if (this.present && this.mood === 'warm' && !this.playerAway) {
        this.flinch = 2.5; this.p.setAction('whisper');
        this.say('boss_out', {}, { urgent: true });
      }
    }
    // 襄理走到你位子後面那一刻
    if (st === 'patrol_wait' && this.present && !this.bossSeen) {
      this.bossSeen = true;
      if (this.playerAway) {
        const mood = this.minds ? 'warm' : this.mood;
        if (mood === 'warm') { this.say('boss_cover', {}, { urgent: true }); s.ledger.log('peipei_cover', '襄理巡櫃時你不在，珮珮姐幫你擋掉了'); this.remember('covered_you', -4, 30); }
        else if (mood === 'cold') { this.say('boss_tattle', {}, { urgent: true }); s.ledger.log('boss_empty_seat', '襄理巡櫃時 3 號沒人，珮珮姐說你在後面吃便當', { boss: 3 }); }
        else { s.talk.say('boss', '3 號人呢？', { urgent: true }); s.ledger.log('boss_empty_seat', '襄理巡櫃時 3 號沒人', { boss: 2 }); }
      } else if (this.state === 'phone' && !this.warnedHer && Math.random() < 0.5) {
        this.say('boss_phone', {}, { delay: 2.5 });
      }
    }
  }

  // 你離開座位、客人被晾著；或客人在兇你
  #watchYou(dt) {
    const s = this.s, svc = s.svc;
    if (this.takeCd > 0) this.takeCd -= dt;
    if (!svc?.arrived || !this.present) { this.awayT = 0; this.awayStage = 0; return; }
    const c = svc.customer;
    if (this.playerAway) {
      this.awayT += dt;
      if (this.awayStage === 0 && this.awayT > 4) {
        this.awayStage = 1;
        const mood = this.minds ? 'warm' : this.mood;
        if (mood === 'warm') {
          this.say('cover', {}, { urgent: true });
          svc.patience = Math.min(1, (svc.patience ?? 1) + 0.3);
          if (s.react?.away) s.react.away.t = 0; // 她幫你安撫，客人願意再等一輪
          s.ledger.log('peipei_cover', `你離開座位，珮珮姐幫你安撫 ${whoIs(c)}`);
          this.remember('covered_you', -4, 30);
        } else if (mood === 'cold') {
          this.say('callout', {}, { urgent: true });
          s.witness('away', null, { loud: true });
          s.ledger.log('peipei_callout', '珮珮姐大聲講 3 號人又不見了');
        }
      }
    } else { this.awayT = 0; this.awayStage = 0; }
    // 客人已經在拍桌：態度好、手上沒事，她會接過去
    const angry = (svc.warned ?? 0) >= 2 || (svc.patience ?? 1) < 0.22;
    if (angry && this.mood === 'warm' && this.takeCd <= 0 && !this.cust && this.state !== 'calling' && !c.event?.protected && svc.event?.arch !== 'rusher') {
      this.takeCd = 150;
      const got = this.k.handOff?.();
      if (!got) return;
      this.say('takeover', {}, { urgent: true });
      this.remember('took_over', -8, 30);
      s.ledger.log('peipei_takeover', `${whoIs(got)} 在 3 號發火，珮珮姐接過去辦`);
      this.receive(got, { takeover: true });
    }
  }

  // 她不在時被晾在 2 號的客人
  #watchOrphan(dt) {
    const o = this.orphan, s = this.s;
    if (!o) return;
    const c = o.c;
    if (s.svc?.customer === c) c.took3 = true;
    if (!s.crowd.list.includes(c) || c.state !== 'w2') return;
    o.t += dt;
    if (o.stage === 0 && o.t > 8) {
      o.stage = 1;
      c.face(Math.atan2(s.player.pos.x - c.pos.x, s.player.pos.z - c.pos.z));
      c.person.lookAt(s.camera.position); c.person.setExpression('bored');
      c.person.setAction('idle'); c.person.setAction('check_watch');
      this.say('orphan1', {}, { ref: c });
    } else if (o.stage === 1 && o.t > 16) {
      o.stage = 2;
      c.person.lookAt(null);
      this.#sendTo3(c, [new THREE.Vector3(X2 + 1.2, 0, -1.9), new THREE.Vector3(W3.x - 0.6, 0, -1.75)]); c.from2 = true;
      this.say('orphan2', {}, { ref: c, delay: 2.2 });
      s.ledger.log('orphan', `2 號的客人 ${whoIs(c)} 等不到人，跑來 3 號`, { who: whoIs(c) });
    }
  }

  // 你打開零食抽屜：她可能來要一片
  askShare() {
    if (!this.present || this.busy || this.offer || this.mood === 'cold' || this.askedShare) return false;
    this.askedShare = true;
    this.offer = { kind: 'share', t: 12 };
    this.say('share_ask', {}, { delay: 1.2 });
    return true;
  }

  // 幫你按幾步（被丟中之後）結束
  helpDone() { if (this.state === 'phone') this.p.setAction('phone'); this.s.talk.say('peipei', null, { group: 'coworker_done' }); }

  // ---------- 測試用 ----------
  debug(cmd, arg) {
    switch (cmd) {
      case 'mood': this.memories = [{ key: 'debug', v: arg, until: 1e9 }]; break;
      case 'toilet': this.wantToilet = true; break;
      case 'call': return this.#callOwn();
      case 'tea': this.teaAsked = false; this.#offerTea(); break;
      case 'delivery': this.#delivery(); break;
      case 'idle': this.#idle(); break;
      case 'payback': this.payback = true; break;
      case 'seated': this.seated = !!arg; if (arg) this.wantToilet = false; break; // 測試用：讓她留在座位上
    }
  }
}
