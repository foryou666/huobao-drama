import sqlite3
con = sqlite3.connect("/opt/hongguoduanju/data/huobao_drama.db")
con.row_factory = sqlite3.Row
d = dict(con.execute("SELECT id,title,team_id,total_episodes FROM dramas WHERE id=42").fetchone())
eps = con.execute("SELECT episode_number,title,length(script_content) n FROM episodes WHERE drama_id=42 AND deleted_at IS NULL ORDER BY episode_number").fetchall()
chars = [r["name"] for r in con.execute("SELECT name FROM characters WHERE drama_id=42 AND deleted_at IS NULL")]
scenes = [f"{r['location']}（{r['time']}）" if r["time"] else r["location"] for r in con.execute("SELECT location,time FROM scenes WHERE drama_id=42 AND deleted_at IS NULL")]
props = [r["name"] for r in con.execute("SELECT name FROM props WHERE drama_id=42 AND deleted_at IS NULL")]
assets = list(con.execute("SELECT type,count(*) c FROM assets WHERE drama_id=42 AND deleted_at IS NULL GROUP BY type"))
links_c = con.execute("SELECT count(*) FROM episode_characters WHERE episode_id=655").fetchone()[0]
links_s = con.execute("SELECT count(*) FROM episode_scenes WHERE episode_id=655").fetchone()[0]
print("drama", d)
print("eps", len(eps), "first", dict(eps[0]), "last", dict(eps[-1]), "empty", [r["episode_number"] for r in eps if not r["n"]])
print("chars", chars)
print("scenes", scenes)
print("props", props)
print("assets", [dict(a) for a in assets])
print("ep1 links chars", links_c, "scenes", links_s)
