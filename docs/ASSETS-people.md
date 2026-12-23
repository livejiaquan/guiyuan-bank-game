# people 線用到的素材

這條線（人物、走路、手上的東西）**沒有用任何外部素材檔**。沒有下載的模型、貼圖、字型或聲音。

- 人物模型：程式產生（`src/characters/model.js`、`head.js`）。
- 臉、布料花樣、制服印字、存摺／證件／憑條／鈔票的圖：全部在執行時用 canvas 畫出來（`src/characters/atlas.js`、`faces.js`、`src/game/props.js`）。
- 文字用系統字型（Noto Sans TC／PingFang TC／微軟正黑體），沒有內嵌字型檔。

## 畫面上出現的名稱與圖樣

都是虛構的，沒有用真實銀行、品牌或政府文件的名稱、標誌、版面：

| 東西 | 寫了什麼 | 說明 |
|---|---|---|
| 外送制服、保溫箱 | 「快腿外送」 | 虛構品牌 |
| 學生運動外套 | 「桂圓高中」 | 虛構學校 |
| 巡守背心 | 「守望相助」 | 通用字樣 |
| 存摺、憑條、號碼牌 | 「桂圓銀行」＋桂圓吉祥物 | 遊戲裡的虛構銀行 |
| 身分證、健保卡 | 「國民身分證／健康保險卡・遊戲道具」，壓「遊戲道具 SAMPLE」浮水印 | 姓名、號碼都是編的，號碼格式故意不對（`GY00000000`、`0000 0000 0000`），沒有國徽、國旗 |
| 鈔票 | 「桂圓銀行 玩具鈔 1000」「遊戲道具・非真鈔」＋桂圓吉祥物 | 沒有真鈔的人像、圖樣、防偽設計 |

## 評估過但沒有採用的 CC0 模型

只看了介紹頁，沒有下載、沒有放進 repo。

| 素材 | 授權 | 網址 | 沒採用的原因 |
|---|---|---|---|
| Kenney Mini Characters | CC0 | https://kenney.nl/assets/mini-characters | 造型是通用小人，做不出台灣銀行裡的阿嬤、阿北、外送員；現有 45 個程式動作、臉部表情和嘴型都要重接 |
| Kenney Blocky Characters | CC0 | https://kenney.nl/assets/blocky-characters | 方塊風格，跟場景不搭 |
| Quaternius Universal Base Characters | CC0 | https://quaternius.com/packs/universalbasecharacters.html | 介紹頁寫平均 13k 三角形一個人，大廳十幾個人手機吃不消；還要多載 glTF 載入器 |

## 參考（只看、沒有放進來）

- Schedule I 的 Steam 商店截圖：大頭、大眼、手腳一根到底的比例。https://store.steampowered.com/app/3164500/
- TCG Card Shop Simulator 的 Steam 商店截圖：寫實路人，對照後決定不走這個方向。https://store.steampowered.com/app/3070070/
