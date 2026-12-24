"""把 credits.json（銀行）和 fun-credits.json（打擊、人聲）合成一份 public/sfx/CREDITS.md。"""
import json, os, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__))
# 有些檔在套件的子資料夾裡，網址要補上（paths.json：套件__檔名 → 子資料夾）
PATHS = json.load(open(HERE + '/paths.json')) if os.path.exists(HERE + '/paths.json') else {}
COMMONS = {'Typing_fast': 'stephan', 'Typing_medium_speed': 'teto_yasha', 'Bag_of_coins': 'cori', 'English_coins': 'cori'}  # 其餘都是 ezwa

def write():
    L = ['# 音效來源', '',
         '- Internet Archive 上南加大電影學院（USC）公開的好萊塢音效庫：SSE Library、Red Library、Gold Tape，每個套件頁都標示 CC0 1.0（https://creativecommons.org/publicdomain/zero/1.0/）。',
         '- Wikimedia Commons 上作者自己釋出到公有領域的錄音（檔案頁有寫）。', '- 自製：程式合成，本來就是電子音的東西照真的零件重做。', '',
         '遊戲裡的檔案是從原檔剪出來、疊層、降噪、調過響度的。同一個檔列好幾行＝疊了好幾個錄音。', '', '| 遊戲音效 | 檔案 | 來源 | 原檔名 | 網址 | 授權 |', '|---|---|---|---|---|---|']
    for part in ('credits.json', 'fun-credits.json'):
        for name, files in json.load(open(f'{HERE}/{part}')).items():
            for f, srcs in files.items():
                for s in srcs or ['']:
                    if not s: L.append(f'| {name} | {f}.mp3 | 自製 | 程式合成 | tools/sfx/ | 本專案 |'); continue
                    pack, rest = s.split('__', 1)
                    if pack == 'COMMONS':
                        stem = rest.rsplit('.', 1)[0]
                        L.append(f'| {name} | {f}.mp3 | Wikimedia Commons（{COMMONS.get(stem, "ezwa")}） | {stem}.ogg | https://commons.wikimedia.org/wiki/File:{stem}.ogg | 公有領域 |'); continue
                    rest = PATHS.get(s, rest.replace('__', '/'))
                    L.append(f'| {name} | {f}.mp3 | {pack} | {rest} | https://archive.org/download/{pack}/{urllib.parse.quote(rest)} | CC0 1.0 |')
    open(HERE + '/../../public/sfx/CREDITS.md', 'w').write('\n'.join(L) + '\n')

if __name__ == '__main__': write()
