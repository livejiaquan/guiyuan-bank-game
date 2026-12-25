// 誰是需要保護的人：長輩、移工、被騙的、快哭的、帶小孩的。武器打不到、警察不找、不當笑點，也絕對不會對你動手。
// 整個遊戲只有這裡定義。武器（mayhem/cleanup.js 的 protects）、奧客（rage.js 的 can）、反應（reactions.js 的 isFragileCust）都來問同一個函式，
// 所以「會衝進來動手的人打不到」不會再發生。反過來，會動手的人外型和稱呼一律不是長輩：抽客人的時候就換好（grown）。
const WHO = /阿嬤|阿公|阿伯|老師|抱小孩|移工/, ARCH = new Set(['grandma', 'scam_victim']);

export const guardedName = (t) => WHO.test(t ?? '');
export const guardedLook = (look) => look?.feature === 'elder' || look?.build === 'elder' || ARCH.has(look?.kind);

// c 是客人；soft 是他的個性有多脆弱（reactions.js 的 traitsOf）
export function guarded(c, soft = 0) {
  if (soft >= 0.6 || c.event?.protected) return true;
  if (c.abOwner) return false; // 荒唐事件帶來的人：稱呼有「阿伯」的也是壯年，收場由那個事件接
  return guardedLook(c.person?._look) || ARCH.has(c.event?.arch) || guardedName(`${c.event?.who ?? ''}${c.label ?? ''}`);
}

// 事件庫裡難搞的客人（會拍桌、會衝進來的）：原本配到退休阿伯、退休老師的，換成壯年的人來講同一件事。
// 需要保護的、快哭的照舊，日常的好人（kind）也照舊：大廳裡還是有長輩，只是來吵架的不會是他們。
const GROWN = { 退休阿伯: ['聲音很大的大叔', '開計程車的大哥'], 退休老師: ['西裝筆挺的業務', '房仲業務', '剛下夜班的護理師'] };
export function grown(e) {
  const L = GROWN[e.who];
  if (!L || e.kind || e.protected || /眼眶|快哭/.test(e.emo ?? '')) return e;
  return { ...e, who: L[([...String(e.id ?? '')].reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7) >>> 0) % L.length] };
}
