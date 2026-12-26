// 心情好、客氣、緊張的人才有的小動作。跟日常客人的資料一起載入（game/daily-people.js），開門前就準備好。
import { addMotions, easeBetween as ease, hands, mix, restX, restY } from './motion.js';

const right = (p, x, y, z, k = 1) => { p.rx = mix(restX, x, k); p.ry = mix(restY, y, k); p.rz = mix(0.04, z, k); };
const left = (p, x, y, z, k = 1) => { p.lx = mix(-restX, x, k); p.ly = mix(restY, y, k); p.lz = mix(0.04, z, k); };

addMotions({
  // 心裡在哼歌：頭跟著拍子點、肩膀左右晃，手在大腿旁邊打拍子
  nice_hum(p, t) {
    const k = ease(t, 0, 0.5), b = Math.sin(t * 5.2), h = Math.max(0, Math.sin(t * 5.2 * 2));
    p.nod = (0.05 + 0.09 * h) * k; p.sway = 0.055 * b * k; p.turn = 0.12 * Math.sin(t * 1.3) * k; p.chZ = -0.04 * b * k;
    p.lSh = 0.012 * Math.max(0, b) * k; p.rSh = 0.012 * Math.max(0, -b) * k;
    right(p, 0.17, 0.14 + 0.03 * h, 0.17, k); p.rCurl = 0.35;
  },
  // 坐立難安：兩手在胸前一直轉號碼牌，左看右看，重心換來換去
  nice_fuss(p, t) {
    const k = ease(t, 0, 0.35), w = Math.sin(t * 7.5);
    hands(p, 0.045, 0.33, 0.27); p.lx += 0.012 * w; p.rx += 0.012 * w; p.ly += 0.015 * w; p.ry -= 0.015 * w;
    p.lCurl = p.rCurl = 0.7; p.turn = 0.34 * Math.sin(t * 1.15) * k; p.nod = (0.16 + 0.05 * Math.sin(t * 2.3)) * k;
    p.sway = 0.03 * Math.sin(t * 1.9) * k; p.lSh = p.rSh = 0.02 * k; p.lean = 0.05 * k;
  },
  // 嚇到了、替你擔心：兩手抓著胸口，肩膀縮起來，微微發抖（長輩、抱小孩的聽到槍聲：不抱頭、不趴下）
  nice_worry(p, t) {
    const k = ease(t, 0, 0.18), w = Math.sin(t * 23) * 0.004 * (0.6 + 0.4 * Math.sin(t * 1.7));
    hands(p, 0.05, 0.47, 0.17); p.lx += w; p.rx += w; p.ly += 0.03; p.lCurl = p.rCurl = 0.75;
    p.lSh = p.rSh = 0.05 * k; p.lean = (0.05 - 0.12 * (1 - ease(t, 0.15, 0.6))) * k; p.nod = 0.05 * k; p.sway = w * 2;
  },
  // 點頭致意：身體前傾一點點，不是賠罪那種鞠躬
  nice_nod(p, t) {
    const k = ease(t, 0.05, 0.4) * (1 - ease(t, 0.75, 1.2)); p.lean = 0.24 * k; p.nod = 0.26 * k;
    right(p, 0.07, 0.2, 0.2, k); left(p, -0.07, 0.2, 0.2, k); p.lCurl = p.rCurl = 0.3;
  },
  // 要認真了：十指交扣往前推，脖子左右各扳一下
  nice_crack(p, t) {
    const k = ease(t, 0, 0.5), push = ease(t, 0.6, 1.2) * (1 - ease(t, 2.4, 2.9)); hands(p, 0.03, 0.34 - 0.04 * push, 0.24 + 0.16 * push);
    p.lCurl = p.rCurl = 0.8 - 0.5 * push; p.sway = 0.1 * (ease(t, 1.1, 1.5) - 2 * ease(t, 1.9, 2.3) + ease(t, 2.7, 3.1)) * k; p.lSh = p.rSh = 0.025 * push; p.lean = -0.05 * k;
  },
  // 替別人指路：一手指著機器，另一手比「按一下」
  nice_show(p, t) {
    const k = ease(t, 0, 0.4), tap = Math.max(0, Math.sin(t * 4.2)); p.twist = -0.18 * k; p.lean = 0.08 * k;
    right(p, 0.2, 0.52, 0.4 + 0.05 * tap, k); p.rCurl = 0.9; p.rIndex = 1; left(p, -0.16, 0.3, 0.2, k);
  },
});
