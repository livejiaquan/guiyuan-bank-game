# 同一件事記在好幾個地方：清單

玩家看到的怪事（槍不見、手上是印章卻寫著號碼牌、第二班大家都站著）多半是同一件事記了兩份，其中一份忘了改。這裡列出目前有哪些、對不上會看到什麼、哪一支測試在看。打 ★ 的是最容易出包的五個（手上的東西另外算）。

| | 什麼事 | 記在哪些地方 | 對不上的時候玩家會看到 | 測試 |
|---|---|---|---|---|
| ★ | 手上拿的東西 | `shift.held`、`player.holdSlot` 裡的模型、`weapons.cur`、`weapons.models` 的顯示、`#held` 的字、紅鍵的字、`lunch.handT`（吃餅乾那一下） | 手上是槍、寫著核准章；按下去做的是另一件事 | hand-test |
| ★① | 換班之後留用的東西 | 武器、碰撞、收屍、桌上小物整個網頁只建一次；`branch.anchors`（椅子、印章、鐵門）也是同一份；`shift`、`crowd` 每班重建 | 第一班沒事，第二班槍不見、椅子坐不下去 | state-test ① |
| ★② | 客人在哪、在做什麼 | `customer.state`、`crowd.list`、`shift.svc.customer`、`seat.taken` 和 `customer.seat`、人物模型真的位置、武器和投擲物的目標名單 | 椅子空著沒人坐；站在窗口卻沒人辦；打不到眼前的人 | state-test ② |
| ★③ | 櫃檯上的東西 | `svc.items`、`shift.dynamic`（可以點的清單）、場景裡的模型、`shift.held`、`anchors.stamp.visible`、桌上小物的 `state` | 客人走了證件還在；印章有兩顆或整顆不見 | state-test ③ |
| ★④ | 誰在講話 | `director.cur` 和排隊、`voice.current`、`#subtitle` 和 `hud.subLine`、對話框清單、人物的嘴巴 | 沒聲音字還掛著；名字是別人；人走了還在講 | state-test ④、sync-test、bubble-test |
| ★⑤ | 鏡頭和操作歸誰 | `player.pos／yaw／pitch`、`camera`、`fovOverride`、`player.enabled／pace／guideT`、`body` 上的樣式（in-scene、cuffed、hiding、chased）、`shift.timeScale`、對手戲／保釋／追捕各自的狀態 | 演完了還不能動、走得特別慢、按鍵藏著不出來 | state-test ⑤、bail-test |
| | 桌上小物 | `breakables` 每樣東西的 `state`、桌上的模型、手上那份、飛出去的那份（`it.flown`） | 飛出去換了樣子；補回來的時候旁邊還躺著一個 | prop-test（桌上） |
| | 防身用品抽屜 | `weapons.drawerOpen`、`unlocked`、抽屜模型的位置、托盤裡的模型、可以點的清單 | 抽屜關著卻點得到槍 | hand-test（窮舉） |
| | 子彈打得到什麼 | 畫面上的模型、`mayhem/world.js` 開班時建的碰撞（會動的門、鐵門、紅龍不在裡面） | 子彈穿過鐵門和玻璃 | bullet-test |
| | 叫到幾號 | `crowd.calledNumber`、客人的 `number`、叫號燈、大廳電視、對話裡的稱呼 | 燈上 105、來的是 106 | 還沒有 |
| | 鐵門 | `anchors.gate.state.open`、`shift.gateAnim`、時間、客人進出的判斷 | 門關著還有人走進來 | chaos-test 一部分 |
| | 現在是哪個階段 | `main.js` 的 state、`shift.phase`、`shift.ended`、`player.enabled`、`#app` 的 data-view | 結局畫面出來了還能動 | chaos-test |
| | 襄理在哪 | `bossAway`、`bossBusy`、模型有沒有在場景、`stage` 的走位、奧客發作那邊的襄理 | 兩個襄理、請假還出現 | chill-test、chaos-test |
| | 警察 | `police.officers／present／calls／level`、`chase.units／on`、收屍那邊自己的 `cops` | 人撤了警笛還在響；兩邊各派一組人 | police-stuck、cross-test |
| | 倒在地上的人 | `customer.dead`、`after.corpses`、`crowd.list`、`bodies.active`、警衛鍵上的數字 | 數字是 2、地上只有一個 | weapons-test（cart） |
| | 便當和飲料 | `lunch` 的階段、`anchors.bento.visible`、手上的空盒、微波爐 | 便當在桌上也在手上 | wpc-test 一部分 |

「還沒有」是目前沒有任何測試在看。

# 哪些測試沒有真的按鍵

原本要玩遊戲的測試裡，下面這些是直接叫遊戲裡的函式（`P.onAction('use')`、`W.debug(...)`），鍵盤、滑鼠、手指那一段壞了也測不出來。

| 測試 | 原本怎麼操作 | 現在 |
|---|---|---|
| shift-sim（照流程辦完整班） | 函式；走路用瞬間移動 | **改成真的**：E、按住 Q 走路，手機用手指點；電腦手機各連玩三班 |
| monkey（整班亂玩） | 函式 | **改成真的**：E、F，`PHONE=1` 用手指；連玩三班 |
| weapons-test 的「拿、用、收」 | 函式和假的鍵盤事件 | **改成真的**：E、F、左右鍵、滾輪、Tab、R、H |
| weapons-test 其他組、combo、catch、melee、rage、cross、police-stuck、chill、coin、mix、mayhem-pace | 函式 | 沒改。武器操作由 hand-test、bullet-test 用真的按鍵補上；這幾支看的是按下去之後的後果 |
| chaos-test | 自己造的鍵盤事件 | 沒改，會經過遊戲的監聽器，但跳過瀏覽器（焦點、鎖定滑鼠） |
| playtest、talk-report、sound-report、pacing、walk、stage、bubble | 函式 | 沒改，量的是節奏、台詞、走位 |
| touchtest、wpc-test、net-test、absurd-test、scene-test | 部分是真的手指或鍵盤 | 沒改 |

手指滑動、輕點、叫號時的鏡頭、選項留多久，另外寫了 finger-test。東西浮在半空、變成兩個、人疊在一起，寫了 prop-test（這支大多用函式觸發，拿和丟計算機是真的按鍵）。 上一班的東西有沒有留到下一班，寫了 fresh-test；對手戲中途亂按會不會斷、武器是不是真的看得到，寫了 judge-test。

# 每一支都要測到第二、第三班

`NTH=3 node --import ./tools/nth-shift.mjs tools/某支測試.mjs 網址` 會先把第一、第二班弄亂（開抽屜、開一槍、叫人、手上拿著印章）再叫「再上一班」，之後才把頁面交給測試，測試不用改。`tools/accept.mjs` 每一支都會這樣再跑一次。
