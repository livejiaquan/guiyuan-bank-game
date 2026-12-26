// 一位客人一份身分資料：姓名、性別、出生年月日、戶籍地、證件號碼、帳號。
// 證件、存摺、單子、電腦螢幕、事件簿、日報都從這裡拿，不要各寫各的。
// 做法參考 Papers, Please：每個人的每份文件講的是同一件事，要讓人對不起來的時候只動一個地方。
// 名字是一般台灣菜市場名自己配的；BAN 是撞到名人、政治人物、社會案件的，配到就換。號碼格式故意不對（GY 開頭、一排 0）。
// 移工和外國人拿居留證，名字用拼音，跟其他人一樣正常顯示，不拿來開玩笑。
// TODO(待真櫃員校對)：臨櫃單看一張駕照可以辦哪些業務、居留證上實際有哪些欄位。遊戲裡開戶、變更、繼承一定看身分證，其他的兩種都收。
import { TODAY } from './today.js';

export const NOW = TODAY.roc.split('/').map(Number); // [115, 12, 10]
const two = (n) => String(n).padStart(2, '0');
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.codePointAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); return (h ^ (h >>> 13)) >>> 0; };

// ---------- 幾年生（民國）：看他是什麼人 ----------
const BORN = {
  常客阿嬤: [30, 39], 退休老師: [40, 48], 退休阿伯: [36, 45], 講台語的阿姨: [47, 57], 市場攤商老闆娘: [48, 60], 抱小孩的媽媽: [76, 85],
  聲音很大的大叔: [49, 61], 餘額幾百卻氣勢很強的客人: [50, 63], 開計程車的大哥: [46, 58], 穿拖鞋的大哥: [46, 57], '真・大戶': [45, 56], 帶一疊文件的老闆: [48, 60],
  西裝筆挺的業務: [70, 81], 房仲業務: [72, 83], 剛下夜班的護理師: [75, 86], 公司會計姐: [61, 75], 趕時間的上班族: [72, 84],
  準備出國的旅客: [73, 85], 自由接案者: [74, 85], 滑手機的年輕人: [87, 94], 大學生: [93, 96], 剛畢業的新鮮人: [90, 93], 第一次開戶的學生: [96, 97], 外籍移工: [76, 88], 外送員: [76, 90],
};
const BY_ARCH = { grandma: [30, 39], auntie: [48, 60], uncle: [46, 60], office: [70, 84], student: [86, 96], delivery: [76, 90], rich: [46, 58], rusher: [70, 82], accountant: [60, 75], scam_victim: [52, 74] };
export const bornRange = (who, arch) => BORN[who] ?? BY_ARCH[arch] ?? [55, 80];

// ---------- 名字：看年代和性別 ----------
const SUR = [...'陳林黃張李王吳劉蔡楊許鄭謝郭洪邱曾廖賴徐周葉蘇莊江呂何羅高蕭潘簡朱鍾彭詹胡施沈余盧梁'];
const GIVEN = [ // [幾年以前生的, 女, 男]
  [46, '秀英 玉蘭 金鳳 寶珠 月娥 素珍 春梅 桂花 美玉 麗雲 秀鳳 阿滿', '金水 添財 火旺 武雄 正男 榮華 清山 水源 福來 進丁 萬得 天賜'],
  [68, '美惠 淑惠 麗卿 秀琴 素貞 玉珠 淑貞 麗娟 惠玲 美珠 秀美 淑玲', '永昌 榮輝 國隆 明福 進益 慶祥 炳煌 添福 永福 榮昌 清福 建興'],
  [85, '雅婷 怡君 佳蓉 欣怡 雅雯 佩珊 靜怡 怡如 惠婷 婉婷 美君 佩芬', '家豪 宗翰 彥廷 哲瑋 家銘 冠霖 俊廷 志銘 家宏 柏元 彥宏 政達'],
  [999, '宜蓁 詩涵 雨柔 怡萱 佳穎 郁婷 品妤 思妤 語彤 心瑜 子晴 采潔', '承恩 宇軒 冠廷 柏翰 宥廷 品睿 承翰 家瑋 俊廷 子翔 冠宇 柏宇'],
].map(([y, f, m]) => [y, { f: f.split(' '), m: m.split(' ') }]);
const ROMAN = { m: ['NGUYEN VAN HUNG', 'TRAN VAN NAM', 'PHAM VAN LONG', 'AGUS SETIAWAN', 'BUDI SANTOSO', 'DEDI KURNIAWAN', 'RAMON GARCIA', 'LE VAN DUC'], f: ['NGUYEN THI HOA', 'TRAN THI LAN', 'PHAM THI MAI', 'SITI AMINAH', 'SRI LESTARI', 'RINA WULANDARI', 'MARIA REYES', 'LE THI HUONG'] };
export const BAN = new Set('王美惠 林美惠 李佳穎 林思妤 陳冠宇 李宗翰 陳淑惠 許淑惠 徐淑惠 蔡淑惠 陳武雄 陳榮昌 張榮昌 林榮昌 陳榮輝 張榮輝 林清福 陳家豪 張家豪 郭俊廷 江國隆 林佳蓉 何美玉 李淑貞 李承翰 陳怡君 林欣怡 林美珠 吳淑貞 葉金鳳 林月娥 鄭月娥 許添財 林福來 吳清山 吳承恩 李宇軒 林冠廷 劉冠廷 楊麗娟 林品妤 陳進益 高承恩 陳宗翰 林彥廷 陳建興 林建興 黃建興 王政達 陳政達 吳欣怡'.split(' '));

// ---------- 每一班都來的人：名字、哪一年生固定 ----------
// 日常的客人（daily-people.js 的編號）
export const REGULAR = {
  N01: ['吳麗卿', 57], N02: ['黃宥廷', 95], N03: ['張心瑜', 93], N04: ['徐志銘', 78], N05: ['楊宜蓁', 94], N06: ['郭淑貞', 45], N07: ['蔡永昌', 52], N08: ['蘇郁婷', 86], N09: ['汪冠廷', 97],
  N10: ['羅秀琴', 54], N11: ['NGUYEN VAN TAI', 81], N12: ['劉雅婷', 79], N13: ['鍾彥廷', 80], N14: ['余惠玲', 63], N15: ['鄧家豪', 82], N16: ['謝佳蓉', 81], N17: ['林金水', 40], N18: ['杜永福', 58],
  A01: ['曹家銘', 80], A02: ['洪美珠', 53], A03: ['林阿滿', 36], A04: ['葉靜怡', 77], A05: ['簡榮昌', 52], A06: ['詹雨柔', 87], A07: ['江俊廷', 86], A08: ['盧清山', 49], A09: ['康承翰', 92], A10: ['方玉珠', 58], A11: ['戴添財', 42], A12: ['溫怡如', 76],
  V01: ['周采潔', 92], V02: ['廖淑玲', 50], V03: ['馬哲瑋', 79], V04: ['梁家宏', 81], V05: ['朱慶祥', 55], V06: ['呂麗娟', 56], R1529: ['傅彥廷', 76],
};
// 對手戲的角色（劇本 cast.npc.name）：第三格 f／m。阿豪、阿凱、小宇的名字要叫得出來
export const ROLE = {
  領三十萬的阿嬤: ['黃玉蘭', 35, 'f'], 常客阿嬤: ['陳月嬌', 39, 'f'], 送芭樂的阿嬤: ['李秀枝', 41, 'f'], 剛下夜班的護理師: ['蘇郁婷', 86, 'f'],
  阿豪: ['許政豪', 95, 'm'], 阿豪的媽媽: ['蔡美惠', 67, 'f'], 阿凱: ['廖凱翔', 96, 'm'], 超不會演的車手: ['廖凱翔', 96, 'm'], 電話裡的大哥: ['倪志銘', 80, 'm'], 幣圈少年: ['江宇辰', 94, 'm'],
  慣老闆: ['馮國隆', 60, 'm'], 公司的會計小姐: ['周佩芬', 77, 'f'], 科技業工程師: ['簡柏宏', 81, 'm'], 媽寶的媽: ['賴秀琴', 51, 'f'], 我當兵的時候: ['涂榮輝', 57, 'm'], 來辦繼承的先生: ['沈志成', 69, 'm'],
  全糖台南人: ['方俊宏', 75, 'm'], 天龍人: ['溫雅雯', 75, 'f'], 什麼都怪政府大哥: ['洪添福', 53, 'm'], 帶筆記來的老師: ['潘明德', 48, 'm'], 宮廟師兄: ['游金龍', 65, 'm'], 直銷大姐: ['邱麗珠', 65, 'f'], 網美: ['唐語彤', 91, 'f'],
  發脆公審: ['范怡萱', 86, 'f'], 假ABC: ['丁佳穎', 87, 'f'], 信義區貴婦: ['姚雅惠', 70, 'f'], 健身教練: ['田宗翰', 85, 'm'], 職業病房仲: ['高建銘', 82, 'm'], 愛台灣的外國人: ['OLIVER GRANT', 83, 'm'],
  要匯款的小姐: ['葉淑娟', 67, 'f'], 來問扣款的太太: ['呂素貞', 57, 'f'], 收工的花店老闆: ['曾玉珠', 65, 'f'], 剛領薪水的新鮮人: ['傅詩涵', 92, 'f'], 帶小孩來的爸爸: ['趙家銘', 79, 'm'], 穿拖鞋的大哥: ['何進益', 53, 'm'], 等到最後的先生: ['莊明福', 54, 'm'],
  寶寶有喜歡: ['薛佩瑜', 85, 'f'], 坐一百一十八桌的先生: ['康慶祥', 60, 'm'], 罵了二十分鐘的先生: ['魏添福', 61, 'm'], 新婚的太太: ['宋婉婷', 86, 'f'], 台灣價值糾察隊: ['尤建志', 70, 'm'], 沒抽號碼牌的先生: ['鄒永昌', 58, 'm'],
};
// 事件庫裡也有很多筆「常客阿嬤」和護理師：每一班來的第一位都是同一個人（同名、同一張臉），第二位才換人
export const POOL = {
  常客阿嬤: [['蕭春梅', 37], ['吳寶珠', 33], ['曾秀鳳', 31], ['潘玉蘭', 34], ['陳月嬌', 39]], // 林阿滿是 A03、蘇郁婷是 N08，不能再放進來：同一班會遇到兩個。陳月嬌在對手戲裡，排最後
  剛下夜班的護理師: [['彭佩芬', 81], ['詹怡如', 78]],
};
const TAKEN = new Set([...Object.values(REGULAR), ...Object.values(ROLE), ...Object.values(POOL).flat()].map(([n]) => n)); // 這些名字只給他們用
const FIRST = new Set([...TAKEN].map((n) => n.slice(1)));
// 常客的臉也固定：同一個名字，每一班都長一樣
export const seedOf = (name) => 2e6 + hash(name) % 9e5;
export const roleSeed = (npc) => (ROLE[npc] ? seedOf(ROLE[npc][0]) : undefined);
// 抽到客人的時候（events.js）：常客配好名字和臉。met 是這一班已經來過的名字
export function regular(e, met) {
  const own = REGULAR[e.id], r = own ?? (e.back ? null : POOL[e.who]?.find(([n]) => !met.has(n))); if (!r) return e;
  met.add(r[0]); return { ...e, reg: r, seed: seedOf(r[0]) };
}

function invent(key, sex, year, foreign, used) {
  const pool = foreign ? ROMAN[sex] : GIVEN.find(([y]) => year <= y)[1][sex], h = hash(`${key}:name`);
  const met = new Set([...used].map((n) => n.slice(1))); // 同一班不要三個「家宏」：先找名字也沒出現過的，真的用完了才只求全名不同
  for (const strict of foreign ? [0] : [2, 1, 0]) for (let i = 0; i < 2000; i++) { // 2：連固定角色的名字也避開
    const k = h + i, name = foreign ? pool[k % pool.length] : SUR[(k * 7) % SUR.length] + pool[Math.floor(k / 3) % pool.length];
    if (!BAN.has(name) && !TAKEN.has(name) && !used.has(name) && !(strict && met.has(name.slice(1))) && !(strict > 1 && FIRST.has(name.slice(1)))) return name;
  }
  return foreign ? pool[h % pool.length] : `${SUR[h % SUR.length]}小明`; // 不會走到：一班不到五十人，名字有五百個
}

// 這張桌子可以收駕照的業務；其他的一定看身分證
const LOOSE = /存款|提款|匯|繳|換|手續費|解約/;

// 做一份。o：key（同一把鑰匙每次都一樣）、who、arch、sex、biz、fixed [名字, 年]、foreign、cas；used：這一班用掉的名字
export function makeIdentity({ key, who = '', arch = '', sex, biz = '', fixed = null, foreign = false, cas = '' }, used = new Set()) {
  let [lo, hi] = bornRange(who, arch);
  if (cas === 'seal' && hi > 72) { hi = 72; lo = Math.min(lo, 64); } // 他說印章從民國八十年就只有這一顆：那時候總要會走路了
  if (cas === 'pension') { hi = 49; lo = Math.min(lo, 38); } // 領老人年金的
  const h = hash(`${key}:born`), y = fixed?.[1] ?? lo + h % (hi - lo + 1), m = 1 + (h >>> 8) % 12, d = 1 + (h >>> 14) % 28, n = hash(`${key}:no`), r = hash(`${key}:card`);
  const name = fixed?.[0] ?? invent(key, sex, y, foreign, used), card = foreign ? 'arc' : LOOSE.test(biz) && y >= 45 && y <= 90 && r % 100 < 35 ? 'drive' : 'id';
  const west = foreign ? 1911 : 0, day = (Y, M, D) => `${Y + west}/${two(M)}/${two(D)}`, streets = ['雲朵路', '果園街', '龍眼巷', '甜水路', '曬穀街', '殼仔巷'];
  used.add(name);
  return {
    key: String(key), name, sex, foreign, year: y, birth: /\//.test(fixed?.[2]) ? fixed[2] : day(y, m, d), /* 證件已經畫好的那位（搶匪）：生日也照那張 */ card, until: day(NOW[0] + 1 + r % 5, 1 + (r >>> 4) % 12, 1 + (r >>> 9) % 28), // 有效期限：至少還有一年
    addr: `桂圓市${streets[n % streets.length]} ${1 + (n >>> 5) % 180} 號`, no: `GY0000${String(n % 10000).padStart(4, '0')}`, issued: day(NOW[0] - 1 - (n >>> 9) % Math.min(9, NOW[0] - y - 15), 1 + (n >>> 13) % 12, 1 + (n >>> 21) % 28), acct: `021-50-00${String((n >>> 3) % 10000).padStart(4, '0')}-${(n >>> 17) % 10}`,
  };
}
// 螢幕上、事件簿上怎麼寫年紀：跟證件同一個數字
export const bornText = (p) => (p.foreign ? `${p.year + 1911} 年生` : `民國 ${p.year} 年生`);

// 這位客人是誰。run（這一班）記著：同一個人（同一個種子）再回來還是他，同一班不重名
export function identify(c, run) {
  const book = (run.people ??= new Map()), used = (run.names ??= new Set()), b = c.born, e = c.event ?? {}; if (book.has(b.seed)) return book.get(b.seed);
  const sex = c.voice === 'm' ? 'm' : 'f', role = ROLE[e.npc], own = e.who === b.who; // own：第一位客人的案件可能換過，人沒有換，就照人的樣子配
  const reg = own && (e.seed === undefined || e.seed === b.seed) && (e.reg ?? REGULAR[e.id]) || POOL[b.who]?.find(([n]) => !used.has(n));
  const who = b.who ?? '', foreign = /移工/.test(who) || e.npc === '愛台灣的外國人', fixed = role && role[2] === sex && !used.has(role[0]) ? role : reg && !used.has(reg[0]) ? reg : null;
  const p = makeIdentity({ key: fixed ? fixed[0] : `${own ? e.id ?? '' : ''}:${b.seed}`, who, arch: b.archetype, sex, biz: e.biz ?? '', fixed, foreign, cas: e.cas }, used);
  book.set(b.seed, p); return p;
}

// ---------- 寫錯、拿錯的時候 ----------
const TWIN = Object.fromEntries('英央 元完 興與 政致 建健 蘭藍 鳳風 珠株 娥鵝 滿瞞 珍診 梅海 花化 玉王 水冰 財材 旺汪 雄熊 男勇 山出 源原 來未 丁于 賜踢 惠慧 卿鄉 琴岑 貞真 娟絹 玲鈴 美羨 昌唱 輝揮 隆龍 福幅 益盆 祥洋 煌皇 成城 婷停 君群 蓉容 怡抬 雯文 珊姍 如茹 芬分 豪毫 偉葦 宏弘 翰瀚 廷延 瑋偉 銘名 霖琳 蓁秦 涵函 柔矛 萱宣 穎頴 妤好 彤丹 瑜愉 晴睛 潔契 恩思 軒幹 睿容 翔祥 宇于 嬌橋 枝技 翰幹 辰晨 大太 明朋'.split(' ').map((t) => [t[0], t[1]]));
// 名字寫錯一個字：換一個長得像的字、前後對調、多寫一個
export function typo(name, r = Math.random()) {
  if (/[A-Z]/.test(name)) return name.replace(/ (\w)(\w+)$/, (m, a, b) => ` ${a === 'B' ? 'D' : 'B'}${b}`);
  const ch = [...name], out = [];
  for (let i = 1; i < ch.length; i++) if (TWIN[ch[i]]) out.push([...ch.slice(0, i), TWIN[ch[i]], ...ch.slice(i + 1)].join(''));
  if (ch.length === 3 && ch[1] !== ch[2]) out.push(ch[0] + ch[2] + ch[1]);
  out.push(name + ch.at(-1)); return out[Math.floor(r * out.length)];
}
// 另一個人的一整份資料：性別不一樣、年紀差很多，一眼就看得出來不是他
export const DOUBLE = { // 照片上那個人長什麼樣子：[年輕男, 年輕女, 老先生, 老太太]
  m9: { archetype: 'student', look: { female: false, hair: 'spiky', hairColor: '#5a3a2a', feature: null, accessories: [], topColor: '#d9d2c0' } },
  f9: { archetype: 'student', look: { female: true, hair: 'long', hairColor: '#4a2f28', feature: null, accessories: [], topColor: '#e7a9b6' } },
  m3: { archetype: 'uncle', look: { female: false, hair: 'bald', hairColor: '#c3c0b8', feature: 'elder', accessories: ['glasses'], wig: false, topColor: '#7b7459' } },
  f3: { archetype: 'grandma', look: { female: true, hair: 'perm', hairColor: '#d6d2ca', accessories: [] } },
};
export function stranger(p, r = Math.random()) {
  const sex = p.sex === 'f' ? 'm' : 'f', old = p.year >= 66, year = old ? 33 + Math.floor(r * 6) : 93 + Math.floor(r * 3), key = `x${Math.floor(r * 1e6)}`;
  let name = '', i = 0; do name = invent(`${key}${i++}`, sex, year, false, new Set([p.name])); while (name[0] === p.name[0]);
  return { ...makeIdentity({ key, sex, fixed: [name, year], biz: '' }), born: { seed: 7, role: 'customer', ...DOUBLE[`${sex}${old ? 3 : 9}`] } };
}
// 證件上的出生年跟本人差很多：年輕的寫成民國 3 幾年，年紀大的寫成民國 9 幾年
export const farYear = (p) => (p.year >= 66 ? 31 + p.year % 8 : 91 + p.year % 6);
// 過期很久：比單子上的日期早好幾年
export const longAgo = (p) => { const [, m, d] = p.until.split('/'); return `${NOW[0] - 6 - p.year % 5 + (p.foreign ? 1911 : 0)}/${m}/${d}`; };
