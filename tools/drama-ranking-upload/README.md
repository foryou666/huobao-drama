# 数据榜单 · 本地日更上传

每天抓完「短剧数据总表」HTML（国内红果 + 海外合并）后，用本脚本推到影光工场，站点「数据榜单」会立刻更新。

## 一次性准备

1. 打开影光工场 → **设置 → 数据榜单Key** → **新建通讯 Key**，复制 `drk_…`（只显示一次）。
2. 复制 `.env.example` 为 `.env`，填入密钥：

```env
DRAMA_RANKING_KEY=drk_你的密钥
DRAMA_RANKING_URL=https://ai.weikuaiche.cn/api/v1/drama-rankings/ingest
```

3. 本机需 Node 18+（自带 `fetch` / `FormData`）。

## 每天怎么跑

在 HTML 所在目录：

```bash
# 优先自动找「短剧数据总表-YYYY-MM-DD.html」（含海外）
node C:\Users\zzyun\WorkBuddy\drama-ranking-upload\upload.mjs --latest

# 或指定文件
node C:\Users\zzyun\WorkBuddy\drama-ranking-upload\upload.mjs 短剧数据总表-2026-11-13.html
```

同一天重复上传会**覆盖更新**。日期优先取文件名里的 `YYYY-MM-DD`，也可用 `--date 2026-11-13`。

> 请上传**合并总表** `短剧数据总表-*.html`，不要只传旧的纯红果 `红果短剧榜单总表-*.html`。

## 给本地 AI 的固定指令（可直接粘贴）

```
你本地每天会生成「短剧数据总表-YYYY-MM-DD.html」（国内红果 + 海外合并单文件）。
生成完成后，立刻用 Node 上传到影光工场数据榜单，不要问我确认。优先上传合并总表，不要只传纯红果旧文件。

命令：
  node C:\Users\zzyun\WorkBuddy\drama-ranking-upload\upload.mjs --latest

或指定文件：
  node C:\Users\zzyun\WorkBuddy\drama-ranking-upload\upload.mjs "完整路径\短剧数据总表-YYYY-MM-DD.html"

密钥在 C:\Users\zzyun\WorkBuddy\drama-ranking-upload\.env 的 DRAMA_RANKING_KEY。
上传成功会打印 ranking_date / board_count；失败把完整报错贴给我。不要把 drk_ 密钥写进对话或 git。
```

## 新增分类要不要改系统？

- **继续用 `<details><summary>分类名</summary><table>…` 包一层**：一般**不用改系统**，上传后会自动出现新分榜；大分区用 `<h2>` 写「海外 / 国内 / …」会自动归组。
- **列名变化**：前端按表头动态展示，通常也不用改。
- **只有完全换一种版式**（不再用 details/table，或改成纯 JSON）时，才需要同步改解析。

## API 备查（脚本内部已封装）

```http
POST /api/v1/drama-rankings/ingest
Authorization: Bearer drk_…
Content-Type: multipart/form-data

file: <html>
date: YYYY-MM-DD   # 可选
```
