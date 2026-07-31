# Kelivo 聊天记录管理器 — 设计文档

日期：2026-07-31
状态：已确认

## 1. 概述

把 Kelivo（Android Flutter 聊天客户端，包名 `com.psyche.kelivo`）的备份文件转成可浏览、可整理、可导回的 Web 工具。

用户通过浏览器上传备份 zip（或直接加载 chats.json），在本地管理 450 个会话 / 4600+ 条消息，最后能导出**完整 kelivo 备份 zip** 在 App 里「恢复备份」导回。数据全程留在用户本机浏览器，不经过任何服务器。

## 2. 核心需求

- **导入**：选择 kelivo 备份 zip → 解压 → 解析 → 写入 IndexedDB，带进度条
- **浏览/搜索**：会话列表 + 聊天视图，按标题/内容/提供商/模型/日期/置顶过滤
- **会话级整理**：重命名、置顶/取消置顶、删除
- **消息级编辑**：修改单条消息文本、删除单条/批量删除消息
- **导出回写**：导出**完整 kelivo 备份 zip**（chats.json + settings.json + upload/ + avatars/），在 kelivo App 恢复；同时支持单个会话导出为 Markdown / JSON / HTML
- **统计**：会话/消息/token 总量、模型用量 Top、提供商占比、近 30 天消息量

**关键约束（往返保真）**：导出重建的备份必须与原始备份字节级语义一致（仅反映用户做出的改动），kelivo 的所有字段——versionSelections、chatSuggestions、reasoningSegmentsJson、translation、groupId、summary 等——不得丢失。

## 3. 架构

纯前端单页应用，Cloudflare Pages 静态托管，零后端、零数据库服务。

```
┌─ 用户本机浏览器 ─────────────────────────────────┐
│  React SPA                                    │
│   ├─ lib/kelivo/parser.ts   解析备份 → 事务写入 │
│   ├─ lib/kelivo/writer.ts   重建 chats.json + zip│
│   ├─ lib/indexeddb.ts       Dexie store 封装    │
│   └─ ui/                    4 个视图 + 组件      │
└────────────────────────────────────────────────┘
        ↕ 静态部署（仅前端产物）
Cloudflare Pages
```

技术栈：
- Vite + React + TypeScript
- **Dexie** — IndexedDB 封装（索引、事务、批量操作）
- **fflate** — zip 解压/打包（浏览器内跑，体积小）
- react-markdown + remark-gfm + rehype-highlight — 消息渲染
- recharts — 统计图表
- react-router — 路由
- vitest — 单测（解析器/重建器往返测试）

## 4. 数据模型

IndexedDB 库 `kelivo-manager`，5 个 store。

### conversations
- 抽取字段：id(主键)、title、createdAt、updatedAt、isPinned、assistantId
- **data**: 完整原始会话行 JSON（保真）
- 索引：updatedAt
- dirty 标记字段：title/ isPinned 被改时写抽取字段，data 保持原始

### messages
- 抽取字段：id(主键)、conversationId、role、content、timestamp、modelId、providerId、totalTokens、promptTokens、completionTokens、cachedTokens、durationMs
- **data**: 完整原始消息行 JSON（保真）
- 索引：conversationId、timestamp
- 编辑消息：改写抽取字段 content + data.content，同步一致

### settings
- 原样存储 settings.json 整个对象（key = 固定 'main'）

### assets
- key: `type/name`（如 `upload/13801.jpg`、`avatars/assistant_xxx.jpg`）
- value: { blob: Blob, size, type }
- 索引：type

### meta
- 键值对：`imported`(bool)、`importedAt`、`version`、`conversationCount`、`messageCount`、`settingsHash`
- **`toolEvents`**、**`geminiThoughtSigs`**（chats.json 顶层结构）也原样存这里（key = `toolEvents` / `geminiThoughtSigs`），导出时原样带回

## 5. 往返保真策略

1. **存原始**：导入时每条会话/消息的完整原始行 JSON 原样存入 `data` 字段，绝不解构重组。
2. **改抽取字段**：所有用户改动只写抽取字段（title、isPinned）或同步改写 data 中对应字段（content）。
3. **删除即物理删行**：删消息/删会话直接从 store 移除记录。导出重建时结果自然不含已删行。
4. **messageIds 重建**：`messageIds = 原始 messageIds 按序过滤掉已删除的消息 id`，保持剩余消息顺序不变。导出重建 chats.json 时使用该结果。
5. **重建**：`data` 原始行 → 覆盖改动 → 按上述规则重组 → 输出 `{version:1, conversations, messages, toolEvents, geminiThoughtSigs}`。
6. **assets 原样**：upload/ avatars/ images/ 文件按原路径打包回 zip。

### chats.json v1 schema（导入/导出必须遵守）
```
{
  version: 1,
  conversations: [{ id, title, createdAt, updatedAt, messageIds, isPinned,
                    mcpServerIds, assistantId, truncateIndex, versionSelections,
                    summary, lastSummarizedMessageCount, chatSuggestions }],
  messages: [{ id, role, content, timestamp, modelId, providerId, totalTokens,
               conversationId, isStreaming, reasoningText, reasoningStartAt,
               reasoningFinishedAt, translation, reasoningSegmentsJson, groupId,
               version, promptTokens, completionTokens, cachedTokens, durationMs }],
  toolEvents: {...},
  geminiThoughtSigs: {...}
}
```

## 6. API 边界（纯前端）

导入/导出是浏览器内纯函数，无网络 API。模块边界：

- `parser.ts`：`parseBackupZip(File) → {chats, settings, assets}`，校验 version、必含 chats.json，抛结构化错误
- `indexeddb.ts`：`importBackup(parsed, onProgress)`、`queryConversations(filters)`、`getConversation(id)`、`updateConversation(id, patch)`、`deleteConversation(id)`、`deleteMessages(conversationId, ids)`、`editMessage(id, content)`、`getStats()`
- `writer.ts`：`exportBackupZip(db) → Blob`、`exportConversation(id, format) → Blob`

## 7. 前端视图

### 7.1 首页 · 统计（`/`）
- 统计卡片：会话数、消息数、总 token、活跃天数（有消息的天数）
- 图表：近 30 天消息量折线、模型用量 Top 10 横向条形、提供商占比环形图

### 7.2 会话列表（`/conversations`）
- 顶栏搜索框（标题 + 消息全文）+ 过滤下拉（提供商/模型/日期范围/仅置顶）
- 行：标题、更新时间、消息数、token、模型徽章
- 操作：重命名、置顶/取消、单会话导出（md/json/html）、删除
- 多选 + 批量删除/批量导出
- 分页 + 虚拟滚动（react-window）

### 7.3 会话详情（`/conversations/:id`）
- 聊天气泡：用户/助手左右分列，markdown 渲染 + 代码高亮
- 推理内容（reasoningText）折叠展示
- 每条气泡：模型/提供商徽章、token、时间
- 悬停操作：编辑消息、删除消息
- 批量选消息删除
- 单会话导出菜单

### 7.4 导入 · 导出（`/transfer`）
- 导入：拖拽/选 zip → 进度条（按消息批次）→ 完成报告（N 会话 / M 消息 / 资源数）
- 导出：大按钮生成完整 kelivo 备份 zip 下载
- 危险操作确认区；提示「原始备份仍在，可随时重导入还原」

## 8. 防误操作

- 删除操作弹确认（会话级与消息级），确认后立即从工作库移除，不可撤销
- 导出前展示改动摘要（待删会话数、编辑消息数）供复核
- 原始备份 zip 是最终保险，重导入即还原
- 导入新备份前提示将覆盖当前库（若已导入过）

## 9. 错误处理

- 导入校验：非 zip / 缺 chats.json / version≠1 / JSON 损坏 → 明确中文错误提示，不写库
- 大文件解压失败 → 捕获并提示文件损坏
- IndexedDB 写入失败（QuotaExceeded 等）→ 提示清理浏览器数据
- 导出时无数据 → 提示先导入

## 10. 测试

- **单元（vitest）**：
  - 解析器：样本备份 → 解析 → 各 store 计数正确
  - 重建器：导入 → 导出 → 与原始 chats.json 逐字段 diff（不改动时应完全一致）
  - 改动结算：重命名/置顶/删消息/编辑 → 导出结果反映改动且其余字段不变
  - fflate 往返：zip → unzip → 重新打包 → 内容一致
- **手动验收**：用真实备份 zip 完整走一遍 导入→浏览→改动→导出→（可选）在 kelivo 恢复

## 11. 部署

- Cloudflare Pages，静态构建输出（`dist/`）
- 自定义域名或 `*.pages.dev`
- 无环境变量、无绑定
