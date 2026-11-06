#!/usr/bin/env python3
"""Inspect 神级裁缝 drama 41 + wangbing ep1 video prompt image refs."""
import json
import sqlite3

DB = "/opt/hongguoduanju/data/huobao_drama.db"
OUT = "/tmp/tailor_ep1_assets.json"

con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row


def rows(sql, *args):
    return [dict(r) for r in con.execute(sql, args).fetchall()]


dramas = rows(
    """
    SELECT id, title, team_id, total_episodes, status, created_at
    FROM dramas
    WHERE deleted_at IS NULL AND title LIKE ?
    ORDER BY id
    """,
    "%裁缝%",
)
print("dramas", json.dumps(dramas, ensure_ascii=False))

users = rows("SELECT id, username, display_name, role FROM users WHERE username IN ('wangbing','admin')")
print("users", json.dumps(users, ensure_ascii=False))

chars = rows(
    """
    SELECT id, name, role, substr(description,1,80) AS description,
           image_url, local_path, deleted_at
    FROM characters WHERE drama_id=41 ORDER BY id
    """
)
print("characters", len(chars))
for c in chars:
    print("  CHAR", c["id"], c["name"], c["image_url"] or c["local_path"])

scenes = rows("SELECT id, location, time, image_url, local_path FROM scenes WHERE drama_id=41 AND deleted_at IS NULL")
props = rows("SELECT id, name, type, image_url, local_path FROM props WHERE drama_id=41 AND deleted_at IS NULL")
assets = rows(
    """
    SELECT id, name, type, category, source_type, source_id, url, local_path
    FROM assets WHERE drama_id=41 AND deleted_at IS NULL
    ORDER BY type, id
    """
)
print("scenes", len(scenes), "props", len(props), "assets", len(assets))
for a in assets:
    print("  AST", a["id"], a["type"], a["name"], a["url"] or a["local_path"])

eps = rows("SELECT id, episode_number, title FROM episodes WHERE drama_id=41 AND deleted_at IS NULL")
print("episodes", json.dumps(eps, ensure_ascii=False))

videos = rows(
    """
    SELECT v.id, v.status, v.user_id, v.storyboard_id, v.created_at, v.completed_at,
           substr(v.prompt,1,120) AS prompt_head,
           v.reference_payload, v.reference_image_urls
    FROM video_generations v
    WHERE v.drama_id=41 AND v.deleted_at IS NULL
    ORDER BY v.id
    """
)
print("videos", len(videos))

SKIP_SUBS = ("测试", "人物初始位置", "动作参考", "站位参考")
by_label = {}
skipped = []
for v in videos:
    payload = []
    raw = v.get("reference_payload")
    if raw:
        try:
            payload = json.loads(raw)
        except Exception:
            payload = []
    if not isinstance(payload, list):
        payload = []
    for item in payload:
        if not isinstance(item, dict):
            continue
        typ = item.get("type") or "image"
        label = str(item.get("label") or "").strip() or "(no-label)"
        url = str(item.get("url") or "").strip()
        if typ != "image":
            skipped.append({"reason": "not-image", "label": label, "type": typ, "vid": v["id"]})
            continue
        if any(s in label for s in SKIP_SUBS):
            skipped.append({"reason": "skip-label", "label": label, "url": url, "vid": v["id"]})
            continue
        if not url:
            continue
        key = label
        rec = by_label.setdefault(
            key,
            {
                "label": label,
                "urls": {},
                "video_ids": [],
                "completed_ids": [],
            },
        )
        rec["urls"][url] = rec["urls"].get(url, 0) + 1
        rec["video_ids"].append(v["id"])
        if v["status"] == "completed":
            rec["completed_ids"].append(v["id"])

# pick latest completed url per label
summary = []
for label, rec in sorted(by_label.items(), key=lambda x: (-len(x[1]["video_ids"]), x[0])):
    urls_sorted = sorted(rec["urls"].items(), key=lambda x: -x[1])
    latest = None
    if rec["completed_ids"]:
        latest_vid = max(rec["completed_ids"])
        latest = latest_vid
        # find url used in that video
        latest_url = None
        for v in videos:
            if v["id"] != latest_vid:
                continue
            try:
                payload = json.loads(v["reference_payload"] or "[]")
            except Exception:
                payload = []
            for item in payload:
                if str(item.get("label") or "").strip() == label:
                    latest_url = item.get("url")
                    break
    else:
        latest_url = urls_sorted[0][0] if urls_sorted else None
    summary.append(
        {
            "label": label,
            "uses": len(rec["video_ids"]),
            "completed": len(rec["completed_ids"]),
            "latest_completed_vid": latest,
            "latest_url": latest_url,
            "all_urls": urls_sorted,
        }
    )
    print(
        f"REF uses={len(rec['video_ids']):2d} done={len(rec['completed_ids']):2d} {label} => {latest_url}"
    )

out = {
    "dramas": dramas,
    "users": users,
    "characters": chars,
    "scenes": scenes,
    "props": props,
    "assets": assets,
    "episodes": eps,
    "video_count": len(videos),
    "refs": summary,
    "skipped": skipped[:80],
}
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print("wrote", OUT, "labels", len(summary), "skipped", len(skipped))
