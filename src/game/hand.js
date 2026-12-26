// 右手只有一隻：空手、拿東西、拿武器，三選一。
// 手上的模型、右下角的字、紅鍵的字、左下的按鍵說明、按下去真的會發生什麼，全部從這裡的 item／weapon 算出來，沒有第二份。
// 換手只有 to() 這一條路。武器那一包（mayhem/weapons.js，延後載入）把自己掛在 gear 上，負責拔、收的動作和聲音。
//
// 拿著武器去拿桌上的東西：武器插回腰間（slung），東西放下、丟出去、交給客人之後自己拔回來。
// 參考：Half-Life 2 拿起物件時 Holster() 手上的武器、放下時 Deploy() 同一把（CPlayerPickupController::Init／Shutdown）。
const KEY = (keys, text) => `<span>${keys.map((k) => `<kbd>${k}</kbd>`).join('')}${text}</span>`;
const WALK = KEY(['W', 'A', 'S', 'D'], '走動'), DESK = '<span><kbd>1</kbd>–<kbd>5</kbd>櫃檯按鍵</span>', NEXT = '<span>按住<kbd>Q</kbd>走到下一步</span>', ESC = KEY(['Esc'], '暫停');

export class RightHand {
  // putBack(item)：把桌上拿來的東西放回原位（印章、存摺、計算機…）
  constructor(shift, putBack) {
    this.s = shift; this.putBack = putBack;
    this.item = null; // { kind, mesh, name }
    this.weapon = null; // 武器的代號
    this.slung = null; // 插在腰間、手一空就會拔回來的那一把
    this.gear = null;
  }

  get mode() { return this.weapon ? 'weapon' : this.item ? 'item' : 'empty'; }
  // 左鍵現在是開火嗎（演對手戲的時候左鍵是選話，不開火）
  get fires() { return !!this.weapon && !this.s.sceneplay?.on; }

  // next：null＝放下、{ item }、{ weapon }
  // gone 東西已經離手，不用放回原位；sling 武器插腰間、晚點自己拔回來；how 武器怎麼離手（weapons.js 的 OUT）；instant 不演動作
  to(next, o = {}) {
    const old = this.item, had = this.weapon;
    const item = next?.item ?? null;
    let weapon = next?.weapon ?? null, auto = false;
    if (old && old !== item && !o.gone) this.putBack(old);
    if (item) { if (had) this.slung = had; }
    else if (weapon) this.slung = null;
    else if (had) this.slung = o.sling ? had : null;
    else if (this.slung && this.gear?.mayDraw()) { weapon = this.slung; this.slung = null; auto = true; }
    this.item = item; this.weapon = weapon;
    this.s.player.offhand = !!weapon; // 右手有武器：按鈕、拿東西的動作換左手做（要在 setHeld 之前，不然東西會放到左手）
    if (item !== old) this.s.player.setHeld(item?.mesh ?? null);
    this.s.player.holdSlot.visible = !weapon;
    if (weapon !== had) this.gear?.changed(had, weapon, { ...o, auto });
    this.render();
  }

  render() {
    const { item, gear } = this, W = this.weapon && gear?.face();
    const held = document.getElementById('held'), key = document.getElementById('tThrow'), span = key?.querySelector('span');
    const eat = !W && item ? this.s.react?.daily?.eatable(item.kind) : null;
    this.s.hud.held(W ? W.text : eat ?? (item ? item.name ?? '手上的東西' : null), W?.low, eat && (() => this.s.react.daily.use()));
    if (span) {
      const text = gear?.catching ? '接！' : W ? W.verb : '丟';
      span.textContent = text; span.classList.toggle('two', text.length > 1);
      key.setAttribute('aria-label', text === '接！' ? '接住' : W ? W.verb : `丟出${item?.name ?? '號碼牌'}`);
    }
    if (held) held.dataset.mode = this.mode;
    document.body.classList.toggle('armed', !!W);
    gear?.buttons();
    this.#keys(W);
  }

  // 左下角的按鍵說明：手上是什麼就寫什麼
  #keys(W) {
    const el = document.getElementById('keys'); if (!el) return;
    const spare = this.gear?.spare(); // 收起來的、插在腰間的那一把叫什麼（還沒開過抽屜就沒有）
    const html = W
      ? KEY(['左鍵', 'F'], W.verb) + (W.gun ? KEY(['右鍵'], '瞄準') : '') + KEY(['E'], '拿、用') + (W.gun ? KEY(['R'], '換彈') : '') + KEY(['滾輪', 'Tab'], '換武器') + KEY(['H'], '收起來') + NEXT + ESC
      : WALK + KEY(['左鍵', 'E'], '拿、用') + KEY(['右鍵', 'F'], `丟${this.item?.name ?? ''}`) + (spare ? KEY(['H'], `拔${spare}`) : '') + DESK + NEXT + ESC;
    if (html !== this.shown) { this.shown = html; el.innerHTML = html; }
  }
}
