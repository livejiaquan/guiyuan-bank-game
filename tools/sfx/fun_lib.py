# 剪輯共用的小工具：讀檔、找原始檔、響度（fun_build.py 用）
import subprocess,glob,os,sys,numpy as np
from scipy import signal
SR=44100; RAW=sys.argv[1].rstrip('/')+'/' if len(sys.argv)>1 else ''
def load(path,sr=SR):
    b=subprocess.run(['ffmpeg','-v','error','-i',path,'-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(b,np.float32).astype(np.float64)
def find(p):
    m=[f for f in sorted(os.listdir(RAW)) if f.split('__',1)[-1].startswith(p) and f.endswith('.mp3')]
    if not m: raise RuntimeError('no raw '+p)
    return RAW+m[0]
_c={}
def raw(p):
    f=find(p)
    if f not in _c:
        _c[f]=load(f)
    return _c[f]
def side(y): return y if y.ndim==1 else y.mean(1)  # 立體聲（回音）量響度時先併成單聲道
def env(x,w=0.005):
    n=int(SR*w); k=len(x)//n
    return np.sqrt((x[:k*n].reshape(k,n)**2).mean(1)+1e-12)
db=lambda v:20*np.log10(np.maximum(v,1e-9))
def events(x,gap=0.12,rel=32,over=9):
    e=db(env(x)); fl=np.percentile(e,10); pk=e.max(); th=max(fl+over,pk-rel)
    on=e>th; ev=[]; g=int(gap/0.005); last=-10**9; st=None
    for i,o in enumerate(on):
        if o:
            if st is None: st=i
            last=i
        elif st is not None and i-last>g: ev.append((st*.005,(last+1)*.005)); st=None
    if st is not None: ev.append((st*.005,(last+1)*.005))
    return ev,fl,pk
def feats(s):
    n=max(2048,min(len(s),SR*2)); S=np.abs(np.fft.rfft(s*np.hanning(len(s)),n))**2+1e-15; f=np.fft.rfftfreq(n,1/SR)
    c=(S*f).sum()/S.sum(); low=S[f<200].sum()/S.sum(); hi=S[f>3000].sum()/S.sum()
    flat=np.exp(np.log(S[(f>200)&(f<6000)]).mean())/S[(f>200)&(f<6000)].mean()
    return c,low,hi,flat
# K 加權後的最大 100 ms 響度
_b,_a=signal.butter(2,60/(SR/2),'high'); 
def loud(x,w=0.1):
    y=signal.lfilter(_b,_a,x); b,a=signal.butter(1,1500/(SR/2),'high'); y=y+0.6*signal.lfilter(b,a,y)
    n=int(SR*w); c=np.cumsum(np.concatenate([[0],y**2,np.zeros(n)])); return 10*np.log10(max((c[n:]-c[:-n]).max()/n,1e-12))
