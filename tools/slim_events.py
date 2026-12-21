"""把 events.json 瘦身成遊戲用的 public/data/events.json。

- 去掉時段前綴（遊戲時鐘自己決定時段），保留客人、情緒、情境、三個選擇與數值。
- 補 core_id（同 core_title 同 id，用來做一局不重複抽牌）。
- 補 protected：阻詐受害者、外籍移工、常客阿嬤、快哭的人，不能被當成反擊對象（紅線）。
- 同事類客人（隔壁櫃檯新人、實習生同事）不進客人池。
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "events.json"
OUT = ROOT / "public" / "data" / "events.json"

PROTECTED_CUSTOMERS = {"外籍移工", "常客阿嬤", "抱小孩的媽媽", "講台語的阿姨"}
PROTECTED_EMOTIONS = {"眼眶紅紅的", "快哭出來"}
COWORKER_CUSTOMERS = {"隔壁櫃檯新人", "實習生同事"}

# 客人描述 → 角色外觀原型（給 createPerson 用）
ARCHETYPE = {
    "常客阿嬤": "grandma",
    "講台語的阿姨": "auntie",
    "市場攤商老闆娘": "auntie",
    "抱小孩的媽媽": "auntie",
    "聲音很大的大叔": "uncle",
    "退休阿伯": "uncle",
    "穿拖鞋的大哥": "uncle",
    "開計程車的大哥": "uncle",
    "餘額幾百卻氣勢很強的客人": "uncle",
    "退休老師": "office",
    "西裝筆挺的業務": "office",
    "房仲業務": "office",
    "帶一疊文件的老闆": "rich",
    "真・大戶": "rich",
    "公司會計姐": "accountant",
    "趕時間的上班族": "rusher",
    "準備出國的旅客": "student",
    "第一次開戶的學生": "student",
    "大學生": "student",
    "剛畢業的新鮮人": "student",
    "滑手機的年輕人": "student",
    "自由接案者": "student",
    "剛下夜班的護理師": "office",
    "外籍移工": "delivery",
}


def strip_slot(scene: str) -> str:
    # 「09:01 開門第一號，常客阿嬤在場（…）：…」→「常客阿嬤在場（…）：…」
    head, sep, rest = scene.partition("，")
    return rest if sep and len(head) <= 14 else scene


def main() -> None:
    data = json.loads(SRC.read_text(encoding="utf-8"))
    core_ids: dict[str, str] = {}
    out = []
    for e in data["events"]:
        if e["customer"] in COWORKER_CUSTOMERS:
            continue
        cid = core_ids.setdefault(e["core_title"], f"C{len(core_ids) + 1:03d}")
        scene = strip_slot(e["scene"])
        # 「X在場（情緒）：」這段在遊戲裡由名牌和表情呈現，台詞只留情境
        _, sep, body = scene.partition("）：")
        out.append({
            "id": e["id"],
            "core": cid,
            "cat": e["category"],
            "title": e["core_title"],
            "who": e["customer"],
            "arch": ARCHETYPE.get(e["customer"], "uncle"),
            "emo": e["emotion"],
            "amount": e.get("amount_context", ""),
            "text": body if sep else scene,
            "clue": e.get("hidden_clue", ""),
            "protected": (
                e["category"] == "關懷提問與阻詐"
                or e["customer"] in PROTECTED_CUSTOMERS
                or e["emotion"] in PROTECTED_EMOTIONS
            ),
            "choices": {c["type"]: {"text": c["text"], "fx": c["effects"]} for c in e["choices"]},
        })
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"events": out}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"{len(out)} events, {len(core_ids)} cores -> {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
