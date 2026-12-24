// 亂丟亂砸用的合成音。一次撞擊 = 「東西本身的聲音」＋「被打到的面的聲音」兩層疊起來，
// 所以這裡分兩組：o_*（東西）和 s_*（面）。每一組有兩三個版本，播的時候再隨機變調（impacts.js）。
// 人聲只有不成字的悶哼、驚呼、碎念（共振峰合成），沒有任何錄音。
// 做法參考：模態合成（每種材質幾個固有頻率各自衰減）＋一小段雜訊當撞擊瞬間。

export function mayhemSounds({ clap, whistle, spinningCoin, edge, OH, OO, AH, EH }) {
  // 一下敲擊：短雜訊（撞擊瞬間）＋幾個共振
  const knock = (s, t, gain, partials, { low = 400, high = 5000, click = 0.5, decay = 70 } = {}) => {
    s.noise(t, 0.03, gain * click, { low, high, attack: 0.001, decay });
    s.modes(t, 0.6, gain, partials, 0.0015);
  };
  const breath = (s, t, dur, gain, up = true) => s.noise(t, dur, gain, { low: 700, high: 4200, attack: up ? dur * 0.7 : 0.01, release: up ? 0.03 : dur * 0.8 });
  const syll = (s, t, dur, pitch, bend, gain, f) => { s.vowel(t, dur, pitch, pitch * bend, gain, f); s.noise(t, Math.min(dur, 0.05), gain * 0.25, { low: 900, high: 3600, decay: 50 }); };
  const tom = (s, t, hz, gain) => { s.tone(t, 0.22, hz, hz * 0.62, gain, { attack: 0.002, decay: 16 }); s.noise(t, 0.05, gain * 0.5, { low: 200, high: 3000, decay: 60 }); };
  const cymbal = (s, t, dur, gain) => { s.noise(t, dur, gain, { low: 3800, high: 13000, attack: 0.002, decay: 5.5 }); s.metal(t, 3150, gain * 0.25, Math.min(dur, 0.5)); };

  return {
    // ---------- 防身用品（mayhem/weapons.js）：一聲爆裂加低頻，不是真槍的取樣 ----------
    wp_shot: [0.42, s => { s.noise(0, 0.05, 1, { low: 500, high: 9000, attack: 0.001, decay: 70 }); s.tone(0, 0.16, 190, 62, 0.9, { attack: 0.001, decay: 22 }); s.noise(0.03, 0.34, 0.3, { low: 250, high: 2600, attack: 0.01, decay: 9 }); }],
    wp_boom: [0.9, s => { s.noise(0, 0.09, 1, { low: 180, high: 7000, attack: 0.001, decay: 38 }); s.tone(0, 0.3, 120, 38, 1, { attack: 0.001, decay: 11 }); s.noise(0.05, 0.8, 0.42, { low: 120, high: 1800, attack: 0.02, decay: 5 }); }],
    wp_whip: [0.3, s => { s.noise(0, 0.13, 0.5, { low: 900, high: 5000, attack: 0.1, release: 0.02 }); s.noise(0.125, 0.03, 1, { low: 2200, high: 12000, attack: 0.001, decay: 120 }); s.tone(0.125, 0.06, 900, 300, 0.4, { attack: 0.001, decay: 50 }); }],
    wp_stab: [0.22, s => { s.noise(0, 0.05, 0.8, { low: 1800, high: 8000, attack: 0.02, decay: 60 }); s.tone(0.03, 0.13, 150, 70, 1, { attack: 0.002, decay: 28 }); s.noise(0.03, 0.1, 0.6, { low: 100, high: 900, attack: 0.003, decay: 30 }); }],

    // ---------- 東西本身 ----------
    o_paper_1: [0.12, s => { s.noise(0, 0.045, 1, { low: 1700, high: 9500, attack: 0.001, decay: 75 }); s.paper(0.012, 0.1, 0.35); }],
    o_paper_2: [0.14, s => { s.noise(0, 0.03, 0.9, { low: 2400, high: 11000, attack: 0.001, decay: 110 }); s.paper(0.02, 0.11, 0.5, 60); }],
    o_book_1: [0.2, s => { s.noise(0, 0.07, 1, { low: 260, high: 3400, attack: 0.001, decay: 48 }); s.tone(0, 0.11, 135, 78, 0.7, { attack: 0.002, decay: 30 }); s.paper(0.03, 0.15, 0.28); }],
    o_book_2: [0.22, s => { s.noise(0, 0.06, 1, { low: 380, high: 4200, attack: 0.001, decay: 55 }); s.tone(0, 0.1, 165, 92, 0.6, { attack: 0.002, decay: 34 }); s.paper(0.04, 0.17, 0.33, 45); }],
    o_wood_1: [0.2, s => knock(s, 0, 1, [[835, 1, 36], [1690, 0.5, 52], [2510, 0.26, 70], [3900, 0.1, 90]], { low: 900, high: 6000 })],
    o_wood_2: [0.2, s => knock(s, 0, 1, [[700, 1, 32], [1480, 0.55, 48], [2260, 0.22, 66]], { low: 700, high: 5200 })],
    o_plastic_1: [0.26, s => {
      knock(s, 0, 1, [[1380, 1, 60], [2290, 0.6, 75], [3650, 0.3, 95]], { low: 1500, high: 8000 });
      knock(s, 0.034, 0.55, [[1620, 1, 70], [2710, 0.5, 90]], { low: 1500, high: 8000 });
      knock(s, 0.078, 0.34, [[1210, 1, 70], [3020, 0.5, 95]], { low: 1500, high: 8000 });
      s.noise(0.01, 0.14, 0.2, { low: 2600, high: 9000, pulse: 90, decay: 18 }); // 按鍵喀啦
    }],
    o_plastic_2: [0.24, s => {
      knock(s, 0, 1, [[1090, 1, 55], [1980, 0.6, 70], [3310, 0.3, 90]], { low: 1300, high: 7000 });
      knock(s, 0.051, 0.5, [[1450, 1, 72], [2480, 0.4, 92]], { low: 1500, high: 8000 });
      s.noise(0.012, 0.12, 0.17, { low: 2400, high: 8000, pulse: 70, decay: 22 });
    }],
    o_click: [0.09, s => knock(s, 0, 1, [[3250, 1, 95], [5120, 0.5, 130]], { low: 3500, high: 10000, decay: 160 })],
    o_coinbag: [0.5, s => {
      s.tone(0, 0.16, 96, 52, 1, { attack: 0.002, decay: 24 });
      s.noise(0, 0.14, 0.7, { low: 120, high: 1300, attack: 0.002, decay: 30 });
      for (let i = 0; i < 9; i++) s.metal(0.004 + s.random() ** 1.5 * 0.16, s.range(2100, 5200), s.range(0.12, 0.34), 0.11);
      s.noise(0.02, 0.2, 0.16, { low: 3000, high: 9000, pulse: 55, decay: 14 });
    }],
    o_coin_1: [0.34, s => { s.metal(0, 4150, 1, 0.3); s.metal(0.11, 4380, 0.36, 0.2); }],
    o_coin_2: [0.3, s => { s.metal(0, 3620, 1, 0.26); s.metal(0.085, 3460, 0.3, 0.18); s.metal(0.15, 3700, 0.14, 0.12); }],
    o_coin_3: [0.3, s => { s.metal(0, 4720, 1, 0.28); s.metal(0.13, 4560, 0.27, 0.16); }],
    o_food_1: [0.34, s => {
      s.noise(0, 0.26, 1, { low: 190, high: 1900, attack: 0.002, pulse: 37, decay: 13 });
      s.tone(0, 0.2, 190, 58, 0.75, { attack: 0.002, mod: 0.18, decay: 14 });
      s.noise(0.03, 0.2, 0.3, { low: 1500, high: 6000, pulse: 61, decay: 16 });
    }],
    o_food_2: [0.36, s => {
      s.noise(0, 0.3, 1, { low: 150, high: 1500, attack: 0.003, pulse: 29, decay: 11 });
      s.tone(0.004, 0.24, 230, 66, 0.7, { attack: 0.003, mod: 0.22, decay: 12 });
      s.noise(0.06, 0.2, 0.26, { low: 1800, high: 7000, pulse: 47, decay: 18 });
    }],
    o_soft: [0.2, s => { s.tone(0, 0.16, 142, 68, 1, { attack: 0.003, decay: 26 }); s.noise(0, 0.12, 0.6, { low: 90, high: 760, attack: 0.003, decay: 30 }); }],

    // ---------- 被打到的面 ----------
    s_hard_1: [0.2, s => { s.impact(0, 1, 118); s.noise(0, 0.1, 0.5, { low: 150, high: 1250, attack: 0.002, decay: 36 }); }],
    s_hard_2: [0.2, s => { s.impact(0, 1, 96); s.noise(0, 0.12, 0.55, { low: 130, high: 980, attack: 0.002, decay: 30 }); }],
    s_glass_1: [0.7, s => {
      knock(s, 0, 1, [[1920, 1, 8], [2870, 0.7, 11], [4230, 0.46, 15], [5610, 0.3, 21], [7420, 0.16, 30]], { low: 2500, high: 9000, click: 0.6, decay: 120 });
      s.tone(0.004, 0.42, 186, 180, 0.34, { attack: 0.004, tremolo: 0.7, decay: 9 }); // 整片玻璃在框裡抖
    }],
    s_glass_2: [0.66, s => {
      knock(s, 0, 1, [[1640, 1, 9], [2510, 0.72, 12], [3770, 0.42, 17], [5080, 0.28, 23], [6830, 0.14, 33]], { low: 2300, high: 8500, click: 0.6, decay: 120 });
      s.tone(0.004, 0.38, 162, 157, 0.3, { attack: 0.004, tremolo: 0.75, decay: 10 });
    }],
    s_metal_1: [0.72, s => {
      knock(s, 0, 1, [[412, 1, 6], [1094, 0.62, 8], [2147, 0.4, 11], [3476, 0.2, 15], [5210, 0.1, 24]], { low: 1200, high: 8000, click: 0.45, decay: 90 });
    }],
    s_metal_2: [0.66, s => {
      knock(s, 0, 1, [[533, 1, 7], [1408, 0.55, 9], [2630, 0.38, 13], [4120, 0.16, 19]], { low: 1200, high: 8000, click: 0.45, decay: 90 });
    }],
    s_wood: [0.26, s => { knock(s, 0, 1, [[212, 1, 22], [458, 0.6, 30], [986, 0.3, 42]], { low: 300, high: 2600, click: 0.5, decay: 60 }); }],
    s_soft: [0.26, s => { s.noise(0, 0.2, 1, { low: 70, high: 560, attack: 0.012, decay: 22 }); s.tone(0, 0.16, 92, 54, 0.6, { attack: 0.01, decay: 22 }); }],
    s_tile: [0.24, s => {
      s.impact(0, 1, 205);
      s.noise(0, 0.02, 0.7, { low: 2200, high: 7000, attack: 0.001, decay: 110 });
      s.noise(0.02, 0.2, 0.09, { low: 400, high: 2600, attack: 0.01, decay: 12 }); // 大廳的一點殘響
    }],
    s_screen: [0.34, s => {
      knock(s, 0, 1, [[332, 1, 25], [716, 0.5, 34], [1520, 0.2, 50]], { low: 600, high: 4000, click: 0.5 });
      s.tone(0.02, 0.16, 61, 55, 0.5, { attack: 0.004, mod: 1.4, ratio: 7, decay: 12 }); // 滋一聲
      s.noise(0.03, 0.2, 0.2, { low: 3000, high: 9000, pulse: 120, decay: 16 });
    }],
    s_body_1: [0.22, s => { s.tone(0, 0.15, 112, 58, 1, { attack: 0.003, decay: 26 }); s.noise(0, 0.11, 0.7, { low: 90, high: 900, attack: 0.002, decay: 30 }); s.paper(0.02, 0.13, 0.2); }],
    s_body_2: [0.22, s => { s.tone(0, 0.16, 96, 50, 1, { attack: 0.003, decay: 23 }); s.noise(0, 0.12, 0.75, { low: 110, high: 1100, attack: 0.002, decay: 27 }); s.paper(0.025, 0.13, 0.17); }],
    // 卡通的「叩」：空心的、有一點往下掉的音高
    s_head_1: [0.26, s => { knock(s, 0, 1, [[545, 1, 18], [1125, 0.45, 30], [1695, 0.2, 42]], { low: 500, high: 3000, click: 0.4 }); s.tone(0, 0.12, 320, 176, 0.5, { attack: 0.002, decay: 24 }); }],
    s_head_2: [0.26, s => { knock(s, 0, 1, [[468, 1, 17], [965, 0.5, 28], [1530, 0.2, 40]], { low: 500, high: 3000, click: 0.4 }); s.tone(0, 0.12, 280, 150, 0.5, { attack: 0.002, decay: 22 }); }],
    s_helmet: [0.2, s => knock(s, 0, 1, [[905, 1, 28], [1910, 0.5, 40], [3120, 0.3, 56]], { low: 1000, high: 6000 })],

    // ---------- 揮出去、飛、滾、倒 ----------
    whoosh_light: [0.22, s => s.noise(0, 0.21, 1, { low: 900, high: 7000, attack: 0.08, release: 0.11 })],
    whoosh_heavy: [0.46, s => { s.noise(0, 0.44, 1, { low: 150, high: 2600, attack: 0.19, release: 0.21 }); s.tone(0.1, 0.33, 410, 105, 0.3, { attack: 0.09, release: 0.16 }); }],
    paper_flap: [0.26, s => { s.paper(0, 0.22, 1, 34); }, false, 0.5],
    coin_roll: [1.1, s => {
      s.noise(0, 0.8, 0.5, { low: 2600, high: 8200, attack: 0.03, release: 0.3, pulse: 44, depth: 0.9 });
      s.tone(0, 0.8, 3350, 3210, 0.4, { attack: 0.02, release: 0.3, tremolo: 0.9 });
      spinningCoin(s, 0.74, 3300, 0.8, 7);
    }, false, 0.6],
    post_fall: [0.9, s => {
      knock(s, 0, 1, [[262, 1, 7], [688, 0.62, 9], [1483, 0.42, 12], [2890, 0.2, 18]], { low: 800, high: 7000, click: 0.6, decay: 80 });
      s.bell(0.004, 905, 0.3, 0.5);
      knock(s, 0.17, 0.5, [[262, 1, 9], [688, 0.5, 12], [1483, 0.3, 16]], { low: 800, high: 6000, click: 0.4 });
      knock(s, 0.29, 0.24, [[262, 1, 12], [688, 0.5, 15]], { low: 800, high: 5000, click: 0.3 });
    }],
    belt_whip: [0.3, s => { s.noise(0, 0.2, 1, { low: 900, high: 6500, attack: 0.004, decay: 16 }); s.tone(0, 0.18, 720, 210, 0.5, { attack: 0.004, decay: 14 }); s.noise(0.19, 0.06, 0.5, { low: 1500, high: 7000, attack: 0.001, decay: 60 }); }],
    clatter_small: [0.42, s => {
      for (let i = 0; i < 5; i++) knock(s, s.random() ** 1.3 * 0.26, s.range(0.35, 1), [[s.range(1100, 1900), 1, 60], [s.range(2400, 3900), 0.5, 85]], { low: 1500, high: 8000 });
    }],
    sign_flop: [0.4, s => {
      s.noise(0, 0.09, 1, { low: 300, high: 4200, attack: 0.001, decay: 40 });
      knock(s, 0, 0.8, [[310, 1, 20], [760, 0.5, 30], [1740, 0.25, 44]], { low: 600, high: 5000 });
      knock(s, 0.14, 0.4, [[330, 1, 24], [820, 0.5, 34]], { low: 600, high: 5000 });
    }],
    butt_bump: [0.5, s => {
      s.tone(0, 0.2, 98, 46, 1, { attack: 0.004, decay: 18 });
      s.noise(0, 0.16, 0.6, { low: 80, high: 700, attack: 0.004, decay: 24 });
      s.tone(0.05, 0.4, 236, 150, 0.22, { mod: 0.2, ratio: 2.6, vibrato: 0.2, decay: 7 }); // 一點點彈簧感
    }],
    cloth_rustle: [0.5, s => { s.paper(0, 0.22, 0.6, 21); s.paper(0.2, 0.26, 0.5, 17); }, false, 0.4],

    // ---------- 被打到的人：悶哼、驚叫、碎念 ----------
    cop_pant: [0.42, s => { breath(s, 0, 0.17, 0.5, true); breath(s, 0.19, 0.22, 0.7, false); }],
    grunt_m_1: [0.26, s => { syll(s, 0, 0.17, 128, 0.74, 1, OH); breath(s, 0.12, 0.12, 0.14, false); }],
    grunt_m_2: [0.3, s => { syll(s, 0, 0.21, 146, 0.7, 1, EH); breath(s, 0.15, 0.13, 0.12, false); }],
    grunt_f_1: [0.26, s => { syll(s, 0, 0.17, 232, 0.78, 1, OH); breath(s, 0.12, 0.12, 0.12, false); }],
    grunt_f_2: [0.3, s => { syll(s, 0, 0.2, 258, 0.74, 1, EH); breath(s, 0.15, 0.13, 0.1, false); }],
    yelp_m: [0.42, s => { syll(s, 0, 0.14, 172, 1.4, 0.9, AH); syll(s, 0.11, 0.28, 240, 0.62, 1, AH); }],
    yelp_f: [0.42, s => { syll(s, 0, 0.14, 318, 1.34, 0.9, AH); syll(s, 0.11, 0.28, 424, 0.64, 1, AH); }],
    oof_m: [0.5, s => { syll(s, 0, 0.36, 116, 0.6, 1, OO); breath(s, 0.2, 0.26, 0.2, false); }],
    oof_f: [0.5, s => { syll(s, 0, 0.34, 214, 0.64, 1, OO); breath(s, 0.2, 0.26, 0.17, false); }],
    mutter_m: [1.3, s => {
      const f = [OH, EH, OO, AH, EH, OH, OO];
      let t = 0.02;
      for (let i = 0; i < 7; i++) { const d = s.range(0.09, 0.17); syll(s, t, d, 132 - i * 5 + s.range(-8, 8), s.range(0.9, 1.06), s.range(0.5, 1), f[i]); t += d + s.range(0.02, 0.06); }
    }, false, 0.5],
    mutter_f: [1.3, s => {
      const f = [EH, OH, AH, EH, OO, EH, OH];
      let t = 0.02;
      for (let i = 0; i < 7; i++) { const d = s.range(0.09, 0.16); syll(s, t, d, 236 - i * 8 + s.range(-12, 12), s.range(0.9, 1.08), s.range(0.5, 1), f[i]); t += d + s.range(0.02, 0.06); }
    }, false, 0.5],

    // ---------- 旁邊的人：倒抽一口氣、偷笑、鼓掌 ----------
    gasp_1: [0.42, s => { breath(s, 0, 0.3, 1, true); s.vowel(0.08, 0.26, 240, 330, 0.3, OO); }, false, 0.6],
    gasp_2: [0.46, s => { breath(s, 0, 0.34, 1, true); s.vowel(0.1, 0.28, 168, 236, 0.3, OO); }, false, 0.6],
    snicker_1: [0.8, s => { for (let i = 0; i < 6; i++) syll(s, 0.02 + i * 0.112, 0.07, 250 - i * 11, 0.9, 1 - i * 0.11, EH); }, false, 0.55],
    snicker_2: [0.72, s => { for (let i = 0; i < 5; i++) syll(s, 0.02 + i * 0.125, 0.08, 158 - i * 8, 0.88, 1 - i * 0.13, EH); }, false, 0.55],
    laugh_small: [1.2, s => {
      for (const [t0, p] of [[0, 268], [0.09, 172], [0.31, 214]]) for (let i = 0; i < 6; i++) syll(s, t0 + i * s.range(0.105, 0.13), 0.075, p - i * 9, 0.9, (1 - i * 0.12) * 0.7, i % 2 ? AH : EH);
    }, false, 0.6],
    claps_few: [1.3, s => {
      let a = 0.02, b = 0.11;
      for (let i = 0; i < 6; i++) { clap(s, a, s.range(0.6, 1)); a += s.range(0.17, 0.2); }
      for (let i = 0; i < 5; i++) { clap(s, b, s.range(0.35, 0.6)); b += s.range(0.2, 0.25); }
    }, false, 0.6],
    ooh_small: [0.9, s => {
      s.noise(0, 0.9, 0.08, { low: 300, high: 1800, attack: 0.2, release: 0.4 });
      for (let i = 0; i < 6; i++) { const p = s.range(120, 270); s.vowel(s.range(0, 0.14), s.range(0.5, 0.72), p, p * s.range(1.22, 1.42), s.range(0.25, 0.5), OO); }
    }, false, 0.6],

    // ---------- 連續命中越來越誇張 ----------
    rimshot: [0.95, s => { tom(s, 0, 176, 1); tom(s, 0.15, 132, 0.9); cymbal(s, 0.33, 0.6, 0.6); }, false, 0.6],
    sting_boing: [0.7, s => { s.tone(0, 0.66, 260, 150, 1, { mod: 0.24, ratio: 2.6, vibrato: 0.32, decay: 4.6 }); whistle(s, 0, 0.26, 520, 1500, 0.3); }, false, 0.55],
    sting_tada: [1.1, s => {
      for (const [t, hz, g] of [[0, 523, 0.7], [0.11, 659, 0.75], [0.22, 784, 0.8], [0.36, 1047, 1]]) { s.tone(t, 0.5, hz, hz, g * 0.6, { attack: 0.006, mod: 0.5, ratio: 1, decay: 5 }); s.tone(t, 0.4, hz * 2, hz * 2, g * 0.2, { attack: 0.006, decay: 8 }); }
      cymbal(s, 0.36, 0.7, 0.45);
    }, false, 0.55],

    // ---------- 分行環境 ----------
    amb_aircon: [4, s => {
      s.roomNoise(0.6, 70, 380);
      s.roomNoise(0.12, 900, 3200);
      s.layer(0, s.duration, (t) => 0.05 * Math.sin(2 * Math.PI * 120 * t) + 0.02 * Math.sin(2 * Math.PI * 240 * t));
      s.noise(0, s.duration, 0.03, { low: 1800, high: 4200, attack: 0.2, release: 0.2, pulse: 11, depth: 0.9 }); // 出風口葉片
    }, true],
    door_slide: [1.0, s => {
      s.tone(0, 0.9, 214, 262, 0.4, { attack: 0.12, release: 0.3, mod: 0.5, ratio: 3 });
      s.noise(0, 0.95, 0.7, { low: 260, high: 2100, attack: 0.25, release: 0.4 });
      s.noise(0.82, 0.1, 0.5, { low: 150, high: 900, attack: 0.004, decay: 30 }); // 門到底
    }, false, 0.5],
    chair_creak: [0.4, s => { s.tone(0, 0.3, 312, 236, 1, { attack: 0.03, release: 0.1, vibrato: 0.05, mod: 0.8, ratio: 2.4 }); s.noise(0, 0.3, 0.15, { low: 500, high: 2600, attack: 0.04, release: 0.1 }); }, false, 0.35],
    cough: [0.5, s => {
      for (const t of [0, 0.19]) { s.noise(t, 0.13, 1, { low: 300, high: 3200, attack: 0.004, decay: 26 }); s.vowel(t, 0.12, 150, 110, 0.5, AH); }
    }, false, 0.4],
    sniffle_keys: [0.5, s => { for (let i = 0; i < 4; i++) s.metal(0.02 + i * 0.09 + s.range(0, 0.03), s.range(4200, 6800), s.range(0.4, 1), 0.08); }, false, 0.35], // 鑰匙串晃一下
  };
}

// 這些比較低沉或比較遠，用一半取樣率算就夠
export const MAYHEM_SOFT = ['amb_aircon', 'door_slide', 's_soft', 'butt_bump', 'ooh_small'];
