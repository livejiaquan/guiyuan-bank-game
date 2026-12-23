# 15:30 鐵門後：桂圓的一天

台灣銀行櫃檯人員模擬網頁遊戲。第一人稱 3D，站在虛構「桂圓銀行」櫃檯後走動辦業務：叫號、問用途、查證件、點鈔蓋章，忍受奧客與只出一張嘴的同事，忍不住就丟號碼牌。

## 玩

https://livejiaquan.github.io/guiyuan-bank-game/ （手機、電腦都可以，免安裝）

電腦：WASD 走動、左鍵或 E 使用、右鍵或 F 丟、1–5 櫃檯按鍵、按住 Q 走到下一步。手機：直接點畫面上的東西，左下搖桿走路。

## 開發

`npm install` 後 `npm run dev`。測試指令和目前進度見 `IMPLEMENTATION.md`。

## 內容

- `src/` — 遊戲程式；`public/` — 事件資料與語音；`tools/` — 測試與產生器
- `PLAN.md` — 計劃書（市場調查收斂＋v2 第一人稱 3D 修訂）
- `story-bible.md` — 故事聖經與事件原型
- `events.json` / `events.csv` / `events-index.md` — 1,000 筆事件庫（150 真實原型核心擴寫為虛構化變體）
- `research/` — 五路市場調查：競品、社群共鳴、技術棧、台灣味聲音、遊戲設計
- `concepts/` — 美術概念圖與命名/風格選項
- `prototype3d/index.html` — 最早的 3D 原型（已被 `src/` 取代，保留紀錄）
- `prototype/actual-render.html` — 早期平面原型（已棄用方向，保留紀錄）
- `build_events.py` — 事件庫產生器

所有銀行、人物皆為虛構，與任何真實金融機構無關。
