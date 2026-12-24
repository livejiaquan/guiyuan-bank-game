"""用 Gemini TTS（Vertex AI）照配音指示錄音。由 gen_voices.py --provider gemini 呼叫，只用標準庫、openssl、ffmpeg。

    node tools/extract_lines.mjs && node tools/voice-direction.mjs       # 先更新台詞和配音指示
    export GOOGLE_APPLICATION_CREDENTIALS=<服務帳號 json>                # 金鑰不要放進專案、不要提交
    python3 tools/gen_voices.py --provider gemini --dry-run              # 要錄幾句、估多少錢
    python3 tools/gen_voices.py --provider gemini                        # 開錄；中斷了再跑一次會接著錄
    python3 tools/gen_voices.py --provider gemini --redo keys.txt        # 這些 key 重錄（一行一個）

    python3 tools/gen_voices.py --provider gemini --scenes src/data/scenes --dry-run    # 對手戲劇本：句數、估價、誰用哪個聲音
    python3 tools/gen_voices.py --provider gemini --scenes src/data/scenes --cap-ntd N  # 開錄；沒有明講上限就不錄。id 和字都沒變的沿用舊音檔

對手戲的聲音照劇本 cast.voice，跟同一段的同事撞聲音的改用 gemini-voices.json 的 _scene；玩家、襄理、珮珮姐、阿龍用 gemini-voices.json 裡同一個聲音。

唸什麼、怎麼演：tools/voice-direction.json。哪個角色用哪個聲音：tools/gemini-voices.json。
花費記在 tools/.gemini_spend.json（不提交），累積到 --cap-ntd 就停。單價用牌價的保守估計，逾時的請求也算錢。
錄好的先寫暫存檔，處理完才改名，中途停掉不會留下半截檔。
"""
import argparse
import base64
import concurrent.futures as cf
import fcntl
import hashlib
import json
import os
import pathlib
import random
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voices"
LOCK = ROOT / "tools" / "voices.lock.json"
SPEND = ROOT / "tools" / ".gemini_spend.json"
SCENE_LOCK = ROOT / "tools" / "scene-voices.lock.json"
SCENE_SPEND = ROOT / "tools" / ".gemini_spend_scenes.json"  # 對手戲另外記帳
SWEAR = re.compile(r"幹(?=[！，─])|靠[腰北]|靠(?=[！，…])|恁祖媽|(?<=很)機車(?=欸)")  # 對手戲裡要能消音的詞
DIRECTION = json.loads((ROOT / "tools" / "voice-direction.json").read_text(encoding="utf-8"))
CAST = json.loads((ROOT / "tools" / "gemini-voices.json").read_text(encoding="utf-8"))
MODEL = "gemini-3.8-flash-tts"
USD_TEXT, USD_AUDIO, NTD = 1.00 / 1e6, 18.00 / 1e6, 33.0  # 每個 token；刻意抓高
AUDIO_TOK_PER_SEC = 27  # 還沒錄之前估價用（照第一批 1,689 句的實際用量），實際以回傳的為準
LUFS = -20  # 跟原本那批語音的中位數一樣，遊戲裡的音量平衡不用重調
PROCESS = "p1"  # 後製方式改了就換這個字，全部會重做


class Stop(RuntimeError):
    """不用再試了：到花費上限，或金鑰／權限／請求格式錯誤。"""


def cast(clip):
    if "cast" in clip:
        return clip["cast"]
    c = CAST[clip["persona"]]
    return c.get("voice") or c[clip["voice"][0]]


def style(clip):
    if "style" in clip:
        return clip["style"]
    return f"{CAST[clip['persona']]['style']}. 台灣國語口音。角色：{DIRECTION['personas'][clip['persona']]} 這一句的演法：{clip['how']}"


def say(clip):
    return re.sub(r"\s+", " ", clip["say"].replace("……", " <short pause> ")).strip()


STAFF = {"you": "self", "boss": "boss", "peipei": "coworker", "guard": "guard"}  # 劇本裡的代號 → 平常上班用的角色
VOL = {"whisper": "湊近講悄悄話，用氣音", "low": "壓低音量", "normal": "平常音量", "loud": "大聲", "shout": "用喊的，整個大廳都聽得到"}


PUSH = {
    "shout": " 這是真的吵架：火已經爆了，整句用吼的，第一個字就炸開，咬字又重又急，聲音頂到有點沙啞。不要演成喜劇，不要像唸稿。",
    "loud": " 口氣很衝、不耐煩、瞧不起人，字咬重，尾音往下砸，帶著壓迫感。不要客氣，不要像唸稿。",
    "war": " 這是真的在威脅人：聲音沉下來，咬著牙一個字一個字，下一秒就要動手。不要演成喜劇。",
}


def scene_clips(folder):
    """對手戲劇本 → 跟 voice-direction.json 一樣的錄音清單。weight 0 的是引擎測試用，不錄。"""
    out = []
    for f in sorted(pathlib.Path(folder).glob("*.json")):
        s = json.loads(f.read_text(encoding="utf-8"))
        if s.get("weight") == 0:
            continue
        rows, hostile = [], any(n.startswith("war") for n in s["nodes"])  # 有 war_ 收場的才是奧客
        for at, node in [*s["nodes"].items(), ("hit", s["hit"]), ("leave", s["leave"])]:
            rows += [(ln["id"], ln["who"], {**ln, "at": at}) for ln in node.get("lines", [])]
            rows += [(f"{at}_c{i}", "you", c) for i, c in enumerate(node.get("choices", []), 1)]
        for lid, who, ln in rows:
            if who in STAFF:
                c = CAST[STAFF[who]]
                voice, name, base = c["voice"], STAFF[who], f"{c['style']}. 台灣國語口音。角色：{DIRECTION['personas'][STAFF[who]]}"
            else:
                c = s["cast"][who]
                voice, name, base = CAST["_scene"].get(c["name"], c["voice"]), c["name"], f"角色：{c['persona']} 口音照角色設定，沒寫就是自然的台灣國語。"
            text = ln.get("say") or ln["text"]
            tai = "台詞裡用台語寫的字用台語唸。" if ln.get("gloss") else ""
            mute = SWEAR.findall(ln.get("text") or ln["say"])
            push = ""  # how 常常只寫動作，奧客發火時補一句聲音怎麼兇。不算進 hash，免得沿用的句子都變成「演法有改」
            if hostile and who == "npc":
                push = PUSH.get(ln.get("vol"), "") or (PUSH["war"] if ln["at"].startswith("war") else "")
            out.append({"push": push, "key": f"sc_{s['id']}_{lid}", "scene": s["id"], "who": who, "name": name, "cast": voice, "say": re.sub(r"（[^）]*）", "", text).strip(),
                        "style": f"{base} 這一句的演法：{VOL[ln.get('vol', 'normal')]}。{ln['how']} {tai}".strip(), "tai": bool(tai), **({"mute": mute} if mute else {})})
    dup = len(out) - len({c["key"] for c in out})
    if dup:
        raise SystemExit(f"有 {dup} 個 key 重複，先跑 check-scenes.mjs")
    return out


def scene_report(clips):
    who = {}
    for c in clips:
        w = who.setdefault((c["name"], c["cast"]), {"n": 0, "ntd": 0.0, "scenes": set()})
        w["n"] += 1
        w["ntd"] += guess_ntd(c)
        w["scenes"].add(c["scene"])
    print(f"{len({c['scene'] for c in clips})} 段，{len(clips)} 句，{sum(len(re.sub(r'<[^>]*>', '', c['say'])) for c in clips)} 字")
    for (name, voice), w in sorted(who.items(), key=lambda x: -x[1]["n"]):
        print(f"  {name}\t{voice}\t{w['n']} 句\tNT${w['ntd']:.1f}\t{'、'.join(sorted(w['scenes'])) if len(w['scenes']) < 6 else str(len(w['scenes'])) + ' 段'}")
    for sc in sorted({c["scene"] for c in clips}):  # 同一段裡兩個人同一個聲音，聽起來會像同一個人
        names = {}
        for c in clips:
            if c["scene"] == sc:
                names.setdefault(c["cast"], set()).add(c["name"])
        for v, n in names.items():
            if len(n) > 1:
                print(f"  撞聲音：{sc} 的 {'、'.join(sorted(n))} 都是 {v}")


def clip_hash(clip):
    return "g" + hashlib.sha1("|".join([MODEL, PROCESS, cast(clip), style(clip), say(clip)]).encode()).hexdigest()[:11]


def scene_hash(clip):
    """對手戲只認字和聲音：劇本改了演法（how）、字沒改，就沿用錄好的，不再花錢。後面接完整的 hash，才知道演法有沒有改過。"""
    return hashlib.sha1("|".join([MODEL, PROCESS, cast(clip), say(clip)]).encode()).hexdigest()[:10] + ":" + clip_hash(clip)


def guess_ntd(clip):
    sec = 0.5 + 0.24 * len(re.sub(r"<[^>]*>", "", clip["say"]))
    return ((len(style(clip)) + len(clip["say"])) * USD_TEXT + sec * AUDIO_TOK_PER_SEC * USD_AUDIO) * NTD


BUDGET = json.loads((ROOT / "tools" / "gemini-budget.json").read_text())  # 使用者同意的這一批：兩本帳從 base 起合計最多再花 cap，其中 reserve 留給第二批


def spent():
    return sum(json.loads(p.read_text())["ntd"] for p in (SPEND, SCENE_SPEND) if p.exists())


class Purse:
    """記帳。送出前先把估價扣住，所以同時好幾個請求也不會一起衝過上限。"""

    def __init__(self, cap, book, reserve=False):
        self.total = BUDGET["base"] + BUDGET["cap"] - (0 if reserve else BUDGET["reserve"])
        self.cap, self.book, self.lock, self.held = cap, book, threading.Lock(), 0.0
        self.d = {"ntd": 0.0, "requests": 0, "text_tokens": 0, "audio_tokens": 0, "unknown": 0}
        if book.exists():
            self.d.update(json.loads(book.read_text()))  # 讀不懂就停在這裡，不要當成沒花過

    def hold(self, ntd):
        with self.lock:
            if self.d["ntd"] + self.held + ntd * 2 > self.cap:
                raise Stop(f"到花費上限：已記 NT${self.d['ntd']:.2f}，上限 {self.cap}")
            if spent() + self.held + ntd * 2 > self.total:
                raise Stop(f"到兩本帳合計上限：這批已花 NT${spent() - BUDGET['base']:.2f}，可以花到 {self.total - BUDGET['base']:.0f}")
            self.held += ntd * 2

    def settle(self, ntd, usage=None, charged=True):
        with self.lock:
            self.held -= ntd * 2
            if not charged:
                return
            if usage:
                t, a = int(usage.get("promptTokenCount", 0)), int(usage.get("candidatesTokenCount", 0))
                self.d["text_tokens"] += t
                self.d["audio_tokens"] += a
                self.d["ntd"] += (t * USD_TEXT + a * USD_AUDIO) * NTD
            else:  # 逾時、斷線：不知道有沒有算錢，當成有
                self.d["unknown"] += 1
                self.d["ntd"] += ntd
            self.d["requests"] += 1
            tmp = self.book.with_suffix(".tmp")
            tmp.write_text(json.dumps(self.d, indent=1))
            tmp.replace(self.book)


class Token:
    def __init__(self):
        p = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "")
        if not p or not pathlib.Path(p).is_file():
            raise SystemExit("先把 GOOGLE_APPLICATION_CREDENTIALS 設成服務帳號 json 的路徑")
        self.sa, self.lock, self.tok, self.exp = json.loads(pathlib.Path(p).read_text()), threading.Lock(), None, 0

    def get(self):
        with self.lock:
            now = int(time.time())
            if self.tok and now < self.exp - 300:
                return self.tok
            b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=")
            head = b64(b'{"alg":"RS256","typ":"JWT"}') + b"." + b64(json.dumps({"iss": self.sa["client_email"], "scope": "https://www.googleapis.com/auth/cloud-platform", "aud": self.sa["token_uri"], "iat": now, "exp": now + 3600}).encode())
            fd = os.memfd_create("k")  # 只在記憶體裡，不落地
            try:
                os.write(fd, self.sa["private_key"].encode())
                sig = subprocess.run(["openssl", "dgst", "-sha256", "-sign", f"/proc/self/fd/{fd}"], input=head, capture_output=True, check=True, pass_fds=[fd]).stdout
            finally:
                os.close(fd)
            body = urllib.parse.urlencode({"grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer", "assertion": (head + b"." + b64(sig)).decode()}).encode()
            with urllib.request.urlopen(urllib.request.Request(self.sa["token_uri"], data=body), timeout=30) as r:
                self.tok, self.exp = json.loads(r.read())["access_token"], now + 3600
            return self.tok


class Gate:
    """遇到 429 大家一起等，等的時間越來越長；成功了就慢慢恢復。"""

    def __init__(self):
        self.lock, self.until, self.wait, self.hits, self.row = threading.Lock(), 0.0, 4.0, 0, 0

    def pause(self):
        with self.lock:
            self.hits += 1
            self.row += 1
            if time.monotonic() >= self.until:
                self.until = time.monotonic() + self.wait + random.random() * 2
                self.wait = min(90, self.wait * 2)
            return self.row  # 連續幾次沒有任何一句成功

    def enter(self):
        while (d := self.until - time.monotonic()) > 0:
            time.sleep(min(d, 5) + random.random())

    def good(self):
        with self.lock:
            self.wait, self.row = max(4.0, self.wait * 0.8), 0


def request(clip, token, purse):
    body = json.dumps({
        "contents": [{"role": "user", "parts": [{"text": say(clip), "speechMetadata": {"style": style(clip) + clip.get("push", "")}}]}],
        "generationConfig": {"responseModalities": ["AUDIO"], "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": cast(clip)}}}},
    }).encode()
    url = f"https://aiplatform.googleapis.com/v1beta1/projects/{token.sa['project_id']}/locations/global/publishers/google/models/{MODEL}:generateContent"
    auth, est = token.get(), guess_ntd(clip)
    purse.hold(est)
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data=body, headers={"Authorization": f"Bearer {auth}", "Content-Type": "application/json"}), timeout=40) as r:
            data = json.loads(r.read())
    except urllib.error.HTTPError as e:
        purse.settle(est, charged=e.code >= 500)
        raise
    except BaseException:
        purse.settle(est)
        raise
    purse.settle(est, data.get("usageMetadata"))
    try:
        return base64.b64decode(next(p["inlineData"]["data"] for p in data["candidates"][0]["content"]["parts"] if "inlineData" in p))
    except (KeyError, IndexError, StopIteration):
        raise RuntimeError(f"沒有聲音（{(data.get('candidates') or [{}])[0].get('finishReason')}）") from None


def ff(*a):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, a)], capture_output=True, text=True, check=True).stderr


def master(wav: bytes, path: pathlib.Path):
    """剪掉頭尾空白（前面留 0.05 秒、後面留 0.2 秒）、整句拉到同一個響度、壓住爆音，存成 24 kHz 48 kbps 單聲道。回傳秒數。"""
    with tempfile.TemporaryDirectory() as d:
        raw, cut, part = pathlib.Path(d) / "a.wav", pathlib.Path(d) / "b.wav", path.with_suffix(".tmp.mp3")
        raw.write_bytes(wav)
        edge = "silenceremove=start_periods=1:start_threshold=-45dB:start_silence={}"
        ff("-i", raw, "-af", f"{edge.format(0.05)},areverse,{edge.format(0.2)},areverse", "-ar", 24000, "-ac", 1, cut)
        sec = (cut.stat().st_size - 44) / 48000
        if sec < 0.25:
            raise RuntimeError("整句是空白")
        # 不到 0.4 秒的量不出響度，補空白再量
        loud = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", ff("-i", cut, "-af", "apad=whole_dur=1,ebur128", "-f", "null", "-"))[-1])
        if loud < -60:
            raise RuntimeError("幾乎沒有聲音")
        try:
            ff("-i", cut, "-af", f"volume={LUFS - loud:.2f}dB,alimiter=limit=0.84:level=false", "-ar", 24000, "-ac", 1, "-b:a", "48k", "-write_xing", 0, "-id3v2_version", 0, part)
            part.replace(path)
        finally:
            part.unlink(missing_ok=True)
        return round(sec, 2)


def main(argv):
    ap = argparse.ArgumentParser(prog="gen_voices.py --provider gemini")
    ap.add_argument("--cap-ntd", type=float, help="累積花費上限（台幣），平常預設 170；錄對手戲一定要自己寫")
    ap.add_argument("--scenes", help="改錄這個資料夾裡的對手戲劇本")
    ap.add_argument("--keys", help="只錄這些 key（檔案，一行一個）")
    ap.add_argument("--redo", help="這些 key 就算錄過也重錄（檔案，一行一個）")
    ap.add_argument("--clear", action="store_true", help="唸糊了的重錄用：多交代一句咬字清楚、照字唸（不算進 hash）")
    ap.add_argument("--restyle", action="store_true", help="對手戲：字沒改、演法改過的也重錄。中斷再跑不會重複錄")
    ap.add_argument("--use-reserve", action="store_true", help="動用留給第二批的錢")
    ap.add_argument("--out", help="存到別的資料夾試聽，不動遊戲裡的音檔")
    ap.add_argument("--jobs", type=int, default=4)
    ap.add_argument("--max-minutes", type=float, default=60)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    if a.scenes and a.cap_ntd is None and not a.dry_run:
        raise SystemExit("錄對手戲要先估價（--dry-run），使用者同意後用 --cap-ntd 寫明累積上限")
    a.cap_ntd = 170 if a.cap_ntd is None else a.cap_ntd
    out = pathlib.Path(a.out) if a.out else OUT
    out.mkdir(parents=True, exist_ok=True)
    manifest_path, lock_path = out / "manifest.json", out / "lock.json" if a.out else SCENE_LOCK if a.scenes else LOCK
    load = lambda p: json.loads(p.read_text(encoding="utf-8")) if p.exists() else {}
    manifest, lock = load(manifest_path), load(lock_path)
    if a.scenes:  # 一段一份清單，演到才抓
        manifest = {k: x for p in sorted((out / "scenes").glob("*.json")) for k, x in load(p).items()}
        manifest_path = None
    if a.scenes:
        DIRECTION["clips"] = scene_clips(a.scenes)
        live = {c["key"] for c in DIRECTION["clips"]}
        manifest = {k: x for k, x in manifest.items() if k in live}
    clips = [c for c in DIRECTION["clips"] if re.search(r"[\u4e00-\u9fffA-Za-z0-9]", c["say"])]
    lines = lambda p: set(pathlib.Path(p).read_text().split())
    pick, redo = lines(a.keys or a.redo) if a.keys or a.redo else None, lines(a.redo) if a.redo else set()
    if pick is not None:
        if pick - {c["key"] for c in clips}:
            raise SystemExit(f"沒有這些 key：{sorted(pick - {c['key'] for c in clips})[:5]}")
        clips = [c for c in clips if c["key"] in pick]
    if a.scenes:
        scene_report(clips)
    stamp = scene_hash if a.scenes else clip_hash
    if a.clear:
        for c in clips:
            c["push"] = c.get("push", "") + " 重要：每個字都要唸清楚、唸完整，手機喇叭也聽得懂；語速比平常稍慢。只唸台詞上的字，不要多加語助詞、笑聲或別的字。"
    same = (lambda c: lock.get(c["key"], "").split(":")[0] == stamp(c).split(":")[0]) if a.scenes and not a.restyle else (lambda c: lock.get(c["key"]) == stamp(c))
    todo = [c for c in clips if c["key"] in redo or not same(c) or not (out / f"{c['key']}.mp3").exists()]
    if a.scenes:
        skip = {c["key"] for c in todo}
        keep = [c for c in clips if c["key"] not in skip]
        gone = [k for k in lock if k not in live]
        print(f"沿用 {len(keep)} 句（其中 {sum(lock[c['key']] != stamp(c) for c in keep)} 句演法有改、字沒改，想照新演法重錄就用 --redo），新錄 {len(todo)} 句；劇本裡已經沒有的舊句子 {len(gone)} 句（音檔留著）")
        for c in keep:  # 刪掉又加回來的句子，清單要補回去；消音的詞照現在的劇本
            old = manifest.get(c["key"]) or {"seconds": round((out / f"{c['key']}.mp3").stat().st_size / 6000, 2)}
            if old.get("mute") != c.get("mute"):
                old = {"seconds": old["seconds"], **({"mute": c["mute"]} if c.get("mute") else {})}
            manifest[c["key"]] = old
    purse = Purse(a.cap_ntd, SCENE_SPEND if a.scenes else SPEND, a.use_reserve)
    print(f"共 {len(clips)} 句，要錄 {len(todo)}，估 NT${sum(map(guess_ntd, todo)):.0f}；已記帳 NT${purse.d['ntd']:.2f}／上限 {a.cap_ntd:.0f}；兩本帳合計這批已花 NT${spent() - BUDGET['base']:.2f}／{purse.total - BUDGET['base']:.0f}", flush=True)
    if a.dry_run:
        return 0
    one_at_a_time = open(ROOT / "tools" / ".gemini_spend.lock", "w")  # 同時開兩個會看不到對方扣住的錢
    fcntl.flock(one_at_a_time, fcntl.LOCK_EX | fcntl.LOCK_NB)
    gate, mu = Gate(), threading.Lock()
    end, t0, made, failed, why = time.monotonic() + a.max_minutes * 60, time.monotonic(), 0, {}, []

    def save():
        files = [(lock_path, lock)]
        if a.scenes:
            home = {c["key"]: c["scene"] for c in DIRECTION["clips"]}
            by = {}
            for k, x in manifest.items():
                by.setdefault(home[k], {})[k] = x
            (out / "scenes").mkdir(exist_ok=True)
            files += [(out / "scenes" / f"{sc}.json", d) for sc, d in by.items()]
        else:
            files.append((manifest_path, manifest))
        for p, d in files:
            tmp = p.with_suffix(".tmp")
            tmp.write_text(json.dumps(dict(sorted(d.items())), ensure_ascii=False, indent=0), encoding="utf-8")
            tmp.replace(p)

    if not todo:
        if a.scenes:
            save()
        return 0
    token = Token()

    def one(clip):
        nonlocal made
        k, err, tries = clip["key"], "", 0
        while tries < 3:
            gate.enter()
            if why or time.monotonic() > end:
                return
            try:
                sec = master(request(clip, token, purse), out / f"{k}.mp3")
            except Stop as e:
                why.append(str(e))
                return
            except urllib.error.HTTPError as e:
                if e.code == 429 or e.code == 402:
                    msg = e.read().decode("utf-8", "replace")
                    if e.code == 402 or re.search(r"billing|credit|prepa|spend|balance", msg, re.I) or gate.pause() > 60:
                        why.append(f"額度或帳務問題，或一直被限流：HTTP {e.code} {msg[:300]}")
                        return
                    continue  # 沒錄到也沒花錢，不算一次
                if e.code in (400, 401, 403, 404):
                    why.append(f"HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")
                    return
                err = f"HTTP {e.code}"
            except Exception as e:
                err = f"{type(e).__name__} {e}"[:120]
            else:
                gate.good()
                with mu:
                    manifest[k] = {"seconds": sec, **({"mute": clip["mute"]} if a.scenes and clip.get("mute") else {})} if k.startswith(("t_", "sc_")) else {"text": clip["say"], "seconds": sec}  # 字幕另外有的只留秒數
                    lock[k] = stamp(clip)
                    made += 1
                    if made % 20 == 0:
                        save()
                    if made % 100 == 0:
                        print(f"  …{made}/{len(todo)}，NT${purse.d['ntd']:.2f}，{(time.monotonic() - t0) / 60:.1f} 分鐘，429 {gate.hits} 次", flush=True)
                return
            tries += 1
            time.sleep(2 * tries)
        failed[k] = err

    try:
        with cf.ThreadPoolExecutor(a.jobs) as ex:
            for f in cf.as_completed([ex.submit(one, c) for c in todo]):
                f.result()
    finally:
        save()
    size = sum((out / f"{c['key']}.mp3").stat().st_size for c in clips if (out / f"{c['key']}.mp3").exists())
    print(f"錄好 {made}/{len(todo)}，{(time.monotonic() - t0) / 60:.1f} 分鐘，{size / 1048576:.1f} MB，記帳 NT${purse.d['ntd']:.2f}（{purse.d['requests']} 次請求，不確定有沒有算錢 {purse.d['unknown']} 次），429 {gate.hits} 次")
    if failed:
        print("失敗：", failed)
    if why:
        print("停下來：", why[0])
    return 0 if made == len(todo) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
