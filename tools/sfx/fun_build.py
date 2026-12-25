# 打擊、武器、人聲、搞笑：剪輯＋疊層＋去嘶聲＋對齊響度＋輸出 mp3，並重寫 fun.js 和 CREDITS.md。
# 用法：python tools/sfx/fun_build.py <原始檔資料夾> [名稱開頭 ...]；配方在 fun_spec.py。
# 響度對齊舊的合成音（fun-levels.json：K 加權後最大聲的 100 ms）。
import sys,json
from fun_lib import *
from scipy.ndimage import maximum_filter1d,uniform_filter1d
from scipy.signal import resample_poly
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=HERE+'/../..'; OUT=ROOT+'/public/sfx/'; LEVELS=json.load(open(HERE+'/fun-levels.json'))
os.makedirs(OUT,exist_ok=True)
_prof={}
def denoise(s,p,k):
    if k<=0 or len(s)<1200: return s
    N,H=1024,256
    if p not in _prof:
        x=raw(p); x=x if len(x)>N*8 else np.pad(x,(0,N*8-len(x)),mode='reflect')
        e=env(x,.01); q=np.percentile(e[e>1e-5],12) if (e>1e-5).any() else 1e-5
        M=np.abs(signal.stft(x,SR,nperseg=N,noverlap=N-H)[2]); fe=M.sum(0); pick=M[:,fe<=np.percentile(fe[fe>1e-9],12)] if (fe>1e-9).any() else M
        _prof[p]=pick.mean(1)
    Z=signal.stft(np.pad(s,(N,N)),SR,nperseg=N,noverlap=N-H)[2]; M=np.abs(Z)+1e-12
    g=np.clip(1-k*_prof[p][:,None]/M,0.08,1); g=uniform_filter1d(uniform_filter1d(g,3,axis=0),3,axis=1)
    y=signal.istft(Z*g,SR,nperseg=N,noverlap=N-H)[1]; return y[N:N+len(s)]
def filt(s,lp=None,hp=None):
    if hp: s=signal.sosfilt(signal.butter(2,hp,'high',fs=SR,output='sos'),s)
    if lp: s=signal.sosfilt(signal.butter(2,lp,'low',fs=SR,output='sos'),s)
    return s
def fade(s,fi,fo):
    s=s.copy(); a=min(len(s),int(fi*SR)); b=min(len(s),int(fo*SR))
    if a>1: s[:a]*=np.linspace(0,1,a)
    if b>1: s[-b:]*=np.cos(np.linspace(0,np.pi/2,b))**2
    return s
def layer(p,a,b,g=0,at=0,rate=1,lp=None,hp=45,fi=.0015,fo=.03,dn=1.5,rev=False,dec=0,snap=False):
    x=load(p) if p[0]=='/' else raw(p); s=x[int(a*SR):int(b*SR)]
    if snap:  # 找到真正打到的那一下，從前面 3 ms 開始
        e=env(s,.001); k=int(np.argmax(e>.4*e.max())); j=k
        while j>0 and k-j<14 and e[j]>.1*e.max(): j-=1
        a=a+max(0,j-3)*.001; s=x[int(a*SR):int(b*SR)]
    s=s if p[0]=='/' else denoise(s,p,dn); s=filt(s,lp,hp)
    if rate!=1: n=int(len(s)/rate); s=np.interp(np.arange(n)*rate,np.arange(len(s)),s)
    if rev: s=s[::-1]
    if dec: s=s*np.exp(-np.arange(len(s))/SR*dec)
    s=fade(s,fi,fo); pk=np.abs(s).max()+1e-9
    return s/pk*10**(g/20),int(at*SR)
def limit(x,th):
    w=int(.0015*SR)*2+1; e=maximum_filter1d(np.abs(x),w); g=np.minimum(1,th/np.maximum(e,1e-9))
    g=-maximum_filter1d(-g,w); g=uniform_filter1d(g,w); return x*g
def trim(x,tr=-34):
    pk=np.abs(x).max(); on=np.nonzero(np.abs(x)>pk*10**(tr/20))[0]
    a=max(0,on[0]-int(.001*SR)); on2=np.nonzero(np.abs(x)>pk*10**(-46/20))[0]; return x[a:on2[-1]+1]
def render(layers,fo=.04,maxlen=None,loop=0,period=1,tr=-34):
    ls=[layer(**l) if isinstance(l,dict) else (l,0) for l in layers]
    y=np.zeros(max(o+len(s) for s,o in ls))
    for s,o in ls: y[o:o+len(s)]+=s
    if loop:  # 一圈 period 秒；頭尾交疊 loop 秒；檔案前後各多留 0.1 秒
        n=int(loop*SR); P=int(period*SR); y=np.pad(y,(0,max(0,P+n-len(y))))[:P+n]
        t=y[P:]*np.cos(np.linspace(0,np.pi/2,n)); y=y[:P].copy(); y[:n]=y[:n]*np.sin(np.linspace(0,np.pi/2,n))+t
        w=int(.1*SR); return np.concatenate([y[-w:],y,y[:w]])
    y=trim(y,tr)
    if maxlen: y=y[:int(maxlen*SR)]
    return fade(y,.0008,fo)
def level(y,target,room=7):
    g=target-loud(y); pk=20*np.log10(np.abs(y).max()*10**(g/20)); cut=0
    if pk>-1.8: cut=max(0,pk+1.8-room)
    y=y*10**((g-cut)/20); y=limit(y,10**(-1.8/20)); return y,round(cut,1)
def phone(y,g):  # 手機喇叭放不出 300 Hz 以下：把低頻壓出泛音，補在 500～2000 Hz，耳朵會自己把低音補回去。g：比原聲的峰值大幾 dB
    lo=filt(y,lp=300,hp=60); e=np.maximum(filt(np.abs(lo),lp=40),0); h=filt(np.tanh(lo/(e+np.abs(lo).max()*.02)*3)*e,lp=2000,hp=500)
    return y+h/(np.abs(h).max()+1e-9)*np.abs(y).max()*10**(g/20)
def hall(pairs,sec,fi=.03,fo=.5,lp=None,hp=120,dec=0):  # 大廳回音：左右耳各用一段不同的真實回音，切掉前面直接的爆聲
    out=[]
    for p,a,g in pairs:
        s=denoise(raw(p)[int(a*SR):int((a+sec)*SR)],p,1.2); s=fade(filt(s,lp,hp),fi,fo)*np.exp(-np.arange(len(s))/SR*dec); out.append(s/np.abs(s).max()*10**(g/20))
    n=min(map(len,out)); return np.stack([s[:n] for s in out],1)
def enc(y,path,br,sr=44100):
    if sr!=44100: y=resample_poly(y,sr,44100)
    r=subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(sr),'-ac',str(y.shape[1] if y.ndim>1 else 1),'-i','-','-c:a','libmp3lame','-b:a',f'{br}k','-map_metadata','-1','-id3v2_version','0',path],input=y.astype(np.float32).tobytes(),capture_output=True)
    if r.returncode: raise SystemExit(r.stderr.decode())
def one(name):
    d=SPEC[name]
    base=(d['lv'] if 'lv' in d else LEVELS[d.get('ref',name)])+d.get('db',0)  # lv：新的聲音沒有舊合成音可以對齊，直接寫要多大聲
    for f in [f for f in os.listdir(OUT) if f.startswith(name+'_') and f[len(name)+1:-4].isdigit()]: os.remove(OUT+f)
    rows=[]
    for i,v in enumerate(d['v'],1):
        if isinstance(v,dict):  # 立體聲回音：tail＝左右耳各一段
            y=hall(v['tail'],v.get('sec',1.3),**d.get('hall',{})); y=y*10**((base-loud(side(y)))/20); y*=min(1,10**(-1.8/20)/np.abs(y).max()); f=f"{OUT}{name}_{i}.mp3"; enc(y,f,d.get('br',64),d.get('sr',32000)); z=load(f); pk=np.abs(z).max()
            rows.append(dict(f=f"{name}_{i}",sec=round(len(z)/SR,2),pk=round(20*np.log10(pk),1),on=0,half=0,short=0,kb=round(os.path.getsize(f)/1024,1))); continue
        y=render(v,fo=d.get('fo',.04),maxlen=d.get('max'),loop=d.get('loop',0),period=d.get('period',1),tr=d.get('tr',-34))
        if d.get('phone'): y=phone(y,d['phone'])
        if d.get('drive'): y=np.tanh(y/np.abs(y).max()*10**(d['drive']/20))  # 槍聲：壓扁尖峰才夠大聲又不刺耳
        y,cut=level(y,base,d.get('room',7))
        f=f"{OUT}{name}_{i}.mp3"; enc(y,f,d.get('br',96),d.get('sr',44100)); z=load(f)
        if np.abs(z).max()>10**(-1.3/20): enc(y*10**(-1.6/20)/np.abs(z).max(),f,d.get('br',96),d.get('sr',44100)); z=load(f)  # mp3 編完會過衝
        e=np.abs(z); pk=e.max()
        on=np.nonzero(e>pk*.1)[0][0]/SR*1000; at=np.nonzero(e>pk*.5)[0][0]/SR*1000
        rows.append(dict(f=f"{name}_{i}",sec=round(len(z)/SR,2),pk=round(20*np.log10(pk),1),on=round(on),half=round(at),short=cut,kb=round(os.path.getsize(f)/1024,1)))
    line=(name+' | '+' | '.join(f"{r['sec']}s pk{r['pk']} on{r['on']}/{r['half']}ms{' -'+str(r['short'])+'dB' if r['short'] else ''} {r['kb']}k" for r in rows))
    return name,rows,line
FIRST='slap hit_soft hit_hard s_head_1 s_head_2 s_body_1 s_body_2 whoosh_light whoosh_heavy throw_whoosh grunt_m_1 grunt_f_1 yelp_m yelp_f s_hard_1 s_hard_2 thud_body oof_m oof_f wp_whip wp_stab wp_shot wp_boom'.split()
def tables(spec,rep):  # fun.js（遊戲讀）和 fun-credits.json（來源）
    order=[n for n in FIRST if n in spec]+[n for n in spec if n not in FIRST]
    js="// 打擊、武器、人聲、搞笑的錄音（來源見 public/sfx/CREDITS.md）。排前面的先載。格式同 bank.js。這個檔由 tools/sfx/fun_build.py 產生。\nexport const FUN = {\n"
    credits={}
    for n in order:
        d=spec[n]; g=max(r['short'] for r in rep[n]); G=round(10**(g/20),2) if g>.5 else 1; G=max(1,min(G,int(100*10**((-1.2-max(r['pk'] for r in rep[n]))/20))/100)) if G!=1 else 1  # 乘上增益後峰值也不能超過 -1 dBFS
        ex=(f", gain: {G}" if G!=1 else '')+(f", vary: {d['vary']}" if d.get('vary') else '')+(', dry: true' if d.get('dry') else '')+(f", roll: {d['roll']}" if d.get('roll') else '')+(f", loop: {d['period']}" if d.get('loop') else '')
        js+=f"  {n}: {{ files: [{', '.join(repr(r['f']) for r in rep[n])}]{ex} }},\n"
        credits[n]={r['f']:sorted({os.path.basename(find(l['p'])) if l['p'][0]!='/' else '' for l in v if isinstance(l,dict)}) if not isinstance(v,dict) else sorted({os.path.basename(find(q[0])) for q in v['tail']}) for r,v in zip(rep[n],d['v'])}
    open(ROOT+'/src/audio/samples/fun.js','w').write(js+"}\n")
    json.dump(credits,open(HERE+'/fun-credits.json','w'),ensure_ascii=False,indent=1)
    import credits as C; C.write()
def main():
    import runpy; spec=runpy.run_path(HERE+'/fun_spec.py',init_globals={'np':np,'SR':SR,'HERE':HERE,'filt':filt,'fade':fade})['S']
    want=sys.argv[2:]; tot=0; table={}
    rp=HERE+'/fun-report.json'; rep=json.load(open(rp)) if os.path.exists(rp) else {}
    names=[n for n in spec if not want or any(n.startswith(w) for w in want)]
    global SPEC; SPEC=spec
    from multiprocessing import get_context
    with get_context('fork').Pool(int(os.environ.get('SFX_JOBS',2))) as P:
        for name,rows,line in P.imap_unordered(one,names): rep[name]=rows; print(line,flush=True)
    json.dump(rep:={n:rep[n] for n in spec if n in rep},open(rp,'w'),ensure_ascii=False,indent=0); tables(spec,rep); t=sum(os.path.getsize(OUT+f"{r['f']}.mp3") for k in spec for r in rep.get(k,[]) if os.path.exists(OUT+f"{r['f']}.mp3")); print('total',t//1024,'KB')
if __name__=='__main__': main()
