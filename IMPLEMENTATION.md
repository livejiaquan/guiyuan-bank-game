# IMPLEMENTATION.md — 實作規格

> 2026-12-23 更新到目前的遊戲。和 `PLAN.md` 不一致時以這份為準。

## 1. 產品定義
- 名稱（暫定，待商標檢索）：《15:30 鐵門後：桂圓的一天》
- 定位：3 分鐘替真櫃員把忍住的那句話說出口；一班約 12 分鐘撐到 15:30 鐵門後抓帳。
- 平台：免費網頁遊戲，免下載免登入，PC（WASD+滑鼠）與手機（虛擬搖桿+滑動轉頭）皆可玩。
- 參照模式：《55男 一人手搖飲生存模擬器》——第一人稱在店內走動、工作站流程操作、雷同事 AI 語音激怒、丟東西舒壓、多結局。該作官網標示 WebGL；具體引擎未公開，不要宣稱它用 Three.js。

## 2. 現有資產盤點
| 路徑 | 內容 | 狀態 |
|---|---|---|
| `src/` | 遊戲本體：Vite + three.js，可從 14:00 玩到結局 | 開發中 |
| `public/data/events.json` | 遊戲實際讀的 988 筆，由 `npm run events` 從下面那份瘦身產生 | 已接入 |
| `public/voices/` | 1,689 個預錄語音（AI 合成，Gemini TTS） | 已接入 |
| `tools/` | 自動測試、截圖、語音與事件產生器 | 使用中 |
| `prototype3d/index.html` | 最早的 3D 原型 | 已被 `src/` 取代 |
| `events.json` | 1,000 事件（schema 見 §5） | 原始資料 |
| `events.csv` / `events-index.md` | 同上試算表/索引版 | 完成 |
| `story-bible.md` | 38 事件原型、角色、結局、爽快原則 | 完成 |
| `PLAN.md` | 企劃收斂＋v2 修訂 | 完成 |
| `research/01-competitors.md` | 12 競品分析、市場空缺、定位 | 完成 |
| `research/02-social-resonance.md` | 受眾、分享機制、UGC、上市傳播、紅線 | 完成 |
| `research/03-tech-stack.md` | 技術棧比較（原 2.5D 方案已被 v2 取代，套件評估仍可參考） | 完成 |
| `research/04-voice-audio.md` | TTS/台語/音效/克隆紅線/三檔成本 | 完成 |
| `research/05-game-design-plan.md` | 核心循環、舒壓系統、共鳴細節、playtest、MVP 範圍 | 完成 |
| `concepts/*.webp` | 美術概念圖（封面風格探索，僅供氛圍參考，非遊戲畫面） | 參考 |
| `prototype/actual-render.html` | 早期平面三選一原型 | 已棄用，勿沿用 |

## 3. 目標架構
- 引擎：Three.js（WebGL）＋ HTML/CSS UI 疊層（與參照作同結構：Canvas 渲染＋HTML UI）。
- 建議模組拆分（從單檔原型演進，不要一次重寫）：
  - `src/scene/` 分行場景、街道、工作站、鐵門
  - `src/characters/` 客人/同事/主管模型與動畫（骨架動畫或程序式擺動）
  - `src/game/` 流程狀態機、事件抽牌、數值、結局判定
  - `src/audio/` 音效與預生成語音播放（Howler 或 Web Audio）
  - `src/ui/` HUD、對話泡泡、結局卡、分享圖
  - `src/data/` 事件庫載入與篩選
- 部署：Cloudflare Pages 靜態部署；不需後端（排行榜/UGC 之後再說）。
- 存檔：localStorage 存結局紀錄與設定。

## 4. 核心玩法規格
### 4.1 一班流程
晨會（短）→ 09:00 開門叫號 → 客人流水線 → 午休櫃檯減半高峰 → 15:00 軋票 → 15:29 最後客人 → 15:30 鐵門 → 抓帳小遊戲 → 結算結局卡。
MVP 可先做 14:32–15:30 的尖峰段（原型現況），再往前擴。

### 4.2 單一客人流程（工作站操作）
叫號（叮咚＋廣播）→ 問用途 → 查證件 → 點鈔/蓋章 → 交還存摺。
- 每步走到對應工作站按 E（手機點黃鈕）；按住 Q 自動走到下一站（參照作的關鍵 UX，降低迷路挫折）。
- 事件在流程中觸發：客人台詞（來自 events.json 的 scene/customer）、突發狀況改變步驟（證件沒帶、印章不符、用途可疑需關懷提問）。
- 選擇以「動作」呈現而非選單：繼續問/直接辦/叫主管/丟號碼牌，都是玩家主動操作。

### 4.3 事件簿（取代數值）
畫面上只有時鐘、等候人數、目前要做的事。沒有理智、爽度、分數。
- 發生的事都記進 `src/game/ledger.js`（幾點、誰、做了什麼、誰看到）；客人、珮珮姐、襄理、警衛、警察依這些紀錄反應，有些後果過幾分鐘才找上門。
- 客人的耐心用動作演：看錶 → 敲櫃檯 → 嘆氣 → 拍桌 → 走人。
- 內部只留襄理火氣、帳務正確度、良心、協銷業績，不顯示。

### 4.4 雷同事與舒壓
- 摸魚老鳥（或只出嘴主管）站在後方滑手機，定時 AI 語音激怒台詞；她有自己的一天和人情帳，你怎麼對她，她就怎麼對你。
- 丟號碼牌/存摺砸中他 → 幫忙 15 秒（加速流程或代辦一步）；砸客人 → 客訴。
- 反擊是真的發生，沒有「幻想」切換；同一招第二次的反應會不一樣。對脆弱的人亂來只有壞後果。「襄理請假」是給真櫃員下班玩的寬鬆模式。

### 4.5 結局（9 種，只看今天真的發生的事）
考績甲等、準時下班、自己買基金、派出所送來感謝狀、抓帳抓到半夜、上了爆料社團、襄理叫你先回家、去派出所做筆錄、不幹了。
結算是「3 號櫃檯營業日報」，可存成 9:16 圖片（1:1 還沒做）。
選哪一個、內文怎麼寫都在 `src/game/endings.js`（純邏輯）：`collect()` 把事件簿整理成事實，`judge()` 看這班最重的一件事，`tell()` 寫內文，沒發生的事不寫。順序：被捕 → 影片爆紅 → 救了三個人以上（攔詐騙＋溫情）→ 鬧大或一元沒找到 → 協銷沒到 → 甲等（12 位以上、零客訴、沒動手）→ 準時；被趕回家和自己走人是半路收班，直接用那個結局。改門檻或內文後跑 `node tools/ending-test.mjs`（不開瀏覽器，幾秒），它會印出九種結局的比例，也會抓「有人死了卻寫沒出大事」這種矛盾。
日報的字在 `src/ui/report-text.js`，畫面和分享圖在 `src/ui/report.js`，跟著上班那一包載入。監視器照片在 `src/game/cctv.js`：聽事件簿，當下就拍，收班時照結局挑一張。遊戲裡的今天只有一個：`src/game/today.js`（115/12/10）。

## 5. 事件庫 schema（events.json）
頂層 `{meta, events[]}`，每筆：
```json
{
  "id": "E0001",
  "category": "關懷提問與阻詐",
  "core_title": "用途說裝潢，細節全空白",
  "customer": "常客阿嬤",
  "time_slot": "09:01 開門第一號",
  "amount_context": "3 萬",
  "emotion": "一臉不耐煩",
  "scene": "完整場景敘述……",
  "hidden_clue": "詐團制式說詞：裝潢/買車/親友借款",
  "source_basis": "新聞警銀阻詐案例原型歸納",
  "variant_note": "真實原型歸納後虛構化擴寫，非單一真實人物事件",
  "choices": [
    {"type":"professional","text":"……","effects":{"san":-2,"complaint_risk":-3,"boss":-1,"performance":1,"accuracy":2,"conscience":3}},
    {"type":"fantasy","text":"……","effects":{ "...":0, "fun":5}},
    {"type":"lazy_or_risky","text":"……","effects":{}}
  ]
}
```
分類與筆數：關懷提問與阻詐 105、奧客台詞與排隊 105、證件印章與密碼 105、開戶與帳戶狀態 105、存提匯款與票據 105、硬幣換鈔與現金 105、繼承與家庭 100、外匯卡險與業績 90、職場主管與同事 90、常客溫暖與突發 90。
使用規則：
- MVP 精修上架 180 筆，其餘作每日挑戰/季節池；同 core_title 一局不重複（核心冷卻抽牌）。
- 接入前補欄位：`core_id`、`target`（反擊對象）、`fantasy_safety`（紅線審核通過才上架）、`debrief`（事件後一句防詐/共鳴註解）。
- choices 在 3D 版轉譯為玩家動作與後果，不要做成文字選單。

## 6. 人物、場景、聲音
- 人物：風格化 3D 模型（有體積、服裝、臉部貼圖、簡單手勢動畫），不是插畫、不是寫實。客人至少 12 種外觀變化（髮型/衣服/配件組合），同事與主管有專屬造型與招牌動作（滑手機、挖鼻孔式摸魚、抱胸看人）。
- 場景：綠白桂圓銀行分行——櫃檯、玻璃隔板、叫號燈、點鈔機、印章、補登機、主管辦公室、鐵門、等候椅、門外台灣街道（早餐店、便利商店招牌皆虛構）。真實感靠細節密度，不靠畫質。
- 聲音（詳見 research/04）：P0 五音效＝叫號叮咚＋廣播、點鈔機、印章、鐵門、主管群組震動，自錄/CC0 加工，不進真銀行錄音。台詞預生成不即時合成；台灣華語 Azure zh-TW，情緒句 ElevenLabs/Fish 少量批次，台語候選雅婷/BlueMagpie-TTS/真人。克隆只限本人或書面授權演員，遊戲內標示 AI 合成。

## 7. 里程碑
| # | 內容 | 狀態 | 還缺 |
|---|---|---|---|
| 1 | 工程化、接事件庫 | 完成 | 精修 180 筆、`debrief` 欄位 |
| 2 | 人物外觀、表情、動作 | 完成 | |
| 3 | 分行場景、街道、鐵門 | 完成 | |
| 4 | 音效與預錄語音 | 完成 | 語音是 AI 合成（Gemini TTS），會講出來的都有錄音，46 段對手戲共 2,614 句；沒有經過人工逐句聽校，清單在 `docs/voices/` |
| 5 | 完整一班 | 部分 | 09:00～14:00、午休高峰、1:1 結局圖 |
| 6 | 手機操作與效能 | 部分 | 真機測試、fps |
| 7 | 真櫃員匿名 playtest（不經雇主招募）、流程校對 | 未開始 | 程式裡搜尋「待真櫃員校對」 |
| 8 | 上市：Threads 連載、投稿徵集、每日挑戰 | 未開始 | |

## 8. 驗收標準
- 完成率 ≥80%、重玩率 ≥50%、反擊使用率 25–45%。
- 真櫃員 playtest 每局自發指認「這我遇過」≥3 次。
- 手機首屏 <3 秒、中階手機 ≥30fps。
- 首屏 JS（gzip）目標 335 kB 以下，現在約 277 kB，其中 three.js 佔大半。分三層：
  1. 主程式：標題畫面看得到的（場景、燈光、人物、聲音合成、介面）。
  2. 上班那一包 `shift-*.js`（約 76 kB）：叫號、客人反應、珮珮姐、午餐、警察。標題畫面在背景先抓，按下打卡時沒抓完，按鈕會寫在等什麼。新的上班邏輯放這裡就好，不要從 `main.js` 直接 import。
  3. 上班中才用到的（亂丟亂砸、奧客、追捕、保釋過場、荒唐事件、節奏、對手戲）：清單在 `src/game/shift.js` 的 `warm()`，新分塊記得加進去。
- 延後載入一律走 `src/load.js` 的 `grab()`：失敗會自動重試，恢復連線馬上再抓。檢查用 `tools/net-test.mjs`（要跑打包後的版本）。
- 聲音和字的對時規則、預抓、測試和只有 iPhone 能驗的項目：`docs/sync/README.md`（`tools/sync-test.mjs`、`tools/loud-test.mjs`）。
- 紅線檢查：無真實商標、無個資、無詐騙規避教學、反擊不針對弱勢。

## 9. 已知未定事項（不要自己決定，問用戶）
遊戲名定案與商標檢索、配音真人或全 AI、商業模式（免費/贊助/周邊）、是否親自出面連載。

## 10. 開發與測試
```bash
npm install
npm run dev                              # http://localhost:5173
node tools/accept.mjs http://127.0.0.1:5218/   # 整套驗收：每一支從第一班跑一次、再從第三班跑一次，最後印一張表（--list 看有哪些、--only=hand,state 只跑幾支）。開跑前會自己打包一次，核對網址上的就是現在這份原始碼，不一樣就停：同一台機器有好幾個工作樹，埠可能被別人佔著
node tools/hand-test.mjs                 # 手上的東西：手裡的模型、右下角的字、紅鍵的字、按下去的事要一致；真的按鍵盤滑鼠和手指，連玩三班（--only=known,world,all,random）
node tools/bullet-test.mjs               # 準星指的點和子彈打到的點差多少、彈道從哪裡開始（--people 只測打人）
node tools/state-test.mjs                # 同一件事記在兩個地方會不會對不上：換班、客人位置、櫃檯、誰在講話、鏡頭（清單在 docs/state/README.md）
node tools/finger-test.mjs               # 手機手指：從客人和東西上面開始滑、輕點、叫號時鏡頭、選項留多久；直式和橫式
node tools/prop-test.mjs                 # 穿幫：客人蓋的印在不在單子上、桌上東西飛出去會不會換樣子或變兩個、大廳有沒有人疊在一起（--only=蓋章,桌上,大廳）
node tools/fresh-test.mjs                # 換班清不清得乾淨：第一班開場對第三班開場，東西、手上、按鈕、鏡頭要一樣；前兩班先開槍、砸螢幕、被捕（--device=pc,phone）
node tools/leave-test.mjs 網址            # 事情做到一半就換班：單據、外送員、橘子、外場的人不能留到下一班
node tools/ending-test.mjs               # 結局、內文、日報跟這班發生的事對不對得上（純 Node，SHOW=1 印出每一班的內文）
node tools/ending-play.mjs               # 好人、混合、亂來三種玩家真的玩到結局：截日報、存監視器照片，檢查左上角、電腦、日報的人數一樣
node tools/judge-test.mjs                # 評審的過關標準：連玩三班四把武器都看得到（算畫面上的像素）；對手戲每一句亂按 R 和 1～5 不會斷（--only=guns,mash --part=1/4）
NTH=3 node --import ./tools/nth-shift.mjs tools/某支測試.mjs 網址   # 讓任何一支測試從第三班開始跑
node tools/shift-sim.mjs                 # 真的按鍵辦完整班，連上三班：沒人過號、走得到窗口、結局數字（DEVICE=pc 或 phone）
node tools/wpc-test.mjs                  # 珮珮姐、便當、2 號窗口情境（網址預設 5183，可自己帶）
node tools/touchtest.mjs                 # 模擬手機觸控
node tools/gone-test.mjs                 # 按下去時客人還在、放開時他剛好走了（電腦、手機，第一班和第二班）：不能出錯
node tools/monkey.mjs                    # 整班隨機亂玩，連玩三班（PHONE=1 用手指）
node tools/chill-test.mjs                # 「襄理今天請假」：亂玩 3 種玩法都玩到打烊、襄理沒出現、警察最多抄資料
node tools/weapons-test.mjs              # 防身用品：拿用收、弱勢打不死、警衛收屍、員警到場、亂玩能撐多久（約一分鐘）；PAR=1 一次只開一頁
node tools/right-hand-test.mjs           # 右手：每樣東西各點一次、按鍵、被收走、換班，手上的東西看不看得到（ONLY=click,keys,lose,hold,phone）
node tools/desk-test.mjs                 # 櫃檯手感：蓋章、點鈔、丟東西的準星圈（PHONE=1 用手機尺寸，約 10 秒）
node tools/catch-test.mjs                # 客人接住你丟的東西丟回來（約一分鐘）；跟武器接在一起的部分在 weapons-test 的 catch
node tools/coin-test.mjs                # 會跑的 1 元
node tools/notice-test.mjs              # 手上拿著武器：四把武器 × 每種人的反應、員警喝令、業務停住（約一分鐘；SHOTS=資料夾 改成截圖）
node tools/moments-test.mjs             # 連丟升級、丟歪、跟襄理報告、偽鈔、廣播、辦公椅、開槍後多久來警察（約一分鐘）
node tools/rush-test.mjs                # 奧客衝進來之前的警告和勸說、一班最多一次、警鈴按對按錯、阿龍來拉人、收班資料「幫了誰」（約一分鐘）
node tools/cross-test.mjs               # 奧客發作和警察追捕碰在一起：警察優先、奧客放手看戲、喘息時間（約半分鐘）
node tools/police-stuck.mjs              # 放倒 1、5、10、全部客人，員警都不會卡住；保釋回來再做到打烊；PAR=1 一次一頁、CAP 調時間上限（預設 900 秒）
node tools/chase-test.mjs --runs=20      # 會跑的機器人被追 20 場：平均撐幾秒、有沒有卡住；--each=5 每一種躲法各做 5 次（桌底、茶水間、金庫、坐進大廳、翻櫃檯、紅龍、鐵門、大門、後門）
node tools/guard-test.mjs                # 不開瀏覽器：200 班的客人，會動手的一定打得到；長輩、移工、身障、小孩打不死
node tools/aim-test.mjs                  # 右鍵瞄準、玻璃第三槍碎、隔著玻璃打人、軋帳開槍打長腳的 1 元
node tools/turn-test.mjs                 # 自己轉頭後 2.5 秒鏡頭不搶、選項剛跳出來不收數字鍵、椅子繞得過去、大門會說為什麼出不去、開槍後大廳怕 20 秒（--only=camera,keys,lunch,skirt,door,cash,hint,fear）
node tools/bail-test.mjs                # 保釋過場：回來乾不乾淨、略過、暫停、轉向、重新開始、太晚被抓、第二次被抓
node tools/bail-fps.mjs                 # 保釋過場每一段的畫格數
node tools/shoot-v5.mjs docs/v5          # 五段對手戲從頭演到 war_／win_／back_，手機直式影片（DRY=1 只檢查不拍）
node tools/absurd-test.mjs              # 八個荒唐事件（ONLY=goat,coins 只跑幾個）
node tools/combo-test.mjs               # 武器 × 荒唐事件 × 對打接在一起的部分（ONLY=robber,rally 只跑幾個）
node tools/talk-report.mjs               # 一班講幾句、被打斷、重複、插嘴、珮珮姐佔幾成（正常和亂玩各 3 局，約 40 秒）
node tools/check-tts.mjs                 # 沒錄音的台詞：瀏覽器代唸、唸不出來、沒有語音功能，字幕和時間都要正常
node tools/voice-coverage.mjs            # 每一句會講出來的話都有錄音：掃整個 src（含現場組字、直接上字幕），有缺就列出來。加了台詞一定要跑
node tools/voice-coverage.mjs --default  # 只查預設設定會講到的（上線的版本）：要 PASS。關著的新句子由 recorded-test 確認換得到錄好的
node tools/recorded-test.mjs             # 每一句沒錄音的新台詞換成哪一句（--list 全部印出來），換上去的都要是那個人聲錄過的；不用開瀏覽器
node tools/voice-share.mjs 量測.json     # 一班裡講出口的話有幾成沒錄音（讀 daily-report --json 存的檔）
node tools/gate-test.mjs                 # 三點半系統放的鐵門先等人走出去；玩家自己亂按照樣會壓到人
# monkey、shift-sim、ending-play 會順便記下整班真的講出口的每一句（tools/voice-watch.mjs），有一句沒錄音就算沒過；網址加 ?new=1 只列出來
NEW=1 ONLY=new node tools/scene-test.mjs 網址   # 還沒錄音、預設不排的新對手戲（scene-plan.json 標 new 的），每條路都演到收場
node tools/voice-keep.mjs                # 跟 v6 比，舊句子的錄音一句都不能掉；新寫還沒錄的只數有幾句（--base=版本）
node tools/chaos-test.mjs --voices       # 亂玩時真的講到的句子有沒有錄音（加 --only 和 --seed 指定劇本、種子）；辨識核對結果在 docs/voices/語音核對.md
node tools/check-casting.mjs             # 客人講的話跟年紀、性別、身分對不對得上（事件庫全部跑過，不用開瀏覽器）；改開場白或事件庫之後要跑
python3 tools/gen_voices.py --provider gemini   # 照配音指示重錄，只錄有改的；要設 GOOGLE_APPLICATION_CREDENTIALS，累積 NT$170 自動停；對手戲加 --scenes 劇本資料夾 --cap-ntd 上限，另外記帳（說明在 tools/gemini_tts.py）
python3 tools/check_recordings.py --report r.json   # 用本機語音辨識核對音檔和台詞（要另外裝 faster-whisper，見檔頭）
node tools/voice-direction.mjs           # 產生配音指示 tools/voice-direction.json（角色、情緒、強度、唸法），換語音模型重錄用；手寫的部分在 tools/voice-notes.json，試錄 12 句在 tools/voice-audition.json
node tools/shoot-talk.mjs                # 對話框截圖，手機和桌機各 7 張，存到 docs/talk
node tools/weapons-fps.mjs               # 平常／5 具屍體／加上連發／零錢倒滿地的畫格數對照，要單獨跑
node tools/stagger-check.mjs             # 重擊踉蹌：在真的場景裡從各方向打，量退多遠、跨幾步、有沒有退進家具（要 dev server）
node tools/motion-check.mjs              # 人物動作量測：腳滑、關節最快轉速、突跳、左右手同步、穿地板（DETAIL=1 列出每次突跳）
JOBS='[…]' node tools/motion-shots.mjs 資料夾   # 動作的連續影格或影片，欄位見檔頭
node tools/motion-lobby.mjs out.mp4      # 真遊戲的大廳錄影
node tools/build-motion-stage.mjs        # 動作展示頁包成一個 html（dist-motion/，不進正式版）
```
測試的第一個參數都可以帶網址（`playtest.mjs` 是第二個）；需要本機有 Chromium，路徑用 `CHROME` 指定。

## 節奏總管（src/game/pacing.js，延後載入）

參考 Left 4 Dead 的 AI Director：鋪陳 → 高潮 → 喘息。會自己冒出來的事，動手前都要問 `shift.ok(kind)`：1 可以、0 先等（下一格再問）、-1 算了。玩家主動做的事、因為玩家鬧事來的警察和警衛，不要問，直接做。

- 主舞台一次一件大事：對手戲、荒唐事件、襄理走出來、警察處理事情、家屬上門、15:29 衝刺哥、玩家在鬧。結束後喘息 20～35 秒。場上有什麼是每格看狀態看出來的（`#onStage`），事件不用自己還位子；事件暫時不在場（搶匪回去補影本、襄理還沒去撥鐘）就給它一個 `offstage`。
- 小事（跑腿、巡簽、珮珮姐離座或推客人、下午茶、2 號叫號、閒聊）只在喘息完、離下一件大事還夠久的時候來，一次一件。
- 一班的節目：3～4 段對手戲、1～2 件荒唐事件、時間夠再加襄理巡視一次；最重的排在打烊前。壓軸固定是對手戲，荒唐事件排第二、三個。排不下先砍巡視和荒唐事件；喘息不會少於 20 秒，剩下的對手戲快排不下時就取 20 秒。還沒湊到 3 段對手戲時，巡視和拜拜那件（將近三分鐘）要多留 30 秒才准排，有拜拜的那班不排巡視。壓軸被耽誤到排不下就換一段短的。
- 對手戲從 `shift.playScene(id, {})` 進去，等它回傳 outcome（`busy` 就 5 秒後再試，試 4 次還不行先演別的、它排到後面；不算演過）；沒有這個函式就只排荒唐事件。演完讀 `shift.scenes`（`done`、`flags`、`later`）。旗標、演過幾次、上一班演過哪些、說好會再來的，存在 localStorage `guiyuan.story`。
- 排程表 `src/data/scene-plan.json` 由劇本產生，劇本改了要重跑 `node tools/build-scene-plan.mjs`。
- 網址有 `?absurd=` 時總管整個放行，事件照原本的方式觸發，也不排對手戲。
- 量測：`node tools/pacing-report.mjs [url]`（只看遊戲狀態，改版前後可以直接比）；測試：`node tools/pacing-test.mjs [url] [rules,story,shift]`。

## 奧客和警察碰在一起（rage.js 的 law、#yield、#watching）

警察優先。規則只寫在 `rage.js`，警察那邊不用知道奧客在幹嘛。

- 有人在追你、員警還沒進門：不再有新的人衝進櫃檯；已經在追你的繼續。
- 員警進了門、在問你話、正在銬你：動手的立刻放手（領帶放掉、從檯面下來），員警喝退他一句，他退開兩步錄影。打了就跑的直接跑，躺地上的繼續躺。
- 對手戲 `war_` 收場時警察在場：不動手，退開看。
- 襄理送贈品送到一半警察來了：不算他贏。警察追你的時候襄理不會再跑出來。
- 警察的事結束，看戲的人撂一句就走，不會接著打你。帶人回來算帳的（`back_`）等警察走了才來。
- 節奏總管：追捕、員警撤了但還會再來、奧客在鬧，都算同一段大事，全部結束才開始算 20～35 秒喘息。

## 被警察追（chase.js、chase-run.js，被追時才下載）

- **有用的做法**：翻櫃檯（往櫃檯跑就翻，員警落地多半步）、坐進大廳空位裝客人（盯著員警看會被認出來）、弄倒紅龍絆人、拉鐵門、推椅子、桌底／茶水間／金庫。每一種都不是一定有用。
- **多半被抓**：抓到以前員警會飛撲、撲空、互相絆倒。大門、後門一次追捕各有兩成機會跑得掉，跑掉八分鐘後自己回來上班，日報寫一筆，下一班員警認得你、牆上貼協尋單（localStorage `guiyuan.wanted`）。
- **收槍逃跑不是配合**：真的舉手或站著不動才寫配合；舉手到一半又跑，日報寫「手舉到一半，又跑了」。開過槍的，員警 12～17 秒內到（`cleanup.js` 的 `SHOT_ETA`）。
- **開槍以後**（`mayhem/fear.js`）：最後一槍起 20 秒，大廳和窗口的人維持蹲著、舉手或往外跑。平常的話不講；你問了他一定要答的，等他緩過來再答。在鬧的奧客照鬧。長輩和要保護的人不演抱頭，只擔心地看你。
- **玻璃**（`mayhem/panes.js`）：整間分行的玻璃合成一個模型，開槍時才拆成一片一片記中幾槍。第一槍裂、之後子彈穿得過去、第三槍碎，下一班換新。
- **鏡頭**：玩家自己轉過頭後 2.5 秒內（`player.js` 的 `MINE`），guide、eyes、moments 都不能把鏡頭帶走。對手戲開始、被抓例外。

## 第一次被抓：保釋過場（src/game/bail.js，被追時才下載）
- 第一次被帶走 → `bail.js` 演完回櫃檯；第二次 → `endNow('arrested')`。請假模式照舊關會議室。次數在 `chase.arrests`。
- 演的時候 `shift.bail` 有值，`shift.update()` 只跑它，分行停住；測試要檢查「有沒有卡住」時先排除 `shift.bail`。
- 進派出所那一刻 `#tidy()` 把追捕、對手戲、荒唐事件、奧客怒氣、地上的人、排隊全部收乾淨。之後新增會跨時間的系統，要在這裡補一行收尾，並在 `tools/bail-test.mjs` 的 `dirt()` 加一項。
- 自動測試如果一口氣推時間，先 `await shift.police.chase.preload()`，不然過場來不及下載。
- 段落、數字和檢查方法在 `docs/bail/README.md`。

## 對手戲（src/scene-play/）
第一人稱不切畫面，鏡頭推近一位客人，你一句他一句。整包延後載入，劇本在 `src/data/scenes/<id>.json`，格式和編劇規則看 `docs/scenes/README.md`。

- **入口**：`shift.playScene(id, { person })` 回傳 `Promise<outcome>`。`person` 是窗口前的客人；不給就自己帶一位長相符合的人走過來。已經有一段在演會回 `'busy'`，下班後回 `'closed'`。網址加 `?scene=<id>` 開始上班就演。什麼時候演哪一段由節奏總管決定，引擎不管。
- **收場看 outcome 開頭**：`stay_` 留在窗口繼續辦、`wait_` 回去坐著重新等號、`left_` 走人。中斷時是劇本的 `hit`／`leave`，或 `dead`、`police`、`closed`（打烊）、`gone`。
- **你先開口**：節點的 `lines` 可以是空陣列或不寫，只放 `choices` 和 `silence`。人一站定選項就出來，他會盯著你、敲桌子、看錶；4.5 秒沒選就走 `silence`（他先發難）。後面的節點還是 8 秒。`start` 節點都這樣寫。
- **大動作**（`act`，只有 `who: npc` 有效，寫在他的台詞上，跟那句話同時開始；動作在 `src/game/rage-acts.js`）：

  | act | 看到什麼 | 寫的時候注意 |
  |---|---|---|
  | `slam` | 兩手拍桌，畫面震、桌上小東西跳起來 | |
  | `sweep` | 一隻手把櫃檯上的東西整排掃掉 | |
  | `climb` | 蹲上櫃檯，由上往下指著你罵 | 會一直蹲著，直到下一個大動作或收場 |
  | `charge` | 從側門繞進來，衝到你面前貼著臉 | 要跑 5～7 秒，下一句等他到了才講，所以這句寫長一點或用喊的；之後他都站在櫃檯裡。收場 `stay_` 他會自己走回窗口外 |
  | `grab_tie` | 揪住你的領帶往前扯，約 1.2 秒 | |
  | `throw_at_you` | 抓起存摺或零錢袋朝你臉丟 | |
  | `spit_word` | 罵到口水噴出來（三下） | |
  | `lie_down` | 退兩步躺在地上手腳亂踢，鏡頭探出櫃檯往下看 | 會一直躺著，直到下一個大動作或收場 |
  | `call_crowd` | 回頭吆喝，旁邊最多 4 個人圍過來指指點點 | 圍的人到收場才散 |
- **收場之後人怎麼辦**，看 `outcome` 的開頭：`stay_` 留在窗口繼續辦、`wait_` 回去坐著重新等號、`left_` 走人、`win_` 他贏了，得意地走、`war_` 戲一結束馬上動手（衝進來、追你、打你）、`back_` 撂話走人，過幾分鐘帶人回來，或打烊後在門口等你。其他開頭開演前就會報錯。同事的戲（`with`、`staff`）用 `war_` 沒有效果。
- **演過什麼**記在 `shift.scenes`：`done`（id → outcome）、`flags`（選項和收場的 `set`）、`later`（之後要接的段落）。
- **講話一律經過對話總管**：開演 `director.take(戲)`，演完 `give()`。演的時候只有戲裡的人和警察能開口，其他重要的話留到演完。
- **借走的東西**（視野、音量、按鍵、誰能講話）只在 `play.js` 的 `#release()` 和 `#close()` 還。新增會改全域狀態的東西，也要在這兩個地方還，並加進 `scene-test` 的 `snap()`。
- **語音 key**：`sc_<劇本 id>_<句子 id>`，選項是 `sc_<劇本 id>_<節點>_c<第幾個，從 1 起>`。沒有錄音就用瀏覽器代唸。
- `demo_ticket` 是引擎自己的測試劇本，`weight` 是 0，不要排進遊戲。

- **對手是同事**：劇本寫 `with: "boss"`／`"peipei"` 就沒有 `cast.npc`，引擎會請他走到你旁邊，演完自己回去。襄理請假、同事在忙、或 `slot: "lunch"` 而你不在茶水間，`playScene` 回 `'busy'`，過一陣子再叫。
- **對手是新進行員**：`cast.npc.staff: true`（`yu_3`），站在櫃檯裡你的左手邊；你不在自己的櫃檯就回 `'busy'`。
- **有名有姓的插話客人**：`cast.crowd` 有 `look` 的，開演就從門口走到窗口客人旁邊。`cast.phone` 有 `look`、而且那句寫 `cam: "two"` 的，人才會走進來；其他都留在電話裡。
- `gloss` 是台語台詞的國語意思，小字放在同一個對話框裡。
- 劇本的 `outfit` 是寫給人看的，對應到模型的是 `cast.js` 的 `WEAR`；新增角色要加一行，不然會照類型隨機穿。

動作和道具：`stagecraft.js` 演 `fx`／`prop`（鈔票、掉東西、襄理奉上、眼淚、撕貼、遞收、噴口水、臉紅冒煙），模型在 `gear.js`，身體動作在 `src/characters/stage-moves.js`。散落物交給 projectiles，可以撿、可以丟，手機最多 22 件、電腦 44 件，超過收最舊的。`camera.js` 的 `insert()` 先拍清楚動作再推回臉。談崩時手上的道具留給 `rage.js` 拿來打（狗不算）。客人的小動作和看熱鬧在 `src/game/habits.js`，跟著 `rage.js` 延後載入。檢查 `node tools/stage-test.mjs`。

對話框（`src/talk/bubbles.js`）：同一個人只有一個框；正在講的人先挑位子，後面的框不能疊上去，講完或被打斷的直接收掉，兩個人真的同時在講才挪到旁邊。檢查 `node tools/bubble-test.mjs [vite 網址]`，手機直式每一格量有沒有疊到。

檢查：`node tools/scene-logic.mjs` 不開瀏覽器，1 秒走完全部劇本的每一條路；`node tools/scene-test.mjs [網址]` 先跑它，再在真的畫面演 8 段、試各種中斷（`ONLY=show`、`ONLY=break` 可以分開並行）。拍照錄影用 `tools/shoot-scene.mjs`。

## 只用錄好的句子（recorded.js、recorded-lines.js）

- **預設**：每一句講出口以前先看那個人聲錄過沒有。沒錄過的換成意思最接近、錄過、今天還沒講過的一句；都講過了或對照表裡沒有，就不開口、只做動作，不會只跳出字。阿嬤只用阿嬤自己錄的。
- **網址加 `?new=1`**：新句子和新對手戲全部上場，沒錄的由瀏覽器代唸（iPhone 上等於沒聲音）。
- **錄好以後**：音檔進 `public/voices/manifest.json`，那一句就自己上場。對手戲錄好後重跑 `node tools/build-scene-plan.mjs`，`scene-plan.json` 的 `new` 會消失，那一段就排得進來。
- 新增台詞：在 `recorded-lines.js` 寫一條「新句子 → 錄好的句子」，跑 `recorded-test.mjs`。拿新台詞測對話框的測試要加 `?new=1`。
- 對手戲的節點可以寫 `quiet`：還沒錄音時改演的版本，只能用同一段戲裡已經有的句子（`reuse`）和不講話的動作（`stage`）。例：`know_who_i_am` 的 `stand`，第八桌的先生走過去把鞋底那張鈔票撿起來放回櫃檯。

## 日常的客人和同事好的時候（daily-people.js、daily.js、peipei-help.js，延後載入）

- **客人組成**（`events.js` 的 `MIX`）：正常 45%、天使和開心的 15%、自己來理財的 10%，剩下是關懷提問（13.5%，跟原本一樣）和難搞的；難搞的越接近 15:30 越多。不會連續三位都在生氣。1,000 筆事件庫沒有改：`deck.events` 只放難搞和關懷提問的，日常的在 `deck.people`。
- **日常的客人**（`daily-people.js`，36 種）：每位有開場、辦到一半、辦完、等太久、被你亂來兩次的句子。`kind` 是 `normal`／`angel`／`invest`，奧客和關懷提問沒有 `kind`。事件庫裡題目很溫暖、情緒卻配成生氣的，由 `warmUp()` 在載入時換掉。
- **新情緒**：開心、平常、客氣、有點緊張。走路 `light`／`timid`（motion.js），表情 `polite`／`nervous`（faces.js），小動作在 `characters/nice-moves.js`。新加讀 `emo` 的程式，記得也要認得這四種。
- **你直接弄到「正常」的客人**（`daily.js` 的 `snap()`）：丟中、罵、廣播唸、滅火器噴到、拿東西指著（指著時他不敢動，放下來才發火）、他催了你還是晾著不動，他就變成真的奧客，之後走 `rage.js` 原本那套；再惹一次往上一級，站在外面叫囂的也會衝進來。你先惹的人不受「自己衝進來一班最多一位、先警告」限制，挨到第四下阿龍才過來；沒惹他就挨打的，阿龍照舊馬上來。阿龍正在忙（扶紅龍、送別人出去）就忙完再來。
- **翻臉的第一句要對得上他在氣什麼**（`first-words.js`）：被指、被噴、被丟、額頭被蓋章、被兇、你頭也沒抬、被廣播唸、被晾著各一組，全部是錄好的句子。`snap()`、`rage.add(…, { by })`、`rage.hit(…, { by })` 記下原因，`talk/director.js` 在他開口的時候換成那一組的；講出口之後才回到一般的罵法。要加新的惹法：加一組、把 `by` 傳進去。`node tools/first-words-test.mjs [url]` 每一類真的做 10 次，把第一句列出來。
- 看兇度夠不夠：`daily-report.mjs` 把奧客（含被你弄到翻臉的）和站出來的好人分開算，另外列到第 4 級的比例、每局被打到幾次。
- **你對天使、來理財的、要保護的人亂來**（`daily.js` 的 `wrong()`）：第一次他替你找理由，第二次受傷、離開。旁邊有人看不下去：先是本來就要來吵架的，你欺負到第二個人，好好在等的大人也會站起來（`c.turned`，之後歸 rage.js 管）。長輩、移工、帶小孩的走原本受傷那一套。
- **客人送的東西**：放在櫃檯上，拿起來可以喝掉、吃掉、丟掉；丟回他身上記一筆。同事給的蝦餅、溫水走同一套（`daily.place()`）。
- **天使在大廳**：撿你丟的東西、扶紅龍、教人抽號碼牌、幫你跟奧客講一句。一班最多 4 次；對手戲、荒唐事件的時候不動（`pace.room()`）。奧客不會因為這樣變好，只是被打岔幾秒。
- **珮珮姐幫忙**（`peipei-help.js`）：收走一位、打發難搞的、提醒步驟、塞東西、教一招、支開襄理。間隔看她對你的態度（`EVERY`），交惡時少、不會歸零。她主動講的評論一班最多 2 句（`CHAT_MAX`），幫忙的不算。迴光返照一班最多一次；節目表有 `peipei_ace` 的那班不出。
- **奧客自己發作**（`rage.js` 的 `ITCH`）：在生氣的人等太久會自己站起來大小聲，一班最多 3 個；剩下的時間還要湊得到 4 段對手戲才會發作（`pace.spare()`）。
- **正向對手戲**（`pacing.js`）：劇本標 `kind: nice`，一班 1～2 段，夾在奧客戲中間，壓軸留給奧客（打烊那兩段例外）；連兩班沒看到珮珮姐的正向戲，下一班一定排。
- 檢查：`node tools/nice-test.mjs [url]`；不開瀏覽器的 `node tools/deck-test.mjs`（客人組成）、`node tools/nice-plan-test.mjs`（節目表）；數字：`node tools/daily-report.mjs [url] --runs 12`；她的句子嫌你幾成：`node tools/peipei-tone.mjs`。
- **對好人好要看得到**：
  - 攔詐騙：電話任何時候打都算（`shift.js` 的 `phone`）。單子先辦完、派出所的人還在路上，客人留在窗口（`svc.waitPolice`），警察到了陪他打電話回家，他道謝、鞠躬才走；同一班第二位走短的那一套（`police.js` 的 `#assist`）。警察被別的事叫走就照平常道別。
  - 常客阿嬤說帶了飯糰、芭樂，桌上就真的有（`daily.granny()`）。吃過東西肚子不再叫（`lunch.full()`）。
  - 有人衝進來追著你打：珮珮姐一班至少會出手一次，丟蝦餅讓你先跑（`peipei-help.js` 的 `#rescue()`）。奧客停幾秒，不會變好。
  - 日報先列幫到誰（最多三件），再列其他的（`hud.js` 的 `pickDeeds`）。客人說「看到你出去幫忙」只認你真的去大廳處理過事情（`saw.help`）。
- **再上一班要不一樣**：上一班講過的句子記在 `talk/director.js`（`fresh()`、`stale()`，重新整理也記得），這一班先用沒講過的；第一位客人辦的事不跟上一班一樣（`deck.first()`）；開場群組有 4 組輪流。
- 新台詞的錄音清單和演法在 `docs/nice-daily/voices/`（還沒錄）。
- TODO（待真櫃員校對）：各種業務的步驟、客人送的飲料點心能不能收、一般櫃檯對理財問題能講到哪裡、轉理專的流程。

## 一位客人一份資料（casebook.js、paper.js、verdict.js、today.js）

- **案件簿**（`casebook.js`，延後載入）：載入事件庫時 `dressAll()` 照開場白認出是哪一件事，把業務、金額、戶頭、步驟、脾氣、被你問用途時的回答一次配好。提示、單子、電腦、廣播都讀同一筆，不要各自再算。需要保護的人不會配到罵人的話，在掉眼淚的不會講「你們最刁難」。
- **同一班**：同一件事只來一次（`cas`），同一類不連著來、有上限（`LIMIT`）。
- **看出問題是玩家的事**（`faults.js`、`inspect.js`、`paper.js`，參考 Papers, Please）：單子 6 種（戶名、日期、金額寫錯、國字和數字不一樣、劃掉重寫、修正帶）、證件 6 種。點單子或證件就拿到眼前並排看，跟螢幕對。
  - 電腦只給資料（`facts()`），正常的客人也有同樣幾行；提示對每一位都一樣，不圈答案。每一種（單子、證件、詐騙）第一次遇到會教一遍（`taught()`／`teach()`，記在 localStorage 的 `guiyuan.taught`）。
  - 判對：他當場承認，珮珮姐看你一眼點個頭。判錯：當下不講，過 3～6 分鐘他拿原來的號碼回來排隊（`#missed()`，事件簿 `flaw_back`）；來不及回來的，軋帳時傳票被打回來。
  - 一輪用完才會重複（`deal()`），再上一班接著排。連著兩位都沒什麼事，下一位就會有問題（`trouble()`）。
  - 要自己選的那一步，`autoTarget` 會多一個 `pick`：［辦、不辦］兩個位置。黃圈不出現；試玩機器人看到它要自己選一邊。
- **拖到警察進門**（`stall.js`）：攔下詐騙、電話也打了，跟他說三句話留住他，講完人就到了。趕走他兩次他就自己走掉，之後派出所打來。只用已經錄好的句子。
- 一次帶好幾張的（`sheets`）一張一張蓋。
- **該不該辦**（`verdict.js`）：借帳戶、警示帳戶、沒帶證件、繼承缺件、正在被騙的，退件才對；照樣核准，過一陣子後果會找上門。沒帶證件的會回去拿再回來。對手戲的客人用 `plain()`，不抽假單子。
- **日期**：`today.js` 一處，時鐘、監視器、日曆、單子、日報都讀它。
- **稱呼**：一律用 `who.js` 的 `whoIs(c)`，有名字的叫名字，沒有的叫號碼。
- 檢查：不開瀏覽器的 `node tools/case-test.mjs`、`node tools/verdict-test.mjs`、`node tools/flaw-test.mjs`（一班有幾位要自己判斷、會不會重複）；遊戲裡的 `node tools/decide-test.mjs [url]`。
- TODO（待真櫃員校對）：哪一種塗改可以蓋章更正、哪一種要整張重寫（遊戲裡一律請他重寫）；`verdict.js` 裡婉拒開戶要不要當場照會主管、警示帳戶實際找哪個單位、繼承缺件的清單。

## 奧客發作（src/game/rage.js，延後載入）
- 誰會：一般客人裡扣掉長輩、事件庫標 `protected` 的、快哭的（`Rage.can`）。大約一半。弱勢的人走原本的反應表。
- 怎麼惹到：丟他、蓋他、亂退件、廣播唸他、一直戳他、讓他等到沒耐心、開場就兇他。第一下輕的先照反應表演，之後都歸 rage.js。
- 四級只升不降：1 嘴 → 2 拍桌、掃桌面、丟東西 → 3 闖（側門、翻櫃檯、躺地上、叫人圍）→ 4 動手（推、揪領帶、打、砸螢幕）。你正在幫他辦事時會暫停。
- 個性六種（`BY_ARCH` 決定誰比較像哪種）：bomb、sly、victim、leader、flop、runner。測試可用 `react.rage.only = 'bomb'` 指定。
- 不是每個人都敢闖（`ODDS`）：有的留在外面叫囂、錄影、找襄理告狀，有的撂一句話就走；第三下起誰都會闖。陰的進來只錄影不動手，賴著躺的不動手。
- 圍攻各站一個方位、輪流往前動手（`#spot`、`turn`）。你丟中他，他那一下就斷掉、停 1.2 秒（`#daze`）。有人闖進來時（`hot`）叫號鍵收起來、同事只講現場的話。
- 新台詞的錄音清單和演法在 `docs/rage/voices/`：`notes` 併進 `tools/voice-notes.json`，再照 `tools/gemini_tts.py` 的步驟錄。
- 櫃檯裡同時最多 3 位（`MAX_IN`）；打到你之後全部的人至少隔 4.5 秒才會再打到（`MERCY`）；一次站不穩最多 1.2 秒（`player.knock`）。
- 怎麼走：倒地三次（beaten）、連打很多下（scared，機率）、鬧 26～38 秒後阿龍架走（guard）或襄理送贈品（won）、打了就跑（hitrun）、打烊（closed）。不甘心的過幾分鐘帶人回來，太晚就在鐵門外等。
- 給別的檔用：`react.rage.war(c, name)` 馬上動手、`promise(c, name)` 之後回來、`add(c, n)` 惹到他、`busy`、`inside`。警察要把人帶走，直接 `crowd.leave(c)`，rage 會自己收掉。
- 動作本體在 `rage-acts.js`（跟對手戲共用），台詞在 `rage-lines.js`。
- 你先開口（`greet.js`）：客人走到窗口先出 2～3 個泡泡，3.5 秒沒選自動講第一句；直接去按東西等於講了招呼。長輩和弱勢只有好好講的選項。測試要關掉就在網址加 `greet=off`、`rage=off`。
- 幾條線碰在一起（對手戲演到一半、襄理奉上、滿地鈔票、羊在大廳、快打烊時被抓）：`node tools/mix-test.mjs [vite 網址]`。
- 檢查 `node tools/rage-test.mjs`；改前改後的數字 `node tools/rage-report.mjs`；錄影 `tools/shoot-rage.mjs`。

## 人物動作怎麼分層
- `src/characters/motion.js`：基本動作和走路，每格算出「想要的姿勢」。
- `src/characters/performance.js`（延後載入）：蓋在上面的演技。罵人和各種情緒的手勢表 `G`、每種人的習慣 `KINDS`、沒講話時的小動作 `HABITS`、被打踉蹌 `reel`、倒地和爬起 `fall`。加新招式就在 `G` 加一筆，再放進 `MOODS` 的清單。
- `src/characters/person.js`：把姿勢變成骨架角度。腳釘在地上、髖部移動時自己跨步；換動作時的差距慢慢收掉（設 `_cut`），所以不用自己做淡入。
- 講話：`person.speak({ mood, seconds, text, target })` 開始演，`person.hush()` 收手，`person.hear(buffer)` 讓出手對準那段錄音的重音（`voice.js` 播放時會叫）。`mood`：furious、angry、complain、plead、smug、polite、scared、whisper、cheerful、neutral。
- 遊戲裡這三個由對話總管（`src/talk/director.js`）和 `voice.js` 叫：輪到他開口 `speak`、音檔真的開始播 `hear`（對話框和長度也從這一刻重算）、講完或被打斷 `hush`。被打到踉蹌以上，`bodies.js` 會叫 `director.hurt()`：話斷掉，站穩了才能回嗆。
- 長輩（`styleOf` 的 `old`）不做拍桌、捲袖子、轉身這類大動作，幅度和速度也調小。
