# 對手戲劇本

劇本在 `src/data/scenes/<id>.json`。這個資料夾裡的 `<id>.md` 是排成好讀版面的同一份內容，由工具產生，要改請改 JSON。

```sh
node tools/check-scenes.mjs          # 檢查全部
node tools/check-scenes.mjs mule_1   # 只看一段
node tools/check-scenes.mjs --docs   # 檢查，並重新產生這裡的 .md 和下面的旗標表
```

檢查的項目：

- 基本：必要欄位、每條路都走得到結尾、沒有孤兒節點、不繞圈、每條路 2～6 次選擇、一句 28 字以內（長篇 45）、選項 10 字以內、語音 key 不重複、同一個人跨段聲音一樣、情緒和動作是遊戲裡真的有的、每條路至少有一次壓低聲音。
- 你先開口：`start` 沒有台詞、直接 2～3 個開場選項，或只有一句你講的話（用 `to` 接下一個節點）。跟同事演的、有來電的可以由別人先講，最多一句。
- 來回要快：同一個人最多連講 2 句，全部是 15 字內的怒吼可以 3 句。喘息用的 8 段只提醒。
- 收場比例（全部加總）：還在火大、得意或直接開打 ≥55%；`win_` ≥20%；服軟或溫馨 ≤25%。算法是看 outcome 開頭，沒有的話看對方最後一句的 `mood`。
- 錄音：唸的字改了就要換新 id。`--voice` 列出每段沿用、重錄、新錄幾句；基準是 `RECORDED` 那個 commit。

估計秒數不在 25～80 只提醒，不算錯。

## 寫奧客的原則

- 他是真的壞：有心機、會說謊、占便宜、拿權勢壓人。笑點在他的歪理和銀行流程的荒謬，不拿族群、性別、長相、病痛當笑點，也不笑受害者、長輩、移工。
- 你嘴贏他，他是惱羞成怒，不是懂了。每段留一條比較難找的路讓他當眾出糗（節點通常叫 `shame`），走的時候照樣撂狠話。
- 襄理道歉的方式每段換一種，蛋捲整套最多 5 段。`war_` 的打法跟著角色的道具走。

## 約定裡沒寫、劇本有用到的

| 欄位 | 意思 |
|---|---|
| `cast.phone`、`cast.crowd` | 電話裡的人、插話的客人，各自有名字、聲音、角色設定。有 `look` 的表示人會真的出現在大廳（例：媽寶的媽的兒子） |
| `cast.crowd.under` | `true`：人在櫃檯底下看不到，聲音和對話框從檯面下面出來（[豬公](piggy.md)的小朋友） |
| `cast.npc.safe` | `true`：長輩、帶小孩的客人，武器打不到、警察不找。名字裡有老師、阿嬤、阿伯的本來就是 |
| `kind` | `nice` 是正向劇本：收場不算進奧客的比例，另外統計；`scene-plan.json` 會帶出這個欄位給排程用 |
| `starts` | 依旗標換開場：`[["ama_hit", "hurt"], ["ama_cold", "cold"]]`，由上往下第一個有的就從那個節點開始，都沒有就用 `start` |
| `boss` | `true`：這一段襄理有戲（從背後比手勢、走過來插嘴），他請假或不在辦公室就先不演 |
| `seat` | `true`（只能配 `with: peipei`）：珮珮姐留在自己的座位上演，你在旁邊看 |
| `side` | `left`（只能配 `with: boss`）：襄理站在你和珮珮姐中間，兩個人都有台詞時鏡頭不用整個轉過去 |
| `gloss` | 台語句的台語原文，畫面上用小字放在台詞下面。台語句三個欄位一起寫：`text` 是國語（大字，口氣要留住，恁爸寫「老子」）、`say` 是實際唸的台語、`gloss` 跟 `say` 同樣的字。歹勢、免驚這種大家都懂的直接寫在 `text` |
| `end.set` | 收場時記住的旗標，給之後的劇本用 `needs` 接 |
| `slot` | `closing` 只排在打烊前最後一位；`lunch` 在午休、休息室裡演 |
| `with` | 對手是同事（`boss`、`peipei`），不是客人，所以沒有 `cast.npc` |
| `cast.npc.staff` | `true` 表示對手是新進行員：站在櫃檯裡你的左手邊，不是窗口的客人；窗口外的客人寫在 `cast.crowd` |
| `set` 的格式 | 只能是旗標名稱（小寫英文、數字、底線）。怎麼唸寫在 `how` |
| `todo` | 銀行流程還沒跟真櫃員確認的地方 |
| `outcome` 開頭 | `stay_` 留在窗口繼續辦業務；`wait_` 回去坐著等；`left_` 直接離開；`win_` 他贏了，得意地走；`war_` 戲一結束就衝過來打你；`back_` 之後會再回來 |
| `paper` | 收場放下班日報哪一格：`caught` 攔下詐騙、`with` 陪了、`helped` 幫忙、`done` 辦好、`kind_to_me` 他對你好（放「今天對你好的人」）、`both` 你陪了他他也對你好、`none` 都不是。`kind` 是 `nice` 的每個收場都要寫；其他的沒寫就看 `outcome` 後半段（`game/endings.js` 的 `paperOf`） |
| `tone` | `polite` 客氣、`warm` 真心、`deadpan` 面無表情、`snarky` 嗆、`blunt` 直接 |

`act` 用 `src/characters/moves.js` 的動作名或 `performance.js` 的手勢名。約定範例裡的 `point` 沒有這個名字，指人請用 `jab`。奧客發飆的動作只給 `npc` 用：`slam`、`sweep`、`climb`、`charge`、`grab_tie`、`throw_at_you`、`spit_word`、`lie_down`、`call_crowd`。

動作和道具（選填，全部種類見 `docs/anim/README.md`、`src/scene-play/stagecraft.js` 開頭）：句子加 `"fx": "cash:18"`（可以是陣列；換人做寫 `boss.enter`、`npc.drop:mouse`）、`"prop": "leek"`（從這句開始拿在手上，`""` 是放下）；一進場就拿著寫在 `cast.npc.prop`；`end.gloat` 指定贏了怎麼得意。欄位統一用 `node tools/set-fx.mjs` 加，不要手改，它會確認台詞沒被動到。

正向劇本加的演出：

| `fx` | 演什麼 |
|---|---|
| `boss.sign:money` | 襄理繞到客人背後比手勢：`money` 搓手指、`six` 比六、`cut` 抹脖子、`pray` 拜託、`ceiling` 假裝看天花板。客人看不到，你看得到 |
| `mob:9` | 大廳補到有幾位在等 |
| `bun`、`unbun` | 珮珮姐綁頭髮、拆下來 |
| `rush:9` | 珮珮姐清掉幾位：叫號連跳、印章連聲、客人走到 2 號、笑著離開；插話的那一位留到最後，自己走過來。到 `unbun` 才停 |
| `crowd.bows` | 旁邊那位轉過來對你鞠躬 |
| `npc.away` | 窗口的客人自己走去重抽號碼牌，旁邊那位（`cast.crowd`）站到正中間 |
| `lobby`、`lone` | 看一眼大廳；還在等的人都回家了 |
| `off:peipei` | 襄理走回辦公室，剩下的戲跟珮珮姐演 |
| `book` | 刷存摺：鏡頭低頭看桌上那本，存摺機響 |
| `rise:piggy`、`count` | 豬公從櫃檯外面慢慢升上來；硬幣倒進點鈔機 |

## 全部劇本

### 故事線

| 線 | 順序 | 跟別人怎麼撞在一起 |
|---|---|---|
| 車手 | [超不會演的車手](mule_1.md) → [紙條背面](mule_2.md) → [大哥自己來了](mule_3.md) → [裝潢哪裡](mule_4.md) | 大哥到場時，阿豪認出他就是叫自己去柬埔寨的人 |
| 阿豪和他媽 | [這張面就是證件](hao_1.md) → [阿豪的媽媽](hao_2.md) → [來應徵警衛](hao_3.md) | 他媽媽的老闆，就是拖薪轉的那位 |
| 幣圈小宇 | [阿嬤幣](yu_1.md) → [阿嬤本人](yu_2.md) → [坐隔壁的新人](yu_3.md) | 阿嬤就是「我家己的錢」那位；上班第一個客人是慣老闆 |
| 拖薪轉的老闆 | [我們就像一個大家庭](pay_1.md) → [進來了沒](pay_2.md) → [薪水的 root cause](pay_3.md) → [全家到齊](pay_4.md) | 工程師是他的員工；最後由阿豪的媽媽帶頭 |
| 襄理的電話 | [說我不在](lin_1.md) → [三十七號](lin_2.md) → [選哪一首](lin_3.md) → [大廳決賽](lin_4.md) | 台南人在決賽現場；珮珮姐早就知道金庫裡是誰在唱（差一塊錢） |
| 五號那筆 | [五號那筆](last_one.md) → [我帶菜](memo_2.md) | 隔一班之後再出現 |

### 角色交會（兩個人都見過才會出現）

- [要看得到媽媽的窗戶](x_mama_house.md)：需要 `mama_met`、`realtor_met`
- [你先聽我講](x_pitch.md)：需要 `mlm_met`、`trainer_met`
- [他給我喝這個](x_sugar.md)：需要 `taipei_met`、`tainan_met`

### 正向的（`kind: nice`）

奧客照樣兇，這些是中間喘口氣的人。好笑靠人的個性和銀行流程，一段最多一個會讓人鼻酸的瞬間，下一句就要好笑地收掉。玩家一樣可以很白目，對方第一次會先替你找理由（「你是不是太累了」）。

- [我幫你罵](angel_shield.md)：早餐店大姐看不下去，替你罵奧客
- [第一份薪水](first_pay.md)：新鮮人來問理財，襄理在背後比手勢
- [老師有備而來](teacher_notes.md)：退休老師帶手寫筆記，給你打分數
- [那五題](thank_back.md)、[他說他換號碼了](thank_back_2.md)：「我家己的錢」和「我現在不方便接電話」的兩位回來道謝，開場看你上次怎麼對他們
- [豬公](piggy.md)：看不到人，只有一隻豬公升上來
- [迴光返照](peipei_ace.md)：珮珮姐兩分鐘清掉整排人
- [那張是我蓋的](peipei_cover.md)：珮珮姐幫你頂客訴，死不承認
- [共同帳戶](couple.md)：新婚第三天的夫妻
- [穿拖鞋的大哥](slippers.md)：襄理以貌取人，結果他是最大的客戶
- [最後一位](last_smile.md)：打烊前的花店老闆，換他聽你講
- [他都拿兩顆糖](dad_book.md)：來辦爸爸的遺產，你記得他爸爸
- [我來送芭樂](guava.md)：阿嬤有一封信不敢看，冰了三天
- [他每天問我吃飽了沒](same_fiance.md)：要匯三十萬給未婚夫，後面排隊的小姐也有同一個

### 安靜的

也都標了 `kind: nice`。


- [五號那筆](last_one.md)
- [我帶菜](memo_2.md)
- [差一塊錢](peipei_lunch.md)
- [我明天也有事要辦](regular_grandma.md)
- [我現在不方便接電話](widow_phone.md)
- [下一位](nurse_sleep.md)

### 單段奧客

[我家己的錢](ama_300k.md)、[我當兵的時候](army.md)、[寶寶有喜歡](baby.md)、[提款卡的 root cause](engineer_8d.md)、[台灣很不 international](fake_abc.md)、[比台灣人還台灣人](foreigner.md)、[你知道我是誰嗎](know_who_i_am.md)、[他會怕生](mama_boy.md)、[我不是直銷喔](mlm.md)、[這個金庫很不錯](realtor.md)、[你們的水好悲傷](tainan.md)、[我是不是過橋了](taipei.md)、[檢查你的台灣價值](taiwan_check.md)、[都是政府害的](taxi.md)、[三太子說不行](temple.md)、[我現在就發脆](threads.md)、[你的存款核心很弱](trainer.md)、[牠的存款比你多](vip_dog.md)、[手續費可以用限動抵嗎](wanghong.md)

<!-- 自動 -->
### 排程要看的

沒有列出來的都是單段、不用等旗標、隨時可以排。

| 劇本 | 種類 | 線 | 要等的旗標 | weight | 什麼時候、跟誰 | 收場後接 |
|---|---|---|---|---|---|---|
| [hao_1](hao_1.md) 這張面就是證件 |  | hao |  | 2 |  | [hao_2](hao_2.md)，260 秒後 |
| [hao_2](hao_2.md) 阿豪的媽媽 |  | hao | `hao_met` | 3 |  |  |
| [hao_3](hao_3.md) 來應徵警衛 |  | hao | `hao_2_done` | 2 |  |  |
| [lin_1](lin_1.md) 說我不在 |  | lin |  | 2 | with boss | [lin_2](lin_2.md)，260 秒後 |
| [lin_2](lin_2.md) 三十七號 |  | lin | `lin_met` | 3 | with boss | [lin_3](lin_3.md)，260 秒後 |
| [lin_3](lin_3.md) 選哪一首 |  | lin | `lin_2_done` | 3 | with boss |  |
| [lin_4](lin_4.md) 大廳決賽 |  | lin | `lin_3_done` | 4 | with boss |  |
| [last_one](last_one.md) 五號那筆 | 正向 | memo |  | 1 | slot closing |  |
| [memo_2](memo_2.md) 我帶菜 | 正向 | memo | `memo_sent` | 3 | slot closing |  |
| [mule_1](mule_1.md) 超不會演的車手 |  | mule |  | 1 |  | [mule_2](mule_2.md)，240 秒後 |
| [mule_2](mule_2.md) 紙條背面 |  | mule | `mule_met` | 3 |  | [mule_3](mule_3.md)，300 秒後 |
| [mule_3](mule_3.md) 大哥自己來了 |  | mule | `mule_2_done` | 3 |  |  |
| [mule_4](mule_4.md) 裝潢哪裡 |  | mule | `mule_3_done` | 3 |  |  |
| [pay_1](pay_1.md) 我們就像一個大家庭 |  | payroll |  | 2 |  | [pay_2](pay_2.md)，200 秒後 |
| [pay_2](pay_2.md) 進來了沒 |  | payroll | `pay_met` | 3 |  | [pay_3](pay_3.md)，200 秒後 |
| [pay_3](pay_3.md) 薪水的 root cause |  | payroll | `pay_2_done` | 3 |  | [pay_4](pay_4.md)，180 秒後 |
| [pay_4](pay_4.md) 全家到齊 |  | payroll | `pay_3_done` | 4 |  |  |
| [yu_1](yu_1.md) 阿嬤幣 |  | yu |  | 2 |  | [yu_2](yu_2.md)，240 秒後 |
| [yu_2](yu_2.md) 阿嬤本人 |  | yu | `yu_met` | 3 |  |  |
| [yu_3](yu_3.md) 坐隔壁的新人 |  | yu | `yu_2_done` | 3 |  |  |
| [angel_shield](angel_shield.md) 我幫你罵 | 正向 |  |  | 3 |  |  |
| [couple](couple.md) 共同帳戶 | 正向 |  |  | 2 |  |  |
| [dad_book](dad_book.md) 他都拿兩顆糖 | 正向 |  |  | 3 |  |  |
| [first_pay](first_pay.md) 第一份薪水 | 正向 |  |  | 3 |  |  |
| [guava](guava.md) 我來送芭樂 | 正向 |  |  | 3 |  |  |
| [last_smile](last_smile.md) 最後一位 | 正向 |  |  | 2 | slot closing |  |
| [nurse_sleep](nurse_sleep.md) 下一位 | 正向 |  |  | 2 |  |  |
| [peipei_ace](peipei_ace.md) 迴光返照 | 正向 |  |  | 3 | with peipei |  |
| [peipei_cover](peipei_cover.md) 那張是我蓋的 | 正向 |  |  | 2 | with boss |  |
| [peipei_lunch](peipei_lunch.md) 差一塊錢 | 正向 |  |  | 2 | slot lunch、with peipei |  |
| [piggy](piggy.md) 豬公 | 正向 |  |  | 3 |  |  |
| [regular_grandma](regular_grandma.md) 我明天也有事要辦 | 正向 |  |  | 2 |  |  |
| [same_fiance](same_fiance.md) 他每天問我吃飽了沒 | 正向 |  |  | 3 |  |  |
| [slippers](slippers.md) 穿拖鞋的大哥 | 正向 |  |  | 3 |  |  |
| [teacher_notes](teacher_notes.md) 老師有備而來 | 正向 |  |  | 2 |  |  |
| [widow_phone](widow_phone.md) 我現在不方便接電話 | 正向 |  |  | 2 |  |  |
| [thank_back](thank_back.md) 那五題 | 正向 |  | `ama_met` | 3 |  |  |
| [thank_back_2](thank_back_2.md) 他說他換號碼了 | 正向 |  | `widow_met` | 3 |  |  |
| [x_mama_house](x_mama_house.md) 要看得到媽媽的窗戶 |  |  | `mama_met`、`realtor_met` | 2 |  |  |
| [x_pitch](x_pitch.md) 你先聽我講 |  |  | `mlm_met`、`trainer_met` | 2 |  |  |
| [x_sugar](x_sugar.md) 他給我喝這個 |  |  | `taipei_met`、`tainan_met` | 2 |  |  |

### 旗標流向

| 旗標 | 誰設（哪種收場） | 誰用 |
|---|---|---|
| `ama_cold` | [ama_300k](ama_300k.md)（`boss`、`mum`、`leave`） | [thank_back](thank_back.md) |
| `ama_hit` | [ama_300k](ama_300k.md)（`hit`） | [thank_back](thank_back.md) |
| `ama_met` | [ama_300k](ama_300k.md)（每種收場都設，含被打和你走掉） | [thank_back](thank_back.md) |
| `hao_2_done` | [hao_2](hao_2.md)（每種收場都設，含被打和你走掉） | [hao_3](hao_3.md) |
| `hao_met` | [hao_1](hao_1.md)（每種收場都設，含被打和你走掉） | [hao_2](hao_2.md) |
| `lin_2_done` | [lin_2](lin_2.md)（每種收場都設，含被打和你走掉） | [lin_3](lin_3.md) |
| `lin_3_done` | [lin_3](lin_3.md)（每種收場都設，含被打和你走掉） | [lin_4](lin_4.md) |
| `lin_met` | [lin_1](lin_1.md)（每種收場都設，含被打和你走掉） | [lin_2](lin_2.md) |
| `mama_met` | [mama_boy](mama_boy.md)（每種收場都設，含被打和你走掉） | [x_mama_house](x_mama_house.md) |
| `memo_sent` | [last_one](last_one.md)（`send`、`win`、`fight`、`type`） | [memo_2](memo_2.md) |
| `mlm_met` | [mlm](mlm.md)（每種收場都設，含被打和你走掉） | [x_pitch](x_pitch.md) |
| `mule_2_done` | [mule_2](mule_2.md)（每種收場都設，含被打和你走掉） | [mule_3](mule_3.md) |
| `mule_3_done` | [mule_3](mule_3.md)（每種收場都設，含被打和你走掉） | [mule_4](mule_4.md) |
| `mule_met` | [mule_1](mule_1.md)（每種收場都設，含被打和你走掉） | [mule_2](mule_2.md) |
| `pay_2_done` | [pay_2](pay_2.md)（每種收場都設，含被打和你走掉） | [pay_3](pay_3.md) |
| `pay_3_done` | [pay_3](pay_3.md)（每種收場都設，含被打和你走掉） | [pay_4](pay_4.md) |
| `pay_met` | [pay_1](pay_1.md)（每種收場都設，含被打和你走掉） | [pay_2](pay_2.md) |
| `realtor_met` | [realtor](realtor.md)（每種收場都設，含被打和你走掉） | [x_mama_house](x_mama_house.md) |
| `tainan_met` | [tainan](tainan.md)（每種收場都設，含被打和你走掉） | [x_sugar](x_sugar.md) |
| `taipei_met` | [taipei](taipei.md)（每種收場都設，含被打和你走掉） | [x_sugar](x_sugar.md) |
| `trainer_met` | [trainer](trainer.md)（每種收場都設，含被打和你走掉） | [x_pitch](x_pitch.md) |
| `widow_hit` | [widow_phone](widow_phone.md)（`hit`） | [thank_back_2](thank_back_2.md) |
| `widow_met` | [widow_phone](widow_phone.md)（每種收場都設，含被打和你走掉） | [thank_back_2](thank_back_2.md) |
| `yu_2_done` | [yu_2](yu_2.md)（每種收場都設，含被打和你走掉） | [yu_3](yu_3.md) |
| `yu_met` | [yu_1](yu_1.md)（每種收場都設，含被打和你走掉） | [yu_2](yu_2.md) |
| `check_grudge` | [taiwan_check](taiwan_check.md)（`battle`、`penalty`、`gift`、`bosspay`、`invoice`、`choke`、`reject`、`hit`、`leave`） | 目前沒有劇本用到 |
| `hao_guard` | [hao_3](hao_3.md)（`callma`、`hired`） | 目前沒有劇本用到 |
| `hao_hero` | [mule_3](mule_3.md)（`chase`、`brawl`） | 目前沒有劇本用到 |
| `haoma_payroll` | [hao_2](hao_2.md)（`war`、`five`、`dock`） | 目前沒有劇本用到 |
| `know_118_friend` | [know_who_i_am](know_who_i_am.md)（`shame`） | 目前沒有劇本用到 |
| `know_grudge` | [know_who_i_am](know_who_i_am.md)（`sorry`、`tie`、`water`、`back`、`hit`、`leave`） | 目前沒有劇本用到 |
| `lin_clue` | [lin_1](lin_1.md)（`num`） | 目前沒有劇本用到 |
| `lin_done` | [lin_4](lin_4.md)（`wrong`、`chorus`、`sell`、`leave`） | 目前沒有劇本用到 |
| `lin_song` | [lin_3](lin_3.md)（`creative`、`yes`） | 目前沒有劇本用到 |
| `mama_soft` | [mama_boy](mama_boy.md)（`proud`） | 目前沒有劇本用到 |
| `memo_dad` | [last_one](last_one.md)（`win`） | 目前沒有劇本用到 |
| `mule_named` | [mule_1](mule_1.md)（`name`） | 目前沒有劇本用到 |
| `mule_trust` | [mule_1](mule_1.md)（`door`、`learn`、`think`）、[mule_2](mule_2.md)（`eat`） | 目前沒有劇本用到 |
| `payroll_won` | [pay_4](pay_4.md)（`cookie`、`stamp`、`chase`） | 目前沒有劇本用到 |
| `peipei_coin` | [peipei_lunch](peipei_lunch.md)（`found`、`song`） | 目前沒有劇本用到 |
| `reels_grudge` | [wanghong](wanghong.md)（`egg`、`viral`、`bosscam`、`live`、`change`、`loud`、`light`、`hit`、`leave`） | 目前沒有劇本用到 |
| `yu_colleague` | [yu_3](yu_3.md)（`calc`、`scream`、`mum`） | 目前沒有劇本用到 |
| `yu_job` | [yu_2](yu_2.md)（`boss`、`thirty`） | 目前沒有劇本用到 |
<!-- 自動 -->

不講話通常會走到 `mum` 這個節點，每一段都有自己的沉默收場。

## 參考

- GTA、Red Dead 的陌生人事件：一段有頭有尾，結局留一條線，之後會再遇到。
- Oxenfree、Firewatch：不講話是一種回答，每個人對沉默的反應都不一樣。
- 使用者給的 23 個奧客範例：開場荒唐，越講越誇張，停一下，自己拆穿自己。
