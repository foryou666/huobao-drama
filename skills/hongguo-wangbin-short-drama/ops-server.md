# 线上运维：连服、认证、提交、下载

本文件描述红果短剧线上环境的常见操作。主机/路径以 `deploy/.env` 为准；下文为生产常用默认值。

## 1. 连接服务器

环境变量（在 `deploy/.env`，勿提交密钥到公开仓库）：

| 变量 | 含义 | 常见默认 |
|------|------|----------|
| `DEPLOY_SSH_HOST` | SSH 主机 | `8.160.163.57` |
| `DEPLOY_SSH_PORT` | 端口 | `22` |
| `DEPLOY_SSH_USER` | 用户 | `root` |
| `DEPLOY_SSH_PASSWORD` | 密码 | （本地 env） |
| `DEPLOY_APP_DIR` | 应用根目录 | `/opt/hongguoduanju` |

本地常用：Node + `ssh2`，脚本放在 `deploy/*.mjs`：读 env → `Client.connect` → `exec` / SFTP。

```bash
# 示例：在仓库根目录
node deploy/_query-xianhui-credits.mjs
```

服务器关键路径：

| 路径 | 用途 |
|------|------|
| `/opt/hongguoduanju` | APP 根 |
| `/opt/hongguoduanju/data/huobao_drama.db` | SQLite |
| `/opt/hongguoduanju/data/static/` | 图片/视频静态文件 |
| `/opt/hongguoduanju/data/tmp/` | 镜头 JSON、任务状态、日志 |
| `http://127.0.0.1:5679/api/v1` | 本机 API（脚本在服务器上调） |

临时盘注意：`/tmp` 可能很小；大包优先打在 `/opt/.../data/tmp` 或 SFTP 逐文件拉，避免 zip 撑爆 `/tmp`。

---

## 2. 账号与剧目

```sql
SELECT id, username, role, credits_balance FROM users WHERE username IN ('admin','wangbing');
SELECT id, title FROM dramas WHERE title LIKE '%关键词%' AND deleted_at IS NULL;
```

- 批量出片通常用 **`admin`**（需用户明示）。
- 学写法读 **`wangbing`** 的历史 `video_generations.prompt`，不必用他的账号扣积分。

鉴权：服务器脚本用后端 `signUserToken` 签 admin JWT，再调 `/api/v1/...`。

---

## 3. 资产与造型

表：`characters` / `scenes` / `props`；造型在 `characters.reference_images` JSON（`outfit_id`、`label`、`url`、`candidates`）。

图片路径优先：

- `static/images/xxxx.png`（相对 `data/`）
- 避免仅用外网 https（Spark 认证易失败）

生图（定妆）常见：工作室 `gpt-image-2`，`1920x1080` / `1k`，再 `attachGeneratedImageToEntity` 挂到角色造型。

视频模型是 Seedance；**定妆图可用 Image2**，用户若说「用 sd2.0」多指**视频**通道；定妆无 Seedance 时用工作室图模型即可，视频仍 Seedance 2.0。

---

## 4. Spark Hub / 通道10 认证

提交视频前，出场角色造型需私域素材库 active：

```
POST /api/v1/portraits/characters/:id/sync-asset
Body: { "provider": "spark_hub", "force": false|true, "outfit_id": "Cxx" }

GET /api/v1/portraits/characters/:id/asset-status?provider=spark_hub&outfit_id=Cxx
```

- 新换定妆图：`force: true`，轮询到 `active`。
- 选项：`GET /api/v1/videos/spark-hub-options` → 取 `config_id`。

---

## 5. 提交视频

```
POST /api/v1/videos
```

关键字段（通道10 示例）：

```json
{
  "prompt": "@图片1是…\n[分镜编号]：…",
  "spark_hub": true,
  "config_id": 19,
  "model": "doubao_seedance_2",
  "resolution": "480p",
  "duration": 15,
  "aspect_ratio": "9:16",
  "drama_id": 46,
  "episode_id": 847,
  "episode_number": 8,
  "reference_mode": "multiple",
  "reference_image_urls": ["static/images/...", "..."],
  "content_refs": [
    { "type": "image", "role": "reference_image", "label": "…", "url": "static/…", "index": 1 }
  ],
  "generate_audio": true,
  "studio_submit_grace": true
}
```

**限流**：同一用户约 1 次/分钟。提交前查：

```sql
SELECT id, created_at FROM video_generations
WHERE user_id=? AND deleted_at IS NULL
ORDER BY id DESC LIMIT 1;
```

距上次不足 ~62s 则 sleep。遇「过于频繁 / 请 N 秒后再试」则退避重试。

**多 take**：

- `status` 失败/未成功：可覆盖原 `id` 重试（若 API 支持 reuse；否则新开也行）。
- 已成功再改提示词/换参考图：**禁止覆盖**，新开一条，剪辑时选用。

轮询：`GET /api/v1/videos/:id` 至 `completed` / `failed`。

---

## 6. 镜头表与续跑

建议把全集镜头落到 JSON（例：`data/tmp/{剧}-full-shots.json`）：

```json
{
  "episodes": [
    {
      "number": 8,
      "title": "一碗豆花",
      "shots": [ { "code": "R08-A", "title": "…", "assets": [], "space": "", "axis": "", "flow": "", "beats": [] } ]
    }
  ]
}
```

状态机：`data/tmp/*-gen-state.json`、`*-jobs.json`、日志 `*.log` + `*.pid`。积分不足：`STOP_LOW_CREDITS`，充值后续跑同一脚本。

旧正片作备用：可挪到特殊集号（如 901）或备份目录，**不要删**。

---

## 7. 下载交付

**视频**：`{集数}-{任务id}.mp4`  
来源：`video_generations.local_path` → `data/static/videos/...`，SFTP 到本地「全集正片」或用户指定盘符。

**资产图**：按 `角色/{人名}/{Cxx-造型}.png`、`场景/{地点}.png`、`道具/{名}.png`。  
大包时优先 SFTP 文件列表，勿在 `/tmp` 再打一份全量 zip。

---

## 8. 安全与伦理（提交层）

- 陆宁安要入画。他有台词时用近景，衣着完整，只有一张脸，禁止嘴部特写。不要再只给画外音。OS 不张嘴，人仍在画面里。
- 每个开口的人都必须挂本人参考音色，同一角色全程同一条 mp3。禁止不挂音频，禁止拿主角音色去配路人。一条最多两个说话人，两人的音色都要挂上。
- 禁止嘴部特写；说话用近景完整头肩，焦点锁眼睛或整张脸。语速偏快。
- 台词必须与剧本逐字一致。剧本里的动作镜该拍就拍，不要整段删掉。切镜只用硬切，禁止叠化。刀可出鞘，仍不勒脖子吊人、不喷血、不掌掴。敏感词拒审先问用户。
- 同一画面每个人只能有一张脸，禁止设定图和三视图入画。尽量少用远景，禁止主角一个人的空远景。能看到街道或门口时必须有群众演员。
- 禁止裸体、伤口特写、鞭伤等用户/平台禁用内容。
- 勿 kill 无关用户的生成进程。
- 密钥只走 env，不写进技能正文与公开 commit。
