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
| `slot: "closing"` | 只適合排在打烊前最後一位 |
| `todo` | 銀行流程還沒跟真櫃員確認的地方 |
| `outcome` 開頭 | `stay_` 留在窗口繼續辦業務；`wait_` 回去坐著等；`left_` 直接離開 |
| `tone` | `polite` 客氣、`warm` 真心、`deadpan` 面無表情、`snarky` 嗆、`blunt` 直接 |

`act` 用 `src/characters/moves.js` 的動作名或 `performance.js` 的手勢名。約定範例裡的 `point` 沒有這個名字，指人請用 `jab`。

## 參考

- GTA、Red Dead 的陌生人事件：一段有頭有尾，結局留一條線，之後會再遇到。
- Oxenfree、Firewatch：不講話是一種回答，每個人對沉默的反應都不一樣。
- 使用者給的 23 個奧客範例：開場荒唐，越講越誇張，停一下，自己拆穿自己。
