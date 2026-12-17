/**
 * 对外开放 API 文档（Markdown），对齐上游灵鹿 docs.md / models.md 形态。
 */
import { getPublicBaseUrl } from './partners.js'
import { listOpenLingluModels } from './open-linglu.js'

function openBase() {
  return `${getPublicBaseUrl()}/api/v1/open`
}

function yuanFromCredits(credits: number) {
  const n = Number(credits) || 0
  return (n / 100).toFixed(2)
}

export function buildOpenLingluDocsMarkdown(): string {
  const base = openBase()
  const models = listOpenLingluModels()
  const modelRows = models.map((m) => {
    const price = m.billing === 'per_second'
      ? Object.entries(m.credit_cost_by_resolution)
        .map(([res, c]) => `${res} ${c}积分/秒≈¥${yuanFromCredits(c)}`)
        .join('；')
      : Object.entries(m.credit_cost_by_resolution)
        .map(([res, c]) => `${res} ${c}积分/条≈¥${yuanFromCredits(c)}`)
        .join('；')
    return `| ${m.label} | \`${m.id}\` | \`${m.api}\` | ${m.billing === 'per_second' ? '按秒' : '按条'} | ${price} |`
  }).join('\n')

  return `# 影光工场 · 视频 Open API

> 路径对齐灵鹿视频接口（\`/v1/videos\`、\`/v1/media/tasks\`、\`/v1/models\`）。
> 用本站 Access Key（\`yg_\` 前缀）鉴权，按本站积分扣费（**100 积分 = 1 元**）。
>
> 网页版：${getPublicBaseUrl()}/docs · Markdown：${base}/docs.md · 模型目录：${base}/docs/models.md · AI 索引：${base}/llms.txt

## 快速开始

1. 打开 [开放平台](${getPublicBaseUrl()}/open-platform) 生成 Access Key（\`yg_\`…），只保存一次明文。
2. Base URL 使用 \`${base}\`（请求路径已含 \`/v1/...\`）。
3. 从 \`GET /v1/models\` 或下方表格复制 \`model\` ID。

### 第一个视频请求

\`\`\`bash
curl -X POST "${base}/v1/videos" \\
  -H "Authorization: Bearer $YG_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "seedance-2.0-fast-per-video",
    "prompt": "镜头缓慢穿过云海",
    "seconds": 5,
    "resolution": "720p",
    "aspect_ratio": "16:9"
  }'
\`\`\`

保存返回的 \`id\`，之后只查询原任务，不要重复创建。

\`\`\`bash
curl "${base}/v1/videos/<id>" \\
  -H "Authorization: Bearer $YG_API_KEY"
\`\`\`

## 认证与地址

| 场景 | 地址 | 鉴权 |
| --- | --- | --- |
| 视频 Open API | \`${base}\` | \`Authorization: Bearer yg_...\` |

> API Key 只放在服务端或本机环境变量，不要写进网页前端、截图或公开仓库。

本站 Key **不能**直接调用上游灵鹿；上游 Key 也不能调用本站。

## 接口一览

| 方法 | 路径 | 用途 |
| --- | --- | --- |
| \`GET\` | \`/v1/models\` | 可调用模型与积分价目 |
| \`GET\` | \`/v1/me\` | 账号与积分余额 |
| \`POST\` | \`/v1/videos\` | 创建视频任务 |
| \`GET\` | \`/v1/videos/{id}\` | 查询视频任务 |
| \`POST\` | \`/v1/media/tasks\` | 创建媒体任务（部分型号） |
| \`GET\` | \`/v1/media/tasks/{id}\` | 查询媒体任务 |

成功响应为灵鹿风格 JSON（无 \`{code,data}\` 外壳）。错误形如：

\`\`\`json
{ "error": { "message": "...", "code": "unauthorized", "type": "open_linglu_error" } }
\`\`\`

## 获取模型列表

\`\`\`bash
curl --fail-with-body "${base}/v1/models" \\
  -H "Authorization: Bearer $YG_API_KEY"
\`\`\`

响应含 \`object: "list"\` 与 \`data[]\`。每项含 \`id\`、\`billing\`、\`resolutions\`、\`seconds\`、\`aspect_ratios\`、\`credit_cost_by_resolution\` 等。

## 创建与查询视频

请求体字段对齐上游：

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| \`model\` | 是 | 公开模型 ID |
| \`prompt\` | 是 | 画面描述 |
| \`seconds\` | 按模型 | 时长（秒）；也接受 \`duration\` |
| \`resolution\` | 按模型 | 如 \`480p\` / \`720p\` / \`1080p\`；也接受 \`size\` |
| \`aspect_ratio\` | 按模型 | 如 \`16:9\` / \`9:16\` |
| \`image_urls\` | 否 | 参考图 URL 数组 |
| \`video_urls\` | 否 | 参考视频 URL 数组 |
| \`audio_urls\` | 否 | 参考音频 URL 数组 |
| \`inputs\` | 否 | media_tasks 风格：\`{kind,role,url}[]\` |

\`preset\` 由本站固定写入 \`discount\`，客户端可省略。

### media_tasks

部分型号走 \`POST /v1/media/tasks\`（与上游同路径）。查询用 \`GET /v1/media/tasks/{id}\`。请求体同样支持上述字段。

## 任务状态

| status | 含义 |
| --- | --- |
| \`processing\` / \`queued\` | 生成中 |
| \`completed\` | 完成，\`url\` / \`video_url\` 为成片地址 |
| \`failed\` | 失败，见 \`error.message\` |
| \`cancelled\` | 已取消 |

> 超时或断线时继续查询原 \`id\`，不要重复 POST，以免重复扣费。

## 账户余额

\`\`\`bash
curl --fail-with-body "${base}/v1/me" \\
  -H "Authorization: Bearer $YG_API_KEY"
\`\`\`

返回 \`credits_balance\`（整数积分）与 \`credits_per_yuan\`（固定 100）。

## 当前可调用视频模型

| 显示名称 | 模型 ID | 接口 | 计费 | 参考价（刊例） |
| --- | --- | --- | --- | --- |
${modelRows || '| （暂无） | | | | |'}

> 实际可调用列表与价格以 \`GET /v1/models\` 为准。HappyWan 需基础会员及以上。

## 错误码

| HTTP | code | 处理 |
| --- | --- | --- |
| 400 | \`invalid_request\` | 检查 model / 参数 |
| 401 | \`unauthorized\` | 检查 yg_ Key |
| 402 | \`insufficient_credits\` | 充值后重试 |
| 403 | \`forbidden\` | 无会员或无权访问任务 |
| 404 | \`not_found\` | 任务不存在 |
| 502 | \`upstream_error\` | 稍后重试或联系支持 |

## 开放平台与 MCP

- 生成 Key / WorkBuddy MCP：[开放平台](${getPublicBaseUrl()}/open-platform)
- 发现页 JSON：\`${base}/\`
`
}

export function buildOpenLingluModelsMarkdown(): string {
  const base = openBase()
  const models = listOpenLingluModels()
  const rows = models.map((m) => {
    const secs = m.seconds.length > 12
      ? `${m.seconds[0]}–${m.seconds[m.seconds.length - 1]}`
      : m.seconds.join('/')
    return `| ${m.label} | \`${m.id}\` | \`${m.api}\` | ${m.resolutions.join(', ')} | ${secs} | ${m.aspect_ratios.join(', ')} | \`${m.preset}\` |`
  }).join('\n')

  return `# 影光工场 · Open API 视频模型目录

- 通用文档：${getPublicBaseUrl()}/docs （Markdown：${base}/docs.md）
- Base URL：\`${base}\`
- 实测列表：\`GET ${base}/v1/models\`

| 显示名称 | 模型 ID | 接口 | 分辨率 | 时长(秒) | 画幅 | preset |
| --- | --- | --- | --- | --- | --- | --- |
${rows || '| （暂无） | | | | | | |'}
`
}

export function buildOpenLingluLlmsTxt(): string {
  const base = openBase()
  const site = getPublicBaseUrl()
  return `# 影光工场 Open API

> 灵鹿兼容视频网关。鉴权：Authorization: Bearer yg_…

- 网页文档: ${site}/docs
- Markdown 文档: ${base}/docs.md
- 模型目录: ${base}/docs/models.md
- 发现页: ${base}/
- Base URL: ${base}
- 模型列表: GET ${base}/v1/models
- 创建视频: POST ${base}/v1/videos
- 查询视频: GET ${base}/v1/videos/{id}
- 媒体任务: POST ${base}/v1/media/tasks
- 余额: GET ${base}/v1/me
- 开放平台(生成 Key): ${site}/open-platform
`
}
