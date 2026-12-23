# 素材來源（bank 線：場景、燈光、材質）

這條線沒有用任何外部素材檔。貼圖、告示、模型全部是程式畫出來或用基本幾何拼的，repo 裡沒有新增圖片或模型檔。

| 東西 | 做法 | 在哪 |
|---|---|---|
| 石英磚地板、礦纖天花板、燈板、胡桃木皮、沙發布、烤漆玻璃 | Canvas 2D 畫的 | `src/scene/surfaces.js` |
| 地板和牆面的明暗、接觸陰影 | 開場時依家具位置和燈位畫成貼圖 | `src/scene/surfaces.js`（`bakeFloor`、`bakeWall`、`bakeCeiling`） |
| 環境反射 | 自己搭的簡化分行，用 three.js 的 PMREM 轉 | `src/scene/lighting.js` |
| 紅龍柱、帶子 | three.js 基本幾何；尺寸參考市售規格 | `src/scene/stanchions.js` |
| 告示、貼紙、號碼燈、白板 | Canvas 2D 畫的，文字自己寫 | `src/scene/dressing.js` |
| 桌上和大廳的小東西 | three.js 基本幾何 | `src/scene/dressing.js` |

## 只拿來看、沒有放進 repo 的參考

格局、設備和尺寸參考了下面這些公開頁面的照片與規格，沒有下載進 repo，也沒有照抄任何一家銀行的商標、配色或制服。

- 伸縮帶欄柱規格與擺法：https://minico.tw/pages/stanchionguide
- 分行營業廳照片（新聞）：https://www.nownews.com/news/5132272
- 分行營業廳照片（新聞）：https://ec.ltn.com.tw/article/breakingnews/3431222
- 臨櫃辦理流程圖文（部落格，看門口、櫃檯、等候區的樣子）：https://blog.gtwang.org/life/bank-of-taiwan-inter-bank-fund-money-transfer-tutorial/
- 分行室內設計專欄：https://hhh.com.tw/columns/detail/4089
