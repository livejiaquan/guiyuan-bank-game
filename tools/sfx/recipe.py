"""每個音效怎麼剪、怎麼疊。takes 裡每一項是一個變化版；一個變化版是幾層 (檔名片段, 從第幾秒, 剪多長, {選項})。
選項見 build.py 的 layer()。順序＝遊戲載入順序，常聽到的放前面。"""
SYNTH = set()  # 重做的合成音（真機器本來就是電子音的）
RECIPE = {}

# 蓋章：木桌重擊當主體＋橡皮按下去的悶聲（低頻）＋章身機關的喀＋桌上東西跟著震一下
TABLE, WHACK, HOLLOW, OBJ = 'R22-36', 'R24-08', 'R22-35', 'R19-09'
def stamp(body, rate=1.0, after=11.10):
    return [
        (TABLE, body, 0.40, dict(gain=1.0, rate=rate, fout=0.12)),
        (WHACK, 21.59, 0.24, dict(gain=0.45, rate=0.85, lp=300, fout=0.10)),
        (HOLLOW, 81.44, 0.12, dict(gain=0.12, rate=1.6, hp=1500, fout=0.05)),
        (OBJ, after, 0.20, dict(gain=0.12, at=0.09, rate=1.2, hp=300, fout=0.10)),
    ]
RECIPE['stamp'] = dict(vary=0.03, kbps=96, db=2, takes=[stamp(132.01), stamp(111.23), stamp(114.52, 1, 7.71), stamp(135.13)])
# 紙：翻雜誌、抖單張紙
MAG, SHEET, RATTLE = 'R17-54', 'R19-10', 'R17-42'
RECIPE['paper'] = dict(vary=0.07, takes=[
    [(MAG, 4.34, 0.42, dict(rate=1.1, fout=0.15))], [(MAG, 2.56, 0.20, {}), (SHEET, 4.09, 0.36, dict(at=0.05, gain=0.5, fout=0.15))],
    [(MAG, 9.38, 0.36, dict(fout=0.12))], [(MAG, 11.41, 0.42, dict(fout=0.15))], [(MAG, 0.95, 0.46, dict(rate=1.15, fout=0.15))]])
# 鐵門：電動車庫門的馬達＋鐵捲片聲，最後重重落地
GARAGE, SLAM, HEAVY = 'Electric garage', 'R18-37', 'G31-45'
RECIPE['gate_down'] = dict(vary=0, kbps=56, sr=32000, db=3, takes=[[
    (GARAGE, 1.99, 3.15, dict(gain=0.8, fin=0.03, fout=0.15, snap=False)), ('G31-01', 23.85, 1.30, dict(gain=0.35, at=1.7, rate=0.9, fout=0.2)),
    (SLAM, 1.75, 1.05, dict(gain=1.0, at=3.05, fout=0.4)), (HEAVY, 13.60, 0.6, dict(gain=0.5, at=3.06, fout=0.3))]])
RECIPE['gate_up'] = dict(vary=0, kbps=56, sr=32000, db=2, takes=[[
    ('G31-01', 14.37, 0.55, dict(gain=0.6, fout=0.2)), (GARAGE, 22.83, 3.1, dict(gain=0.85, at=0.10, fin=0.05, fout=0.12, snap=False)), (SLAM, 1.80, 0.6, dict(gain=0.45, at=3.1, rate=1.35, fout=0.3))]])

# 點鈔機：幸運輪的撥片轉到飛快，就是鈔票一張張彈過去的聲音；底下墊馬達，最後停住＋嗶
FORTUNE, MOTOR = 'Wheel of fortune spins', 'R28-06'
def counter(start, rate, sec, end=0.12):
    return [(FORTUNE, start, sec * rate, dict(rate=rate, hp=260, fin=0.05, fout=0.06, dn=0.8, snap=False)), (MAG, 4.36, 1.0, dict(gain=0.25, rate=1.2, hp=1500, at=0.05)),
            (MOTOR, 1.4, sec, dict(gain=0.30, fin=0.08, fout=0.15, lp=1800, snap=False)), (OBJ, 7.71, 0.12, dict(gain=0.4, at=sec, rate=1.4))]
import synth as sy
def beep_at(*spec, dur=0.3): return lambda: sy.beeps(spec, dur)
RECIPE['counting_machine'] = dict(vary=0.02, kbps=64, takes=[
    counter(32.0, 1.0, 1.84) + [(beep_at((0, 2050, 0.11)), 0.5, 1.93)], counter(34.2, 1.05, 1.84) + [(beep_at((0, 2050, 0.11)), 0.5, 1.93)]])

# 硬幣
PALM, BAGC, ENG, DROP1, FLOOR, WBOX, BOX = 'Shaking_coins', 'Bag_of_coins', 'English_coins', 'Coin_dropped_on', 'Coins_dropped_on', 'wooden_moneybox', 'metallic_moneybox.mp3'
CLINK = [(PALM, 0.33, 0.5), (PALM, 1.09, 0.5), (ENG, 18.90, 0.45), (PALM, 1.85, 0.5)]
def C(i, **o): return (*CLINK[i % 4], dict(fout=0.12, **o))
CLANK, TREASURE = 'R15-81', 'R27-31'
RECIPE['coins'] = dict(vary=0.05, takes=[
    [(PALM, 0.33, 0.7, dict(fout=0.15))], [(PALM, 1.09, 0.7, dict(fout=0.15)), (CLANK, 1.25, 0.5, dict(at=0.06, gain=0.2, fout=0.2))],
    [(PALM, 1.85, 0.6, dict(fout=0.15))], [(ENG, 20.05, 0.45, dict(fout=0.12)), (ENG, 9.95, 0.5, dict(at=0.2, gain=0.7, fout=0.15))]])
RECIPE['coin_single'] = dict(vary=0.05, takes=[[(DROP1, 0.55, 1.2, dict(fout=0.3))], [(WBOX, 1.90, 0.35, dict(fout=0.12))], [(WBOX, 3.09, 0.35, dict(fout=0.12))], [(WBOX, 0.88, 0.40, dict(fout=0.14)), (WBOX, 4.28, 0.22, dict(at=0.21, gain=0.35, rate=1.1, fout=0.1))], [(WBOX, 4.28, 0.35, dict(fout=0.12, rate=0.96)), (WBOX, 1.90, 0.2, dict(at=0.24, gain=0.3, rate=1.08, fout=0.1))]])
def spill(o): return [(FLOOR, 0.6, 3.2, dict(fout=0.4, rate=1 - 0.05 * o)), (DROP1, 0.55, 1.2, dict(at=0.25 + 0.3 * o, gain=0.5, rate=1.06 + 0.06 * o, fout=0.3)), (FLOOR, 0.6, 2.6, dict(at=0.45 + 0.15 * o, gain=0.7, rate=1.09, fout=0.4))]
RECIPE['coin_spill'] = dict(vary=0.03, kbps=72, takes=[spill(0), spill(1)])

# 收銀機：拉桿喀一聲、鈴「鏘」、抽屜滑出、硬幣震一下
OFFICE, BELLS, DRAW = 'R17-02', 'G20-10', 'R16-38'
GLASS = 'BELLS__BELLHand'
RECIPE['cha_ching'] = dict(vary=0, takes=[[
    (OFFICE, 22.64, 0.16, dict(gain=0.5)), (BELLS, 9.62, 1.6, dict(at=0.13, rate=1.35, fout=0.5)), (GLASS, 0.16, 2.6, dict(at=0.13, gain=0.5, rate=2, fout=0.8)), (DRAW, 6.9, 1.5, dict(gain=0.4, at=0.16, rate=1.5, snap=False)), C(1, gain=0.35, at=0.45)]])
RECIPE['cash_drawer'] = dict(vary=0.03, takes=[
    [(OFFICE, 22.64, 0.14, dict(gain=0.5)), (DRAW, 7.64, 1.0, dict(at=0.05, rate=1.15, fout=0.2)), C(0, at=0.52, gain=0.35), C(2, at=0.60, gain=0.2)],
    [(OFFICE, 22.64, 0.14, dict(gain=0.5, rate=0.9)), (DRAW, 15.9, 1.1, dict(at=0.05, rate=1.2, fout=0.2)), C(1, at=0.62, gain=0.35)]])
RECIPE['drawer_open'] = dict(vary=0.05, takes=[[(DRAW, 15.51, 1.3, dict(rate=1.1, fout=0.2))], [(DRAW, 7.64, 1.1, dict(rate=1.0, fout=0.2))], [(DRAW, 4.90, 0.66, dict(fout=0.1))]])

# 紙類
CARDS, POKER = 'R17-43', 'R17-58'
RECIPE['paper_slide'] = dict(vary=0.06, takes=[[(MAG, 8.6, 0.5, dict(lp=8000, fout=0.12)), (OBJ, 7.71, 0.1, dict(gain=0.12, at=0.3))], [(SHEET, 3.34, 0.6, dict(rate=1.2, fout=0.15))], [(SHEET, 10.0, 0.5, dict(lp=8000, fout=0.12))]])
RECIPE['paper_flutter'] = dict(vary=0.05, takes=[
    [(MAG, 4.36, 1.0, dict(gain=0.9)), (RATTLE, 26.36, 1.3, dict(at=0.2, gain=0.6, fout=0.5)), (MAG, 8.6, 0.5, dict(at=0.9, gain=0.4, rate=0.9, fout=0.12))],
    [(MAG, 6.58, 1.25, dict(gain=0.9)), (RATTLE, 23.0, 1.4, dict(at=0.2, gain=0.6, fout=0.5)), (SHEET, 10.0, 0.5, dict(at=0.8, gain=0.45, rate=1.1, fout=0.12))]])
RECIPE['newspaper'] = dict(vary=0.04, takes=[[('R15-04', 0.95, 0.45, dict(rate=0.95)), (RATTLE, 26.36, 1.1, dict(at=0.12, gain=0.7, fout=0.3))], [('R15-04', 0.95, 0.45, dict(rate=0.85)), (RATTLE, 22.5, 1.1, dict(at=0.15, gain=0.7, fout=0.3))]])
PEN = 'R09-64'
def strokes(*l): return [(PEN, s, d, dict(at=at, lp=6500, rate=r, fin=0.02, fout=0.03)) for at, s, d, r in l]
RECIPE['pen_scribble'] = dict(vary=0.06, takes=[strokes((0, 1.28, 0.3, 1), (0.27, 1.83, 0.28, 1.05), (0.52, 1.30, 0.3, 1.1)), strokes((0, 1.83, 0.28, 0.95), (0.24, 1.28, 0.38, 1.05), (0.58, 1.85, 0.2, 1.1)), strokes((0, 1.30, 0.36, 0.92), (0.33, 1.83, 0.26, 1.1), (0.55, 1.30, 0.22, 1.15))])

# 印表機：加速的 IBM 打字球當針頭，電傳打字機當機構
IBM, TELE, RIP = 'G32-07', 'R20-17', 'R20-12'
def passbook(a, b, r=1.6, t=0.2, end=7.71):  # 存摺吸進去、刷兩行、退出來
    return [(TELE, t, 0.7, dict(gain=0.5, rate=0.9)), (IBM, a, 1.15, dict(gain=1, at=0.32, rate=r, hp=350, dn=0.8, fout=0.03)), (IBM, b, 1.15, dict(gain=1, at=1.18, rate=r, hp=350, dn=0.8, fout=0.03)),
            (OBJ, end, 0.15, dict(gain=0.5, at=1.95)), (MAG, 8.6, 0.4, dict(gain=0.3, at=1.8, fout=0.1))]
RECIPE['passbook_printer'] = dict(vary=0.02, kbps=80, takes=[passbook(1.7, 3.3), passbook(6.4, 9.1, 1.56, 0.6), passbook(12.2, 15.7, 1.63, 1.1, 11.10)])
RECIPE['dot_matrix'] = dict(vary=0.04, kbps=80, takes=[
    [(IBM, 1.7, 1.05, dict(gain=1, rate=1.75, hp=500, dn=0.8, fout=0.02)), (TELE, 0.2, 0.3, dict(gain=0.35, at=0.60, rate=1.3)), (IBM, 22.95, 1.2, dict(gain=1, at=0.75, rate=1.75, hp=500, dn=0.8, fout=0.02))],
    [(IBM, 3.3, 0.9, dict(gain=1, rate=1.7, hp=500, dn=0.8, fout=0.02)), (TELE, 0.6, 0.3, dict(gain=0.35, at=0.52, rate=1.3)), (IBM, 4.95, 1.4, dict(gain=1, at=0.66, rate=1.7, hp=500, dn=0.8, fout=0.02))]])
RECIPE['ticket_print'] = dict(vary=0.03, takes=[
    [(beep_at((0, 2400, 0.06)), 0.35, 0), (IBM, 3.3, 1.1, dict(gain=0.8, at=0.12, rate=2.3, hp=900, dn=0.8)), (RIP, 7.46, 0.42, dict(gain=0.85, at=0.6, rate=1.5, fout=0.08))],
    [(beep_at((0, 2400, 0.06)), 0.35, 0), (IBM, 1.7, 1.1, dict(gain=0.8, at=0.12, rate=2.3, hp=900, dn=0.8)), (RIP, 9.6, 0.42, dict(gain=0.85, at=0.6, rate=1.5, fout=0.08))]])
RECIPE['counting_machine_overdrive'] = dict(vary=0, kbps=64, takes=[[
    (FORTUNE, 32.0, 1.1, dict(rate=1.0, hp=260, fout=0.04, snap=False)), (FORTUNE, 33.0, 1.1, dict(at=0.95, rate=1.6, hp=260, fin=0.04, fout=0.03, snap=False)), (FORTUNE, 34.0, 0.9, dict(at=1.55, rate=2.4, hp=260, gain=1.1, fin=0.04, snap=False)),
    (MOTOR, 0.0, 2.0, dict(gain=0.55, rate=1.3, fin=0.1, snap=False)), (SLAM, 1.80, 0.5, dict(gain=0.8, at=1.9, rate=1.7, fout=0.2)), (CLANK, 1.25, 0.6, dict(gain=0.3, at=1.92)), (RATTLE, 26.36, 1.0, dict(gain=0.6, at=2.0, fout=0.5)), (MAG, 4.36, 0.8, dict(gain=0.6, at=1.98))]])

# 電話
OLDRING, HANG = 'R19-53', 'R20-19'
RECIPE['desk_phone_ring'] = dict(vary=0, db=-3, kbps=64, takes=[[(OLDRING, 18.29, 3.3, dict(fout=0.3))]])
RECIPE['phone_hangup'] = dict(vary=0.05, takes=[[(HANG, 7.50, 0.30, {})], [(HANG, 10.30, 0.28, {})], [(HANG, 16.57, 0.28, {}), ('R20-22', 0.24, 0.26, dict(gain=0.5))]])

# 吃喝
CHEW, BUB = 'R15-28', 'R25-04'
RECIPE['chew'] = dict(vary=0.05, takes=[[(CHEW, 7.0, 1.1, dict(fout=0.1))], [(CHEW, 4.2, 1.1, dict(fout=0.1))], [(CHEW, 8.5, 1.1, dict(fout=0.1))]])
CRACK = 'R04-38'
RECIPE['cracker_crunch'] = dict(vary=0.06, takes=[[(CRACK, 6.0, 0.4, dict(hp=90, fout=0.08))], [(CRACK, 4.0, 0.5, dict(hp=90, fout=0.08, rate=1.4)), (CHEW, 4.2, 0.35, dict(gain=0.5))], [(CRACK, 6.0, 0.5, dict(hp=90, fout=0.08, rate=1.4)), (CHEW, 4.2, 0.35, dict(gain=0.4))]])
RECIPE['stomach_growl'] = dict(vary=0.08, kbps=40, sr=22050, takes=[[(BUB, 9.6, 1.0, dict(rate=0.72, lp=750, fin=0.08, fout=0.3))], [(BUB, 1.0, 1.0, dict(rate=0.62, lp=700, fin=0.08, fout=0.3))], [(BUB, 5.2, 1.1, dict(rate=0.66, lp=700, fin=0.08, fout=0.3))]])
POUR, CLICK = 'R23-22', 'MECHANICAL__CLICK'
RECIPE['water_dispenser'] = dict(vary=0.04, kbps=80, takes=[[(CLICK, 10.49, 0.12, dict(gain=0.3)), (POUR, 7.5, 1.2, dict(at=0.06, fin=0.03, fout=0.25)), (BUB, 0.2, 0.5, dict(gain=0.4, at=0.5, rate=0.7))], [(CLICK, 10.49, 0.12, dict(gain=0.3)), (POUR, 13.9, 1.2, dict(at=0.06, fin=0.03, fout=0.25)), (BUB, 1.2, 0.5, dict(gain=0.4, at=0.6, rate=0.7))]])
RECIPE['microwave_ding'] = dict(vary=0, takes=[[(BELLS, 9.62, 1.8, dict(rate=1.5, fout=0.6)), (GLASS, 0.16, 2.2, dict(gain=0.4, rate=1.6, fout=0.7))]])

# 人和椅子
STEP, ROOMSTEP, TILE = 'R10-55', 'R30-17', 'R10-05'
RECIPE['footstep'] = dict(vary=0.05, takes=[[(ROOMSTEP, 6.51, 0.25, dict(fout=0.08))], [(ROOMSTEP, 8.63, 0.30, dict(fout=0.08))], [(ROOMSTEP, 22.45, 0.25, dict(fout=0.08))], [(STEP, 5.40, 0.25, dict(fout=0.08))], [(STEP, 17.66, 0.28, dict(fout=0.08))],
    *[[(TILE, t, 0.27, dict(fout=0.09, rate=r))] for t, r in ((1.57, 1), (2.43, 0.96), (4.05, 1), (5.58, 0.95), (7.07, 0.97), (9.94, 1), (13.49, 1), (19.30, 0.94))]])
HEEL, INNER = 'R10-19', 'R10-51'  # 高跟鞋（女客人、珮珮姐）；自己的腳步：室內皮鞋，悶一點、不搶戲
RECIPE['footstep_heel'] = dict(vary=0.04, like='footstep', takes=[[(HEEL, t, 0.26, dict(fout=0.09))] for t in (8.51, 9.61, 10.14, 10.70, 11.25, 12.88, 18.27, 19.46)])
RECIPE['footstep_me'] = dict(vary=0.05, like='footstep', db=-3, takes=[[(INNER, t, 0.2, dict(fout=0.08, hp=90))] for t in (0.35, 1.35, 1.97, 4.58, 6.83, 7.75, 11.71, 12.29)])
RECIPE['footsteps_leather'] = dict(vary=0.04, takes=[
    [(STEP, 31.44, 0.33, {}), (STEP, 32.20, 0.28, dict(at=0.46, gain=0.85))], [(STEP, 28.25, 0.36, {}), (STEP, 31.44, 0.33, dict(at=0.46, gain=0.85, rate=1.04))]])
CASTER, METALCHAIR, SEAT = 'R18-18', 'R09-08', 'R21-40a'
RECIPE['chair_roll'] = dict(vary=0.05, takes=[[(CASTER, 24.0, 1.0, dict(fout=0.2))], [(CASTER, 0.5, 1.0, dict(fout=0.2))], [(CASTER, 29.78, 1.0, dict(fout=0.2))]])
RECIPE['chair_creak'] = dict(vary=0.06, takes=[[(SEAT, 8.9, 0.7, dict(fout=0.15))], [('R17-41', 3.35, 0.65, dict(fout=0.12))], [('R17-41', 4.45, 0.7, dict(fout=0.12))]])
RECIPE['cough'] = dict(vary=0.07, takes=[[('R15-25', 2.3, 0.75, dict(fout=0.15))], [('R15-24', 1.98, 0.6, dict(fout=0.12))], [('R15-24', 0.41, 0.55, dict(fout=0.15))], [('R15-25', 0.84, 0.36, dict(fout=0.08, gain=0.8)), ('R15-25', 2.3, 0.6, dict(at=0.42, fout=0.15, rate=0.94))]])
RECIPE['sniffle_keys'] = dict(vary=0.06, takes=[[(CLANK, 0.3, 1.2, dict(rate=1.4, hp=2000, fout=0.2))], [(CLANK, 2.82, 0.69, dict(rate=1.3, hp=1500, fout=0.15))]])

# 電話警察
RADIO, STATIC = 'R18-23', 'COMStatic_Shortwave'
def squelch(s): return [(RADIO, s, 0.40, dict(hp=400, lp=3600, fout=0.01)), (beep_at((0, 1480, 0.08), dur=0.09), 0.35, 0.41), ('G16-11', 10.1, 0.12, dict(at=0.51, gain=0.6, hp=400, lp=3600, fout=0.05))]
RECIPE['walkie_talkie'] = dict(vary=0.03, db=-3, takes=[squelch(13.8), squelch(14.4)])
RECIPE['police_siren_far'] = dict(vary=0.02, kbps=48, sr=22050, takes=[[('Distant siren', 15.0, 4.6, dict(fin=0.25, fout=0.8, snap=False))]])
RECIPE['siren_stop'] = dict(vary=0.02, takes=[[('Distant siren', 15.3, 1.0, dict(bend=0.35, fin=0.01, fout=0.5, snap=False)), ('Hand Cranked siren', 28.5, 1.0, dict(gain=0.5, bend=0.3, fin=0.01, fout=0.5, snap=False))]])
RECIPE['alarm_bell'] = dict(vary=0, kbps=80, loop=2.0, cross=0.08, takes=[[('G19-08', 16.0, 2.3, dict(fin=0, fout=0, snap=False))]])
def buzz(a, b, r, t=14.3): return [('Hand massager', a, 0.38, dict(rate=r, fin=0.02, fout=0.05, snap=False)), (CASTER, t, 0.3, dict(gain=0.15)), ('Hand massager', b, 0.38, dict(at=0.40, rate=r, fin=0.02, fout=0.05, snap=False)), (CASTER, t + 0.6, 0.3, dict(at=0.4, gain=0.15))]
RECIPE['phone_buzz'] = dict(vary=0.02, takes=[buzz(3.0, 3.5, 1.2), buzz(2.2, 3.1, 1.12, 13.0), buzz(3.4, 2.35, 1.27, 8.2)])

# 茶水間、塑膠
BALLOON, BAG = 'R04-31', 'R17-17'
RECIPE['plastic_bag'] = dict(vary=0.05, takes=[[('R04-38', 6.0, 0.95, dict(hp=300, fout=0.2))], [(RATTLE, 4.15, 0.6, dict(hp=300, fout=0.2))], [('R04-38', 6.8, 0.9, dict(hp=300, fout=0.2))]])
RECIPE['cup_stab'] = dict(vary=0.05, takes=[[('Cork out', 0, 0.3, dict(rate=1.25, fout=0.1)), (BALLOON, 2.98, 0.2, dict(gain=0.45, hp=600))], [('Cork out', 0, 0.3, dict(rate=1.05, fout=0.1)), (BALLOON, 4.01, 0.2, dict(gain=0.6, hp=600))]])
LAP = 'R01-18'
RECIPE['slurp'] = dict(vary=0.05, takes=[[(LAP, 8.54, 0.48, dict(rate=0.9)), (BUB, 1.1, 0.8, dict(at=0.3, gain=0.8, rate=1.35, hp=350, fout=0.2))], [(LAP, 5.64, 0.38, dict(rate=0.85)), (BUB, 0.2, 0.9, dict(at=0.25, gain=0.8, rate=1.35, hp=350, fout=0.2))]])
RUB = 'R25-13'
RECIPE['rubber_band'] = dict(vary=0.06, takes=[[(RUB, s, d, dict(fout=0.08))] for s, d in ((20.36, 0.35), (24.39, 0.25), (2.94, 0.13), (27.62, 0.24))])
RECIPE['bill_strap'] = dict(vary=0.04, takes=[[(SHEET, 3.34, 0.4, dict(rate=1.2, fout=0.1)), ('R23-47', 0.33, 0.5, dict(gain=0.45, at=0.12, rate=1.7, hp=900)), (RUB, 27.62, 0.24, dict(at=0.42, gain=0.8)), (OBJ, 7.71, 0.12, dict(at=0.44, gain=0.4))], [(MAG, 8.6, 0.4, dict(fout=0.1)), ('R23-47', 1.87, 0.55, dict(gain=0.45, at=0.12, rate=1.7, hp=900)), (RUB, 9.88, 0.25, dict(at=0.42, gain=0.8)), (OBJ, 7.71, 0.12, dict(at=0.44, gain=0.4))]])

# 門、環境（循環）
RECIPE['door_slide'] = dict(vary=0.03, takes=[[('R09-06', 0.75, 1.1, dict(fout=0.2))], [('G31-33', 4.75, 1.25, dict(fout=0.25))], [('G31-33', 9.62, 1.3, dict(fout=0.25))], [('R09-05', 0.95, 1.2, dict(fout=0.25))]])
RECIPE['amb_lobby'] = dict(vary=0, kbps=32, sr=22050, loop=22.0, cross=1.5, db=-1, takes=[[('G17-01-Bank', 28.0, 24.5, dict(fin=0, fout=0, dn=0.3, hp=110, snap=False))]])  # 真的銀行大廳錄音；110 Hz 以下是錄音機的隆隆聲，濾掉
RECIPE['amb_street'] = dict(vary=0, kbps=32, sr=22050, loop=11.0, cross=1.0, db=-1, takes=[[('Light traffic on Sunset', 45.0, 12.5, dict(fin=0, fout=0, dn=0.3, snap=False))]])
RECIPE['amb_aircon'] = dict(vary=0, kbps=32, sr=22050, loop=6.0, cross=1.0, takes=[[('mostly fan noise', 12.6, 7.2, dict(fin=0, fout=0, dn=0, lp=3500, snap=False))]])
RECIPE['amb_crowd_angry'] = dict(vary=0, kbps=40, sr=24000, loop=9.0, cross=0.8, takes=[[('CRWDAngr_Angry crowd yells', 12.0, 10.2, dict(fin=0, fout=0, dn=0.3, snap=False))]])
RECIPE['microwave_hum'] = dict(vary=0, kbps=48, sr=22050, loop=3.0, cross=0.4, takes=[[('mostly fan noise', 12.6, 3.6, dict(fin=0, fout=0, dn=0, lp=1600, snap=False)), (lambda: sy.mains(3.6), 0.6, 0)]])
RECIPE['coin_counter'] = dict(vary=0, kbps=64, loop=2.4, cross=0.2, takes=[[(FORTUNE, 26.0, 2.8, dict(gain=0.6, fin=0, fout=0, snap=False)), (lambda: sy.motor(2.8), 0.18, 0)] + [(*CLINK[i % 4][:2], 0.3, dict(at=0.07 * i, gain=0.5 + 0.12 * (i * 5 % 4), rate=0.95 + 0.09 * (i * 7 % 6), hp=700, fout=0.12)) for i in range(38)]])
RECIPE['garbage_truck'] = dict(vary=0, kbps=56, sr=32000, takes=[[(lambda: sy.elise(5.9), 1, 0), ('G14-22', 13.74, 5.9, dict(gain=0.5, fin=0.3, fout=0.5, snap=False))]])
# 警車開走（車內聽到的引擎加速）
RECIPE['car_pull_away'] = dict(vary=0, kbps=56, sr=32000, takes=[[('VEHCar_Large car interior', 22.4, 3.6, dict(dn=0, hp=35, fin=0.15, fout=0.9, snap=False))]])

# 本來就是電子音的：重做成真的蜂鳴片、喇叭
SYNTH |= {'dingdong', 'queue_chime', 'number_beep', 'count_done_beep', 'atm_key', 'supervisor_beep', 'complaint_alarm', 'phone_notify', 'phone_dial', 'atm_card_out'}
RECIPE['dingdong'] = dict(vary=0, takes=[lambda: sy.dingdong()])
RECIPE['queue_chime'] = dict(vary=0, kbps=64, sr=32000, takes=[lambda: sy.dingdong(hall=0.9, wet=1.1, top=3200)])
RECIPE['number_beep'] = dict(vary=0, db=-4, takes=[lambda: sy.beeps([(0, 2300, 0.075)], 0.08)])
RECIPE['count_done_beep'] = dict(vary=0, db=-2, takes=[lambda: sy.beeps([(0, 2050, 0.11)], 0.12)])
RECIPE['atm_key'] = dict(vary=0.01, takes=[lambda: sy.beeps([(0, 1850, 0.06)], 0.07)])
RECIPE['counter_alarm'] = dict(vary=0, kbps=80, takes=[[(FORTUNE, 32.4, 0.5, dict(hp=260, fin=0.03, snap=False)), (OBJ, 7.71, 0.15, dict(at=0.48, rate=1.2, gain=0.7)), (beep_at((0, 2050, 0.14), (0.22, 2050, 0.14), (0.44, 2050, 0.14), dur=0.6), 0.6, 0.72)]])
RECIPE['supervisor_beep'] = dict(vary=0, db=-4, takes=[[(lambda: sy.beeps([(0, 1900, 0.06), (0.10, 2500, 0.10)], 0.22), 0.7, 0), (CASTER, 14.2, 0.7, dict(at=0.27, gain=0.6, fout=0.2))]])
RECIPE['atm_card_out'] = dict(vary=0, db=-3, kbps=64, loop=1.5, cross=0.05, takes=[lambda: sy.place([(0.05, sy.beeps([(0, 1850, 0.13), (0.29, 1850, 0.13), (0.58, 1850, 0.13)], 0.75))], 1.6)])
RECIPE['atm_cash'] = dict(vary=0.02, kbps=80, takes=[[(MOTOR, 1.4, 1.1, dict(gain=0.15, fin=0.05, lp=2200, snap=False)), (OFFICE, 16.4, 1.25, dict(fout=0.05)), (MAG, 8.6, 0.45, dict(at=1.0, gain=0.35, fout=0.1)), (OBJ, 7.71, 0.15, dict(at=1.27, gain=0.6))]])
RECIPE['complaint_alarm'] = dict(vary=0, takes=[lambda: sy.buzzer([(0, 0.42), (0.52, 0.48)])])
RECIPE['phone_notify'] = dict(vary=0, takes=[lambda: sy.notify()])
RECIPE['phone_dial'] = dict(vary=0, takes=[lambda: sy.dtmf('11086')])

RECIPE['door_chime'] = dict(vary=0, takes=[[('Door bell; door chime', 0.28, 1.46, dict(fout=0.3))]])
# 鍵盤、蓋在臉上（最後才排，載入順序在 ORDER 調）
TYPE, TYPEF = 'Typing_medium', 'Typing_fast'
RECIPE['keyboard'] = dict(vary=0.03, takes=[[(TYPE, 9.8, 0.9, dict(fout=0.03))], [(TYPE, 6.38, 0.9, dict(fout=0.03))], [(TYPE, 5.66, 0.9, dict(fout=0.03))], [(TYPEF, 3.13, 0.9, dict(fout=0.03))]])
RECIPE['stamp_face'] = dict(vary=0.05, takes=[
    [('R15-15', 3.54, 0.30, {}), (WHACK, 21.59, 0.24, dict(gain=0.5, lp=500)), ('Cork out', 0, 0.2, dict(gain=0.3, at=0.10, rate=0.9))], [('R15-15', 6.78, 0.30, {}), (WHACK, 26.58, 0.24, dict(gain=0.5, lp=500)), ('Cork out', 0, 0.2, dict(gain=0.3, at=0.10, rate=0.8))]])
FIRST = ['stamp', 'paper', 'footstep', 'keyboard', 'dingdong', 'number_beep', 'amb_lobby', 'amb_street', 'amb_aircon', 'counting_machine', 'ticket_print', 'coins', 'paper_slide', 'stamp_face', 'door_slide', 'door_chime', 'cash_drawer', 'gate_up']
RECIPE = {k: RECIPE[k] for k in [*FIRST, *(k for k in RECIPE if k not in FIRST)]}
