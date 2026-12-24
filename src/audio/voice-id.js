// 沒有群組的台詞（直接給文字的）要用誰的聲音、對應哪一個預錄檔。
// 遊戲（voice.js）和產生器（tools/extract_lines.mjs、tools/gen_voices.py 的 text_key）用同一套規則，改這裡兩邊都要跟著改。

// 名字 → lines.json 的 voices。沒對到回傳 null（遊戲裡當成一般男聲 'm'）。
const BY_NAME = [
  [/珮珮/, 'coworker'],
  [/襄理/, 'boss'],
  [/警衛|阿龍/, 'guard'],
  [/警員|員警|派出所/, 'police'],
  [/廣播/, 'announcer'],
  [/外送/, 'young'],
  [/阿嬤/, 'grandma'],
  [/^你/, 'self'],
  [/電話那頭/, 'scammer'],
];
export function voiceIdByName(name = '') {
  for (const [re, id] of BY_NAME) if (re.test(name)) return id;
  return null;
}

// 這個聲音沒錄到時，退而求其次用誰的（同一個人聲、只差語速音高）
export const VOICE_ALT = { grandma: 'f', young: 'm', scammer: 'm', m_mad: 'm', f_mad: 'f' }; // _mad：同一個人在罵人

// FNV-1a 32 位元（逐個 UTF-16 code unit）→ 36 進位。Python 那邊是 gen_voices.py 的 text_key()。
export function textKey(voiceId, text) {
  const s = `${voiceId}|${text}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return 't_' + (h >>> 0).toString(36);
}

export const speakable = (t = '') => /[\p{L}\p{N}]/u.test(t.replace(/（[^）]*）/g, '')); // 「……」這種沒有字可以唸
