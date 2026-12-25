// talkdown.js 用的句子：全部是已經錄好的，從劇本和別的表借來的（tools/rush-test.mjs 會核對）。純資料，不 import 任何東西。
// [泡泡上的字, 講出口的話, 音檔, 幾秒]
export const TALK = {
  nice: [['不好意思', '不好意思，真的很不好意思。', 'sc_taiwan_check_ticket_c1', 2.78], ['您好，請坐', '您好，請坐，要不要喝水？', 'sc_threads_silent_c2', 3.62]],
  boss: [['我請襄理來', '我請襄理出來，跟您說明。', 'sc_ama_300k_use_c2', 2.69]],
  rude: [['我數到三', '慢慢來。我數到三。', 'sc_know_who_i_am_slow_c1', 2.18], ['門在後面，慢走', '門在您後面。慢走，不送。', 'sc_know_who_i_am_cam_c2', 3.1]],
};
export const SOFTEN = { win: ['算了算了，趕快幫我辦一辦啦。', '……好啦。我小聲一點啦。'], off: ['算了算了，懶得跟你計較。', '……算了算了。你下次不要這樣。'], pay: ['算了！我去別家繳！'] }; // 他聽完：還要辦的、要走的
