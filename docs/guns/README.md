# 武器手感：右手、開火、換彈、子彈

## 右手只有一份狀態（`src/game/hand.js`）

空手、拿東西、拿武器三選一。換手只有 `to()` 一條路；手上的模型、右下角的字、紅鍵的字、左下的按鍵說明、按下去發生什麼，都從同一份 `item`／`weapon` 算出來。

- 拿著槍去拿印章：槍插回腰間（`slung`），東西放下、丟掉、交給客人之後自己拔回來。
- 抽屜只開關抽屜。打開不會塞槍到手上，要哪一把自己點；關上也不會收走手上的。每一班都要重新打開抽屜，換武器的按鈕和 H 鍵才會出現。
- 武器不是自己收的（躲、舉手、中槍、被捕、阿嬤沒收、保釋、軋帳）走 `weapons.lose()`／`confiscate()`：有動作、有一句話，寫明在誰那邊、多久回來。

| | 電腦 | 手機 |
|---|---|---|
| 出手 | 左鍵、右鍵、F | 紅鍵（按住連發） |
| 拿、用 | E（空手時左鍵也可以） | 直接點 |
| 換彈 | R | 換彈 |
| 換一把 | 滾輪、Tab | 換武器 |
| 收起來／拔出來 | H | 紅鍵上面那顆 |

## 參考了哪些遊戲

| 遊戲 | 他們怎麼做 | 用在哪裡 |
|---|---|---|
| Half-Life 2 | 拿起物件時把手上的武器收起來、藏掉武器選單，放下時拔出同一把；拿著物件時主攻擊鍵是丟出去（[Player pickup](https://developer.valvesoftware.com/wiki/Player_pickup)，原始碼 `weapon_physcannon.cpp` 的 `CPlayerPickupController`） | 插腰間再拔回來；拿著印章時不能開槍 |
| Left 4 Dead | 抱著瓦斯桶不能開槍，主攻擊鍵丟出去，丟完馬上換回槍（[Gas can](https://left4dead.fandom.com/wiki/Gas_can)、[Prima 指南](https://primagames.com/eguides/left-4-dead-2-eguide/essentials/weapons-and-equipment/explosive-objects-carry-only)） | 丟完東西自己回到槍 |
| Postal 2 | 滾輪換武器、有一顆固定的空手鍵（[按鍵表](https://www.magicgameworld.com/postal-2-pc-keyboard-controls-guide/)） | 滾輪只在武器之間輪，空手是另一顆鍵 |
| Deus Ex: Human Revolution | R 換彈、H 收槍（[按鍵表](https://www.supercheats.com/guides/deus-ex-human-revolution/game-controls)） | R 和 H |
| Garry's Mod（Source） | 彈道從手上模型的槍口畫出來，落點用鏡頭中央算（[GetTracerOrigin](https://wiki.facepunch.com/gmod/WEAPON:GetTracerOrigin)） | 準星算落點、槍口畫彈道 |

## 子彈（`weapons.js` 的 `#solidHit`、`#wallAt`、`#fly`）

- 落點從鏡頭正中央算。分行本體用建好的碰撞格子，鐵門、自動門、紅龍柱、桌上小物這些會動的，另外對畫面上的模型打一條線。
- 玻璃第一槍打裂，裂開的地方第二槍才穿。
- 彈道線從槍口出來。槍口比眼睛低，中間卡到櫃檯邊緣時先彎到視線上再過去，不會畫穿櫃檯。
- 子彈只算畫面上看得到的面：單面的牌子從背後穿過去，丟出去的東西照樣兩面都擋（`world.js` 的 `segment(…, seen)`）。
- 會動的東西不進固定碰撞（門、珮珮姐的椅子），子彈照它現在的位置算。新做會動的家具要加進 `world.js` 的 `skip`。
- 一片玻璃有正反兩面：正面打裂了，40 公分內的背面算同一片。
- 射程（`reach`）只管打不打得到人，子彈一律飛 40 公尺，彈孔落在後面的東西上。馬路對面超出碰撞範圍，照模型本身算（`world.out`）。
- `weapon-fx.js`：木頭噴木屑、牆噴粉、金屬噴火星、玻璃裂一片，各有自己的彈孔。遠的打大一點。打到人時準星閃一個叉。
- 打不下去的人剛好走過準星，那一發會偏開。準星在他身上停超過 0.6 秒，或他就站在你窗口前面，才會卡彈並寫「這位不能打」。

## 動作（`weapon-rig.js`）

手長在武器上，不會跟握把分家。手上的東西畫在最近的一小段深度裡，貼著柱子也不會被切掉。

| | 手槍 | 霰彈槍 |
|---|---|---|
| 拔出來 | 0.24 秒 | 0.36 秒 |
| 開火 | 滑套後退、退一枚 50 元，0.3 秒落地 | 0.6 秒後拉護木 |
| 換彈 | 0 秒退紙捲、0.65 秒裝新的（這一刻才算補滿）、1.4 秒拉滑套 | 一次塞一顆桂圓乾，塞一顆算一顆，裝到一半可以直接開火，最後拉護木 |

模型都是程式捏的（`weapon-models.js`）：綠色槍身、桂圓徽章、財產標籤，不照任何真實廠牌。

## 怎麼驗

```sh
node tools/right-hand-test.mjs [網址]    # ONLY=click,keys,lose,hold,phone
node tools/restart-test.mjs [網址]       # 連開四班，武器和手都要乾淨
```

## 櫃檯的三個動作（`src/game/desk-feel.js`）

規則還是在 `shift.js`，這個檔只決定「什麼時候算」，以及手、聲音、震動怎麼配。

| 動作 | 怎麼做 | 參考 |
|---|---|---|
| 蓋章 | 0.17 秒落到紙上：聲音、印記、手機震動在同一格。壓住 0.25 秒，抬手才進下一步。鏡頭等印記看得到再轉走 | 《Papers, Please》：蓋章聲要有「定案」的份量 |
| 點鈔 | 鈔票一張張過、數字往上跑，0.75 秒停下來嗶一聲才算。有偽鈔跑到一半卡住。按住不放越抖越兇，1.1 秒噴錢 | 真的點鈔機；沒查到同類遊戲的設計資料 |
| 丟東西 | 手上有東西時，會被打到的人頭上有圈；沒對到人只留小點 | Fortnite 的落點標記。我們有自動瞄準，畫拋物線會跟真的飛法不一樣，所以只標人 |

- 動作還在演的時候，`desk.busy` 是真的，再按一次不算；章已經落下、手還沒收完時再按，會直接做下一件事，不用等。
- 手機震動用 `navigator.vibrate`，iPhone 的 Safari 不支援，會自動略過。
- 圈和真的丟用同一個 `shift.throwTarget()`，要改瞄準只改那裡。
