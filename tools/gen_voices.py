"""預先產生台詞 mp3。現在遊戲裡的語音全部是 Gemini TTS 錄的：

    python3 tools/gen_voices.py --provider gemini    # 用法和花費上限看 tools/gemini_tts.py

下面講的是原本的 edge-tts（免費的台灣華語神經語音），留著當備用；不加 --provider 就是它，直接跑會把 Gemini 錄的蓋掉。

輸出：public/voices/<key>.mp3 與 public/voices/manifest.json（每句的秒數與文字）。
已存在且文字沒變的檔案會跳過，中斷了再跑一次會接著做。執行：

    node tools/extract_lines.mjs                     # 先把程式裡直接給文字的台詞整理成 src/data/spoken.json
    tools/.venv/bin/python tools/gen_voices.py       # 預設：新增的音檔（2 號叫號＋t_*）最多 12 MB、最多跑 25 分鐘
    tools/.venv/bin/python tools/gen_voices.py --budget-mb 21   # 預算放寬就會照優先順序往下多錄

三種音檔：
  <群組>_<i>[_m|_f]  lines.json 的群組台詞
  call_<n>／call2_<n>  3 號、2 號櫃檯叫號
  t_<雜湊>           程式裡直接給文字的台詞。雜湊 = text_key(聲音, 原文)，跟 src/audio/voice-id.js 的 textKey 同一個算法，
                     遊戲拿「誰講的＋講什麼」算出同一個檔名。manifest 裡只留秒數（檔名本身就代表內容），
                     聲音參數有沒有變記在 tools/voices.lock.json。
遊戲內標示為 AI 合成語音。
"""
import argparse
import asyncio
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import time

try:
    import edge_tts
except ImportError:  # 只有錄 edge-tts 才需要
    edge_tts = None

ROOT = pathlib.Path(__file__).resolve().parent.parent
LINES = json.loads((ROOT / "src" / "data" / "lines.json").read_text(encoding="utf-8"))
SPOKEN = ROOT / "src" / "data" / "spoken.json"
OUT = ROOT / "public" / "voices"
MANIFEST = OUT / "manifest.json"
LOCK = ROOT / "tools" / "voices.lock.json"
FFMPEG = shutil.which("ffmpeg")
TRIM_VERSION = "trim1" if FFMPEG else "raw"
BYTES_PER_SEC = 6000  # edge-tts 預設輸出 24 kHz 48 kbps mono mp3


MUTE: dict = {}  # 音檔 → 這句裡要能消音的詞（spoken.json 的 mute）


def text_key(voice_id: str, text: str) -> str:
    """跟 src/audio/voice-id.js 的 textKey 一樣：FNV-1a 32 位元，逐個 UTF-16 code unit，36 進位。"""
    b = f"{voice_id}|{text}".encode("utf-16-le")
    h = 0x811C9DC5
    for i in range(0, len(b), 2):
        h ^= b[i] | (b[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    s = ""
    while True:
        h, r = divmod(h, 36)
        s = digits[r] + s
        if h == 0:
            break
    return "t_" + s


def spoken_text(text: str) -> str:
    """要唸出來的字：拿掉（小聲）（嚼嚼）這種舞台指示。只剩標點就不錄。"""
    t = re.sub(r"（[^）]*）", "", text).strip()
    return t if re.search(r"[\u4e00-\u9fffA-Za-z0-9]", t) else ""


def estimate_bytes(text: str) -> int:
    """還沒錄之前先估大小（用現有音檔回歸出來的：每個字 0.215 秒、每個停頓 0.8 秒）。"""
    n = len(re.findall(r"[\u4e00-\u9fffA-Za-z0-9]", text))
    p = len(re.findall(r"[，。！？～、]|……", text))
    sec = -0.15 + 0.215 * n + 0.816 * p - (0.75 if FFMPEG else 0)
    return int(max(1.2, sec) * BYTES_PER_SEC)


def fixed_jobs():
    """lines.json 的群組台詞和 3 號叫號：一定要有，不算在新增預算裡。"""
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


def budget_jobs():
    """新增的：2 號叫號（peipei.js 用 call2_<n>），再來是 spoken.json，照 pri 由小到大。回傳 (pri, key, 要唸的字, 聲音)。"""
    voices = LINES["voices"]
    a = LINES["announce"]
    for n in range(a["from"], a["to"] + 1):
        text = a["template"].replace("{n}", str(n)).replace("{w}", "2")
        yield -1, f"call2_{n}", text, voices[a["who"]]
    if not SPOKEN.exists():
        print("沒有 src/data/spoken.json，先跑 node tools/extract_lines.mjs")
        return
    rows = []
    for order, item in enumerate(json.loads(SPOKEN.read_text(encoding="utf-8"))):
        say = spoken_text(item["text"])
        if not say:
            continue
        for v in item["voices"]:
            pri = item.get("pris", {}).get(v, item["pri"])
            key = text_key(v, item["text"])
            if item.get("mute"):
                MUTE[key] = item["mute"]
            rows.append((pri, order, key, say, voices[v]))
    for pri, _, key, say, v in sorted(rows, key=lambda r: (r[0], r[1])):
        yield pri, key, say, v


def word_spans(marks, words):
    """逐詞時間 [(起, 迄, 字)…] 裡，words 各自從第幾秒到第幾秒。同一個詞照出現順序找。"""
    flat = [(a + (b - a) * i / len(t), a + (b - a) * (i + 1) / len(t), ch) for a, b, t in marks for i, ch in enumerate(t)]
    text, out, pos = "".join(c for _, _, c in flat), [], 0
    for w in words:
        i = text.find(w, pos)
        if i < 0:
            return None
        pos = i + len(w)
        out.append([round(max(0, flat[i][0] - 0.05), 2), round(flat[pos - 1][1] + 0.05, 2)])
    return out


def job_hash(text, v, trimmed):
    return hashlib.sha1((f"{text}|{v}" + (f"|{TRIM_VERSION}" if trimmed else "")).encode()).hexdigest()[:12]


def trim_tail(path: pathlib.Path):
    """edge-tts 每句後面留將近一秒的空白：切掉（不重新編碼，只是少拿後面幾個 frame），留 0.25 秒。"""
    if not FFMPEG:
        return
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path), "-af", "silencedetect=n=-45dB:d=0.3", "-f", "null", "-"], capture_output=True, text=True)
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", r.stderr)]
    total = path.stat().st_size / BYTES_PER_SEC
    if not starts or (len(ends) >= len(starts) and total - ends[-1] > 0.1):  # 最後一段靜音沒有一路到結尾
        return
    keep = starts[-1] + 0.25
    if keep < 0.4 or keep * BYTES_PER_SEC > path.stat().st_size - 1500:
        return
    tmp = path.with_suffix(".tmp.mp3")
    r = subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-t", f"{keep:.3f}", "-c", "copy", "-write_xing", "0", "-id3v2_version", "0", str(tmp)], capture_output=True)
    if r.returncode == 0 and tmp.exists() and tmp.stat().st_size > 1000:
        tmp.replace(path)
    else:
        tmp.unlink(missing_ok=True)


def punch(path: pathlib.Path):
    """罵人的聲音：壓縮、推中高頻、加大聲，聽起來像用力講。"""
    out = path.with_suffix(".loud.mp3")
    af = "highpass=f=110,acompressor=threshold=-24dB:ratio=6:attack=4:release=90:makeup=8dB,equalizer=f=2600:t=q:w=1:g=4,alimiter=limit=0.93"
    try:
        subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-af", af, "-ar", "24000", "-ac", "1", "-b:a", "48k", "-write_xing", "0", "-id3v2_version", "0", str(out)], check=True, capture_output=True)
        out.replace(path)
    finally:
        out.unlink(missing_ok=True)


class Run:
    def __init__(self, args):
        self.args = args
        self.old = json.loads(MANIFEST.read_text(encoding="utf-8")) if MANIFEST.exists() else {}
        self.lock = json.loads(LOCK.read_text(encoding="utf-8")) if LOCK.exists() else {}
        self.new: dict = {}
        self.new_lock: dict = {}
        self.deadline = time.monotonic() + args.max_minutes * 60
        self.t0 = time.monotonic()
        self.made = 0
        self.failed = []
        self.dirty = 0
        self.ok: dict = {}
        self.bad: dict = {}
        self.down: set = set()

    def save(self):
        MANIFEST.write_text(json.dumps(dict(sorted(self.new.items())), ensure_ascii=False, indent=0), encoding="utf-8")
        LOCK.write_text(json.dumps(dict(sorted(self.new_lock.items())), indent=0), encoding="utf-8")
        self.dirty = 0

    def entry(self, key, text, h, lean):
        sec = round((OUT / f"{key}.mp3").stat().st_size / BYTES_PER_SEC, 2)
        if lean:  # t_*：檔名就是內容，manifest 只留秒數（開場就要下載，越小越好）
            cut = self.old.get(key, {}).get("cut")
            self.new[key] = {"seconds": sec, **({"cut": cut} if cut else {})}
            self.new_lock[key] = self.lock[key] = h
        else:
            self.new[key] = self.old[key] = {"text": text, "seconds": sec, "hash": h}

    def have(self, key, text, v, lean, trimmed):
        path = OUT / f"{key}.mp3"
        if not path.exists() or path.stat().st_size <= 1500:
            return False
        h = job_hash(text, v, trimmed)
        if lean:
            if self.lock.get(key) != h:
                return False
            self.entry(key, text, h, True)
        else:
            # 2 號叫號（trimmed）一定要對得上；舊的群組台詞沒有 hash 也算有（原本的行為）
            if self.old.get(key, {}).get("hash") not in ((h,) if trimmed else (h, None)):
                return False
            self.new[key] = self.old.get(key) or {"text": text, "seconds": round(path.stat().st_size / BYTES_PER_SEC, 2), "hash": h}
        return True

    async def fetch(self, key, text, v, part):
        words = MUTE.get(key)
        com = edge_tts.Communicate(text, v["voice"], rate=v["rate"], pitch=v["pitch"], boundary="WordBoundary" if words else "SentenceBoundary")
        marks = []
        with open(part, "wb") as f:
            async for c in com.stream():
                if c["type"] == "audio":
                    f.write(c["data"])
                elif c["type"] == "WordBoundary":
                    marks.append((c["offset"] / 1e7, (c["offset"] + c["duration"]) / 1e7, c["text"]))
        cut = word_spans(marks, words) if words else None
        if cut:
            self.old.setdefault(key, {})["cut"] = cut

    async def make(self, key, text, v, lean, trimmed):
        """錄一句（只試一次）。失敗回傳 False，要不要再試由呼叫的人決定。"""
        path, part = OUT / f"{key}.mp3", OUT / f"{key}.tmp.mp3"  # 先寫暫存檔，完整了才改名：失敗或中途停掉不會留下空檔、半截檔
        try:
            await asyncio.wait_for(self.fetch(key, text, v, part), timeout=30)
            if part.stat().st_size <= 1500:
                raise RuntimeError("empty audio")
            if v.get("punch") and FFMPEG:
                await asyncio.to_thread(punch, part)
            part.replace(path)
        except Exception:  # 服務端斷線或限流
            part.unlink(missing_ok=True)
            return False
        if trimmed:
            await asyncio.to_thread(trim_tail, path)
        self.entry(key, text, job_hash(text, v, trimmed), lean)
        self.made += 1
        self.dirty += 1
        if self.dirty >= 10:
            self.save()
        if self.made % 50 == 0:
            print(f"  …{self.made} 個（{(time.monotonic() - self.t0) / 60:.1f} 分鐘）", flush=True)
        return True

    async def lanes(self, todo):
        """每個聲音各跑各的：某個聲音服務端出狀況時（zh-TW-YunJheNeural 常常一段時間十次失敗八次、甚至全掛）不會拖住其他聲音。
        失敗的排回隊伍最後面再試。同一個聲音連續失敗 12 次以上就放慢（每條連線等 30 秒再試），等它恢復；到 --max-minutes 就停，下次再跑會接著做。"""
        by_voice: dict = {}
        for job in todo:
            by_voice.setdefault(job[2]["voice"], []).append(job)

        async def lane(voice, items):
            queue = asyncio.Queue()
            for it in items:
                queue.put_nowait((it, 0))
            streak = 0

            async def worker():
                nonlocal streak
                while not queue.empty():
                    if streak >= 12:
                        await asyncio.sleep(min(30, max(0, self.deadline - time.monotonic())))
                    if time.monotonic() > self.deadline or queue.empty():
                        return
                    (key, text, v, lean, trimmed), tries = queue.get_nowait()
                    if await self.make(key, text, v, lean, trimmed):
                        streak = 0
                        self.ok[voice] = self.ok.get(voice, 0) + 1
                        continue
                    streak += 1
                    self.bad[voice] = self.bad.get(voice, 0) + 1
                    queue.put_nowait(((key, text, v, lean, trimmed), tries + 1))
                    await asyncio.sleep(1)

            await asyncio.gather(*(worker() for _ in range(self.args.jobs)))
            if streak >= 12:
                self.down.add(voice)
                print(f"{voice} 到結束前還是連續失敗 {streak} 次", flush=True)

        await asyncio.gather(*(lane(voice, items) for voice, items in by_voice.items()))


async def only(run, args):
    """只補某一包的新句子。斷線沒錄到的，再跑一次同樣的指令會接著補。"""
    run.new, run.new_lock = dict(run.old), dict(run.lock)
    want = {text_key(v, i["text"]) for i in json.loads(SPOKEN.read_text(encoding="utf-8")) if args.only in i["src"] for v in i["voices"]}
    jobs = [(k, t, v, True, True) for _, k, t, v in budget_jobs() if k in want]
    todo = [j for j in jobs if not run.have(*j)]
    size = sum((OUT / f"{j[0]}.mp3").stat().st_size for j in jobs if j not in todo)
    print(f"{args.only}：{len(jobs)} 句，已有 {len(jobs) - len(todo)}，要錄 {len(todo)}，估 {(size + sum(estimate_bytes(j[1]) for j in todo)) / 1048576:.2f} MB（上限 {args.budget_mb}）")
    if args.dry_run or not todo:
        return
    try:
        await run.lanes(todo)
    finally:
        run.save()
        left = [j[1] for j in jobs if not (OUT / f"{j[0]}.mp3").exists()]
        print(f"錄了 {run.made} 句，共 {sum((OUT / f'{j[0]}.mp3').stat().st_size for j in jobs if (OUT / f'{j[0]}.mp3').exists()) / 1048576:.2f} MB；還沒錄到 {len(left)} 句 {left[:6]}")


async def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--budget-mb", type=float, default=12.0, help="新增音檔（call2_*＋t_*）的總量上限")
    ap.add_argument("--max-minutes", type=float, default=25.0, help="最多跑幾分鐘，到了就停，下次接著做")
    ap.add_argument("--jobs", type=int, default=3, help="每個聲音同時幾個連線")
    ap.add_argument("--only", help="只錄 spoken.json 裡 src 含這個字的（例如 talk/swears.js）；其他音檔和 manifest 原封不動，也不清舊檔")
    ap.add_argument("--dry-run", action="store_true", help="只算要錄哪些、估多大")
    args = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    run = Run(args)

    if args.only:
        return await only(run, args)

    # lines.json 的群組台詞、3 號叫號：缺的補錄（排在最前面）
    fixed_todo = [(k, t, v, False, False) for k, t, v in fixed_jobs() if not run.have(k, t, v, False, False)]

    # 新增的：照優先順序排進預算。已經錄好的用實際大小，還沒錄的先用估的。
    # 排到放不下的那一級為止（同一級後面比較短的還可以塞），更後面的級別就不錄。
    budget = int(args.budget_mb * 1024 * 1024)
    jobs = list(budget_jobs())

    def plan():
        spent, cut = 0, None
        todo, left_out, selected = [], {}, set()
        for pri, key, text, v in jobs:
            lean = key.startswith("t_")
            run.new.pop(key, None)
            run.new_lock.pop(key, None)
            size = (OUT / f"{key}.mp3").stat().st_size if run.have(key, text, v, lean, True) else None
            cost = size if size is not None else estimate_bytes(text)
            if (cut is not None and pri > cut) or spent + cost > budget:
                cut = pri if cut is None else cut
                run.new.pop(key, None)
                run.new_lock.pop(key, None)
                left_out[pri] = left_out.get(pri, 0) + 1
                continue
            spent += cost
            selected.add(key)
            if size is None:
                todo.append((key, text, v, lean, True))
        return todo, left_out, selected

    try:
        # 錄完用實際大小重排：估得太鬆就往下多錄幾句，估得太緊就把尾巴拿掉
        for n in range(3):
            todo, left_out, selected = plan()
            print(f"新增音檔：共 {len(jobs)} 個候選，預算 {args.budget_mb} MB 內排進 {len(selected)} 個（已有 {len(selected) - len(todo)}、要錄 {len(todo)}），排不進去 {sum(left_out.values())} 個 {dict(sorted(left_out.items()))}", flush=True)
            if n == 0 and fixed_todo:
                print(f"群組台詞缺 {len(fixed_todo)} 個，一起補", flush=True)
            if args.dry_run:
                return
            todo = [j for j in (fixed_todo if n == 0 else []) + todo if j[2]["voice"] not in run.down]
            if not todo or time.monotonic() > run.deadline:
                break
            before = run.made
            await run.lanes(todo)
            if run.made == before:
                break
    finally:
        if not args.dry_run:
            todo, left_out, selected = plan()
            run.save()

    # 不在這次清單裡的 t_／call2_ 舊檔（台詞改過、或預算調小）：刪掉
    stale = [p for p in list(OUT.glob("t_*.mp3")) + list(OUT.glob("call2_*.mp3")) if p.stem not in run.new]
    for p in stale:
        p.unlink()
    for p in OUT.glob("*.tmp.mp3"):
        p.unlink()

    total = sum((OUT / f"{k}.mp3").stat().st_size for k in run.new)
    added = sum((OUT / f"{k}.mp3").stat().st_size for k in run.new if k.startswith(("t_", "call2_")))
    n_added = sum(1 for k in run.new if k.startswith(("t_", "call2_")))
    print(f"{len(run.new)} lines, {total // 1024} KB（其中新增 {n_added} 個、{added / 1048576:.2f} MB；這次錄了 {run.made}、清掉舊檔 {len(stale)}、花了 {(time.monotonic() - run.t0) / 60:.1f} 分鐘）")
    print("各聲音 成功／失敗次數：", {v: f"{run.ok.get(v, 0)}/{run.bad.get(v, 0)}" for v in sorted(set(run.ok) | set(run.bad))})
    if todo:
        pend = {}
        for key, text, v, lean, trimmed in todo:
            pend[v["voice"]] = pend.get(v["voice"], 0) + 1
        why = "時間到" if time.monotonic() > run.deadline else "服務端一直斷線"
        print(f"預算內還有 {len(todo)} 個沒錄到（{why}）：{pend}。再跑一次會接著做。")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(add_help=False)
    ap.add_argument("--provider", choices=["edge", "gemini"], default="edge")
    a, rest = ap.parse_known_args()
    if a.provider == "gemini":
        import gemini_tts

        sys.exit(gemini_tts.main(rest))
    if edge_tts is None:
        sys.exit("沒有裝 edge-tts：tools/.venv/bin/pip install edge-tts")
    sys.argv[1:] = rest
    asyncio.run(main())
