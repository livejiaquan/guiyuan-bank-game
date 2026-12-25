// 對手戲的語音清單：一段一個檔（public/voices/scenes/<id>.json），真的要演那段才抓，不進開場下載的 manifest。
// 音檔也是演到那個節點才抓；演完把解開的聲音丟掉，不然一段就佔幾十 MB 記憶體。
// 用法（src/scene-play/）：
//   const voices = await sceneVoices(shift.voice, def);   // playScene 裡，開演前
//   voices.node(id);                                      // 走到一個節點：先抓這個節點的台詞和選項
//   voices.done();                                        // 收場
const BASE = import.meta.env.BASE_URL + 'voices/';
const HAVE = new Set(Object.keys(import.meta.glob('/public/voices/scenes/*.json')).map((p) => p.split('/').pop().slice(0, -5))); // 打包時有錄音清單的那幾段；還沒錄的不去抓，免得 404
export async function sceneVoices(voice, def) {
  let list = {};
  if (HAVE.has(def.id)) try {
    const r = await fetch(`${BASE}scenes/${def.id}.json`);
    if (r.ok) list = await r.json();
  } catch { /* 沒有就用瀏覽器代唸 */ }
  Object.assign(voice.manifest, list);
  return {
    node(id) {
      const n = def.nodes[id] ?? def[id];
      voice.prefetch([...(n?.lines ?? []).map((l) => `sc_${def.id}_${l.id}`), ...(n?.choices ?? []).map((c, i) => `sc_${def.id}_${id}_c${i + 1}`)]);
      const first = (to) => def.nodes?.[to]?.lines?.slice(0, 2).map((l) => `sc_${def.id}_${l.id}`) ?? []; // 接下來可能走到的節點：頭兩句先抓
      voice.prefetch([n?.to, n?.silence, ...(n?.choices ?? []).map((c) => c.to)].filter(Boolean).flatMap(first));
    },
    done() { for (const k in list) voice.cache.delete(k); },
  };
}
