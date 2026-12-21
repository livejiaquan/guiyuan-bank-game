# 台灣銀行櫃檯模擬遊戲 — 網頁技術棧與套件調查

> 調查日期：2026-12-21。目標：事件驅動（1000 事件 JSON）、真實感櫃檯場景、NPC、選擇後果、舒壓爽快動畫、手機可玩、可分享。
> 結論先行：**MVP 用 Vite + React + TypeScript 做 DOM UI，PixiJS 只負責 2.5D 櫃檯場景層，GSAP 做爽快動畫，Howler 做音效，Zustand + persist 做狀態/存檔，Cloudflare Pages 部署。不要一開始就上第一人稱 3D、Godot 或 Unity WebGL。**

## 1. 先認清這款遊戲的技術本質

它不是動作遊戲，也不是開放世界。核心迴圈是：

1. 抽事件（JSON）→ 2. NPC 進場 + 台詞 → 3. 玩家三選一 → 4. 數值變化 + 爽快/後果動畫 + 音效 → 5. 下一號 → 6. 日結算 + 分享圖。

所以技術權重排序是：**中文文字排版與 UI 操作 > 事件資料管線 > 動畫/音效打擊感 > 場景美術 > 3D 沉浸感**。任何讓「文字、按鈕、數值、分享」變難的引擎，都是在跟核心玩法作對。這是本報告所有取捨的基準。

現有 `events.json` 約 1.6 MB；實測 gzip 後約 75 KB，移除 `source_basis`、`variant_note` 等非遊戲欄位並 minify 後 gzip 約 52 KB。也就是說事件庫完全不是載入瓶頸，不需要後端、不需要資料庫，靜態部署就夠。瓶頸會是圖片、字體與音效。

## 2. 候選技術比較總表

評分 1–5，5 最好；「成本」指開發+美術+維護的總成本（5 = 最省）。

| 方案 | 定位 | 手機載入 | 手機效能 | 中文 UI/文字 | 動畫打擊感 | 開發成本 | 分享/SEO/PWA | 結論 |
|---|---|---:|---:|---:|---:|---:|---:|---|
| 純 React/Vite + CSS/Canvas | DOM 遊戲 | 5 | 5 | 5 | 4 | 5 | 5 | MVP 骨架最佳 |
| React + PixiJS | DOM UI + GPU 2D 場景 | 4 | 5 | 5（UI 在 DOM） | 5 | 4 | 5 | **MVP 推薦** |
| Phaser | 完整 2D 遊戲框架 | 3 | 4 | 2（Canvas 文字） | 5 | 3 | 3 | 適合小遊戲模組，非主 UI |
| Three.js / React Three Fiber | 3D 場景 | 3 | 3 | 4（UI 仍 DOM） | 4 | 2 | 4 | 進階版 2.5D/第一人稱 |
| Babylon.js | 完整 3D 引擎 | 2 | 3 | 3 | 4 | 2 | 3 | 功能過剩，學習曲線陡 |
| Godot Web export | 引擎匯出 WASM | 2 | 3 | 3 | 4 | 3 | 2 | 未來上 Steam/App 才考慮 |
| Unity WebGL | 引擎匯出 WASM | 1 | 2 | 3 | 4 | 2 | 2 | **淘汰：官方不支援行動裝置** |
| Ren'Py Web | 視覺小說引擎 | 2 | 3 | 4 | 2 | 4 | 2 | 只適合劇情原型 |
| Twine | 互動小說 | 5 | 5 | 4 | 1 | 5 | 4 | 只適合驗證分支劇情 |

## 3. 逐項取捨

### 3.1 純 React/Vite + Canvas/CSS

優點：載入最快、中文排版與無障礙最好、按鈕/數值/結算/分享圖全是 DOM 天然強項、vibecoding 迭代最快、PWA 與部署最簡單。CSS transform + GSAP 就能做拍桌、丟存摺、號碼牌飛入、鐵門拉下等爽快動畫；粒子可用少量 Canvas 或 CSS。

缺點：NPC 骨骼動畫、場景景深、大量粒子要自己刻；做久了容易變成「卡片選擇器」而不是「站在櫃檯後面」。

定位：**v0 原型與所有 UI 層的底座**。即使之後加 Pixi/Three，React UI 層都保留，不會白做。

### 3.2 PixiJS（MVP 場景層推薦）

PixiJS 是 GPU 2D 渲染引擎而非完整遊戲框架，官方文件建議 production 用 WebGL renderer，WebGPU 仍屬 experimental、不一致性較高。它擅長 sprite、粒子、濾鏡、遮罩、景深分層，正好補 React 的弱項：櫃檯前景（玻璃、叫號燈、點鈔機）、NPC 立繪呼吸/探頭/拍桌、鈔票噴發粒子、螢幕震動。

關鍵架構：**Pixi 只畫場景，React 管 UI 與狀態**。兩者用 Zustand store 或簡單 event emitter 通訊。不要把對話框和選項畫進 Pixi，中文換行、字體、觸控目標大小在 DOM 都好處理得多。

風險：Pixi v8 API 與舊教學差異大，找範例要認版本；需要自己管理場景生命週期與資源釋放；文字若畫進 canvas 會糊，所以文字一律 DOM。

### 3.3 Phaser

Phaser 是完整 2D HTML5 遊戲框架，支援 WebGL/Canvas、桌面與行動瀏覽器，內建 scene、input、tween、音效、物理、載入器。做「數鈔小遊戲、蓋章小遊戲、抓帳找差額」這類操作型小遊戲，Phaser 比 React+Pixi 快。

但本作主迴圈是文字事件+選擇，Phaser 的 Canvas UI 要自己處理中文排版、捲動、無障礙與分享圖，成本反而高；與 React 並存時狀態容易雙頭管理。

定位：**不當主引擎；未來若加操作型小遊戲，lazy-load 一個 Phaser 模組嵌入**，主流程仍 React。

### 3.4 Three.js / React Three Fiber（進階版推薦）

R3F 是 three.js 的 React renderer，可用宣告式元件建場景並參與 React 生態；drei 提供 controls、loaders、環境等 helpers。適合做低多邊形第一人稱櫃檯：低頭看鍵盤/存摺、抬頭看客人、伸手按叫號、鐵門拉下。這是「真實 GTA 感」最便宜的實現路徑——固定機位、有限互動，不做自由移動。

成本在美術：櫃檯、NPC、道具的 glTF 模型、材質、燈光、動畫綁定，遠大於程式。手機要嚴格控制 DPR、draw call、陰影與後處理。

定位：**v2 進階版**，且只換場景層，事件/狀態/UI 全部沿用 MVP。

### 3.5 Babylon.js

功能完整的 3D 引擎：GUI、物理、inspector、WebGPU、場景最佳化工具齊全。但對固定機位櫃檯場景是殺雞用牛刀，bundle 與學習成本高於 Three/R3F，且與 React 整合不如 R3F 自然。

定位：除非團隊已有 Babylon 經驗或要做複雜物理互動，否則不選。

### 3.6 Godot Web export

Godot 4 Web export 需要 WebAssembly + WebGL 2.0，C# 專案不能匯出 Web；4.3 起單執行緒匯出解決 SharedArrayBuffer/跨源隔離問題，iOS 相容性改善，但效能不如多執行緒。官方也明說行動裝置上 Web export 效能不如原生，CPU/GPU 資源吃緊，且 Safari WebGL2 有較多問題。

Godot 的價值在編輯器與未來原生版（Steam/App），不在網頁小遊戲的傳播速度。WASM 引擎本體載入、中文輸入、分享圖、PWA 更新都要額外處理。

定位：**若確定要做 Steam/App 雙版本才考慮**；純網頁病毒傳播不選。

### 3.7 Unity WebGL（淘汰）

Unity 官方文件明載 WebGL 不支援行動裝置，高階裝置或許能跑但多數裝置效能/記憶體不足，還會跳警告。本作主戰場是手機社群分享，直接淘汰，不需再評估。

### 3.8 Ren'Py / Twine

Twine 發布為單一 HTML 檔，分支劇情驗證極快；Ren'Py Web 是 WASM 版視覺小說引擎，不支援多執行緒與 networking，需要現代瀏覽器功能。

兩者都做不好：數值系統、隨機事件池、分享圖、PWA、爽快動畫。定位：**只用來在開發前驗證事件文案與分支**，正式版不用。


## 4. 2D vs 2.5D vs 第一人稱 3D 成本

| 維度 | 2D 平面櫃檯 | 2.5D 分層櫃檯（推薦） | 第一人稱 3D 固定機位 | 自由移動 3D（GTA 式） |
|---|---|---|---|---|
| 視覺 | 立繪+背景圖 | 前景玻璃/櫃檯、NPC、背景大廳三層景深+視差 | 低多邊形分行、客人走近櫃檯 | 整間分行可走動 |
| 美術成本 | 低：1 背景+NPC 立繪 | 中：分層圖+道具+粒子 | 高：模型/材質/燈光/動畫 | 極高 |
| 程式成本 | 低 | 中 | 高 | 極高（碰撞、尋路、鏡頭） |
| 手機效能 | 極佳 | 佳 | 需嚴格最佳化 | 差，易發熱掉幀 |
| 真實感 | 中 | 高（像坐在櫃檯後） | 最高 | 高但與玩法無關 |
| 傳播截圖 | 普通 | 好，構圖穩定 | 好 | 不穩定 |
| 建議 | v0 原型 | **MVP 正式版** | v2 進階 | 不做 |

關鍵判斷：玩家要的「真實感」來自**細節**（叫號燈、號碼牌、點鈔機聲、存摺、印章、鐵門、15:30），不是自由移動。2.5D 用 20% 成本拿到 80% 真實感；自由移動會把預算燒在與事件玩法無關的地方，還害手機掉幀。

2.5D 場景分層建議（由後到前）：大廳背景（等候椅、排隊人群剪影）→ NPC 客人（立繪/半身，進場走位、情緒表情）→ 櫃檯桌面（存摺、印章、鍵盤、點鈔機）→ 玻璃隔板反光與貼紙（「請抽號碼牌」「監視錄影中」）→ UI（對話、選項、數值）。手機直式構圖，NPC 佔上半、選項在下半拇指區。

## 5. 套件清單（MVP）

| 用途 | 套件 | 理由 | 備註 |
|---|---|---|---|
| 建置 | Vite + React + TypeScript | 迭代快、tree-shaking、靜態部署 | 不用 Next.js，無 SEO/SSR 需求 |
| 場景渲染 | PixiJS v8（WebGL） | sprite/粒子/濾鏡/景深 | 只畫場景，不畫 UI 文字 |
| 動畫 | GSAP | timeline 編排爽快連段：拍桌→震屏→數值跳字→音效 | 核心+插件現已免費 |
| 音效 | Howler.js | Web Audio+HTML5 fallback、audio sprite、格式相容 | 適合音效/BGM 播放 |
| 程序音效（選配） | Tone.js | 合成叫號嗶聲、點鈔節奏、警示音 | 是合成/排程框架，非播放器；MVP 可先不用 |
| 狀態 | Zustand | 輕量、React 外也能讀寫（給 Pixi 用） | persist middleware 存 localStorage |
| 存檔 | Zustand persist + localStorage | 進度/設定/已看事件 | 加 version+migrate 防改版壞檔；重要紀錄另存 IndexedDB |
| 分享圖 | html-to-image（toPng/toBlob） | DOM 結算卡轉 PNG | 注意字體/CORS 圖片會失敗，分享卡用純 DOM+內嵌字體子集 |
| 分享 | Web Share API + 下載 fallback | 手機原生分享到 Threads/IG/LINE | 不支援時 fallback 下載圖片+複製文案 |
| PWA | vite-plugin-pwa（Workbox） | precache、離線可玩、加到主畫面 | generateSW 模式即可 |
| 資料驗證 | zod（build-time） | 事件 JSON schema 檢查 | 只在建置期跑，不進 bundle |
| 分析（選配） | Cloudflare Web Analytics / Plausible | 看完成率、分享率 | 隱私友善、免 cookie banner |

不建議 MVP 引入：Redux（過重）、Tailwind 以外的大型 UI 庫（遊戲 UI 全客製）、Lottie 全場景（檔案大、難互動；小圖示動畫可用）、Three.js（v2 再說）。

### 音效設計要點（台灣味靠聲音）

- 叫號嗶聲、點鈔機刷鈔、印章蓋章、存摺刷摺、鐵門拉下、ATM 吐鈔、電話響、主管群組訊息聲。
- 用 audio sprite 合併短音效成一檔，減少請求；BGM 與環境音（大廳人聲、冷氣）分軌，音量可調。
- 瀏覽器要求使用者手勢才能啟動 AudioContext：設計「開始上班」按鈕同時解鎖音效，不要自動播放。
- 格式：WebM/Opus + MP3 fallback（Howler 自動選）；單一音效控制在 100 KB 內。

### 爽快動畫清單（GSAP timeline 範本化）

每種選擇類型做一套可重用 timeline，事件只換參數：

- 專業忍耐：NPC 點頭離場、數值小幅跳字、叫號燈跳號。
- 爽快幻想：畫面短暫幻想濾鏡→拍桌/丟存摺/拉鐵門→螢幕震動→爽度條爆發粒子→現實回切微笑。這個「幻想/現實」對比是本作招牌，技術上只是濾鏡+時間軸，成本低、記憶點高。
- 擺爛投機：主管探頭、警示燈閃、帳務數字抖動，預告後果。
- 阻詐成功：警笛遠聲、阿嬤眼眶紅、良心值大跳字、溫暖光暈。
- 日結算：鐵門拉下、傳票飛入、抓帳數字滾動、結局卡翻面。

## 6. 狀態、存檔與事件管線

- 遊戲狀態機：`morning → serving → choice → consequence → next → closing → settlement`，用 Zustand store + 明確 phase 欄位，不要散落在元件 useState。
- 數值：san / complaint_risk / boss / performance / accuracy / conscience / fun，統一 clamp 與結算函數，事件 effects 直接套用。
- 事件抽取：依分類權重+時段（time_slot）+不重複（已看 id 集合）抽取；1000 筆全量載入 gzip 約 52–75 KB，可一次載入，不必分片。若未來事件破 5000 筆再依分類 lazy load。
- 建置期管線：`events.json` → zod 驗證 → 移除非遊戲欄位 → minify → 產出 `events.min.json`。原始檔保留 source_basis 供查核，遊戲包不帶。
- 存檔：localStorage 存進度、設定、已解鎖結局；加 `version` 與 migrate。PWA 離線時存檔仍可用。不要存任何個資，排行榜若做只存匿名分數。

## 7. 效能預算（手機社群傳播的生死線）

社群點進來的玩家耐心約 3 秒。建議硬預算：

| 指標 | 預算 |
|---|---|
| 首屏可玩（4G 中階手機） | < 3 秒 |
| JS gzip（首屏） | < 350 KB（React+Pixi+GSAP+Howler+Zustand 需 code-split） |
| 事件資料 gzip | 約 52–75 KB（實測） |
| 首屏圖片 | < 800 KB（WebP/AVIF、圖集 atlas） |
| 音效（首載） | < 500 KB，其餘 lazy load |
| 字體 | 子集化中文 webfont 或系統字體優先；全字集思源黑體數 MB 不可整包載入 |
| DPR | 上限 2，低階機自動降 1.5 |
| FPS | 場景 60、粒子爆發不低於 30 |

手法：路由/模組 lazy load（結算、分享、圖鑑後載）、圖片 atlas、音效 sprite、Pixi 資源分批載入、避免大面積 backdrop-filter（手機 GPU 殺手）、動畫只動 transform/opacity。

## 8. 部署與 PWA

| 平台 | 適合度 | 理由 |
|---|---|---|
| Cloudflare Pages | **首選** | 靜態請求免費不限量，病毒傳播不怕流量費；自訂網域與 HTTPS 簡單 |
| Vercel | 次選 | 開發體驗好，但 Hobby 有流量上限且限非商業用途，爆紅或商業化要升級 |
| Netlify / GitHub Pages | 可用 | 免費額度與限制較多，作備援 |
| itch.io | 輔助上架 | 遊戲社群曝光，但手機分享體驗不如自有網址 |

注意：Cloudflare 現在對新專案主推 Workers Static Assets，Pages 仍可部署靜態站；實作時二選一即可，靜態資產模式相同。部署前再確認當下方案條款，免費額度常變。

PWA：vite-plugin-pwa + Workbox precache 遊戲本體與事件資料，runtime cache 音效/圖片；`registerType: 'prompt'` 讓玩家選更新時機，避免玩到一半被換版。iOS PWA 安裝流程較弱，分享主路徑仍是網址+分享圖，PWA 是加分不是主線。

分享設計：結算卡（結局稱號、今日客訴數、阻詐金額、爽度）一鍵產圖+Web Share；網址帶 `?seed=` 或結局參數讓朋友點進來玩同一天事件，OG 圖用靜態預設圖即可，不需 SSR。

## 9. MVP 推薦棧（定案）

```
Vite + React + TypeScript
├─ UI/流程/結算/分享：React DOM + CSS（客製遊戲 UI）
├─ 場景層：PixiJS v8（WebGL，2.5D 分層櫃檯、NPC、粒子）
├─ 動畫：GSAP timeline（爽快連段範本化）
├─ 音效：Howler.js（audio sprite）+ 選配 Tone.js 合成叫號聲
├─ 狀態/存檔：Zustand + persist（localStorage，version+migrate）
├─ 分享圖：html-to-image + Web Share API
├─ PWA：vite-plugin-pwa（Workbox）
├─ 資料：events.json 建置期驗證+瘦身，靜態載入
└─ 部署：Cloudflare Pages（或 Workers Static Assets）
```

理由：載入快、手機穩、中文 UI 好做、事件管線直接吃現有 JSON、美術可先用分層插畫快速上線、之後換 3D 場景層不用重寫遊戲邏輯。

風險與對策：
- Pixi 與 React 雙層通訊混亂 → 狀態只放 Zustand，Pixi 只訂閱渲染，不持有遊戲邏輯。
- 美術量不足 → NPC 用模組化立繪（身體/表情/配件組合），24 種客人原型共用部件。
- 中文字體檔案大 → 系統字體優先，標題字子集化。
- 音效自動播放被擋 → 「開始上班」按鈕解鎖 AudioContext。
- 分享圖產製失敗（字體/CORS）→ 分享卡純 DOM、圖片同源、失敗 fallback 純文字分享。

## 10. 進階版棧（v2，驗證好玩之後）

```
沿用 MVP 全部邏輯層，場景層升級：
├─ React Three Fiber + drei（低多邊形第一人稱固定機位櫃檯）
├─ glTF 模型 + Draco 壓縮 + KTX2 貼圖
├─ 後處理只開必要的（vignette/色調），關閉重型 SSAO/景深或依裝置分級
├─ Phaser lazy-load 模組：數鈔/蓋章/抓帳操作小遊戲
├─ Tone.js：程序化環境音與叫號節奏
└─ 選配後端：Cloudflare Workers + D1/KV 做匿名排行榜、每日事件、玩家投稿事件審核
```

升級門檻建議：MVP 留存/分享數據證明好玩（例如完成一局率、分享率達標）再投入 3D 美術；否則先擴事件與 NPC 表情，報酬率更高。

## 11. 官方文件 URL

- Phaser Docs：https://phaser.io/oss/docs/
- PixiJS：https://pixijs.com/2d ；渲染器說明：https://pixijs.download/dev/docs/rendering.html
- React Three Fiber：https://r3f.docs.pmnd.rs/getting-started/introduction?source=post_page-----0eb55fae4193------------------------------------------
- Babylon.js 最佳化：https://doc.babylonjs.com/features/featuresDeepDive/scene/optimize_your_scene
- Godot Web export：https://docs.godotengine.org/en/4.4/tutorials/export/exporting_for_web.html#audio
- Unity WebGL 技術總覽：https://docs.Unity3d.com/2022.3/Documentation/Manual/webgl-technical-overview.html
- Ren'Py Web：https://nightly.renpy.org/doc/web.html
- GSAP：https://gsap.com/cheatsheet/
- Zustand persist：https://zustand.docs.pmnd.rs/reference/middlewares/persist.html
- Vite PWA：https://vite-pwa-org.netlify.app/guide/inject-manifest
- Cloudflare Pages 靜態部署：https://developers.cloudflare.com/pages/framework-guides/deploy-anything/
- html-to-image：https://github.com/Jean-Zombie/html-to-image

> 註：部署免費額度與引擎版本限制變動頻繁，正式開發啟動時應再核對一次官方頁面；本報告的取捨結論（DOM UI + 2.5D 場景層、淘汰 Unity WebGL、3D 後置）不依賴這些細節數字。
