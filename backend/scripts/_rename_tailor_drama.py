#!/usr/bin/env python3
import sqlite3
from datetime import datetime, timezone

DB = "/opt/hongguoduanju/data/huobao_drama.db"
ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

con = sqlite3.connect(DB)
con.row_factory = sqlite3.Row

print("before")
for r in con.execute(
    "SELECT id, title, team_id, deleted_at FROM dramas WHERE id IN (41,42) OR title LIKE ?",
    ("%裁缝%",),
):
    print(dict(r))

old = con.execute("SELECT id, title FROM dramas WHERE id=41 AND deleted_at IS NULL").fetchone()
new = con.execute("SELECT id, title FROM dramas WHERE id=42 AND deleted_at IS NULL").fetchone()
if not new:
    raise SystemExit("drama 42 missing")

if old and old["title"] == "神级裁缝":
    con.execute(
        "UPDATE dramas SET title=?, updated_at=? WHERE id=41",
        ("神级裁缝_旧", ts),
    )
    con.execute(
        "UPDATE canvas_boards SET title=?, updated_at=? WHERE drama_id=41 AND deleted_at IS NULL",
        ("神级裁缝_旧 · 画布", ts),
    )
    print("renamed drama 41 -> 神级裁缝_旧")

con.execute(
    "UPDATE dramas SET title=?, updated_at=? WHERE id=42",
    ("神级裁缝", ts),
)
con.execute(
    "UPDATE canvas_boards SET title=?, updated_at=? WHERE drama_id=42 AND deleted_at IS NULL",
    ("神级裁缝 · 画布", ts),
)
con.commit()

print("after")
for r in con.execute(
    "SELECT d.id, d.title, b.title AS board FROM dramas d LEFT JOIN canvas_boards b ON b.drama_id=d.id AND b.deleted_at IS NULL WHERE d.id IN (41,42)"
):
    print(dict(r))
