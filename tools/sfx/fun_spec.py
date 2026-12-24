# 打擊、武器、人聲、搞笑的配方：L(檔名開頭, 起, 迄, 相對音量 dB, 延遲秒, …)；H＝自動對到打中的那一下。由 fun_build.py 讀。
L=lambda p,a,b,g=0,at=0,**k:dict(p=p,a=a,b=b,g=g,at=at,**k)
S={}
H=lambda p,a,b,g=0,at=0,**k:L(p,a,b,g,at,snap=True,**k)
crack='WEAPWhip_Whip crack'
# ---- 武器 ----
S['wp_shot']=dict(db=7,drive=9,room=9,max=.85,fo=.3,v=[
 [L('GUNPis_Big optical gun shot_',.045,1.1,0,dec=4),L(crack,.035,.12,-3,hp=1500,dec=30),L('GUNShotg_Gun',.02,.3,-5,lp=180,dec=9)],
 [L('GUNPis_Classic',2.155,3.2,0,dec=3),L(crack,.035,.12,-3,hp=1500,dec=30),L('GUNShotg_Gun',.02,.3,-5,lp=180,dec=9)],
 [L('GUNPis_big',4.135,5.4,0,dec=3.5),L(crack,.035,.12,-4,hp=1500,dec=30),L('GUNShotg_Gun',.02,.3,-5,lp=180,dec=9)]])
S['wp_boom']=dict(db=7,drive=9,room=9,max=1.45,fo=.12,v=[
 [L('GUNShotg_Shotgun',.01,1.7,0,dec=3.2),L('GUNShotg_Classic',2.2,2.9,-3,dec=5),L(crack,.035,.12,-5,hp=1200,dec=30),L('GUNMech_Loading',6.09,6.33,-7,at=.72),L('GUNMech_Loading',8.1,8.33,-7,at=1.0)],
 [L('GUNShotg_Gun',.015,1.6,0,dec=3),L('G35-03',9.31,10.2,-3,dec=4),L(crack,.035,.12,-5,hp=1200,dec=30),L('GUNMech_Loading',6.09,6.33,-7,at=.72),L('GUNMech_Loading',8.1,8.33,-7,at=1.0)]])
S['wp_whip']=dict(tr=-20,max=.5,fo=.15,v=[
 [L('WEAPWhip_Whip whoosh',a-.085,a+.02,-8,hp=300,fo=.01),L(crack,.036,.6,0,at=.075,dec=5)] if i<1 else
 [L('WEAPWhip_Whip whoosh',a-.085,a+.12,-5,hp=200),L(crack,.036,.45,0,at=.07,rate=[1,1,1.09,.93][i],dec=6)]
 for i,a in enumerate([1.62,3.3,5.52,7.7])])
S['wp_stab']=dict(max=.4,fo=.1,v=[
 [L('R27-07',1.5,1.8,-2,hp=1500,dec=8),L('WEAPArro_Hard arrow thuds into',.55,.85,0,at=.03,dec=6)],
 [L('R27-07',4.33,4.6,-2,hp=1500,dec=8),L('WEAPArro_Hard arrow thuds into',.01,.3,0,at=.03,dec=6)],
 [L('R27-01',3.05,3.35,-2,hp=1200,dec=8),L('WEAPArro_Hard arrow thud into',.62,.82,0,at=.03,dec=6)]])
S['belt_whip']=dict(max=.45,fo=.12,v=[
 [L('G39-19',4.9,5.02,-4,hp=200),L('G39-19',5.08,5.4,0,at=.1)],
 [L('WEAPWhip_Whip swishes; Col',.5,.95,0,hp=150),L('G39-19',5.08,5.3,-6,at=.1)],
 [L('WEAPWhip_Whip swishes; Col',2.0,2.45,0,hp=150),L('G39-19',5.08,5.3,-6,at=.1)]])

# ---- 打擊：頭是空心的叩、身體是悶的、玻璃亮、金屬響 ----
TC='TOONImpt-CARTOON'; WK='R24-08'; HO='R22-35'; PI='FGHTImpt-PIPE'
S['slap']=dict(max=.35,fo=.12,v=[
 [H('R17-50',10.54,10.86)],[H('R17-50',14.23,14.55)],[H('R17-50',16.54,16.83)],[H('R24-09',8.5,8.82)],[H('R15-15',6.79,7.12)]])
S['hit_soft']=dict(max=.35,fo=.15,v=[
 [H('R15-20',3.04,3.57)],[H('R15-20',5.66,6.23)],[H('R15-20',9.46,10.02)],[H('R15-03',1.67,2.06)]])
S['hit_hard']=dict(max=.5,fo=.2,v=[
 [H('R19-27',.76,1.25)],[H('R19-27',3.1,3.58)],[H('R19-27',5.5,5.92)],[H('R19-27',7.98,8.4),H(TC,4.29,4.6,-4)]])
S['thud_body']=dict(max=.75,fo=.25,v=[
 [H('FGHTBf_T',.68,1.86)],[H('FGHTBf_T',3.85,5.4)],[H('FGHTImpt_Punch',.83,1.69)]])
S['s_head_1']=dict(max=.35,fo=.15,v=[
 [H(HO,4.21,4.33,0,rate=1.25),H(TC,2.41,2.74,-5)],[H(HO,12.19,12.5,0,rate=1.2),H(TC,3.06,3.42,-5)]])
S['s_head_2']=dict(max=.35,fo=.15,v=[
 [H(PI,2.16,2.34,-1,rate=1.1),H(TC,1.77,2.1,-3)],[H(HO,4.21,4.33,0,rate=1.05),H(TC,7.4,7.66,-5)]])
S['s_helmet']=dict(max=.45,fo=.2,v=[[H(PI,.52,.88)],[H(PI,3.52,3.81)]])
S['s_body_1']=dict(max=.3,fo=.1,v=[[H(WK,4.67,4.8),H(TC,3.71,3.95,-9)],[H(WK,21.64,21.83),H(TC,1.06,1.43,-8)]])
S['s_body_2']=dict(max=.3,fo=.1,v=[[H(WK,17.21,17.39),H(TC,6.75,7.06,-9)],[H(WK,13.0,13.16),H(TC,7.96,8.18,-10)]])
S['boing']=dict(max=.85,fo=.3,v=[[H('TOONB',2.83,3.5)],[H('TOONB',4.17,4.85)],[H('TOONB',5.5,6.11)]])
S['s_wood']=dict(max=.4,fo=.15,v=[[H('R22-36',9.09,9.66)],[H('R22-36',21.32,21.9)],[H('R22-36',7.57,8.1)]])
# ---- 男聲 ----
M='R19-16'; Q='R15-27'
S['grunt_m_1']=dict(max=.42,fo=.1,v=[[H(M,7.17,7.4)],[H(Q,1.57,1.82)],[H(M,3.5,3.72)]])
S['grunt_m_2']=dict(max=.45,fo=.1,v=[[H(M,4.46,4.85)],[H(Q,5.53,5.72)],[H(Q,2.65,2.9)]])
S['yelp_m']=dict(max=.75,fo=.15,v=[[H('R16-09',7.21,8.0)],[H('R16-09',5.09,5.74)],[H('R28-33',17.56,18.4)],[H('R16-09',.12,1.0)]])
S['oof_m']=dict(max=.65,fo=.15,v=[[H(M,2.0,2.62)],[H(Q,7.04,7.66)],[H(M,7.98,8.56)]])
PB='R15-33'  # 員警追在後面喘：同一個人連續大口喘，每個檔一口
S['cop_pant']=dict(max=.62,fo=.12,br=64,v=[[H(PB,2.24,2.82)],[H(PB,4.90,5.34)],[H(PB,6.05,6.68)],[H(PB,3.54,3.95)],[H(PB,7.53,8.17)]])
# ---- 卡通 ----
G='G39-03'; BE='BELLHand'
S['sting_boing']=dict(max=1.0,fo=.35,v=[[H(G,2.2,3.4,rate=1.3)],[H(G,4.0,5.3,rate=1.45)]])
S['butt_bump']=dict(max=.7,fo=.25,v=[
 [H('R15-20',3.04,3.57,0),H(G,5.8,7.0,-5,at=.05,rate=1.6)],[H('R15-20',9.46,10.0,0),H(G,10.7,11.9,-5,at=.05,rate=1.8)],
 [H('R15-20',6.83,7.35,0),H('R15-37',5.44,6.1,-7,at=.09,rate=1.15)]])
S['slide_whistle_up']=dict(max=.8,fo=.1,v=[[L('G44-03',12.95,13.75,rate=1.15)],[L('G44-03',20.68,21.5,rate=1.25)]])
S['slide_whistle_down']=dict(max=.85,fo=.15,v=[[L('G44-03',17.0,17.85)],[L('G44-03',24.45,25.25)]])
S['stars']=dict(max=1.55,fo=.3,v=[[L('R01-10',.28,2.05,0,hp=1200),H(BE,.0,1.2,-12,rate=2.5),H(BE,.0,1.0,-13,at=.45,rate=3),H(BE,0,.9,-14,at=.9,rate=2.5)]])
S['success']=dict(max=1.25,fo=.4,v=[[H(BE,0,1.6,-3,rate=1,dec=3),H(BE,0,1.6,-3,at=.11,rate=1.26,dec=3),H(BE,0,1.6,-3,at=.22,rate=1.5,dec=3),H(BE,0,2.4,0,at=.33,rate=2,dec=2)]])
S['fail']=dict(max=1.45,fo=.2,v=[[H('R17-05',6.2,7.7)],[H('R17-05',19.0,20.5)]])
S['sting_tada']=dict(max=1.3,fo=.2,v=[[H('G39-16',13.0,14.6)],[H('G39-16',6.7,8.1)]])
S['fantasy_sting']=dict(max=1.7,fo=.5,v=[[L('MAGShim',11.55,14.6,0,rate=1.6),H(BE,0,1.8,-8,rate=2)]])
S['wilhelm']=dict(ref='yelp_m',db=1.5,max=1.15,fo=.15,v=[[H('VOXScrm_Man eaten',27.3,28.45)],[H('VOXScrm_Man eaten',30.8,31.95)],[H('VOXScrm_Man eaten',34.58,35.7)]])
W='R21-15'
S['grunt_f_1']=dict(max=.42,fo=.1,v=[[H(W,21.98,22.39)],[H(W,17.94,18.4)],[H(W,26.1,26.3)]])
S['grunt_f_2']=dict(max=.45,fo=.1,v=[[H(W,9.52,10.0)],[H(W,16.88,17.25)]])
S['oof_f']=dict(max=.65,fo=.15,v=[[H(W,19.19,19.8)],[H(W,8.1,8.75)]])
S['gasp_1']=dict(max=.6,fo=.12,v=[[H('G29-58',40.57,41.2)],[H('G29-58',20.49,20.9)],[H('G29-58',10.1,10.4)],[H('G29-58',24.3,24.65)]])
S['crowd_gasp']=dict(max=1.7,fo=.5,v=[[H('R27-20',3.6,6.3)],[H('R27-20',14.21,17)],[H('R27-20',28.0,30.5)]])
# ---- 東西和面 ----
PL='R16-39'; P2='R16-40'; GL='R28-32'; MT='R15-07'; CO='R15-81'; ST='R15-01'; SW='R26-27'; SQ='G39-14'
S['o_paper_1']=dict(max=.25,fo=.1,v=[[H('R17-54',3.31,3.5)],[H('R17-54',2.6,2.83)],[H('R17-48',7.49,7.7)]])
S['o_paper_2']=dict(max=.25,fo=.1,v=[[H('R17-48',14.86,15.05)],[H('R17-54',9.42,9.69)],[H('R17-48',4.65,4.88)]])
S['o_book_1']=dict(max=.35,fo=.12,v=[[H('R19-09',19.12,19.6)],[H('R19-09',11.12,11.36)]])
S['o_book_2']=dict(max=.35,fo=.12,v=[[H('R17-55',.17,.7)],[H('R19-09',4.0,4.37)]])
S['o_wood_1']=dict(max=.3,fo=.1,v=[[H('R12-47',4.05,4.25)],[H('R12-47',8.93,9.1)]])
S['o_wood_2']=dict(max=.35,fo=.12,v=[[H('WOODImpt_Wooden',.03,.5)],[H('R17-46',10.86,11.15)]])
S['o_plastic_1']=dict(max=.35,fo=.12,v=[[H(PL,10.13,10.5)],[H(PL,11.91,12.14)],[H(P2,3.35,3.6)]])
S['o_plastic_2']=dict(max=.35,fo=.12,v=[[H(PL,12.71,12.99)],[H(P2,7.81,8.06)],[H(P2,6.53,6.95)]])
S['o_click']=dict(max=.12,fo=.04,v=[[H('MECHC',10.52,10.62)],[H('MECHC',8.21,8.31)]])
S['o_coinbag']=dict(max=.65,fo=.25,v=[[H('R15-20',3.04,3.4,-1),L(CO,1.3,1.9,0,at=.01,dec=3)],[H('R15-20',5.66,6.0,-1),L(CO,2.95,3.5,0,at=.01,dec=3)]])
S['o_coin_1']=dict(max=.36,fo=.15,v=[[H(CO,1.35,1.8)]])
S['o_coin_2']=dict(max=.34,fo=.14,v=[[H(CO,2.83,3.3)]])
S['o_coin_3']=dict(max=.3,fo=.12,v=[[H(CO,.34,.6),H(CO,.61,.78,-7,at=.12)]])
S['o_food_1']=dict(max=.45,fo=.12,v=[[H(SQ,4.83,5.32),H('R15-20',3.04,3.4,-6)],[H(SQ,27.73,28.3),H('R15-20',3.04,3.4,-6)]])
S['o_food_2']=dict(max=.45,fo=.12,v=[[H(SQ,6.47,6.88),H('R15-20',5.66,6.0,-6)],[H(SQ,35.94,36.5),H('R15-20',5.66,6.0,-6)]])
S['squash']=dict(max=.7,fo=.2,v=[[H(SQ,31.16,32.2),H('R15-20',3.04,3.4,-5)],[H(SQ,30.16,30.89),H('R15-20',5.66,6.0,-5)]])
S['o_soft']=dict(max=.28,fo=.12,v=[[H('R28-56',6.44,7.0)],[H('R28-56',9.32,9.9)],[H('R15-03',1.1,1.43)]])
S['s_soft']=dict(max=.35,fo=.15,v=[[H('R28-56',7.74,8.8)],[H('R28-56',10.64,11.5)],[H('R28-56',12.21,12.69)]])
S['s_hard_1']=dict(max=.32,fo=.14,v=[[H('R28-55',2.69,3.14),H('R12-47',6.32,6.49,-6)],[H('R28-55',12.11,12.6),H('R12-47',1.83,1.92,-6)]])
S['s_hard_2']=dict(max=.32,fo=.14,v=[[H('R28-55',3.41,3.9),H('R12-47',1.83,1.92,-6)],[H('R28-55',.52,.96),H('R12-47',6.32,6.49,-6)]])
S['s_tile']=dict(max=.4,fo=.15,v=[[H('R27-17',10.0,10.38)],[H('R27-17',15.5,15.9)],[H('R27-17',3.29,3.73)]])
S['s_glass_1']=dict(max=.55,fo=.3,v=[[H(GL,34.9,35.13),H(GL,2.73,3.21,-4)],[H(GL,21.6,21.8),H(GL,22.23,22.55,-3)]])
S['s_glass_2']=dict(max=.55,fo=.3,v=[[H(GL,2.73,3.21)],[H(GL,32.66,32.93),H(GL,28.35,28.84,-3)]])
S['s_metal_1']=dict(max=.75,fo=.3,v=[[H(MT,12.87,13.76)],[H('R15-05',.73,1.08)]])
S['s_metal_2']=dict(max=.7,fo=.3,v=[[H(MT,20.96,21.4)],[H(MT,17.6,17.95)],[H('R16-31',.28,1.1)]])
S['s_screen']=dict(max=.45,fo=.18,v=[[H(P2,4.38,4.96),H('R28-55',3.41,3.8,-4)],[H(P2,2.5,3.1),H('R28-55',2.69,3.1,-4)]])
S['whoosh_light']=dict(max=.28,fo=.08,v=[[L(SW,a,a+.3,hp=250,fi=.01)] for a in (2.9,5.53,8.17,11.94)])
S['throw_whoosh']=dict(tr=-19,max=.36,fo=.1,v=[[L(ST,a,a+.4,hp=120,fi=.01)] for a in (1.63,11.99,21.25)])
S['whoosh_heavy']=dict(tr=-17,max=.5,fo=.12,v=[[L(ST,a,a+.6,rate=.85,fi=.01)] for a in (18.18,36.75,31.54)])
S['clatter_small']=dict(max=.6,fo=.2,v=[[H('R29-08',3.18,3.88)],[H('R29-08',7.21,7.78)],[H('R29-08',10.23,11.0)]])
S['post_fall']=dict(max=1.1,fo=.35,v=[[H('G26-10',5.83,7.06)],[H('G26-10',1.53,2.42)],[H('G26-10',14.15,15.5)]])
S['sign_flop']=dict(max=.55,fo=.2,v=[[H('R09-09',1.76,2.8)],[H('WOODImpt_Wooden',.03,.6),H('R17-55',.17,.7,-4)]])
S['paper_flap']=dict(max=.35,fo=.12,v=[[L('R17-54',.95,1.35)],[L('R17-54',4.3,4.7)],[L('R17-54',6.9,7.3)]])
S['cloth_rustle']=dict(max=.6,fo=.15,v=[[H('R18-13',14.39,15.3)],[H('R18-13',18.74,19.6)],[H('R18-13',22.84,23.6)]])
# ---- 女聲、碎念、旁人 ----
S['yelp_f']=dict(max=.75,fo=.15,v=[[H('G29-58',54.95,55.6)],[H(W,20.3,21.25)],[H('CRWDPanic_A few',.05,.75)]])
S['gasp_2']=dict(max=.5,fo=.12,v=[[H('G29-58',16.4,16.65,rate=.8)],[H('G29-58',10.1,10.4,rate=.75)]])
S['mutter_m']=dict(tr=-14,max=1.35,fo=.15,v=[[L('R21-27',a,a+1.3,rev=True)] for a in (5.11,18.69,13.73)])
S['mutter_f']=dict(tr=-14,max=1.3,fo=.15,v=[[L('R15-75',1.37,2.66,rev=True)],[L('R15-75',5.1,6.15,rev=True)]])
S['snicker_1']=dict(max=.95,fo=.15,v=[[H('R15-87',.27,1.19)],[H('R15-87',1.45,2.4)]])
S['snicker_2']=dict(max=.95,fo=.15,v=[[H('R15-32',8.19,8.75)],[H('R16-04',1.12,2.1)],[H('G51-06',3.0,4.0)]])
S['laugh_small']=dict(max=1.6,fo=.4,v=[[H('R15-84',.24,2.0)],[H('R15-84',3.91,5.6)],[H('R15-84',7.88,9.6)]])
S['claps_few']=dict(max=1.6,fo=.4,v=[[H('R02-14',.5,2.2)],[H('R02-14',6.0,7.7)]])
S['ooh_small']=dict(max=1.2,fo=.3,v=[[H('R07-35',.36,1.7)],[H('R08-25',3.2,4.4)]])
S['crowd_cheer']=dict(max=2.0,fo=.6,v=[[H('R07-42',.35,2.4)],[H('R07-42',2.75,4.9)]])
S['crowd_boo']=dict(max=2.1,fo=.6,v=[[H('R08-34',1.06,3.3)],[H('R07-20',2.0,4.2)]])
S['applause']=dict(max=2.5,fo=.8,v=[[H('R02-07',.43,3.0)]])
S['crowd_murmur']=dict(br=64,loop=.5,period=5,v=[[L('R07-45',12.0,17.6,fi=0,fo=0)]])
S['goat_bleat']=dict(max=1.0,fo=.2,v=[[H('R01-36',11.15,12.4)],[H('R01-36',13.69,14.8)],[H('R01-36',26.85,28.1)],[H('R01-36',16.7,18.0)]])
S['snore']=dict(br=64,loop=.05,period=3.6,v=[[L('R15-56',5.26,7.55,0,at=.06,fi=.02,fo=.15),L('G44-03',24.2,25.3,-22,at=2.4,lp=2500,fi=.15,fo=.3)]])
S['spray_hiss']=dict(br=80,loop=.2,period=1.6,v=[[L('R17-35',3.0,4.9,fi=0,fo=0,dn=0)]])
S['rimshot']=dict(max=1.0,fo=.3,v=[[H('R17-07',5.3,5.42,0,rate=.8),H('R17-07',5.3,5.42,0,at=.16,rate=.6),H('R17-07',5.76,5.88,-4,at=.33),L(HERE+'/rimshot-synth.flac',.33,.95,-3,at=.33)]])
for n in 'crowd_gasp crowd_cheer crowd_boo applause laugh_small claps_few ooh_small mutter_m mutter_f stars fantasy_sting sting_tada fail success wilhelm goat_bleat snicker_1 snicker_2 oof_m oof_f yelp_m yelp_f'.split(): S[n]['br']=64
