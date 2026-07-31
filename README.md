# Kelivo 聊天记录管理

把 [Kelivo](https://github.com/) 聊天客户端备份变成**本地可浏览、可整理、可导回**的 Web 管理工具。纯前端，零后端：所有数据只存在浏览器 IndexedDB，**不上传任何服务器**。

> 在线实例：https://km.iriz.top（数据同样只存访问者自己的浏览器）

## 功能

- **导入** kelivo 备份 zip（或 chats.json），带进度条
- **浏览/搜索**：会话列表 + 聊天气泡视图，全文搜索（标题 + 消息内容）、提供商/模型/日期/置顶过滤
- **整理**：重命名、置顶、删除会话；编辑/删除单条消息、批量删消息；批量导出会话
- **统计**：会话/消息/Token/活跃天数、近 30 天消息量、模型与提供商用量图表
- **导出回写**：导出**完整 kelivo 备份 zip**（chats.json + settings.json + 资源），App 内「恢复备份」导回，字段零丢失（往返保真由测试保障）
- **单会话导出** Markdown / JSON / HTML
- **改动摘要**：整理后导出前展示改动清单

## 技术栈

Vite · React 18 · TypeScript · Dexie (IndexedDB) · fflate · react-markdown · recharts · vitest

## 开发

```bash
npm install
npm run dev      # 本地 http://localhost:5173
npm test         # 63 个测试（含往返保真）
npm run build    # 构建到 dist/
```

## 部署（Cloudflare Pages）

```bash
npm run build
npx wrangler pages deploy dist --project-name <name> --branch main
```

纯静态站点，无环境变量、无绑定，也可直接上传 `dist/` 到任何静态托管。

## 数据安全

- 全部数据在本机浏览器 IndexedDB，服务器零数据
- 清浏览器数据前记得先「导出备份」
- 原始备份 zip 是最安全保险，随时可重新导入还原
- `test/fixtures/sample-chats.json` 是**脱敏的合成测试数据**，不含真实对话内容

## 测试

往返保真是核心承诺：`npm test` 覆盖解析器校验、重建器逐字段一致性（fixture + 真实备份）、导出 zip 可恢复、编辑/删除/重命名对导出结果的影响。真实备份往返测试在检测到本地备份文件时自动运行，否则跳过。

## License

[MIT](LICENSE)
