// 合成音和播放器共用的數字。單獨一個檔，播放器才不用為了這兩個數字把整套合成音拉進首屏
export const SAMPLE_RATE = 32000
export const MUSIC_PITCH = Object.freeze({ piano: 60, bass: 36 }) // 樂器原本的音高（MIDI）
