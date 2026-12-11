# 影光工场 · WorkBuddy 连接器

## 能力

- **OAuth 一键授权**（WorkBuddy 打开浏览器登录影光账号）
- **会话式创作**：`create_session` → `query_session`
- **上传 / 切项目 / 结果列表**
- 兼容 Access Key（`yg_`）直连 MCP / OpenAPI（非 WorkBuddy Agent 可用）

## 提审包

```text
workbuddy-connector/
├── connector-meta.json   # auth_mode=server-side + server_auth.mcp_oauth
├── mcp.json              # streamableHttp，无硬编码 Token
├── icon.svg
├── README.md
└── skills/yingguang-video/SKILL.md
```

> 市场版走 OAuth 动态注册，必须声明 `auth_mode: "server-side"` 与 `server_auth`。已移除 `token-schema.json`（OAuth 与 Token 模式若并存须拆成两个 source）。

## 服务端端点

| 用途 | 路径 |
|------|------|
| MCP | `https://ai.weikuaiche.cn/api/v1/mcp` |
| OpenAPI 会话 | `/api/v1/openapi/session` |
| OAuth 授权 | `/oauth/authorize` |
| OAuth Token | `/oauth/token` |
| 发现 | `/.well-known/oauth-authorization-server` |

## 打包

将本目录打 zip 提交 WorkBuddy 开放平台 → 发布管理 → 连接器。
