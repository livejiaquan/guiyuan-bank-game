#!/usr/bin/env python3
"""補 CREDITS 的網址：Internet Archive 上有些檔放在套件的子資料夾裡，記錄只有「套件__檔名」，直接拼會 404。
python tools/sfx/paths.py 目錄.json [--check]   目錄.json：{套件: [[檔名含子資料夾, 秒數, …], …]}。寫出 paths.json 並重產 CREDITS.md；--check 會逐一連上去確認。"""
import json, os, re, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
W = os.path.dirname(os.path.abspath(__file__)) + '/'
where = {(p, f[0].split('/')[-1]): f[0] for p, fs in json.load(open(sys.argv[1])).items() for f in fs}
out, miss = {}, []
for part in ('credits.json', 'fun-credits.json'):
    for files in json.load(open(W + part)).values():
        for srcs in files.values():
            for s in srcs:
                if not s or s.startswith('COMMONS'): continue
                pack, rest = s.split('__', 1); w = where.get((pack, rest.split('__')[-1]))
                if not w: miss.append(s)
                elif w != rest.replace('__', '/'): out[s] = w
json.dump(dict(sorted(out.items())), open(W + 'paths.json', 'w'), ensure_ascii=False, indent=1)
subprocess.run([sys.executable, 'credits.py'], cwd=W, check=True)
print(f'{len(out)} 個補了子資料夾；目錄裡找不到：{sorted(set(miss)) or "無"}')
if '--check' in sys.argv:
    urls = sorted(set(re.findall(r'https://archive\.org/download/[^\s|)]+', open(W + '../../public/sfx/CREDITS.md').read())))
    head = lambda u: subprocess.run(['curl', '-sIL', '-A', 'sfx-fetch/1.0', '-m', '25', '-o', '/dev/null', '-w', '%{http_code}', u], capture_output=True, text=True).stdout
    with ThreadPoolExecutor(6) as P: codes = list(P.map(head, urls))
    bad = [(c, u) for c, u in zip(codes, urls) if c != '200']; print(f'{len(urls)} 個網址，{len(urls) - len(bad)} 個連得到'); [print(*b) for b in bad]
