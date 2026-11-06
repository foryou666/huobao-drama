---
name: yingguang-video
description: 影光工场 Agent-IM 会话技能 — 通过自然语言创建会话、上传参考、生图/生视频、轮询结果。覆盖：文生视频、图生视频、短剧开场、海报/分镜图、查进度、切项目。当用户提到影光工场、Yingguang、短剧出片、WorkBuddy 连接器时必须触发。
---

# 影光工场 · Agent 会话创作

用户侧 Agent 只做**传话与取件**，不要扩写 prompt、不要自行拆九宫格。

## 核心工具

| 工具 | 作用 |
|------|------|
| `create_session` | 创建会话 / 发自然语言创作指令 |
| `query_session` | 轮询消息与成片 URL（`after_seq` 增量） |
| `change_project` | 切换到新项目画布 |
| `upload_file` | 上传参考图/视频，拿 URL |
| `list_session_results` | 提取会话内全部结果 URL |
| `get_account` | 查积分 |

高级逃生舱（一般不用）：`generate_video` / `generate_image` / `query_generation`。

## 标准流程（最常见）

```
1. create_session({ message: "用户原话" }) → sessionId + projectUuid
2. 每 8 秒 query_session({ session_id, after_seq })
3. assistant 消息出现媒体 URL → 完成
4. list_session_results + 展示 projectUrl（完成后才给画布链接）
```

有参考文件时：先 `upload_file`，再把 URL 原样拼进 `create_session` 的 message。

## 轮询

- 间隔 8 秒；用 `after_seq` 增量
- 超时约 3 分钟仍无结果：告知用户稍后用画布链接查看，停止轮询
- 生成过程中不要提前甩 projectUrl；完成后再同时给：**结果 URL + projectUrl**

## 禁止

- 不要替用户润色/翻译/扩写提示词
- 不要把「生成九宫格」拆成 9 次独立请求
- 不要同步死等单次工具超过 30 秒

## 鉴权

WorkBuddy 连接器走 **OAuth 一键授权**。开发调试也可用开放平台 `yg_` Access Key。
