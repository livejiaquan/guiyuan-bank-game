# UI 用到的字型和圖片（uiux 線）

這一輪 UI 改版**沒有加任何外部字型或圖片檔**，也沒有加新的執行期套件。

| 項目 | 怎麼做的 | 來源／授權 |
|---|---|---|
| 字型（黑體） | 用玩家裝置上的系統字：PingFang TC、Noto Sans TC、Noto Sans CJK TC、Microsoft JhengHei | 不隨遊戲散布 |
| 字型（明體，表單標題） | 系統字：Songti TC、Noto Serif TC、Noto Serif CJK TC、PMingLiU | 不隨遊戲散布 |
| 字型（等寬，數字） | 系統字：SFMono、JetBrains Mono、Menlo、Consolas、Noto Sans Mono CJK TC | 不隨遊戲散布 |
| 號碼牌鋸齒邊、叫號燈點陣、便利貼、印章、迴紋針、存摺格線 | 全部用 CSS 畫（gradient、mask、border） | 自製 |
| 號碼牌步驟上的小圖示 | 原本就在 `src/ui/hud.js` 裡的手寫 SVG，這一輪沒有新增 | 自製 |
| 「存成圖片」的日報 | 執行時用 canvas 畫，監視器畫面是遊戲自己截的 | 自製 |

注意：系統沒有明體的裝置（部分 Android）會退回預設襯線字或黑體，版面不會壞，只是標題的味道不一樣。

之後如果要加字型或圖片，只用 CC0 或 OFL，並在這張表補上檔名、來源網址、授權。
