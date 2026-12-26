// 反應表的資料：人 × 東西 × 第幾次。v = 動詞（reactions.js 的 #verb 實作），say = 當事人講的話，
// log = 事件簿上的一句（{n} 是號碼、{o} 是東西）。畫面上不會顯示誰是什麼個性。

// 丟出去的東西分幾類：輕的、重的（會痛）、吃的（會髒）。face = 直接把章蓋在額頭上。
export const OBJ = { ticket: 'light', dm: 'light', stamp: 'heavy', reject_stamp: 'heavy', coinbag: 'heavy', passbook: 'light', bento: 'food', lunch: 'food', orange: 'food', drink: 'food',
  calculator: 'heavy', folder: 'heavy', vouchers: 'heavy', sign: 'heavy', pen: 'light',
  // 場景裡拿得起來的小東西（src/game/mayhem/breakables.js 的對照表）
  sanitizer: 'heavy', mug: 'heavy', cactus: 'heavy', stapler: 'heavy', inkpad: 'heavy', invoicebox: 'heavy', clipboard: 'heavy', coinroll: 'heavy', tray: 'heavy',
  glasses: 'light', tissue: 'light', deskcal: 'light', plush: 'light', flyers: 'light', snack: 'light' };
export const OBJ_NAME = { ticket: '號碼牌', dm: 'DM', stamp: '印章', reject_stamp: '退件章', coinbag: '零錢袋', passbook: '客人的存摺', bento: '便當盒', lunch: '便當', orange: '橘子', drink: '飲料',
  calculator: '計算機', folder: '文件夾', vouchers: '一整疊傳票', sign: '「小心地滑」立牌', pen: '原子筆',
  sanitizer: '乾洗手', mug: '馬克杯', cactus: '仙人掌盆栽', stapler: '釘書機', inkpad: '印泥', invoicebox: '發票箱', clipboard: '板夾', coinroll: '硬幣捲', tray: '文件盤',
  wig: '假髮', glasses: '老花眼鏡', tissue: '面紙盒', deskcal: '桌曆', plush: '娃娃', flyers: '一疊傳單', snack: '餅乾' };

export const HIT = {
  uncle: {
    light: [
      { v: 'pocket', say: '這張是我的號碼嗎？……不是我的。', log: '{n} 彎腰把{o}撿起來端詳，收進口袋' },
      { v: 'toGuard', say: '警衛！你們 3 號那個少年欸一直丟我啦！', log: '{n} 拿著{o}去找警衛' },
      { v: 'call110', say: '喂？110 嗎？我在桂圓銀行，行員拿東西丟人。', log: '{n} 當場打 110' },
    ],
    heavy: [
      { v: 'cower', say: '哎唷喂……我的頭……', log: '{n} 捂著頭蹲下去，旁邊的人去扶' },
      { v: 'call110', say: '我要驗傷。你不要走，你給我站在那裡。', log: '{n} 說要驗傷，打了 110' },
      { v: 'leave', say: '我叫我兒子來跟你講。', log: '{n} 走了，說要叫兒子來', back: true },
    ],
    food: [
      { v: 'wipe', say: '這件是我女兒過年才買的捏……', log: '{n} 低頭擦衣服上的菜渣' },
      { v: 'toGuard', say: '警衛你看，滷汁！他用便當丟我！', log: '{n} 指著衣服去找警衛' },
      { v: 'leave', say: '我這輩子沒在銀行被便當丟過。', log: '{n} 氣到走掉', back: true },
    ],
    face: [
      { v: 'rub', say: '蓋我頭殼是啥意思？我又不是支票。', log: '{n} 摸著額頭上的章' },
      { v: 'demandBoss', say: '叫你們經理出來！他蓋我頭啦！', log: '{n} 頂著額頭上的章要找主管' },
      { v: 'call110', say: '110 嗎？我額頭上有證據。', log: '{n} 頂著章打 110' },
    ],
  },
  auntie: {
    light: [
      { v: 'gossip', say: '夭壽喔！妳有看到嗎？他丟我捏！', log: '{n} 轉頭跟旁邊的人講，一路傳到後排' },
      { v: 'confiscate', say: '這個我沒收。你們經理來才還你。', log: '{n} 把{o}沒收，放進包包' },
      { v: 'demandBoss', say: '經理咧？我在你們這邊存二十年了，被這樣丟？', log: '{n} 要找經理' },
    ],
    heavy: [
      { v: 'confiscate', say: '{o}也在丟？這個我先收起來，免得你再害人。', log: '{n} 把{o}收進包包不還' },
      { v: 'toGuard', say: '警衛先生，你們這個要不要管一下？會死人捏！', log: '{n} 去找警衛告狀' },
      { v: 'call110', say: '喂警察局嗎？這裡有行員在打人，對，銀行。', log: '{n} 打給警察局' },
    ],
    food: [
      { v: 'gossip', say: '妳看妳看，滷汁啦！這件洗不掉了啦！', log: '{n} 拉著旁邊的人看她衣服上的滷汁' },
      { v: 'bill', say: '乾洗三百五。現金，現在。', log: '{n} 伸手要乾洗費' },
      { v: 'leave', say: '我去對面那家辦，人家還會倒茶。', log: '{n} 走去對面銀行', back: true },
    ],
    face: [
      { v: 'gossip', say: '欸妳幫我看，我額頭是不是有字？', log: '{n} 請旁邊的人唸她額頭上的字' },
      { v: 'demandBoss', say: '退件？我是哪裡要退？叫主管出來！', log: '{n} 頂著「退件」要找主管' },
      { v: 'call110', say: '警察嗎？我被蓋章了，蓋在臉上。', log: '{n} 報警說臉被蓋章' },
    ],
  },
  student: {
    light: [
      { v: 'film', say: '等一下等一下，可以再一次嗎？我剛沒錄到。', log: '{n} 舉起手機開始錄' },
      { v: 'catch', say: '接到了！這張可以給我當紀念嗎？', log: '{n} 一把接住{o}，收下當紀念' },
      { v: 'throwBack', say: '換我！', log: '{n} 把{o}丟回來', happy: true },
    ],
    heavy: [
      { v: 'film', say: '靠……很痛欸。我要發限動，標你們銀行。', log: '{n} 揉著頭開限動直播' },
      { v: 'leave', say: '我不辦了啦，這間有病。', log: '{n} 不辦了，邊走邊錄' },
      { v: 'call110', say: '喂，我要報案……對，我有影片。', log: '{n} 帶著影片報警' },
    ],
    food: [
      { v: 'eatIt', say: '……三色豆。我最討厭三色豆。', log: '{n} 從肩膀上捏起一顆三色豆' },
      { v: 'film', say: '各位觀眾，我在銀行被便當攻擊。', log: '{n} 對著鏡頭展示身上的菜' },
      { v: 'leave', say: '我要回去洗澡。', log: '{n} 一身菜味走了' },
    ],
    face: [
      { v: 'selfie', say: '「退件」。……欸其實還蠻好笑的。', log: '{n} 跟額頭上的章自拍' },
      { v: 'encore', say: '再蓋一個我就集滿了。', log: '{n} 把另一邊額頭湊過來' },
      { v: 'leave', say: '我媽看到會殺了我。', log: '{n} 遮著額頭走了' },
    ],
  },
  office: {
    light: [
      { v: 'note', say: '……請問貴姓？員編幾號？', log: '{n} 沒吵，低頭把你的名牌抄下來', call0800: [5, 8] },
      { v: 'watch', say: '我午休剩十二分鐘。你繼續。', log: '{n} 看了一下錶，把剛剛的事補進備忘錄', call0800: [3, 5] },
      { v: 'leave', say: '不用了。我換一家。', log: '{n} 收起證件走了', slip: '在意見表上寫滿一整面' },
    ],
    heavy: [
      { v: 'note', say: '我拍一下你的名牌，沒關係吧。', log: '{n} 拍了你的名牌', call0800: [4, 6], photo: true },
      { v: 'call110', say: '是，我要報案。對，行員。我有照片。', log: '{n} 平靜地報了警' },
      { v: 'leave', say: '後續我的律師會跟你們聯絡。', log: '{n} 留下一張名片走了', slip: '寄存證信函到分行' },
    ],
    food: [
      { v: 'bill', say: '這件西裝送洗的收據，我會寄到你們分行。', log: '{n} 看著西裝上的油漬' },
      { v: 'note', say: '第二次。時間是……', log: '{n} 看錶，把時間也記下來', call0800: [3, 5] },
      { v: 'leave', say: '我下午還要見客戶。', log: '{n} 脫下外套走了', slip: '寄來一張乾洗收據' },
    ],
    face: [
      { v: 'watch', say: '……我等一下還要見客戶。', log: '{n} 默默抽衛生紙擦額頭', call0800: [3, 5] },
      { v: 'call110', say: '我要報案，公然侮辱。', log: '{n} 頂著章報警' },
      { v: 'leave', say: '這個我不擦了，留著當證據。', log: '{n} 頂著章走出去', slip: '帶著額頭的照片去總行' },
    ],
  },
  rich: {
    light: [
      { v: 'callMgr', say: '喂，王經理嗎？我在你們分行，你們 3 號拿東西丟我。', log: '{n} 直接撥給經理' },
      { v: 'callMgr', say: '我看我那幾筆定存，搬去對面好了。', log: '{n} 說要把定存搬走', boss: 3 },
      { v: 'leave', say: '解約。全部解約。明天我秘書來辦。', log: '{n} 說要全部解約，走了' },
    ],
    heavy: [
      { v: 'callMgr', say: '王經理，你最好現在下來。對，腫起來了。', log: '{n} 捂著頭打給經理', boss: 3 },
      { v: 'call110', say: '陳律師？對，傷害。銀行行員。你順便報警。', log: '{n} 打給律師，律師報了警' },
      { v: 'leave', say: '這間分行我記住了。', log: '{n} 走了' },
    ],
    food: [
      { v: 'bill', say: '這件襯衫，你三個月薪水。', log: '{n} 低頭看襯衫上的滷汁' },
      { v: 'callMgr', say: '王經理，你們現在是用便當招待大戶嗎？', log: '{n} 打給經理問便當的事', boss: 2 },
      { v: 'leave', say: '我去車上換衣服。不會再來了。', log: '{n} 走回車上' },
    ],
    face: [
      { v: 'callMgr', say: '王經理，我額頭上現在有你們的章，你下來看一下。', log: '{n} 請經理下來看他額頭', boss: 3 },
      { v: 'call110', say: '我要告。蓋在臉上，全大廳都看到。', log: '{n} 說要提告，報了警' },
      { v: 'leave', say: '解約。', log: '{n} 只說了兩個字就走' },
    ],
  },
  delivery: {
    light: [
      { v: 'throwBack', say: '我趕時間欸大哥。', log: '{n} 接住{o}直接丟回來' },
      { v: 'throwBack', say: '再丟，我這單超時算你的喔。', log: '{n} 又丟回來，更用力' },
      { v: 'leave', say: '超時了啦！不辦了！', log: '{n} 看了手機一眼就跑了' },
    ],
    heavy: [
      { v: 'helmet', say: '……好險我有戴安全帽。', log: '{n} 敲敲自己的安全帽' },
      { v: 'throwBack', say: '{o}還你，接好。', log: '{n} 把{o}丟回櫃檯' },
      { v: 'leave', say: '我去騎車比較安全。', log: '{n} 走了' },
    ],
    food: [
      { v: 'eatIt', say: '便當？謝啦，我中午還沒吃。', log: '{n} 把掉在身上的菜撿起來吃' },
      { v: 'encore', say: '還有嗎？有沒有滷蛋？', log: '{n} 張嘴等下一口' },
      { v: 'leave', say: '好了我飽了，我還有三單。', log: '{n} 吃飽走了' },
    ],
    face: [
      { v: 'helmet', say: '蓋安全帽上啦，蓋臉幹嘛。', log: '{n} 把安全帽湊過來要你蓋' },
      { v: 'slam', say: '我等一下還要送餐欸！客人會以為我被退貨！', log: '{n} 拍櫃檯' },
      { v: 'leave', say: '算了，我去便利商店繳。', log: '{n} 走了' },
    ],
  },
  accountant: {
    light: [
      { v: 'tidy', say: '請你專心。', log: '{n} 把{o}撿起來擺回櫃檯、對齊桌緣，繼續填單' },
      { v: 'note', say: '我記一下。第二次。', log: '{n} 在傳票背面記了一筆', slipLater: [6, 9] },
      { v: 'demandBoss', say: '麻煩請襄理出來。我要換窗口。', log: '{n} 要求換窗口' },
    ],
    heavy: [
      { v: 'tidy', say: '{o}不是用丟的。放這裡，好嗎。', log: '{n} 把{o}擺回你的印台旁邊，還轉正' },
      { v: 'note', say: '這個我會寫進我們公司的往來紀錄。', log: '{n} 把這件事記進公司往來紀錄', slipLater: [5, 8] },
      { v: 'call110', say: '您好，我要報案。地址是桂圓銀行……', log: '{n} 報警，連門牌都唸了' },
    ],
    food: [
      { v: 'tidy', say: '傳票沾到了。這張要重開。', log: '{n} 用面紙把傳票上的滷汁吸乾' },
      { v: 'bill', say: '重開傳票的工本費，跟乾洗費，我一起請款。', log: '{n} 開始列請款明細' },
      { v: 'leave', say: '我請我們老闆換一家往來銀行。', log: '{n} 把大小章收進包包走了' },
    ],
    face: [
      { v: 'tidy', say: '這個章蓋錯位置了。', log: '{n} 拿濕紙巾把額頭擦乾淨' },
      { v: 'note', say: '蓋錯兩次。我會附照片。', log: '{n} 對著手機拍照存證', slipLater: [5, 8], photo: true },
      { v: 'demandBoss', say: '請襄理出來核章。核我的額頭。', log: '{n} 請襄理出來' },
    ],
  },
  rusher: {
    light: [
      { v: 'ignore', say: '……然後開戶，然後換日幣，很快的！', log: '{n} 完全沒感覺，繼續講他要辦的三件事' },
      { v: 'ignore', say: '你丟你的，我講我的。開戶要帶什麼？', log: '{n} 把{o}撥開，繼續問開戶' },
      { v: 'ignore', say: '再丟一次也是要辦啦！', log: '{n} 還是不走' },
    ],
    heavy: [
      { v: 'ignore', say: '噢。……日幣今天多少？', log: '{n} 被{o}砸到，只問了日幣匯率' },
      { v: 'ignore', say: '我頭很硬。你先幫我存。', log: '{n} 揉了一下頭，把錢往前推' },
      { v: 'ignore', say: '對！就是那個章！蓋我單子上！', log: '{n} 把{o}撿起來遞還給你，要你蓋章' },
    ],
    food: [
      { v: 'ignore', say: '我不餓，謝謝。存錢。', log: '{n} 身上掛著菜，繼續辦' },
      { v: 'ignore', say: '便當我等一下再吃，先開戶。', log: '{n} 把便當盒放旁邊' },
      { v: 'ignore', say: '你們這邊辦業務有附餐喔？', log: '{n} 還是沒走' },
    ],
    face: [
      { v: 'ignore', say: '蓋額頭也算核章嗎？那我辦好了？', log: '{n} 以為這樣就辦好了' },
      { v: 'ignore', say: '兩個章，所以開戶跟存錢都好了？', log: '{n} 數自己額頭上的章' },
      { v: 'ignore', say: '那日幣呢？日幣蓋哪裡？', log: '{n} 把臉湊過來' },
    ],
  },
  // 阿嬤一律走受傷那條（見 reactions.js 的 #hurt）；這裡留著是為了表格完整
  grandma: {
    light: [
      { v: 'pocket', say: '少年仔，你東西掉了。', log: '{n} 把{o}撿起來要還你' },
      { v: 'gossip', say: '這個小姐是不是心情不好？', log: '{n} 小聲問旁邊的人' },
      { v: 'leave', say: '我明天再來好了。', log: '{n} 慢慢走了' },
    ],
    heavy: [{ v: 'cower', say: '哎唷……', log: '{n} 嚇到蹲下去' }, { v: 'leave', say: '我叫我媳婦來辦。', log: '{n} 走了' }, { v: 'leave', say: '……', log: '{n} 走了' }],
    food: [{ v: 'wipe', say: '這個排骨不要浪費啦。', log: '{n} 把菜撿起來' }, { v: 'leave', say: '我回去換衣服。', log: '{n} 走了' }, { v: 'leave', say: '……', log: '{n} 走了' }],
    face: [{ v: 'rub', say: '這個章是要蓋哪裡？', log: '{n} 摸額頭' }, { v: 'leave', say: '我回去問我兒子。', log: '{n} 走了' }, { v: 'leave', say: '……', log: '{n} 走了' }],
  },
};

// 受傷的人講的話（沒有任何好處）
// 欺負到不該欺負的人：沒有任何一種是好笑的，只有後果。但每種人的後果不一樣。
// jump：1 = 有人打 110，員警一來就從抄資料開始（老人、小孩）；0 = 照一般報案從口頭勸導開始；leave：他會不會直接走；via：之後客訴從哪裡進來；by：旁邊的人講的話
export const HURT = {
  elder: {
    say: ['哎唷……你怎麼這樣……', '我做錯什麼了……', '我耳朵不好，你好好講就好啊……'],
    log: '{n} 哭了，旁邊的人圍過來', act: 'stunned', jump: 1, via: '0800', text: '行員拿東西丟長者，當場有人錄影', police: '有人報警說行員欺負老人家',
    by: ['阿嬤妳還好嗎？', '這樣對老人家喔？', '有沒有怎樣？要不要坐一下？'],
  },
  mom: {
    say: ['不哭不哭，媽媽在……', '你嚇到小孩了你知不知道？', '我們不辦了，回家。'],
    log: '{n} 懷裡的小孩嚇哭了，整個大廳都轉過來看', act: 'cower', jump: 1, leave: true, via: '0800', text: '行員朝抱小孩的客人丟東西，小孩受到驚嚇', police: '有人報警說行員朝抱小孩的客人丟東西',
    by: ['有小孩你還丟？', '欸你很過分欸！', '妹妹不怕，阿姨在這裡。'],
  },
  migrant: {
    say: ['對不起、對不起……', '我、我哪裡寫錯嗎？', '……我下次再來。'],
    log: '{n} 一直說對不起，把東西撿起來放回櫃檯', act: 'beg', jump: 0, leave: true, via: '意見表', text: '（代筆）行員對外籍客人丟東西，他不敢講，我幫他寫', police: '有人報警說行員欺負外籍客人',
    by: ['他又沒怎樣，你丟他幹嘛？', '人家來匯錢回家的啦！', '你不用道歉，是他不對。'],
  },
  scam: {
    say: ['你、你們都要害我是不是……', '不要再逼我了……', '我只是要領我自己的錢……'],
    log: '{n} 嚇到手機掉在地上，蹲下去撿的時候手一直抖', act: 'cower', jump: 0, via: '0800', text: '家屬來電：家人臨櫃時被行員丟東西', police: '有人報警說行員拿東西丟客人',
    by: ['他已經很慌了你還這樣？', '欸你很過分欸！', '你還好嗎？要不要我幫你打給家人？'],
  },
  teary: {
    say: ['……我今天已經很慘了。', '……算了。', '你、你為什麼要丟我……'],
    log: '{n} 沒有說話，把證件收一收', act: 'stunned', jump: 0, leave: true, via: '意見表', text: '我今天是來處理家裡的事，行員拿東西丟我', police: '有人報警說行員拿東西丟客人',
    by: ['人家都在哭了你還丟？', '欸你很過分欸！', '你有沒有怎樣？要不要先坐一下？'],
  },
};

// 被全行廣播的人
export const ROAST = {
  uncle: { v: 'slam', say: '廣播我？我存摺借你唸啦，唸大聲一點！', log: '{n} 把存摺拍在櫃檯上' },
  auntie: { v: 'gossip', say: '各位你們聽聽看，他廣播我捏！有沒有天理？', log: '{n} 轉身對整個大廳喊冤' },
  student: { v: 'film', say: '欸可以再廣播一次嗎？我要當鈴聲。', log: '{n} 錄下廣播' },
  office: { v: 'note', say: '個資。……你剛剛廣播了我的交易內容。', log: '{n} 低頭打字，說這是個資外洩', call0800: [3, 5] },
  rich: { v: 'callMgr', say: '王經理，你們分行現在是用廣播報我的事？', log: '{n} 打給經理', boss: 3 },
  delivery: { v: 'encore', say: '順便幫我廣播一下，樓下紅線那台機車是我的，不要拖。', log: '{n} 要你幫他廣播機車' },
  accountant: { v: 'tidy', say: '廣播不是這樣用的。你們內規第幾條有寫？', log: '{n} 把麥克風線理好' },
  rusher: { v: 'ignore', say: '對對對就是我！所以可以先辦我了嗎？', log: '{n} 以為廣播是在叫他' },
  grandma: { v: 'pocket', say: '蛤？剛剛是在叫我嗎？', log: '{n} 沒聽清楚' },
};

// 單子沒問題卻被蓋退件
export const REJECT = {
  uncle: { v: 'slam', say: '我寫三遍了！哪裡錯你指給我看！', log: '{n} 的單子沒錯卻被退件，拍桌' },
  auntie: { v: 'gossip', say: '他說我寫錯捏，妳幫我看哪裡錯？', log: '{n} 把單子拿給旁邊的人看' },
  student: { v: 'film', say: '所以是哪裡錯？……你自己也不知道對不對。', log: '{n} 拍下被退件的單子' },
  office: { v: 'note', say: '請在退件原因欄簽名。全名。', log: '{n} 要你在退件原因簽全名', call0800: [4, 7], gripe: '單據填寫無誤卻被退件' },
  rich: { v: 'callMgr', say: '王經理，我的單子被你們 3 號退了，你來寫好了。', log: '{n} 叫經理下來幫他寫單子', boss: 2 },
  delivery: { v: 'leave', say: '我沒時間重寫啦！', log: '{n} 被退件，直接走人' },
  accountant: { v: 'tidy', say: '這張沒有錯。大寫金額、日期、印鑑，你對一次給我看。', log: '{n} 把單子攤平，一欄一欄指給你看' },
  rusher: { v: 'ignore', say: '退件？好好好我重寫，哪一格？你快點跟我講！', log: '{n} 趴在櫃檯上重寫' },
  grandma: { v: 'pocket', say: '阿嬤再寫一張，你不要生氣。', log: '{n} 默默拿了一張新的單子' },
};

// 被抓到單據／證件有問題
export const CAUGHT = {
  supermarket: ['嘖，會員卡不行就不行，我回家拿身分證啦。', '啊上面也有我的名字啊……好啦好啦。', '別家都給過欸。算了我回去拿。'],
  market: ['買菜會員卡也有我名字啊！別家銀行都給過啦！'],
  scribble: ['塗一下也不行喔？我去旁邊重寫一張總行了吧。', '就寫錯一個字而已……好啦我重寫。', '你們也太嚴格。單子再給我一張。'],
};

// 接住你丟的東西、丟回來：罵的話、之後怎麼收場講的話（流程在 mayhem/catch.js）。
// scold：[丟回來的同時講的, 接著講的]。any 是最常聽到的那一組，其他看是什麼人。
export const CATCH = {
  scold: {
    any: ['你什麼意思啊？', '叫你主管出來！小心我報警喔！'],
    uncle: ['你丟我？你現在是丟我嗎？', '叫你們經理出來！我今天跟你沒完！'],
    auntie: ['唉唷！你這個人怎麼這樣！', '主管呢？叫你們主管出來！我要報警了喔！'],
    student: ['欸不是，你丟我幹嘛啦！', '我要找你主管喔！我真的會報警喔！'],
    office: ['請問你剛剛是在丟客人嗎？', '麻煩請你主管出來。不然我就直接報警。'],
    delivery: ['蛤？你現在是怎樣？', '叫你主管出來啦！我趕時間，不要逼我報警！'],
  },
  tell: ['你看！你們行員拿東西丟我，你說要怎麼處理！'], // 襄理出來了，指著東西告狀
  cool: ['算了算了，懶得跟你計較。', '哼，下次再丟我試試看。'], // 你繼續做事、沒有再丟：碎念幾句氣就消了
  coolWindow: ['算了算了，趕快幫我辦一辦啦。'],
  guard: ['警衛！這個行員拿東西丟我，都沒有人要管嗎？'], // 在窗口被晾著：直接喊警衛
  noBoss: ['主管不在？好，那我自己報警！'], // 襄理請假那天
  call110: ['喂，110 嗎？桂圓銀行這裡，行員一直拿東西丟我！'], // 又被丟：真的報警
  boss: { line: '不好意思不好意思，是我們沒有教好……', after: '（小聲）你拿東西丟客人？等一下給我進來。' },
};

// 被塞 DM
export const DM = {
  uncle: { sold: false, say: '這個字這麼小誰看得到。你唸給我聽。', log: '{n} 把 DM 拿得很遠在看' },
  auntie: { sold: true, say: '辦這張有沒有送鍋子？有送我就辦。', log: '{n} 問辦卡送什麼，填了一張' },
  student: { sold: true, say: '學生也可以辦喔？額度多少？', log: '{n} 當場填了申請書' },
  office: { sold: false, say: '我有七張了，謝謝。', log: '{n} 把 DM 對折放回櫃檯' },
  rich: { sold: true, n: 2, say: '好啊，看你年輕人這麼拚，基金幫我扣十萬。', log: '{n} 很乾脆地簽了' },
  delivery: { sold: false, say: '我沒有薪轉啦，辦不過。', log: '{n} 把 DM 拿去墊便當' },
  accountant: { sold: false, say: '年費多少？循環利率多少？這上面沒寫。', log: '{n} 把 DM 的小字全部看完，沒辦' },
  rusher: { sold: true, regret: true, say: '辦！都辦！快點！', log: '{n} 看都沒看就簽了' }, // 沒講清楚就讓人簽：過幾分鐘他會打來取消
};

// 被丟到的警衛、主管（警察的在 police.js）
export const STAFF = {
  guard: [
    { say: '欸！我在站崗耶。', log: '{o}丟中警衛阿龍，他瞪了你一眼' },
    { say: '再丟我就登記了喔。', log: '{o}又丟中警衛阿龍，他走過來站在櫃檯旁', come: true },
    { say: '襄理，3 號這位我管不動，你來。', log: '{o}第三次丟中警衛阿龍，他用對講機叫襄理', boss: 2 },
  ],
  boss: [
    { say: '……這個我先收著。', log: '{o}丟中林襄理，他撿起來放進口袋', boss: 2, v: 'pocket' },
    { say: '你，下班來我辦公室一趟。', log: '{o}又丟中林襄理', boss: 3 },
    { say: '我現在就打給人資。', log: '{o}第三次丟中林襄理', boss: 3 },
  ],
};

// 輪到他時：看過什麼，態度就不一樣。條件由上到下比對，前面的優先。講「剛剛」的要真的是剛剛（r.lately：幾分鐘內）
export const ARRIVAL = [
  { id: 'hit_me', when: (c) => (c.hits ?? 0) > 0, line: ['剛剛那張我還留著。等一下一起算。', '我先講，你手不要動。'], face: 'angry', far: true, log: '被你丟過的 {n} 走到窗口，站得遠遠的' },
  { id: 'filming', when: (c) => c.filming, line: ['沒事沒事，你辦你的，我只是開著而已。'], film: true, log: '{n} 手機開著錄影走到窗口' },
  { id: 'viral', when: (c) => c.recognises, line: ['你就是那個丟號碼牌的喔？', '欸，你是影片那個對不對？可以合照嗎？'], film: true, log: '{n} 認出你是影片裡那個行員' },
  { id: 'saw_hurt', when: (c) => c.saw?.hurt, line: ['……證件在這。你不要碰我。', '我看到你剛剛怎麼對人家的。'], face: 'angry', far: true, hurry: 0.65, log: '{n} 看過你欺負人，把證件用推的，不肯靠近' },
  { id: 'saw_throw_fun', when: (c, r) => (c.saw?.throw_hit ?? 0) >= 1 && r.custTraits(c).humor > 0.55, line: ['剛剛那個可以再來一次嗎？我朋友不相信。', '欸你丟得很準耶，有練過？'], film: true, log: '{n} 一到窗口就問能不能再丟一次' },
  { id: 'saw_throw', when: (c) => (c.saw?.throw_hit ?? 0) >= 1, line: ['我東西放這裡。你……手不要動。', '我很快，你不要丟我。'], far: true, cower: true, log: '{n} 看過你丟人，把包包擋在胸前' },
  { id: 'saw_roast', when: (c) => c.saw?.mic_roast, line: ['你等一下不要廣播我喔，我很快。', '那支麥克風可以先關掉嗎？'], log: '{n} 先聲明不要廣播他' },
  { id: 'saw_alarm', when: (c, r) => c.saw?.alarm_false && r.lately('alarm_false', 20), line: ['剛剛警察衝進來是怎樣？你們被搶喔？'], log: '{n} 問剛剛警察衝進來是怎麼回事' },
  { id: 'saw_police', when: (c, r) => c.saw?.police && r.lately('police', 20), line: ['剛剛警察來是在查什麼？跟你有關嗎？'], log: '{n} 問警察剛剛來幹嘛' },
  { id: 'saw_away', when: (c) => (c.saw?.away ?? 0) >= 1, line: ['你們是不是都在後面聊天？我看你走掉好幾次。', '終於有人了。'], only: (c) => (c.saw.away > 1 ? 0 : 1), face: 'bored', hurry: 0.8, log: '{n} 一到窗口就唸你剛剛人不在' },
  { id: 'saw_eat', when: (c) => c.saw?.eat, line: ['便當好吃嗎？我在外面等你吃完欸。'], face: 'bored', log: '{n} 問你便當好不好吃' },
  { id: 'saw_yelled', when: (c, r) => c.saw?.yelled && r.lately('yelled', 5), line: ['剛剛那個人很誇張齁，辛苦了。', '你們這行也不好做。'], face: 'happy', calm: 1.25, log: '{n} 看到你剛剛被罵，講話特別客氣', nice: true },
  { id: 'saw_kind', when: (c, r) => c.saw?.help && r.lately('help', 15), line: ['剛剛看你出去幫忙，人不錯耶。'], face: 'happy', calm: 1.25, log: '{n} 說看到你剛剛出去幫忙', nice: true },
];

export const LINES = {
  bystander: ['阿嬤妳還好嗎？', '欸你很過分欸！', '這樣對老人家喔？', '有沒有怎樣？要不要坐一下？'],
  helpUp: ['阿伯你還好嗎？要不要叫救護車？', '先坐下先坐下。'],
  nearShock: ['嚇死人！', '欸欸欸！', '夭壽喔。'],
  whisper: ['他剛剛是不是丟東西？', '3 號那個是怎樣？', '你有看到嗎？'],
  informGo: ['我去跟警衛講。', '這個不講不行。'],
  informTell: ['警衛先生，3 號那個行員剛剛拿東西丟人。', '你們 3 號窗口那個，要不要處理一下？'],
  informStop: ['……算了算了。你下次不要這樣。', '好啦，我不講。你自己小心一點。'],
  informRun: ['你還丟！警衛！警衛！'],
  awayMild: ['請問……有人嗎？', '不好意思，請問還要多久？'],
  away1: ['欸？人咧？', '櫃檯有人嗎？', '喂？'],
  away2: ['有人在嗎！', '我在等欸！'],
  awayBack: ['你剛剛去哪裡？', '終於回來了……'],
  lobbyAsk: ['輪到我了沒？', '你們今天開幾個窗口啊？', '請問換外幣在哪裡辦？', '廁所在哪裡？', '你是不是要下班了？', '我的號碼剛剛是不是有叫？'],
  lobbyGrab: ['你過來！我等快一個小時了你知道嗎？', '啊怎麼只有兩個人在辦？效率很差耶！', '每次就是你們家最慢。'],
  lobbyGrandma: ['妹妹，我的號碼是不是過了？', '妹妹你吃飯沒？', '妹妹，那台補摺的機器我不會用……'],
  lobbySawThrow: ['你不要過來。', '欸你手上有沒有拿東西？'],
  spamArgue: ['我先的！', '我號碼比較前面欸！', '剛剛叫的是我吧？', '到底叫誰啦？'],
  notDone: ['欸，我還沒辦完欸。', '你在按什麼？', '你要叫下一個了喔？那我呢？'],
  gatePanic: ['欸！還沒三點半欸！', '我要出去啦！開門！', '幹嘛拉鐵門？！', '我車停在外面欸！'],
  poke: [['嗯？'], ['幹嘛？', '怎麼了？'], ['你一直點我幹嘛啦。', '你到底要不要辦？'], ['我要叫你們主管了喔。', '……']],
  pokeSoft: [['嗯？'], ['妹妹，怎麼了？'], ['要我再簽一次嗎？'], ['……']],
  recognise: ['欸，是影片那個。', '就是他啦，3 號。'],
  coins: ['我的零錢！那袋我存三年捏！', '不要踩！滾到椅子下面了啦！'],
  coinPick: ['這十塊誰的？', '滾到這邊了。'],
  owned: {
    uncle: '欸欸欸！那我的簿子捏！', auntie: '我的存摺！裡面夾著印鑑卡啦！', student: '那是我的欸！', office: '……那是我的存摺。',
    rich: '你知道那本裡面幾個零嗎？', delivery: '我的簿子！我還要拿去刷啦！', accountant: '那是公司的存摺。請你撿回來。', rusher: '沒關係我自己撿！你先辦！', grandma: '我的本子……',
  },
};
