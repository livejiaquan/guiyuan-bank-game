// 沒有自己合成音的名字由誰代打：程式叫得到、但音效表裡沒有的，或是錄音還沒到（斷網）的時候用。
import { STAND_IN } from './sfx.js';

Object.assign(STAND_IN, {
  drawer: 'drawer_open', drink: 'slurp', cup_seal_pop: 'cup_stab', car_pull_away: 'whoosh_heavy', cop_pant: 'grunt_m_2', footstep_heel: 'footstep', footstep_me: 'footstep',
  wp_draw: 'cloth_rustle', wp_holster: 'cloth_rustle', wp_dry: 'o_click', wp_mag_out: 'o_click', wp_mag_in: 'coins', wp_slide: 'o_click', wp_shell: 'o_coin_1', wp_pump: 'drawer_open', wp_longan: 'o_soft',
  wp_hit_wood: 's_wood', wp_hit_metal: 's_metal_1', wp_hit_glass: 's_glass_1', wp_hit_cloth: 's_soft', wp_hit_hard: 's_hard_1',
});
