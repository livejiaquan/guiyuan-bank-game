# 對手戲劇本

劇本在 `src/data/scenes/<id>.json`。這個資料夾裡的 `<id>.md` 是排成好讀版面的同一份內容，由工具產生，要改請改 JSON。

```sh
node tools/check-scenes.mjs          # 檢查全部
node tools/check-scenes.mjs mule_1   # 只看一段
node tools/check-scenes.mjs --docs   # 檢查，並重新產生這裡的 .md
```

檢查的項目：必要欄位、每條路都走得到結尾、沒有孤兒節點、不繞圈、每條路 2～4 次選擇、一句 28 字以內（長篇 45）、選項 10 字以內、語音 key 不重複、同一個人跨段聲音一樣、情緒和動作是遊戲裡真的有的、每條路至少有一次壓低聲音。估計秒數不在 45～90 只提醒，不算錯。

## 約定裡沒寫、劇本有用到的

| 欄位 | 意思 |
|---|---|
| `cast.phone`、`cast.crowd` | 電話裡的人、插話的客人，各自有名字、聲音、角色設定。有 `look` 的表示人會真的出現在大廳（例：媽寶的媽的兒子） |
| `end.set` | 收場時記住的旗標，給之後的劇本用 `needs` 接 |
| `slot` | `closing` 只排在打烊前最後一位；`lunch` 在午休、休息室裡演 |
| `with` | 對手是同事（`boss`、`peipei`），不是客人，所以沒有 `cast.npc` |
| `todo` | 銀行流程還沒跟真櫃員確認的地方 |
| `outcome` 開頭 | `stay_` 留在窗口繼續辦業務；`wait_` 回去坐著等；`left_` 直接離開 |
| `tone` | `polite` 客氣、`warm` 真心、`deadpan` 面無表情、`snarky` 嗆、`blunt` 直接 |

`act` 用 `src/characters/moves.js` 的動作名或 `performance.js` 的手勢名。約定範例裡的 `point` 沒有這個名字，指人請用 `jab`。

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

### 安靜的

- [五號那筆](last_one.md)
- [我帶菜](memo_2.md)
- [差一塊錢](peipei_lunch.md)
- [我明天也有事要辦](regular_grandma.md)
- [我現在不方便接電話](widow_phone.md)
- [下一位](nurse_sleep.md)

### 單段奧客

[我家己的錢](ama_300k.md)、[我當兵的時候](army.md)、[寶寶有喜歡](baby.md)、[提款卡的 root cause](engineer_8d.md)、[台灣很不 international](fake_abc.md)、[比台灣人還台灣人](foreigner.md)、[你知道我是誰嗎](know_who_i_am.md)、[他會怕生](mama_boy.md)、[我不是直銷喔](mlm.md)、[這個金庫很不錯](realtor.md)、[你們的水好悲傷](tainan.md)、[我是不是過橋了](taipei.md)、[檢查你的台灣價值](taiwan_check.md)、[都是政府害的](taxi.md)、[三太子說不行](temple.md)、[我現在就發脆](threads.md)、[你的存款核心很弱](trainer.md)、[牠的存款比你多](vip_dog.md)、[手續費可以用限動抵嗎](wanghong.md)

### 旗標

有劇本在等的：`hao_2_done`、`hao_met`、`lin_2_done`、`lin_3_done`、`lin_met`、`mama_met`、`memo_sent`、`mlm_met`、`mule_2_done`、`mule_3_done`、`mule_met`、`pay_2_done`、`pay_3_done`、`pay_met`、`realtor_met`、`tainan_met`、`taipei_met`、`trainer_met`、`yu_2_done`、`yu_met`。

還沒有人用、可以拿去接結局的：`hao_guard`、`hao_hero`、`haoma_payroll`、`know_118_friend`、`lin_clue`、`lin_done`、`lin_song`、`mama_soft`、`memo_dad`、`mule_named`、`mule_trust`、`payroll_won`、`peipei_coin`、`yu_colleague`、`yu_job`。

不講話通常會走到 `mum` 這個節點，每一段都有自己的沉默收場。

## 參考

- GTA、Red Dead 的陌生人事件：一段有頭有尾，結局留一條線，之後會再遇到。
- Oxenfree、Firewatch：不講話是一種回答，每個人對沉默的反應都不一樣。
- 使用者給的 23 個奧客範例：開場荒唐，越講越誇張，停一下，自己拆穿自己。
