"""把錄好的音檔用本機語音辨識轉回文字，跟台詞比對，抓漏字、多唸、唸成英文、空白、長度或音量不對的。

    <venv>/bin/pip install faster-whisper pypinyin          # 裝在自己的 venv，不進專案
    <venv>/bin/python tools/check_recordings.py --report r.json                       # 全部，用小模型
    <venv>/bin/python tools/check_recordings.py --report r2.json --model large-v3-turbo --suspects r.json   # 可疑的用大模型複查

    <venv>/bin/python tools/check_recordings.py --report r3.json --model large-v3-turbo --cuts                 # 對髒話和叮咚的時間點，寫進 manifest

比的是讀音（拼音，不分聲調），辨識成同音字不算錯。同一個音檔驗過就記在 report 裡，再跑一次會接著做。
"""
import argparse
import hashlib
import json
import pathlib
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from difflib import SequenceMatcher

from pypinyin import lazy_pinyin

ROOT = pathlib.Path(__file__).resolve().parent.parent
D = "零一二三四五六七八九"


def number(m):
    n = int(m)
    if n >= 10000 or len(m) > 1 and m[0] == "0":
        return "".join(D[int(c)] for c in m)
    s, zero = "", False
    for unit, name in ((1000, "千"), (100, "百"), (10, "十"), (1, "")):
        q, n = divmod(n, unit)
        if q:
            s += ("零" if zero else "") + ("" if q == 1 and unit == 10 and not s else D[q]) + name
            zero = False
        elif s:
            zero = True
    return s or "零"


def sounds(text):
    """讀音列。數字有兩種唸法（一百零一／一零一），兩種都給。"""
    t = re.sub(r"(?<=\d),(?=\d)", "", text)
    out = []
    for f in (number, lambda m: "".join(D[int(c)] for c in m)):
        x = re.sub(r"\d+", lambda m: f(m[0]), t)
        out.append([re.sub(r"[^a-z]", "", p.lower()) for p in lazy_pinyin(re.findall(r"[\u4e00-\u9fff]|[A-Za-z]", x))])
    return out


def canon(s):
    """台灣國語常不分的音當成一樣：ㄓㄗ、ㄔㄘ、ㄕㄙ、ㄢㄤ、ㄣㄥ、ㄋㄌ。"""
    return re.sub(r"ng$", "n", re.sub(r"^n(?=[aeiou])", "l", re.sub(r"^([zcs])h", r"\1", s)))


def score(say, heard):
    best = (0.0, 99, 99)
    for a in sounds(say):
        for b in sounds(heard):
            x, y = [canon(s) for s in a], [canon(s) for s in b]
            hit = sum(m.size for m in SequenceMatcher(None, x, y, autojunk=False).get_matching_blocks())
            r = 2 * hit / max(1, len(x) + len(y))
            if r > best[0]:
                best = (r, len(x) - hit, len(y) - hit)
    return best


def pcm(path):
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-loglevel", "error", "-i", str(path), "-ar", "16000", "-ac", "1", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768


def level(path):
    e = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-i", str(path), "-af", "apad=whole_dur=1,ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", e)[-1])


def spans(clip, words, sec):
    """髒話從第幾秒到第幾秒、結尾的叮咚幾秒響。台詞和辨識結果用讀音對齊，辨識錯字就照順序對。"""
    say = sounds(clip["say"])[0]
    heard = []
    for a, b, w in words:
        p = sounds(w)[0]
        heard += [(canon(x), a + (b - a) * i / len(p), a + (b - a) * (i + 1) / len(p)) for i, x in enumerate(p)]
    if not heard:
        return None
    start, stop = [None] * len(say), [None] * len(say)
    for op, a0, a1, b0, b1 in SequenceMatcher(None, [canon(x) for x in say], [h[0] for h in heard], autojunk=False).get_opcodes():
        for i in range(a0, a1):
            if op == "delete":  # 沒聽到這個字：夾在前後兩個字中間
                t0, t1 = heard[b0 - 1][2] if b0 else 0, heard[b0][1] if b0 < len(heard) else sec
                k, n = i - a0, a1 - a0
                start[i], stop[i] = t0 + (t1 - t0) * k / n, t0 + (t1 - t0) * (k + 1) / n
            else:  # 對得上，或聽成別的字：照順序一個對一個
                q0 = b0 + (i - a0) * (b1 - b0) // (a1 - a0)
                q1 = max(q0, b0 + ((i - a0 + 1) * (b1 - b0) + a1 - a0 - 1) // (a1 - a0) - 1)
                start[i], stop[i] = heard[q0][1], heard[q1][2]

    out, pos = {"cut": []}, 0
    text = "".join(re.findall(r"[\u4e00-\u9fff]", clip["say"]))
    for w in clip["mute"]:
        i = text.index(w, pos)
        pos = i + len(w)
        out["cut"].append([round(max(0, start[i] - 0.08), 2), round(min(sec, max(stop[pos - 1], start[i] + 0.16 * len(w)) + 0.08), 2)])
    if clip.get("bell"):  # 「幹你──」：「你」出來一點點就響
        out["bell"] = round(min(sec - 0.25, start[len(text) - 1] + 0.2), 2)
    return out


def wrong(r):
    """台語句辨識不了，只看長度和音量。"""
    return [b for b in r["bad"] if not r.get("tai") or b in ("太長", "太短", "音量")]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=str(ROOT / "public" / "voices"))
    ap.add_argument("--report", required=True)
    ap.add_argument("--model", default="small")
    ap.add_argument("--suspects", help="只驗這份報告裡可疑的")
    ap.add_argument("--scenes", help="驗對手戲：劇本資料夾")
    ap.add_argument("--keys", help="只驗這些 key（檔案，一行一個）")
    ap.add_argument("--cuts", action="store_true", help="只跑有髒話要消音的句子，把時間點寫進 manifest")
    ap.add_argument("--threads", type=int, default=2)
    ap.add_argument("--max-minutes", type=float, default=60)
    a = ap.parse_args()
    from faster_whisper import WhisperModel

    folder, rp = pathlib.Path(a.dir), pathlib.Path(a.report)
    clips = {c["key"]: c for c in json.loads((ROOT / "tools" / "voice-direction.json").read_text(encoding="utf-8"))["clips"]}
    lists = [folder / "manifest.json"]
    if a.scenes:
        import gemini_tts

        clips = {c["key"]: c for c in gemini_tts.scene_clips(a.scenes)}
        for c in clips.values():
            c["say"] = re.sub(r"<[^>]*>", "", c["say"]).strip()
        lists = sorted((folder / "scenes").glob("*.json"))
    manifest = {k: x for p in lists for k, x in json.loads(p.read_text(encoding="utf-8")).items()}
    rep = json.loads(rp.read_text(encoding="utf-8")) if rp.exists() else {}
    keys = [k for k in manifest if k in clips]
    if a.suspects:
        keys = [k for k, r in json.loads(pathlib.Path(a.suspects).read_text(encoding="utf-8")).items() if wrong(r) and k in manifest]
    if a.keys:
        want = set(pathlib.Path(a.keys).read_text().split())
        keys = [k for k in keys if k in want]
    if a.cuts:
        keys = [k for k in keys if clips[k].get("mute")]
    sha = {k: hashlib.sha1((folder / f"{k}.mp3").read_bytes()).hexdigest()[:12] for k in keys}
    todo = [k for k in keys if rep.get(k, {}).get("sha") != sha[k]]
    end, t0 = time.monotonic() + a.max_minutes * 60, time.monotonic()
    model = WhisperModel(a.model, device="cpu", compute_type="int8", cpu_threads=a.threads)
    save = lambda: rp.write_text(json.dumps(rep, ensure_ascii=False, indent=0), encoding="utf-8")
    with ThreadPoolExecutor(1) as ex:
        levels = {k: ex.submit(level, folder / f"{k}.mp3") for k in todo}
        for i, k in enumerate(todo):
            if time.monotonic() > end:
                for f in levels.values():
                    f.cancel()
                break
            say, sec = clips[k]["say"], manifest[k]["seconds"]
            segs, _ = model.transcribe(pcm(folder / f"{k}.mp3"), language="zh", beam_size=1, condition_on_previous_text=False, chunk_length=10 if sec < 9.5 and a.model == "small" else 30, word_timestamps=bool(clips[k].get("mute")))
            segs = list(segs)
            heard = "".join(s.text for s in segs).strip()
            r, miss, extra = score(say, heard)
            n, lu = max(1, len(sounds(say)[0])), levels[k].result()
            bad = []
            if r < 0.7:
                bad.append("對不上")
            if extra > max(2, n * 0.3):
                bad.append("多唸")
            if miss > max(2, n * 0.3):
                bad.append("漏字")
            if len(re.findall(r"[A-Za-z]", heard)) > len(re.findall(r"[A-Za-z]", say)) + 3:
                bad.append("唸成英文")
            if sec > 1.5 + n * 0.62 + 0.5 * len(re.findall(r"[，。！？、～]|……|──", say)):
                bad.append("太長")
            if sec < n * 0.1:
                bad.append("太短")
            if abs(lu + 20) > 2.5:
                bad.append("音量")
            rep[k] = {"sha": sha[k], "ratio": round(r, 2), "sec": sec, "lufs": lu, "say": say, "heard": heard, "bad": bad, **({"tai": True} if clips[k].get("tai") else {}), **({"words": [[round(w.start, 2), round(w.end, 2), w.word] for s in segs for w in s.words or []]} if clips[k].get("mute") else {})}
            if i % 50 == 49:
                save()
                print(f"  …{i + 1}/{len(todo)}，{(time.monotonic() - t0) / 60:.1f} 分鐘", flush=True)
    save()
    if a.cuts:
        for k in keys:
            got = spans(clips[k], rep[k]["words"], manifest[k]["seconds"]) if k in rep else None
            print(k, clips[k]["say"], "→", rep.get(k, {}).get("heard"), got)
            if got:
                manifest[k] = {"seconds": manifest[k]["seconds"], **({"mute": clips[k]["mute"]} if a.scenes else {}), **got}
        for p in lists:
            d = json.loads(p.read_text(encoding="utf-8"))
            p.write_text(json.dumps({k: manifest[k] for k in d}, ensure_ascii=False, indent=0), encoding="utf-8")
    done = [rep[k] for k in keys if rep.get(k, {}).get("sha") == sha[k]]
    bad = [r for r in done if wrong(r)]
    print(f"驗了 {len(done)}/{len(keys)}，平均相符 {sum(r['ratio'] for r in done) / max(1, len(done)):.3f}，可疑 {len(bad)}")


if __name__ == "__main__":
    main()
