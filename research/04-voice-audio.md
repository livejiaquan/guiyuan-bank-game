# 04 台灣風味聲音與語音模型調查

> 查證日期：2026-12-21。價格多來自 2026 年 11–12 月的二手整理頁面轉述官方價格（已逐項標示來源性質），正式採購前必須回官方頁面再確認；查不到的一律標「未查證」，不編造。
> 本報告與 `03-tech-stack.md`（Howler 做音效）、`05-game-design-plan.md`（MVP 先音效＋文字彈幕、台語語音只做彩蛋、全部原創/授權、不取樣真銀行廣播）對齊。

## 結論先行

1. **台灣味的第一來源是音效，不是配音。** 叫號叮咚、點鈔機、印章悶響、鐵門、主管群組震動——這五個聲音做對，櫃員一聽就懂。MVP 應該把預算與時間壓在這裡，台詞配音只做少量彩蛋（台語阿嬤一句、主管一句、奧客一句），與設計計劃「語音配音全量列為 Won't」一致。
2. **台詞一律預生成，不做即時合成。** 固定台詞預生成是一次性幾美元的成本；即時合成是每個玩家每局重複付費，還多了延遲、API 中斷、濫用與內容不可控。動態叫號（號碼＋櫃檯）用預錄模板拼接即可，不需要即時 TTS。
3. **台灣華語制式聲音用 Azure / Google 免費額度就夠。** Azure 有明確 zh-TW 三個聲音、每月 0.5M 字元免費；Google 有 cmn-TW、Standard 每月前 4M 字元免費。預生成幾千句短台詞完全落在免費額度內。
4. **台語是真正的缺口，也是差異化機會。** 主流國際 TTS（ElevenLabs、Azure、Google、OpenAI）都沒有專門的台灣台語聲音。可用選項只有三條路：台灣本土的雅婷（有台語聲音、價格未查證）、2026-12-07 才出現的開源 BlueMagpie-TTS V2（台灣華語＋台語、Apache 2.0、但非常新）、或真人錄音。CosyVoice 的「閩南語」不等於台灣台語，不能直接當台語用。
5. **聲音克隆的紅線很清楚：只克隆自己或已簽書面授權的演員。** 不克隆真銀行櫃員、名人、網紅、新聞人物、未同意的同事家人；不用社群聲音庫中權利不明的聲音商用；遊戲內標示 AI 合成語音；不取樣、不模仿特定銀行的真實廣播與叫號旋律。
6. **三檔成本量級**：零成本＝NT$0 現金（時間換品質）；獨立開發者＝一次性約 US$6–50（約 NT$200–1,600）訂閱一兩個月把音檔生成完就退訂；正式商用＝真人配音＋原創 BGM＋法務審約，推估數萬至數十萬 NT$（行情未查證，需詢價，見第 9 節）。

---

## 1. 銀行音效設計清單

設計原則：每個聲音都要能對應一個玩法瞬間（叫號＝下一位客人、印章＝爽快選項落點、鐵門＝一天結束）。優先自錄的用自錄（權利最乾淨），錄不到的用 CC0 素材加工，**絕不去真銀行錄音、絕不取樣真銀行廣播**（客人聲音與行內廣播都涉及個資與冒充風險）。

| 聲音 | 玩法用途 | 製作方式建議 | 優先級 |
|---|---|---|---|
| 叫號叮咚＋廣播「請 108 號到 3 號櫃檯」 | 每位客人進場的節奏錨點 | 叮咚自製兩音旋律（原創，不要抄特定銀行）；廣播用 Azure zh-TW 女聲預生成模板＋數字拼接 | P0 |
| 號碼牌抽取／撕紙 | 客人抽號、排隊壓力 | 自錄紙張聲或 CC0 | P1 |
| 點鈔機刷刷聲（短/長/卡鈔停頓） | 存提款、抓帳、爽快演出放大 | CC0 機械聲加工；卡鈔版做喜劇停頓 | P0 |
| 硬幣倒盤、數幣聲 | 換鈔、廟方零錢事件 | 自錄硬幣（真的拿零錢錄最像） | P0 |
| 印章蓋傳票悶響 | 三選一落點、核准/拒絕 | 自錄：印章＋印泥＋紙，錄多個力度版本 | P0 |
| 存摺刷摺機聲 | 刷存摺事件 | CC0 印表機/點陣聲加工 | P1 |
| 鍵盤、滑鼠、系統登入聲 | 櫃員操作、系統當機事件 | 自錄鍵盤；系統聲原創合成 | P1 |
| 印表機列印、傳票撕下 | 交易完成 | 自錄或 CC0 | P1 |
| 鐵門拉下（15:30）／拉起（09:00） | 一天開始與結束的儀式感 | CC0 金屬捲門聲加工；這是情緒最高點，值得花時間挑 | P0 |
| 警衛哨音、保全對講機 | 阻詐、奧客鬧場 | CC0 或自錄哨子 | P2 |
| 電話鈴、主管群組訊息震動 | 主管壓力、業績追殺 | 原創合成震動聲（不要用 LINE 原音，商標風險） | P0 |
| ATM 嗶聲、吐鈔聲 | ATM 事件 | 原創合成嗶聲＋CC0 | P2 |
| 警報（誤觸） | 突發事件 | CC0，音量要節制避免嚇人 | P2 |
| 大廳環境音 loop（人聲嗡嗡、冷氣） | 沉浸底噪，隨排隊人數變吵 | CC0 辦公室/大廳環境音，低通濾波做悶感；**不可用真銀行錄音** | P0 |
| 內心彈幕「叮」／幻想時間音效 | 爽快選項的幻想演出 | 原創合成，飽和度拉高的聽覺版 | P1 |

音量設計：叫號與印章是「爽點」，可以比環境音突出；警報與奧客咆哮要設上限，避免玩家被嚇到關聲音——關了聲音就失去一半台灣味。

## 2. 角色聲線設計

| 角色 | 聲線需求 | 建議來源 | 備註 |
|---|---|---|---|
| 叫號廣播 | 制式、清晰、台灣華語女聲 | Azure `zh-TW-HsiaoChenNeural` 預生成 | SSML 控制停頓；數字逐段拼接 |
| 櫃員（玩家） | 「好的，我幫您處理」等制式句＋內心 OS | Azure/Google zh-TW 或自錄 | 內心 OS 可用不同處理（加混響/低通）與外在台詞區分 |
| 一般客人 | 多樣年齡性別、台灣腔 | Azure 三聲音＋語速/音高變化；或 ElevenLabs/Fish 少量情緒句 | Azure 只有三個 zh-TW 聲音，多樣性靠參數變化補 |
| 主管 | 權威、催業績、群組訊息腔 | 低沉男聲（Azure YunJhe 降速降調）或真人 | 主管腔的笑點在台詞不在音色 |
| 奧客 | 情緒張力、拍桌、提高音量 | ElevenLabs/Fish 情緒模型，或真人演 | TTS 演咆哮通常假；寧可用文字＋音效（拍桌聲）代替全配音 |
| 台語阿嬤/阿伯 | 真台語、溫暖、不刻板 | 雅婷台語聲音 / BlueMagpie / 真人錄音 | **必須找台語使用者試聽校對**；笑點是溫暖與代溝，不是嘲笑口音 |
| 詐團電話（阻詐事件） | 電話濾波、急迫 | 任意 TTS＋電話 EQ 加工 | 不模仿任何真人；內容避免教詐騙話術細節 |

關鍵判斷：**奧客與主管的「腔」主要靠台詞寫作，配音只是加分。** 全量配音 1000 事件既貴又會暴露 TTS 的假；精選 30–100 句高頻/高情緒台詞配音，其餘用文字彈幕＋音效，是成本與效果的最佳點。

---

## 3. TTS 模型/服務比較（2026-12-21 查證）

| 服務/模型 | 台灣華語 | 台語 | 價格（查證狀態） | 克隆 | 適合本案的角色 |
|---|---|---|---|---|---|
| Azure AI Speech | ✅ zh-TW 三聲音 | ❌ 無專門台語 | 免費 0.5M 字元/月；Neural 約 US$15–16/100 萬字元（二手整理） | Custom/Personal voice 為 Limited Access，需申請核准 | 叫號廣播、制式台詞主力 |
| Google Cloud TTS | ✅ cmn-TW | ❌ 未查到專門台語 | Standard US$4/100 萬、每月前 4M 免費；Neural2 約 US$16、Chirp 3 HD 約 US$30（二手整理，WaveNet 價格來源不一致） | Instant Custom Voice 存取狀態未查證 | 大量預生成備援 |
| ElevenLabs | ⚠️ 有中文/台灣華語聲音線索，未實測 | ❌ 語言清單未列台語 | Flash/Turbo 約 US$40/100 萬字元、高階模型約 US$80/100 萬；Starter US$6/月起商用（二手整理） | Instant/Professional（Professional 僅限本人聲音） | 少量情緒角色（奧客、主管） |
| Fish Audio | ⚠️ 未實測 | ⚠️ 未實測 | API 約 US$15/100 萬 UTF-8 bytes；Plus US$15/月可商用（二手整理） | 約 10 秒克隆；Voice Design 文字造聲 | 情緒角色備選、造虛構聲線 |
| OpenAI TTS | ⚠️ 英語優化為主，未實測 | ❌ | tts-1 US$15/100 萬、tts-1-hd US$30/100 萬（二手整理） | 無公開克隆 | **不建議**：模型已標 deprecated，傳 2027-01-06 關閉 |
| 雅婷 Yating（台灣） | ✅ 華語聲音 | ✅ 台語三聲音 | **未查證**（曾有新會員等值 NT$1,000 點數，Studio 實際價格不明） | 未查證 | 台語阿嬤首選候選，待詢價試聽 |
| BlueMagpie-TTS V2（台灣開源） | ✅ 台灣華語、中英夾雜 | ✅ 台語（`[台語]` 前綴/Tâi-lô） | 免費，Apache 2.0（官方 GitHub 查證） | 可指定聲音描述；複製真人須授權 | 台語離線預生成實驗 |
| CosyVoice（阿里開源） | ⚠️ 中文為主，台灣腔未實測 | ⚠️ 閩南語≠台灣台語 | 免費，Apache-2.0（官方 GitHub） | Zero-shot 數秒參考音 | 自架備選，需實測腔調 |
| GPT-SoVITS（開源） | 取決於參考錄音 | ❌ 非主打 | 免費，MIT（官方 LICENSE） | 5 秒 zero-shot / 1 分鐘 fine-tune | 用已授權演員錄音建固定聲線 |
| Web Speech API（瀏覽器內建） | ⚠️ 依裝置，zh-TW 可指定 | ❌ 不穩定 | 免費 | 無 | 原型/fallback，不作正式配音 |

### 3.1 Microsoft Azure AI Speech

- 台灣華語 Neural 聲音三個：`zh-TW-HsiaoChenNeural`（女）、`zh-TW-HsiaoYuNeural`（女）、`zh-TW-YunJheNeural`（男）。
- 價格線索：Free F0 每月 0.5M Neural 字元免費；Neural 約 US$15–16/100 萬字元（整理頁與區域略有差異）；Neural HD 約 US$22/100 萬；Custom Neural 約 US$24/100 萬另加訓練與 endpoint hosting。**注意：中文字在 Azure 計費可能以 2 字元計算**，成本試算已納入，正式使用前回官方文件確認。
- SSML 可控制停頓、語速、音高，最適合叫號廣播與櫃員制式台詞。
- 限制：只有三個聲音、情緒演出平淡、無台語。Custom Neural Voice 與 Personal Voice 都是 Limited Access，須註冊申請、核准用途，且必須取得配音員明確書面同意並揭露合成性質——獨立開發者基本上申請不到，不要把計劃押在這裡。
- 來源：https://azure.microsoft.com/en-gb/pricing/details/speech/ 、https://ttsopen.ai/azure-tts/voices/ 、https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/text-to-speech/limited-access?tabs=cnv 、https://learn.microsoft.com/en-us/azure/ai-services/speech-service/personal-voice-overview

### 3.2 Google Cloud Text-to-Speech

- 支援 `cmn-TW` 台灣華語，有 Standard/WaveNet 類聲音。
- 價格線索：Standard US$4/100 萬字元、每月前 4M 免費；Neural2 約 US$16/100 萬、每月前 1M 免費；Chirp 3 HD 約 US$30/100 萬、每月前 1M 免費；Studio 約 US$160/100 萬。**WaveNet 單價在不同整理頁有 US$4 與 US$16 兩種說法，未查證定案。** Instant Custom Voice 約 US$60/100 萬，但新存取可能已停止或轉向 Gemini TTS，未查證。
- 免費額度最大，適合作為大量預生成的備援或主力；台語未查到專門聲音。
- 來源：https://apio.sh/apis/google-text-to-speech 、https://saaspricealerts.com/guides/google-text-to-speech-pricing/

### 3.3 ElevenLabs

- 價格線索（2026 年 11 月整理頁）：高階模型（v4/v3/Multilingual v2）約 US$80/100 萬字元；Flash/Turbo 類約 US$40/100 萬字元；Free 約 10,000–20,000 字元；Starter US$6/月、Creator US$22/月、Pro US$99/月。商用授權通常自 Starter 起，須再核對當期條款。Flash 延遲宣稱約 75 ms（供應商宣稱，未實測）。
- 情緒演出是其強項，適合奧客、主管等少量高情緒台詞；但台灣腔品質未實測、台語不在語言清單。
- 克隆政策（2026-10-09 版 Prohibited Use Policy 轉述）：克隆在世者聲音須「明確且知情的同意」；Professional Voice Cloning 僅限本人聲音並須驗證，即使有同意也不能克隆他人（須由本人建立後分享）；不得提交未滿 18 歲錄音建模；須在法律要求或不揭露會誤導時標示 AI。
- 備註：開發者已有 ElevenLabs 帳號，採購前先確認現有方案與額度，避免重複購買。
- 來源：https://www.assemblyai.com/blog/tts-api-pricing 、https://devshot.co/blog/elevenlabs-pricing 、https://aiproductivity.ai/guides/elevenlabs-voice-cloning-ethics/

### 3.4 Fish Audio

- 價格線索：Free 每月約 8,000 credits（約 7 分鐘，個人非商用）；Plus US$15/月（年繳約 US$11/月）約 200 分鐘/月可商用；Pro US$100/月約 1,620 分鐘/月；API 約 US$15/100 萬 UTF-8 bytes——**中文每字通常 3 bytes，換算後約 US$45/100 萬中文字**，不可直接與字元制比價。Drama 3 價格來源不一致，未查證。
- 約 10 秒可克隆；Voice Design 可用文字描述創造虛構聲線（對本案有用：造一個不存在的奧客聲線，避開克隆真人問題）。
- 紅線：商用須付費方案＋自己擁有/已驗證的聲音；社群聲音庫的聲音不要直接用於商用遊戲；開源權重另有 Fish 授權限制，不等同可自由自架。
- 台灣腔與台語品質未實測。
- 來源：https://www.stork.ai/en/fish-audio-s2 、https://dbotmaker.io/review/fish-audio

### 3.5 OpenAI TTS——不建議新專案採用

- `tts-1`、`tts-1-hd`、`gpt-4o-mini-tts` 已標示 deprecated，多個 2026 年 11 月整理頁稱將於 2027-01-06 關閉，替代方向為 Realtime API。價格線索：tts-1 US$15/100 萬字元、tts-1-hd US$30/100 萬字元。
- 13 個預設聲音可用 instructions 控制語氣，但以英語優化為主，台灣腔/台語未實測。
- 結論：不要把新遊戲核心配音綁在即將關閉的 API 上；若要用，只作一次性預生成並保存音檔與授權紀錄。
- 來源：https://www.assemblyai.com/blog/tts-api-pricing 、https://texttolab.com/blog/openai-tts-pricing

### 3.6 雅婷 Yating（台灣本土）

- 台灣團隊；TTS 在 Yating Studio 與開發者 API（勿與「雅婷逐字稿」語音轉文字混淆）。
- 聲音線索：華語＋英語（雅婷、家豪、意晴、志明）；台語三聲音——雅婷 `tai_female_1`、家豪 `tai_male_1`、意晴 `tai_female_2`，台語取樣率 16 kHz。一般文字單次約 600 字元上限（中文一字算 2 字元，約 300 中文字），輸出以 WAV 為主。
- **價格、商用條款、批次生成限制均未查證**（僅知新會員曾有等值 NT$1,000 點數）。這是少數有專門台語聲音的商業選項，值得優先詢價＋試聽。
- 來源：https://yuntech.idv.tw/ai-voice/yating-tts/ 、https://www.theai.tw/tools/yating

### 3.7 BlueMagpie-TTS V2（台灣本土開源，2026-12-07 建立）

- OpenFormosa 專案，程式碼/文件/模型權重 Apache License 2.0（2026-12-21 直接查 GitHub）。說台灣華語、中英夾雜與台語；可指定讀音、時長、停頓、重音；台語句以 `[台語]` 開頭或用 Tâi-lô 指定；可用聲音描述指定地區腔調（如臺北腔、宜蘭口音），但官方明說地區腔調主要換讀音、不保證每次照唸、該版尚未量測腔調。
- CPU 可跑，NVIDIA GPU 約需 6 GB VRAM，權重合計約 5 GB；短句約 3 秒語音 GPU 生成約 2.5 秒、CPU（12 執行緒）約 8.5 秒——**適合離線預生成，不適合即時逐句合成**。只輸出 16 kHz。
- 官方自承限制：台語版尚無自動分數、長句韻律較平、陌生聲音說台語錯誤較多。輸出帶浮水印，官方仍要求標示「AI 合成語音」；複製真人聲音必須取得本人明確授權；部分第三方元件與教育部資料不在 Apache 2.0 範圍，須看 NOTICE。
- 判斷：本案最有台灣味的開源候選，但專案僅兩週大，成熟度與長期維護風險高。適合獨立開發者預生成實驗，**未試聽驗證前不押為正式商用唯一方案**。
- 來源：https://github.com/OpenFormosa/BlueMagpie-TTS-v2 、https://openformosa.com/

### 3.8 CosyVoice / GPT-SoVITS（開源自架）

- **CosyVoice**（阿里 FunAudioLLM/QwenAudio，Apache-2.0）：Fun-CosyVoice3-0.5B 支援 9 種語言、18+ 中國方言/口音含「閩南語」；zero-shot 克隆約需數秒參考音，無內建固定聲音，須自備參考錄音；串流首包延遲宣稱約 150 ms（未實測）。**閩南語模式不等於台灣台語**，用詞、聲調、腔調須實測，不能直接宣稱支援台語。來源：https://github.com/QwenAudio/CosyVoice
- **GPT-SoVITS**（MIT）：5 秒 zero-shot 或約 1 分鐘資料 fine-tune；支援中文、粵語、英、日、韓等，台語非主打；台灣腔完全取決於參考錄音。適合用已授權演員錄音建立固定角色聲線離線預生成；風險是訓練資料/預訓練模型來源透明度須自行審查、第三方附加模型逐一查授權、自架 GPU 與維護成本自負。來源：https://github.com/RVC-Boss/GPT-SoVITS/blob/main/LICENSE

### 3.9 Web Speech API（瀏覽器內建）

- `window.speechSynthesis` 免費、即時、零後端，可指定 `zh-TW`；但聲音來自玩家裝置：Edge 可能有 HsiaoChen 等台灣 Natural 聲音、Apple 可能有 Meijia、Chrome/Android 依系統 TTS、Linux 可能沒有合適聲音。無法可靠取得音檔、無法保證每位玩家聽到相同聲線、台語不穩定。
- 定位：零成本原型、無障礙朗讀、fallback；不作正式版角色配音。
- 來源：https://flaviocopes.com/speech-synthesis-api/ 、https://textintoaudio.com/browser-support

---

## 4. 成本試算（假設明示，非查證報價）

假設：平均一句台詞 25 個中文字；品管重生成係數 ×3（同一句平均生成 3 次挑 1 次，含改台詞重錄）。單價採第 3 節查到的二手整理數字，僅供量級判斷。

| 規模 | 中文字數 | Azure Neural（中文字×2 計費，US$16/100 萬計費字元） | Google Standard（US$4/100 萬） | ElevenLabs Flash（US$40/100 萬） | Fish API（US$15/100 萬 bytes，中文×3） |
|---|---|---|---|---|---|
| 300 句（MVP 彩蛋量） | 7,500 | 計費 15,000 字元 ≈ US$0.24 | ≈ US$0.03 | ≈ US$0.30 | ≈ US$0.34 |
| 1,000 句（每事件一句） | 25,000 | ≈ US$0.80 | ≈ US$0.10 | ≈ US$1.00 | ≈ US$1.13 |
| 3,000 句（完整配音） | 75,000 | ≈ US$2.40 | ≈ US$0.30 | ≈ US$3.00 | ≈ US$3.38 |
| 上列 ×3 重生成 | — | 3,000 句 ≈ US$7.20 | ≈ US$0.90 | ≈ US$9.00 | ≈ US$10.13 |

重點不在小數點，在三件事：

1. **Azure 與 Google 的免費額度（每月 0.5M / 4M 字元）足以覆蓋上表全部規模**，預生成實付可以是 US$0。ElevenLabs/Fish 的實際門檻是訂閱月費（US$6–15 起），不是用量——策略是「訂一個月、批次生成完、退訂」，音檔與授權紀錄留存。
2. **即時合成的帳完全不同**：假設每局配音 40 句 × 25 字 = 1,000 字/玩家，10,000 名玩家各玩一局 = 10M 字元。Azure 計費 20M 字元 ≈ US$320；ElevenLabs Flash ≈ US$400；而且玩家越多、重玩越多，帳單線性成長，還沒算被刷 API 的濫用風險。同一批台詞預生成只要個位數美元。
3. **檔案量可控**：3,000 句 × 平均 4 秒 × Opus 32 kbps 單聲道 ≈ 每句 16 KB、總計約 48 MB——不能首頁全載，必須依事件懶載入＋CDN 快取（見第 8 節）。MVP 300 句約 5 MB，懶載入無壓力。BGM 一首 2 分鐘 loop 以 96 kbps 立體聲約 1.4 MB。

## 5. 預生成 vs 即時合成

| 面向 | 預生成音檔（建議主力） | 即時合成 |
|---|---|---|
| 成本 | 一次性，免費額度內可為零 | 每位玩家每局重複付費，隨流量線性成長 |
| 延遲 | 本地/CDN 播放，近乎零延遲，爽點音效能精準對拍 | 網路＋排隊＋首包延遲（供應商宣稱 75–280 ms，台灣實測未查證），對拍困難 |
| 品管 | 每句可試聽、挑版本、修讀音 | 生成結果不可控，可能唸錯字、腔調漂移 |
| 可用性 | 離線可玩、無 API 中斷風險 | API 掛掉遊戲就啞掉；金鑰外洩有被刷風險 |
| 彈性 | 台詞固定；改台詞要重生成 | 可唸玩家姓名、動態金額、生成式對話 |
| 授權紀錄 | 生成當下保存方案/條款截圖即可 | 每次呼叫都在條款變動風險下 |

**建議混合式**：固定台詞全部預生成；動態部分用模板拼接——叫號「請」＋數字段＋「號到」＋數字段＋「號櫃檯」預錄成片段組合；金額朗讀同理（數字片段庫）。只有未來做「玩家自訂櫃員名被主管唸出來」這類功能時，才考慮少量即時 TTS，且必須走後端代理＋速率限制＋快取（相同文字只合成一次），絕不把 API 金鑰放前端。

## 6. 聲音克隆授權與倫理紅線

> 以下為製作紅線整理，不是法律意見；正式商用前請諮詢熟悉台灣法律的律師。

### 6.1 台灣法律現況（查證摘要）

- 台灣現行條文中沒有一條明文寫「聲音」：民法（人格權/侵權）、個資法（錄音若可識別個人，蒐集/處理/利用須有特定目的與同意，當事人可要求停止與刪除且不得事先拋棄）、著作權法（錄音著作與表演人權利）三層各管一段，可同時成立。「網路上找得到、電視播過」不等於可以拿來訓練或生成。來源：https://voicevox-chat.com/zh-hant/blog/voice-cloning-taiwan-law （該文自述核對至 2026-12-07、非法律意見）
- 冒用特定人士聲音使人誤認為本人發言，可能涉及偽造文書、詐欺、誹謗與人格權/肖像權/個資責任；判斷關鍵包括是否取得授權、是否明確標示虛構。來源：中央社 https://www.cna.com.tw/news/aipl/202607260088.aspx
- 《人工智慧基本法》已施行，但對一般人的 AI 標示目前無直接罰則，具體要求待主管機關法規（同上 AITOMO 整理）。本案仍應主動標示——這是信任問題，不只是法規問題。

### 6.2 平台政策（比法律更先卡住你）

- ElevenLabs：克隆在世者須明確知情同意；Professional 克隆僅限本人；未滿 18 歲錄音不得建模；不得移除浮水印/來源標記。來源：https://aiproductivity.ai/guides/elevenlabs-voice-cloning-ethics/
- Azure Custom/Personal Voice：Limited Access 申請制，須配音員明確書面同意、事先提供揭露文件、錄製同意聲明，部署時須揭露合成性質。來源：https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/text-to-speech/limited-access?tabs=cnv
- Fish Audio：商用須付費＋自有/已驗證聲音，社群聲音庫不作商用。來源：https://dbotmaker.io/review/fish-audio
- BlueMagpie 官方：複製真人聲音必須本人明確授權，輸出帶浮水印且要求標示 AI 合成語音。來源：https://github.com/OpenFormosa/BlueMagpie-TTS-v2

### 6.3 本案紅線清單

1. **只克隆兩種聲音**：開發者本人，或簽了書面授權的演員/朋友。其餘一律用預設聲音或文字造聲（Voice Design）創造虛構聲線。
2. **絕不克隆**：真銀行櫃員/主管、名人、網紅、新聞人物、配音員（動畫/廣告聲音）、未同意的同事與家人、未成年人、已故藝人（家屬授權爭議大，本案不需要）。
3. **不用社群聲音庫**中權利不明的聲音做商用，即使平台介面按得到。
4. **不取樣、不模仿特定銀行**的真實廣播、叫號旋律、行歌；叫號叮咚原創兩音，廣播台詞自己寫。遊戲內銀行用虛構名稱。
5. **授權書至少寫明**：聲音本人、用途（本遊戲及宣傳）、是否可訓練/克隆模型、生成台詞範圍（是否含罵人/奧客台詞——演員有權知道自己的聲音會說什麼）、期限、地區、商用與否、報酬、撤回與刪除方式、平台條款可能授予平台的授權（例如上傳 ElevenLabs 的授權範圍須事先告知演員）。
6. **遊戲內標示**：設定/製作名單標示「部分語音為 AI 合成」，台語與廣播台詞附字幕；不讓玩家誤以為是真銀行錄音。
7. **角色倫理**：台語阿嬤的笑點是溫暖與代溝，不是嘲笑口音或年齡；奧客腔不對應任何可辨識真人；爽快選項的對象是奧客、主管與制度，不拿弱勢客人的聲音開玩笑。台語台詞找台語使用者校對讀音與用詞。
8. **素材留痕**：每支音檔在授權清單記錄來源、生成服務與方案、日期、條款版本、授權書位置；日後換供應商或被申訴時拿得出來。

---

## 7. 音效與背景音樂授權來源

### 7.1 Freesound（逐檔授權，沒有全站統一授權）

- **CC0**：可商用、不強制標示——首選。
- **CC BY**：可商用、必須標示作者/作品/授權——可用，製作名單要列。
- **CC BY-NC**：不可商用——避開（遊戲只要有廣告/贊助/付費就踩線，不要賭）。
- **Sampling+**：舊授權，商用與廣告限制多——避開。
- 每支下載都要存：聲音頁 URL、作者、下載日期、授權種類（截圖或紀錄）。來源：https://sound.shep.bot/guides/freesound-samples-commercial-use

### 7.2 Pixabay（音樂＋音效）

- Pixabay Content License 原則上允許免費商用、修改、不強制標示；不可把素材以 standalone 形式轉售或再散布，放在遊戲裡屬於較大創作的一部分，通常沒問題。
- 風險：仍可能收到 Content ID 申訴；不保證第三方權利全清（商標、人物、可辨識品牌要自己檢查）。保存下載頁、檔名、授權頁與可用證書。來源：https://mubert.com/blog/pixabay-music-licence-content-id-claims

### 7.3 YouTube Audio Library——不建議用在遊戲

- 條款圍繞 YouTube 影片設計，Content ID 保證只涵蓋 YouTube；用在遊戲/app 的權利不明確，Creative Commons 曲目除外（依 CC 條款）。結論：宣傳影片可用，遊戲本體不要用。來源：https://sonilo.com/blog/comparisons/youtube-audio-library-alternatives-2026

### 7.4 BGM 方向

- 風格：台式辦公室日常——輕爵士、Lo-fi、電梯音樂感的 loop，隨時段變化（早上輕快、15:30 前緊張、結帳時段安靜）。避免熱門歌曲、避免模仿特定銀行行歌。
- 零成本/獨立：Pixabay 或 CC BY 曲目，挑可無縫 loop 的，保存授權紀錄。
- 正式商用：委託原創 loop（買斷或專屬授權寫進合約），避開 Content ID 與平台下架風險。**付費音樂庫（Epidemic Sound、Artlist 等）與委託作曲的具體價格未查證**，不編造數字，正式版再詢價。

### 7.5 自錄優先清單

印章、硬幣、鍵盤、紙張、撕傳票、哨子——用手機在安靜房間就能錄，權利最乾淨且最像台灣日常。錄不到的（點鈔機、鐵門、刷摺機）用 CC0 加工。**不要進真銀行錄音**：客人聲音是個資、行內廣播有冒充與商標問題，被保全請出去的風險也不值得。

## 8. 瀏覽器音訊實作

與 `03-tech-stack.md` 一致：**Howler.js 管播放，Web Audio API 做底層**。

1. **Autoplay 解鎖**：瀏覽器阻擋未經使用者手勢的音訊。開始畫面設計「開始上班（開啟聲音）」按鈕，在 click/tap/keydown 手勢內建立或 `resume()` AudioContext；同時提供靜音開關與「只看文字」模式。來源：https://mdn.hxlab.ir/en-US/docs/Web/API/Web_Audio_API/Best_practices
2. **分 bus 混音**：BGM、環境音、UI、銀行音效、語音五條 bus 各自音量；語音播放時自動 ducking（壓低）BGM 與大廳環境音；叫號與印章可短暫壓過其他聲音，製造爽點。
3. **預載與懶載入**：P0 短音效（叫號、印章、點鈔、鐵門、震動）做 audio sprite 預載；台詞語音依事件懶載入並快取；BGM 串流或延後載入。首頁不下載全部音檔。
4. **格式雙軌**：主格式 WebM/Opus（體積約 MP3 一半），備援 M4A/AAC（舊 iOS Safari）；不要只給 OGG Vorbis，Safari 解碼支援不完整。語音 24–32 kbps 單聲道足夠，音效 64–96 kbps，BGM 96 kbps 立體聲。來源：https://zvuk.schmooky.dev/guides/asset-formats/ 、https://joellof.com/blog/web-audio-codec-matrix/
5. **對拍與演出**：爽快選項的 0.8 秒幻想時間，音效要能精準觸發與疊加（點鈔放大、叫號定格、環境音抽掉）——這是 Web Audio/Howler 的強項，即時 TTS 做不到。
6. **無障礙與體驗**：全部語音附字幕；音量設定持久化；切到背景分頁自動暫停 BGM；提供「安靜模式」（只留 UI 音效）給上班偷玩的櫃員——這群玩家很可能在休息室玩。
7. **叫號拼接**：數字片段庫（0–9、十、百）＋固定片段，組合任意號碼與櫃檯，不需即時合成；注意台灣廣播讀法（「108 號」唸「一零八號」）。

## 9. 三檔方案

### 方案 A：零成本（驗證期 / MVP）

| 項目 | 做法 |
|---|---|
| 音效 | 自錄（印章/硬幣/鍵盤）＋ Freesound CC0（點鈔/鐵門）＋ 原創合成（叮咚/震動） |
| 廣播與制式台詞 | Azure 免費額度（0.5M 字元/月）或 Google Standard 免費額度預生成 |
| 台語彩蛋 | BlueMagpie-TTS V2 本機預生成（需 GPU 約 6 GB VRAM 或 CPU 慢速生成），台語使用者試聽校對 |
| 情緒角色 | 文字彈幕＋音效演出，不配音；或 Web Speech API 原型試玩 |
| BGM | Pixabay / CC BY loop，保存授權紀錄 |
| 現金成本 | **NT$0** |
| 風險 | 品質與聲線一致性靠自己把關；BlueMagpie 非常新、台語正確率未驗證；免費額度與條款可能變動（音檔已生成留存則影響小）；授權清單要自己維護 |

### 方案 B：獨立開發者（公開上線、可能有廣告/贊助）

| 項目 | 做法 |
|---|---|
| 音效 | 同 A，另挑 CC BY 補齊並完整標示；P0 五個聲音逐一打磨 |
| 廣播與制式台詞 | Azure/Google 預生成（免費額度內） |
| 台語 | 雅婷詢價試聽後決定，或 BlueMagpie 預生成＋真人校對；阿嬤關鍵句可請台語流利的朋友錄（簽簡單授權書） |
| 情緒角色 | ElevenLabs Starter（US$6/月）或 Fish Plus（US$15/月）訂 1–2 個月，批次生成 100–300 句奧客/主管台詞後退訂；虛構聲線優先，不克隆真人 |
| BGM | Pixabay/CC BY，或委託一首原創 loop（價格未查證） |
| 現金成本量級 | **一次性約 US$6–50（約 NT$200–1,600）**，不含請朋友配音的人情成本 |
| 風險 | ElevenLabs/Fish 台灣腔未實測，須先用免費額度試聽再訂閱；退訂後條款對已生成音檔的保障須在訂閱當下截圖留存；雅婷價格與商用條款未查證 |

### 方案 C：正式商用（付費遊戲 / 品牌合作 / 大規模發行）

| 項目 | 做法 |
|---|---|
| 音效 | 專屬錄製/設計，完整授權鏈；環境音原創合成或授權素材 |
| 配音 | 真人配音員錄製核心台詞（櫃員、主管、奧客、台語阿嬤各一），或演員授權克隆擴充長尾台詞；合約寫明用途/期限/地區/衍生模型/撤回/報酬 |
| 台語 | 台語配音員＋台語顧問校對，字幕雙語（台語漢字/華語） |
| BGM | 委託原創配樂買斷或專屬授權 |
| 法務 | 律師審配音授權、素材授權、AI 標示、商標避讓（虛構銀行名與廣播） |
| 現金成本量級 | **推估數萬至數十萬 NT$**（配音員、作曲、法務行情均未查證，須逐項詢價；此為量級推估，非報價） |
| 風險 | 成本與檔期；演員撤回授權的處理；克隆模型的平台授權範圍；跨國發行時各國 AI 標示法規差異 |

## 10. 建議落地順序（對接 MVP）

1. **先做 P0 五聲音**：叫號叮咚＋廣播模板、點鈔機、印章、鐵門、主管震動，外加大廳環境音 loop。這是台灣味的 80%。
2. **廣播與櫃員制式句**用 Azure zh-TW 免費額度預生成，數字拼接庫一次到位。
3. **台語彩蛋一句先行**：BlueMagpie 本機生成「阿嬤」一句＋雅婷試聽比較，找台語使用者盲聽哪個自然，再決定台語路線。
4. **奧客/主管只配 10–20 句招牌台詞**，先用免費額度試 ElevenLabs/Fish 台灣腔，不行就退回文字＋音效演出。
5. **授權清單從第一支音檔就開始記**（來源、日期、授權、條款截圖），不要上線前才補。
6. 上線後看玩家回饋再擴充配音量；即時合成永遠是最後選項。

## 11. 未查證清單（誠實標示）

- 雅婷 Studio/API 實際價格、商用條款、批次生成限制。
- ElevenLabs、Fish Audio 的台灣華語與台語實際品質（未試聽）。
- Google WaveNet 現行正確單價與 cmn-TW 完整聲音清單；Instant Custom Voice 存取狀態。
- Azure 中文字雙倍計費的官方現行規則（試算已假設成立）。
- Fish Drama 3 最新價格與授權門檻。
- BlueMagpie-TTS V2 實際試聽品質、台語正確率、長期維護前景。
- CosyVoice 閩南語模式呈現台灣台語的自然度。
- 各服務在台灣網路環境的實際首包延遲。
- 付費 BGM/音效庫與委託作曲、台灣配音員的具體行情。
- 台灣法院對 AI 聲音克隆的判決先例（整理文稱未能確認）；本報告紅線非法律意見。

## 來源總覽

- Azure：https://azure.microsoft.com/en-gb/pricing/details/speech/ 、https://ttsopen.ai/azure-tts/voices/ 、https://learn.microsoft.com/en-us/azure/foundry/responsible-ai/speech-service/text-to-speech/limited-access?tabs=cnv 、https://learn.microsoft.com/en-us/azure/ai-services/speech-service/personal-voice-overview
- Google：https://apio.sh/apis/google-text-to-speech 、https://saaspricealerts.com/guides/google-text-to-speech-pricing/
- ElevenLabs：https://www.assemblyai.com/blog/tts-api-pricing 、https://devshot.co/blog/elevenlabs-pricing 、https://aiproductivity.ai/guides/elevenlabs-voice-cloning-ethics/
- Fish Audio：https://www.stork.ai/en/fish-audio-s2 、https://dbotmaker.io/review/fish-audio
- OpenAI：https://texttolab.com/blog/openai-tts-pricing
- 雅婷：https://yuntech.idv.tw/ai-voice/yating-tts/ 、https://www.theai.tw/tools/yating
- BlueMagpie：https://github.com/OpenFormosa/BlueMagpie-TTS-v2 、https://openformosa.com/
- CosyVoice：https://github.com/QwenAudio/CosyVoice ；GPT-SoVITS：https://github.com/RVC-Boss/GPT-SoVITS/blob/main/LICENSE
- Web Speech API：https://flaviocopes.com/speech-synthesis-api/
- 素材授權：https://sound.shep.bot/guides/freesound-samples-commercial-use 、https://mubert.com/blog/pixabay-music-licence-content-id-claims 、https://sonilo.com/blog/comparisons/youtube-audio-library-alternatives-2026
- 瀏覽器音訊：https://mdn.hxlab.ir/en-US/docs/Web/API/Web_Audio_API/Best_practices 、https://zvuk.schmooky.dev/guides/asset-formats/ 、https://joellof.com/blog/web-audio-codec-matrix/
- 台灣法律整理：https://voicevox-chat.com/zh-hant/blog/voice-cloning-taiwan-law 、https://www.cna.com.tw/news/aipl/202607260088.aspx
