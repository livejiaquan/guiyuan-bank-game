"""用 edge-tts（免費的台灣華語神經語音）預先產生台詞 mp3。

輸出：public/voices/<key>.mp3 與 public/voices/manifest.json（每句的秒數與文字）。
已存在且文字沒變的檔案會跳過。執行：tools/.venv/bin/python tools/gen_voices.py
遊戲內標示為 AI 合成語音；這是原型階段的暫代聲音，正式版依 research/04 再定。
"""
import asyncio
import hashlib
import json
import pathlib

import edge_tts

ROOT = pathlib.Path(__file__).resolve().parent.parent
LINES = json.loads((ROOT / "src" / "data" / "lines.json").read_text(encoding="utf-8"))
OUT = ROOT / "public" / "voices"
MANIFEST = OUT / "manifest.json"


def jobs():
    voices = LINES["voices"]
    for group, spec in LINES["lines"].items():
        speakers = ["m", "f"] if spec["who"] == "mf" else [spec["who"]]
        for i, text in enumerate(spec["items"]):
            for sp in speakers:
                key = f"{group}_{i}" + (f"_{sp}" if spec["who"] == "mf" else "")
                yield key, text, voices[sp]
    a = LINES["announce"]
    for n in range(a["from"], a["to"] + 1):
        text = a["template"].replace("{n}", str(n)).replace("{w}", str(a["window"]))
        yield f"call_{n}", text, voices[a["who"]]


async def one(key, text, v, sem, old, new):
    h = hashlib.sha1(f"{text}|{v}".encode()).hexdigest()[:12]
    path = OUT / f"{key}.mp3"
    if path.exists() and path.stat().st_size > 2000 and (old.get(key, {}).get("hash") in (h, None)):
        new[key] = old.get(key) or {"text": text, "seconds": round(path.stat().st_size / 6000, 2), "hash": h}
        return
    async with sem:
        for attempt in range(5):
            try:
                await edge_tts.Communicate(text, v["voice"], rate=v["rate"], pitch=v["pitch"]).save(str(path))
                break
            except Exception as e:  # 服務端偶爾斷線或限流
                if attempt == 4:
                    print("skip", key, e.__class__.__name__)
                    return
                await asyncio.sleep(2 * (attempt + 1))
    # edge-tts 預設輸出 24 kHz 48 kbps mono mp3：秒數 ≈ bytes / 6000
    new[key] = {"text": text, "seconds": round(path.stat().st_size / 6000, 2), "hash": h}
    save(new)


def save(new):
    MANIFEST.write_text(json.dumps(dict(sorted(new.items())), ensure_ascii=False, indent=0), encoding="utf-8")


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    old = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
    new: dict = {}
    sem = asyncio.Semaphore(2)
    await asyncio.gather(*(one(k, t, v, sem, old, new) for k, t, v in jobs()))
    MANIFEST.write_text(json.dumps(dict(sorted(new.items())), ensure_ascii=False, indent=0), encoding="utf-8")
    total = sum((OUT / f"{k}.mp3").stat().st_size for k in new)
    print(f"{len(new)} lines, {total // 1024} KB")


if __name__ == "__main__":
    asyncio.run(main())
