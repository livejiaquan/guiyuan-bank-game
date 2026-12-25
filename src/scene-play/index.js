// 對手戲引擎的入口。整包延後載入，只有真的要演的時候才抓（shift.js 的 playScene）。
//   shift.playScene('know_who_i_am', { person })  → Promise<outcome>
//   回傳 'busy'：現在演不了（有別段在演、同事在忙、襄理請假、slot: 'lunch' 但你不在茶水間、新進行員要站你旁邊但你不在櫃檯），過一陣子再叫
//   person 可以是客人（crowd 的 Customer）或他的人物；不給就自己找一個人走到窗口來演（?scene=<id> 就是這樣）
// 劇本在 src/data/scenes/<id>.json，格式和原則見對手戲契約（IMPLEMENTATION.md 有摘要）。
// 參考：Oxenfree 的泡泡選項和「不講話也是選擇」、Firewatch 的隨時插嘴、GTA／Red Dead 的陌生人事件。
import './scene.css';
import { grab } from '../load.js';
import { ScenePlay } from './play.js';
import { check, startOf } from './check.js';
import { sceneVoices } from '../audio/scene-voices.js';
import { callStaff, callTrainee } from './cast.js';

const FILES = import.meta.glob('../data/scenes/*.json', { import: 'default' });
const extra = new Map(); // 測試用：不寫檔也能塞一段劇本
export const addScene = (def) => extra.set(def.id, def);
export const sceneIds = () => [...Object.keys(FILES).map((p) => p.split('/').pop().replace('.json', '')), ...extra.keys()];

export async function loadScene(id) {
  const def = extra.get(id) ?? await (FILES[`../data/scenes/${id}.json`] && grab(FILES[`../data/scenes/${id}.json`], { tries: 4 }));
  if (!def) throw new Error(`沒有這段對手戲：${id}`);
  const bad = check(def);
  if (bad.length) throw new Error(`對手戲 ${id} 的劇本有問題：${bad.join('；')}`);
  return def;
}

export async function playScene(shift, kit, id, { person = null, place = false } = {}) {
  const def = await loadScene(id), voices = await sceneVoices(shift.voice, def);
  if (shift.sceneplay && !shift.sceneplay.over) return 'busy'; // 主舞台同時只能有一件事
  if (shift.phase !== 'shift' && shift.phase !== 'closing') return 'closed';
  if (def.boss && (shift.bossAway || shift.bossState !== 'office')) return 'busy'; // boss: true：襄理有戲分，人要在辦公室
  // with：對手是同事。請假、正在忙、或午休那段你不在茶水間，就先不演
  let staff = null;
  if (def.with) { staff = callStaff(shift, kit, def, place); if (!staff) return 'busy'; }
  if (!def.with && !place && shift.away) return 'busy'; // 客人在 3 號窗口演：你人要在
  if (def.cast.npc?.staff) { staff = callTrainee(shift, kit, def, place); if (!staff) return 'busy'; } // 新進行員：站在櫃檯裡你旁邊
  return new Promise((done) => { shift.sceneplay = new ScenePlay(shift, kit, def, staff ?? person, done); shift.sceneplay.voices = voices; voices.node(startOf(def, shift.scenes?.flags)); });
}
