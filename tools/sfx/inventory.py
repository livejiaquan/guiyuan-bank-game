#!/usr/bin/env python3
"""全部音效的盤點表：哪支程式會播、每班幾次、幾個變化、長度、響度，舊版和現在並排。
python tools/sfx/inventory.py 舊盤點.json 新盤點.json [--base dea77a4] > docs/sound/inventory.md
盤點.json 是 census.mjs 讓機器人玩整班記下來的；檔案數字是 measure.py 量的。"""
import sys, os, json, re, hashlib, subprocess, collections, tempfile, io, tarfile
from concurrent.futures import ThreadPoolExecutor
W = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, W); ROOT = os.path.abspath(W + '/../../')
from measure import measure, load
arg = sys.argv[1:]; base = arg[arg.index('--base') + 1] if '--base' in arg else 'dea77a4'
git = lambda *a: subprocess.run(['git', *a], cwd=ROOT, capture_output=True, check=True).stdout
def table(read):
    t = {}
    for f in ('bank.js', 'fun.js'):
        for m in re.finditer(r"^\s+(\w+): \{ files: \[([^\]]+)\]", read(f'src/audio/samples/{f}'), re.M): t[m[1]] = re.findall(r"'([^']+)'", m[2])
    return t
new = table(lambda f: open(f'{ROOT}/{f}').read()); old = table(lambda f: git('show', f'{base}:{f}').decode())
tmp = tempfile.mkdtemp(prefix='sfx-old-'); tarfile.open(fileobj=io.BytesIO(git('archive', base, 'public/sfx'))).extractall(tmp, filter='data')
CACHE = os.path.join(tempfile.gettempdir(), 'sfx-measure.json'); cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
def size(path):  # 量過的檔（照內容認）不重量
    key = hashlib.sha1(open(path, 'rb').read()).hexdigest()
    if key not in cache: cache[key] = {k: float(v) for k, v in (measure(load(path)) or {}).items() if k in ('sec', 'loud', 'phone')}
    return cache[key]
def stat(tab, root):
    with ThreadPoolExecutor(2) as P: got = dict(zip([(n, f) for n, fs in tab.items() for f in fs], P.map(lambda f: size(f'{root}/public/sfx/{f}.mp3'), [f for fs in tab.values() for f in fs])))
    out = {}
    for n, fs in tab.items():
        m = [got[n, f] for f in fs if got[n, f]]
        out[n] = dict(n=len(fs), sec=max(x['sec'] for x in m), loud=sum(x['loud'] for x in m) / len(m), phone=min(x['phone'] for x in m))
    return out
def count(path):
    runs = json.load(open(path)); per, burst = collections.Counter(), collections.Counter()
    for r in runs:
        T = collections.defaultdict(list)
        for t, name, *_ in r['plays']: T[name].append(t)
        for name, L in T.items():
            L.sort(); per[name] += len(L) / len(runs); j = 0
            for i, t in enumerate(L):
                while L[j] <= t - 10: j += 1
                burst[name] = max(burst[name], i - j + 1)
    return per, burst
A, B = stat(old, tmp), stat(new, ROOT); json.dump(cache, open(CACHE, 'w')); (pa, ba), (pb, bb) = count(arg[0]), count(arg[1])
cn = {m[1]: (m[2], m[3]) for m in re.finditer(r"^\s+(\w+): \['([^']+)', '([^']+)'", open(ROOT + '/tools/sfx-names.js').read(), re.M)}
where = collections.defaultdict(list)
for d, _, fs in os.walk(ROOT + '/src'):
    if 'samples' in d: continue
    for f in fs:
        if not f.endswith('.js') or f.startswith('sfx'): continue
        for i, line in enumerate(open(f'{d}/{f}'), 1):
            for n in set(re.findall(r"['\"`](\w+)['\"`]", line)): where[n].append(f'{f}:{i}')
VOICE = re.compile(r'^(oof|yelp|grunt|mutter)_[mf]')
def site(n):
    if VOICE.match(n): return 'bodies.js（喊聲，照男女挑）'
    if n in ('wp_tail', 'wp_tail_big', 'wp_mech'): return 'samples/kit.js（跟著槍聲）'
    w = [x for x in where[n] if not x.startswith('stand-in')]
    return '、'.join(w[:2]) + (f' 等 {len(w)} 處' if len(w) > 2 else '') if w else '**沒有地方會播**'
num = lambda x: '0' if not x else f'{x:.0f}' if x >= 1 else f'{x:.1f}'
pair = lambda a, b: f'{a} → {b}' if a != b else f'{a}'
print(f"""# 音效盤點表

這張表是程式產生的，不要手改：`python tools/sfx/inventory.py 舊盤點.json 新盤點.json`。箭頭左邊是舊版（{base}），右邊是現在；沒有箭頭就是沒變。

- 每班幾次：機器人各玩一班正常班和一班亂玩班，取平均。0 是這兩班沒碰到，不代表不會播。
- 連發：10 秒內最多響幾次。
- 響度：接近人耳感受的分貝（K 加權），越接近 0 越大聲。
- 手機：手機喇叭放出來會少掉幾分貝，超過 8 就是悶到快聽不見。
- 「沒有地方會播」是檔案做好了，但現在的遊戲沒有用到。
""")
groups = collections.defaultdict(list)
for n in sorted(new, key=lambda n: -(pb[n] + pa[n])): groups[cn.get(n, (n, '其他'))[1]].append(n)
for g, L in groups.items():
    print(f'\n## {g}\n\n| 聲音 | 名字 | 每班幾次 | 連發 | 變化 | 秒 | 響度 | 手機 | 哪裡會播 |\n|---|---|---|---|---|---|---|---|---|')
    for n in L:
        a, b = A.get(n), B[n]; f = lambda k, fmt: pair(fmt(a[k]) if a else '無', fmt(b[k]))
        print(f"| {cn.get(n, (n,))[0]} | `{n}` | {pair(num(pa[n]), num(pb[n]))} | {pair(ba[n], bb[n])} | {f('n', str)} | {f('sec', lambda x: f'{x:.1f}')} | {f('loud', lambda x: f'{x:.0f}')} | {f('phone', lambda x: f'{abs(x):.0f}')} | {site(n)} |")
other = sorted({n for n in (*pa, *pb) if n not in new}, key=lambda n: -pb[n])
print('\n## 不是錄音檔的\n\n有代打的（播別的錄音）和本來就是電子音的。\n\n| 名字 | 每班幾次 | 連發 |\n|---|---|---|'); [print(f'| `{n}` | {pair(num(pa[n]), num(pb[n]))} | {pair(ba[n], bb[n])} |') for n in other]
