import glob
import json
import os
import re
import sys

from texts_meta import META, EXTRA, DAILY_MANTRAS, KIND_ORDER

REF = sys.argv[1]
GITA = sys.argv[2]
MANAS = sys.argv[3]
OUT = sys.argv[4]


def parse_text(path):
    head = {}
    blocks = []
    current = None
    in_body = False
    for raw in open(path, encoding="utf-8").read().split("\n"):
        line = raw.rstrip()
        if line.startswith("---"):
            in_body = True
            label = line[3:].strip()
            current = {"label": label, "lines": []}
            blocks.append(current)
            continue
        if not in_body:
            if ":" in line:
                k, v = line.split(":", 1)
                head[k.strip()] = v.strip()
            continue
        if not line or line[0] in "~=+":
            continue
        current["lines"].append(line)
    blocks = [b for b in blocks if b["lines"]]
    refrain = None
    out = []
    for b in blocks:
        if b["label"] == "refrain":
            refrain = "\n".join(b["lines"])
            continue
        label = b["label"] if b["label"] not in ("", "ॐ") else ""
        out.append({"l": label, "t": "\n".join(b["lines"])})
    return head, refrain, out


def build_texts():
    items = []
    for path in sorted(glob.glob(os.path.join(REF, "content", "*", "*.txt"))):
        head, refrain, blocks = parse_text(path)
        tid = head["id"]
        if tid not in META:
            continue
        meta = META[tid]
        items.append(dict(id=tid, kind=head["kind"], refrain=refrain, blocks=blocks, **{k: v for k, v in meta.items() if k != "kind"}))
    for tid, body in EXTRA.items():
        meta = META[tid]
        blocks = []
        for b in body["blocks"]:
            if isinstance(b, tuple):
                blocks.append({"l": b[0], "t": b[1]})
            else:
                blocks.append({"l": "", "t": b})
        items.append(dict(id=tid, kind=meta["kind"], refrain=body["refrain"], blocks=blocks, **{k: v for k, v in meta.items() if k != "kind"}))
    for m in DAILY_MANTRAS:
        items.append(dict(id=m["id"], kind="mantra", title=m["title"], deity=m["deity"], days=[], tags=m["id"].replace("-", " "),
                          author="पारम्परिक संस्कृत श्लोक", when=m["when"], bhav=m["bhav"], refrain=None,
                          blocks=[{"l": "", "t": m["text"]}], daily=True))
    items.sort(key=lambda x: (KIND_ORDER.index(x["kind"]), x.get("daily", False)))
    missing = set(META) - {i["id"] for i in items}
    if missing:
        raise SystemExit(f"missing texts: {missing}")
    json.dump(items, open(os.path.join(OUT, "texts.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return len(items)


def clean_translation(text):
    text = re.sub(r"^\s*।।\s*[\d.]+\s*।।\s*", "", text.strip())
    text = re.sub(r"\(टिप्पणी[^)]*\)", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def clean_verse(text):
    lines = [l.strip() for l in text.strip().split("\n") if l.strip()]
    return "\n".join(lines)


def build_gita():
    os.makedirs(os.path.join(OUT, "gita"), exist_ok=True)
    chapters = json.load(open(os.path.join(GITA, "chapters.json"), encoding="utf-8"))
    verses = json.load(open(os.path.join(GITA, "verse.json"), encoding="utf-8"))
    translations = json.load(open(os.path.join(GITA, "translation.json"), encoding="utf-8"))
    simple = {t["verse_id"]: clean_translation(t["description"]) for t in translations if t["authorName"] == "Swami Tejomayananda"}
    detail = {t["verse_id"]: clean_translation(t["description"]) for t in translations if t["authorName"] == "Swami Ramsukhdas"}
    index = []
    for c in sorted(chapters, key=lambda c: c["chapter_number"]):
        n = c["chapter_number"]
        vs = sorted([v for v in verses if v["chapter_number"] == n], key=lambda v: v["verse_number"])
        data = [{"v": v["verse_number"], "s": clean_verse(v["text"]), "h": simple.get(v["id"], ""), "d": detail.get(v["id"], "")} for v in vs]
        json.dump(data, open(os.path.join(OUT, "gita", f"{n}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        index.append({"n": n, "name": c["name"], "en": c["name_translation"], "summary": c["chapter_summary_hindi"].strip(), "count": len(vs)})
    json.dump(index, open(os.path.join(OUT, "gita", "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return sum(i["count"] for i in index)


KAAND = ["बाल काण्ड", "अयोध्या काण्ड", "अरण्य काण्ड", "किष्किन्धा काण्ड", "सुंदर काण्ड", "लंका काण्ड", "उत्तर काण्ड"]


def build_manas():
    os.makedirs(os.path.join(OUT, "manas"), exist_ok=True)
    index = []
    for i, name in enumerate(KAAND, 1):
        path = glob.glob(os.path.join(MANAS, f"{i}_*.json"))[0]
        raw = json.load(open(path, encoding="utf-8"))
        items = []
        for r in raw:
            text = "\n".join(l.strip() for l in r["content"].split("\n") if l.strip())
            if text:
                items.append({"t": r["type"], "c": text})
        json.dump(items, open(os.path.join(OUT, "manas", f"{i}.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
        index.append({"n": i, "name": name, "count": len(items)})
    json.dump(index, open(os.path.join(OUT, "manas", "index.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return sum(i["count"] for i in index)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    print("texts", build_texts())
    print("gita verses", build_gita())
    print("manas sections", build_manas())
