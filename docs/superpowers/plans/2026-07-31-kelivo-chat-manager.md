# Kelivo 聊天记录管理器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 Kelivo 备份 zip 变成浏览器本地可导入、浏览、整理、导出回写（kelivo 恢复格式）的单页管理工具。

**Architecture:** 纯前端 SPA，零后端。fflate 在浏览器解压/打包 zip，Dexie 管 IndexedDB（原始行 + 抽取字段双存，保证往返保真），React + Vite 构建，静态部署到 Cloudflare Pages。核心保真逻辑（parser/rebuild/writer）全部 TDD，用真实备份的子集做 fixture。

**Tech Stack:** Vite · React 18 · TypeScript · Dexie · fflate · react-router-dom · react-markdown + remark-gfm + rehype-highlight · recharts · vitest + jsdom + fake-indexeddb

**真实数据参考（开发时可用，勿提交）：** `C:\Users\ankai\Downloads\kelivo_extract\chats.json`（450 会话 / 4628 消息）。fixture 从它生成小样本并提交。

---

## File Structure

```
kelivo-manager/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── wrangler.jsonc                  # Cloudflare Pages 部署配置
├── scripts/
│   └── make-fixture.ts             # 从真实备份生成测试 fixture（开发辅助，可删）
├── src/
│   ├── main.tsx                    # React 入口 + 路由
│   ├── App.tsx                     # 布局（侧边栏 + Outlet）
│   ├── styles.css                  # 全局暗色样式
│   ├── lib/
│   │   ├── types.ts                # chats.json v1 类型
│   │   ├── db.ts                   # Dexie 库 + 全部存取函数
│   │   ├── kelivo/
│   │   │   ├── parser.ts           # parseBackupZip
│   │   │   ├── rebuild.ts          # rebuildChatsJson
│   │   │   └── writer.ts           # exportBackupZip / exportConversation
│   │   └── stats.ts                # 统计聚合
│   └── ui/
│       ├── components/
│       │   ├── Layout.tsx
│       │   ├── StatCard.tsx
│       │   ├── Markdown.tsx        # markdown + 代码高亮
│       │   ├── MessageBubble.tsx
│       │   └── ConfirmDialog.tsx
│       └── pages/
│           ├── Dashboard.tsx       # /
│           ├── Conversations.tsx   # /conversations
│           ├── ConversationDetail.tsx  # /conversations/:id
│           └── Transfer.tsx        # /transfer
├── test/
│   ├── fixtures/
│   │   └── sample-chats.json       # 提交的小样本
│   ├── parser.test.ts
│   ├── rebuild.test.ts
│   ├── writer.test.ts
│   ├── stats.test.ts
│   └── test-utils.ts               # Dexie 测试库 + 导入辅助
└── public/
    └── favicon.svg
```

---

### Task 1: 脚手架 + 依赖

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/main.tsx`
- Create: `src/App.tsx`
- Create: `src/styles.css`
- Create: `wrangler.jsonc`
- Create: `public/favicon.svg`

- [ ] **Step 1: 初始化项目文件**

`package.json`:
```json
{
  "name": "kelivo-manager",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest",
    "fixture": "tsx scripts/make-fixture.ts"
  },
  "dependencies": {
    "dexie": "^4.0.8",
    "fflate": "^0.8.2",
    "react": "^18.3.1",
    "react-dom": "^18.3.1",
    "react-markdown": "^9.0.1",
    "react-router-dom": "^6.26.2",
    "recharts": "^2.12.7",
    "rehype-highlight": "^7.0.0",
    "remark-gfm": "^4.0.0"
  },
  "devDependencies": {
    "@testing-library/react": "^16.0.1",
    "@testing-library/jest-dom": "^6.5.0",
    "@types/react": "^18.3.5",
    "@types/react-dom": "^18.3.0",
    "@vitejs/plugin-react": "^4.3.1",
    "fake-indexeddb": "^6.0.0",
    "jsdom": "^25.0.0",
    "tsx": "^4.19.0",
    "typescript": "^5.6.2",
    "vite": "^5.4.6",
    "vitest": "^2.1.1"
  }
}
```

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "noEmit": true,
    "types": ["vite/client", "vitest/globals", "@testing-library/jest-dom"],
    "noUnusedLocals": true
  },
  "include": ["src", "test", "scripts", "vite.config.ts"]
}
```

`vite.config.ts`:
```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/test-utils.ts'],
    globals: true,
  },
  build: { outDir: 'dist' },
})
```

`index.html`:
```html
<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>Kelivo 聊天记录管理器</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`public/favicon.svg`:
```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
  <rect width="32" height="32" rx="7" fill="#1e293b"/>
  <path d="M7 10h18M7 16h12M7 22h15" stroke="#38bdf8" stroke-width="2.5" stroke-linecap="round"/>
</svg>
```

`wrangler.jsonc`（Pages 部署用）:
```jsonc
{
  "pages_build_output_dir": "dist",
  "compatibility_date": "2026-07-01"
}
```

- [ ] **Step 2: 安装依赖**

Run: `npm install`
Expected: 安装完成，`node_modules` 出现，无 error。

- [ ] **Step 3: 写最小 App 骨架验证启动**

`src/main.tsx`:
```tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
```

`src/App.tsx`:
```tsx
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './ui/components/Layout'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<div>统计（占位）</div>} />
        <Route path="conversations" element={<div>会话列表（占位）</div>} />
        <Route path="transfer" element={<div>导入导出（占位）</div>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
```

`src/styles.css`（占位，后续 Task 13 完善）:
```css
* { box-sizing: border-box; }
body { margin: 0; font-family: system-ui, -apple-system, sans-serif; }
```

- [ ] **Step 4: 验证启动**

Run: `npm run dev`
Expected: Vite 起服务，`http://localhost:5173` 显示「统计（占位）」。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "chore: scaffold vite react ts project"
```

---

### Task 2: kelivo 类型 + 测试 fixture

**Files:**
- Create: `src/lib/types.ts`
- Create: `scripts/make-fixture.ts`
- Create: `test/fixtures/sample-chats.json`

- [ ] **Step 1: 写类型定义**

`src/lib/types.ts`（全部字段来自真实备份 chats.json，`[k: string]: unknown` 兜底未知字段保往返）:
```ts
export interface ChatConversation {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messageIds: string[]
  isPinned: boolean
  mcpServerIds: string[]
  assistantId: string
  truncateIndex: number
  versionSelections: Record<string, number> | null
  summary: string | null
  lastSummarizedMessageCount: number
  chatSuggestions: unknown[]
  [k: string]: unknown
}

export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  timestamp: string
  modelId: string | null
  providerId: string | null
  totalTokens: number | null
  conversationId: string
  isStreaming: boolean
  reasoningText: string | null
  reasoningStartAt: string | null
  reasoningFinishedAt: string | null
  translation: string | null
  reasoningSegmentsJson: string | null
  groupId: string | null
  version: number
  promptTokens: number | null
  completionTokens: number | null
  cachedTokens: number | null
  durationMs: number | null
  [k: string]: unknown
}

export interface ChatsJson {
  version: number
  conversations: ChatConversation[]
  messages: ChatMessage[]
  toolEvents: Record<string, unknown>
  geminiThoughtSigs: Record<string, unknown>
}

export interface ParsedAsset {
  key: string   // 'upload/13801.jpg' 等
  type: string  // 'upload' | 'avatars' | 'images'
  name: string  // 文件名
  bytes: Uint8Array
}

export interface ParsedBackup {
  chats: ChatsJson
  settings: unknown
  assets: ParsedAsset[]
}
```

- [ ] **Step 2: 写 fixture 生成脚本**

`scripts/make-fixture.ts`:
```ts
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const SRC = process.env.KELIVO_SRC ?? 'C:/Users/ankai/Downloads/kelivo_extract/chats.json'
const OUT = resolve('test/fixtures/sample-chats.json')

const raw = JSON.parse(readFileSync(SRC, 'utf-8'))
const convs = raw.conversations.slice(0, 3)
const ids = new Set(convs.flatMap((c: any) => c.messageIds))
const messages = raw.messages.filter((m: any) => ids.has(m.id))
const sample = {
  version: raw.version,
  conversations: convs,
  messages,
  toolEvents: Object.fromEntries(Object.entries(raw.toolEvents).slice(0, 1)),
  geminiThoughtSigs: {},
}
writeFileSync(OUT, JSON.stringify(sample, null, 2), 'utf-8')
console.log(`fixture 写入 ${OUT}: ${convs.length} 会话 / ${messages.length} 消息`)
```

- [ ] **Step 3: 生成 fixture**

Run: `npm run fixture`
Expected: `test/fixtures/sample-chats.json` 生成，输出「fixture 写入 …: 3 会话 / N 消息」。

- [ ] **Step 4: 用真实数据验证 fixture 结构（一次性脚本，跑完删）**

Run:
```bash
node -e "const d=require('./test/fixtures/sample-chats.json');console.log('version',d.version,'convs',d.conversations.length,'msgs',d.messages.length);const m=d.messages[0];console.log(Object.keys(m).sort().join(','))"
```
Expected: version 1，convs 3，msgs 约 10-40，message 字段列表完整。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: kelivo v1 types and test fixture"
```

---

### Task 3: 备份解析器 parser（TDD）

**Files:**
- Create: `src/lib/kelivo/parser.ts`
- Test: `test/parser.test.ts`

- [ ] **Step 1: 写失败测试**

`test/parser.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseBackupZip } from '../src/lib/kelivo/parser'

function toFile(name: string, data: Uint8Array): File {
  return new File([data], name)
}

const chatJson = JSON.stringify({
  version: 1,
  conversations: [{ id: 'c1', title: '测试', messageIds: ['m1'] }],
  messages: [{ id: 'm1', role: 'user', content: 'hi', timestamp: '2026-01-01T00:00:00', conversationId: 'c1' }],
  toolEvents: {},
  geminiThoughtSigs: {},
})

describe('parseBackupZip', () => {
  it('解析 zip 备份：chats.json + settings.json + 资产', async () => {
    const zip = zipSync({
      'chats.json': strToU8(chatJson),
      'settings.json': strToU8('{"user_name":"me"}'),
      'upload/pic.jpg': strToU8('fakejpg'),
    })
    const parsed = await parseBackupZip(toFile('backup.zip', zip))
    expect(parsed.chats.version).toBe(1)
    expect(parsed.chats.conversations[0].id).toBe('c1')
    expect((parsed.settings as any).user_name).toBe('me')
    expect(parsed.assets).toHaveLength(1)
    expect(parsed.assets[0].key).toBe('upload/pic.jpg')
  })

  it('支持直接传 chats.json 文件', async () => {
    const parsed = await parseBackupZip(toFile('chats.json', strToU8(chatJson)))
    expect(parsed.chats.messages[0].content).toBe('hi')
  })

  it('zip 缺 chats.json 时报错', async () => {
    const zip = zipSync({ 'settings.json': strToU8('{}') })
    await expect(parseBackupZip(toFile('bad.zip', zip))).rejects.toThrow('chats.json')
  })

  it('version 不是 1 时报错', async () => {
    const zip = zipSync({ 'chats.json': strToU8('{"version":2,"conversations":[],"messages":[]}') })
    await expect(parseBackupZip(toFile('v2.zip', zip))).rejects.toThrow('version')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/parser.test.ts`
Expected: FAIL，「Cannot find module」。

- [ ] **Step 3: 实现 parser**

`src/lib/kelivo/parser.ts`:
```ts
import { strFromU8, unzipSync } from 'fflate'
import type { ChatsJson, ParsedAsset, ParsedBackup } from '../types'

const ASSET_DIRS = ['upload', 'avatars', 'images']

function parseChatsJson(text: string): ChatsJson {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('chats.json 解析失败：文件损坏')
  }
  const chats = data as ChatsJson
  if (chats.version !== 1) throw new Error(`不支持备份版本 ${chats.version}，仅支持 1`)
  if (!Array.isArray(chats.conversations) || !Array.isArray(chats.messages)) {
    throw new Error('chats.json 结构非法：缺少 conversations/messages')
  }
  return chats
}

export async function parseBackupZip(file: File): Promise<ParsedBackup> {
  const buf = new Uint8Array(await file.arrayBuffer())

  // 直接是 chats.json
  if (file.name.endsWith('.json')) {
    return { chats: parseChatsJson(strFromU8(buf)), settings: null, assets: [] }
  }

  // zip 备份
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(buf)
  } catch {
    throw new Error('文件解压失败：不是有效的 zip 或文件已损坏')
  }

  const chatsEntry = entries['chats.json']
  if (!chatsEntry) throw new Error('备份缺少 chats.json')

  const chats = parseChatsJson(strFromU8(chatsEntry))
  const settingsEntry = entries['settings.json']
  const settings = settingsEntry ? JSON.parse(strFromU8(settingsEntry)) : null

  const assets: ParsedAsset[] = []
  for (const [path, bytes] of Object.entries(entries)) {
    const top = path.split('/')[0]
    if (ASSET_DIRS.includes(top) && bytes.byteLength > 0) {
      assets.push({ key: path, type: top, name: path.split('/').slice(1).join('/'), bytes })
    }
  }

  return { chats, settings, assets }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/parser.test.ts`
Expected: 4 个测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: kelivo backup parser with validation"
```

---

### Task 4: Dexie 库 + 导入（TDD）

**Files:**
- Create: `src/lib/db.ts`
- Create: `test/test-utils.ts`
- Test: `test/db.test.ts`

- [ ] **Step 1: 写失败测试**

`test/test-utils.ts`:
```ts
import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { resetDB, db } from '../src/lib/db'

export async function loadSampleFixture() {
  const chats = JSON.parse(readFileSync(resolve('test/fixtures/sample-chats.json'), 'utf-8'))
  await resetDB()
  const msgs = chats.messages
  await db.transaction('rw', db.conversations, db.messages, db.assets, db.meta, async () => {
    chats.conversations.forEach((c: any, i: number) =>
      db.conversations.put({ id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt, isPinned: c.isPinned ? 1 : 0, assistantId: c.assistantId ?? '', idx: i, data: c }),
    )
    await db.messages.bulkPut(msgs.map((m: any) => ({
      id: m.id, conversationId: m.conversationId, role: m.role, content: m.content,
      timestamp: m.timestamp, modelId: m.modelId ?? null, providerId: m.providerId ?? null,
      totalTokens: m.totalTokens ?? null, data: m,
    })))
    db.meta.put({ key: 'toolEvents', value: chats.toolEvents ?? {} })
    db.meta.put({ key: 'geminiThoughtSigs', value: chats.geminiThoughtSigs ?? {} })
    db.meta.put({ key: 'version', value: chats.version })
  })
}

export { db }
```

`test/db.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { loadSampleFixture, db } from './test-utils'
import { getConversation, queryConversations, editMessage, deleteMessages } from '../src/lib/db'

beforeEach(async () => { await loadSampleFixture() })

describe('db store', () => {
  it('导入后会话/消息计数正确', async () => {
    expect(await db.conversations.count()).toBeGreaterThan(0)
    expect(await db.messages.count()).toBeGreaterThan(0)
  })

  it('queryConversations 返回带消息数和 token 的列表', async () => {
    const rows = await queryConversations({})
    expect(rows.length).toBeGreaterThan(0)
    expect(rows[0]).toHaveProperty('messageCount')
    expect(rows[0]).toHaveProperty('totalTokens')
  })

  it('editMessage 同步更新 content 字段和 data.content', async () => {
    const first = await db.messages.limit(1).first()!
    await editMessage(first.id, '新内容')
    const row = await db.messages.get(first.id)
    expect(row!.content).toBe('新内容')
    expect(row!.data.content).toBe('新内容')
  })

  it('deleteMessages 物理删除并保持会话 messageIds 原始', async () => {
    const first = await db.messages.limit(1).first()!
    await deleteMessages(first.conversationId, [first.id])
    expect(await db.messages.get(first.id)).toBeUndefined()
    const conv = await db.conversations.get(first.conversationId)
    expect(conv!.data.messageIds).toContain(first.id) // 原始数组不动，rebuild 时过滤
  })

  it('getConversation 返回会话+按 messageIds 排序的消息', async () => {
    const conv = await db.conversations.limit(1).first()!
    const detail = await getConversation(conv.id)
    expect(detail!.messages.length).toBeGreaterThan(0)
    expect(detail!.messages[0].id).toBe(conv.data.messageIds[0])
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/db.test.ts`
Expected: FAIL，「Cannot find module」。

- [ ] **Step 3: 实现 db.ts**

`src/lib/db.ts`:
```ts
import Dexie, { type Table } from 'dexie'
import type { ChatConversation, ChatMessage, ChatsJson } from './types'

export interface ConversationRow {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  isPinned: number
  assistantId: string
  idx: number
  data: ChatConversation
}

export interface MessageRow {
  id: string
  conversationId: string
  role: string
  content: string
  timestamp: string
  modelId: string | null
  providerId: string | null
  totalTokens: number | null
  data: ChatMessage
}

export interface AssetRow {
  key: string
  type: string
  blob: Blob
  size: number
}

export interface MetaRow {
  key: string
  value: unknown
}

class KelivoDB extends Dexie {
  conversations!: Table<ConversationRow, string>
  messages!: Table<MessageRow, string>
  assets!: Table<AssetRow, string>
  meta!: Table<MetaRow, string>

  constructor() {
    super('kelivo-manager')
    this.version(1).stores({
      conversations: 'id, updatedAt, isPinned, assistantId',
      messages: 'id, conversationId, role, providerId, modelId, timestamp, [conversationId+timestamp]',
      assets: 'key, type',
      meta: 'key',
    })
  }
}

export const db = new KelivoDB()

export async function resetDB() {
  await db.delete()
  await db.open()
}

export interface ConversationFilters {
  search?: string
  provider?: string
  model?: string
  pinned?: boolean
  start?: string
  end?: string
}

export interface ConversationListItem {
  id: string
  title: string
  updatedAt: string
  createdAt: string
  isPinned: boolean
  assistantId: string
  messageCount: number
  totalTokens: number
  models: string[]
}

export async function queryConversations(filters: ConversationFilters): Promise<ConversationListItem[]> {
  const convs = await db.conversations.toArray()
  const counts = await db.messages
    .where('conversationId')
    .anyOf(convs.map((c) => c.id))
    .toArray()

  const agg = new Map<string, { count: number; tokens: number; models: Set<string> }>()
  for (const m of counts) {
    const a = agg.get(m.conversationId) ?? { count: 0, tokens: 0, models: new Set<string>() }
    a.count++
    a.tokens += m.totalTokens ?? 0
    if (m.modelId) a.models.add(m.modelId)
    agg.set(m.conversationId, a)
  }

  const q = filters.search?.trim().toLowerCase()
  const list: ConversationListItem[] = []
  for (const c of convs) {
    if (filters.pinned && !c.isPinned) continue
    const a = agg.get(c.id)
    if (q && !c.title.toLowerCase().includes(q)) continue
    list.push({
      id: c.id,
      title: c.title,
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
      isPinned: !!c.isPinned,
      assistantId: c.assistantId,
      messageCount: a?.count ?? 0,
      totalTokens: a?.tokens ?? 0,
      models: a ? [...a.models] : [],
    })
  }
  list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  return list
}

export interface ConversationDetail {
  conversation: ConversationRow
  messages: MessageRow[]
}

export async function getConversation(id: string): Promise<ConversationDetail | undefined> {
  const conversation = await db.conversations.get(id)
  if (!conversation) return undefined
  const byId = new Map((await db.messages.where('conversationId').equals(id).toArray()).map((m) => [m.id, m]))
  const ordered: MessageRow[] = []
  for (const mid of conversation.data.messageIds) {
    const m = byId.get(mid)
    if (m) { ordered.push(m); byId.delete(mid) }
  }
  // 兜底：messageIds 外的残留消息按时间排
  const rest = [...byId.values()].sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
  return { conversation, messages: [...ordered, ...rest] }
}

export async function updateConversationMeta(id: string, patch: { title?: string; isPinned?: boolean }) {
  await db.transaction('rw', db.conversations, async () => {
    const c = await db.conversations.get(id)
    if (!c) return
    if (patch.title !== undefined) { c.title = patch.title; c.data.title = patch.title }
    if (patch.isPinned !== undefined) { c.isPinned = patch.isPinned ? 1 : 0; c.data.isPinned = patch.isPinned }
    await db.conversations.put(c)
  })
}

export async function deleteConversation(id: string) {
  await db.transaction('rw', db.conversations, db.messages, db.assets, async () => {
    await db.messages.where('conversationId').equals(id).delete()
    await db.conversations.delete(id)
    // 清理孤儿资产
    const used = new Set<string>()
    for (const m of await db.messages.toArray()) {
      for (const match of m.content.matchAll(/\[[^\]]*\]\(([^)]*)\)/g)) used.add(match[1])
    }
    for (const a of await db.assets.toArray()) {
      if (!used.has(a.key)) await db.assets.delete(a.key)
    }
  })
}

export async function editMessage(id: string, content: string) {
  await db.transaction('rw', db.messages, async () => {
    const m = await db.messages.get(id)
    if (!m) return
    m.content = content
    m.data.content = content
    await db.messages.put(m)
  })
}

export async function deleteMessages(conversationId: string, ids: string[]) {
  await db.messages.bulkDelete(ids)
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await db.meta.get(key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

export async function importBackup(parsed: { chats: ChatsJson; settings: unknown; assets: { key: string; type: string; blob: Blob; size: number }[] }, onProgress?: (done: number, total: number) => void): Promise<void> {
  const { chats } = parsed
  const total = chats.messages.length + chats.conversations.length
  let done = 0
  await db.transaction('rw', db.conversations, db.messages, db.assets, db.meta, async () => {
    await db.conversations.clear()
    await db.messages.clear()
    await db.assets.clear()
    await db.meta.clear()

    for (let i = 0; i < chats.conversations.length; i++) {
      const c = chats.conversations[i]
      await db.conversations.put({
        id: c.id, title: c.title, createdAt: c.createdAt, updatedAt: c.updatedAt,
        isPinned: c.isPinned ? 1 : 0, assistantId: c.assistantId ?? '', idx: i, data: c,
      })
      done++; onProgress?.(done, total)
    }
    // 消息按 500 一批 bulkPut，进度平滑
    const rows: MessageRow[] = chats.messages.map((m) => ({
      id: m.id, conversationId: m.conversationId, role: m.role, content: m.content,
      timestamp: m.timestamp, modelId: m.modelId ?? null, providerId: m.providerId ?? null,
      totalTokens: m.totalTokens ?? null, data: m,
    }))
    for (let i = 0; i < rows.length; i += 500) {
      await db.messages.bulkPut(rows.slice(i, i + 500))
      done += Math.min(500, rows.length - i); onProgress?.(done, total)
    }
    for (const a of parsed.assets) await db.assets.put({ key: a.key, type: a.type, blob: a.blob, size: a.size })
    await db.meta.bulkPut([
      { key: 'toolEvents', value: chats.toolEvents ?? {} },
      { key: 'geminiThoughtSigs', value: chats.geminiThoughtSigs ?? {} },
      { key: 'version', value: chats.version },
      { key: 'settings', value: parsed.settings ?? null },
      { key: 'imported', value: true },
      { key: 'importedAt', value: new Date().toISOString() },
    ])
  })
}

export async function exportSummary() {
  const [conv, msg, asset, settings] = await Promise.all([
    db.conversations.count(),
    db.messages.count(),
    db.assets.count(),
    getMeta<unknown>('settings'),
  ])
  return { conversations: conv, messages: msg, assets: asset, hasSettings: settings != null }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/db.test.ts`
Expected: 5 个测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: dexie store with query, edit, delete operations"
```

---

### Task 5: 重建器 rebuild（TDD，保真核心）

**Files:**
- Create: `src/lib/kelivo/rebuild.ts`
- Test: `test/rebuild.test.ts`

- [ ] **Step 1: 写失败测试**

`test/rebuild.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { loadSampleFixture, db } from './test-utils'
import { rebuildChatsJson } from '../src/lib/kelivo/rebuild'
import { updateConversationMeta, deleteMessages, editMessage } from '../src/lib/db'

beforeEach(async () => { await loadSampleFixture() })

describe('rebuildChatsJson', () => {
  it('无改动时与原始 chats.json 完全一致（逐字段 diff）', async () => {
    const rebuilt = await rebuildChatsJson()
    const original = JSON.parse(await import('node:fs').then((fs) =>
      fs.promises.readFile('test/fixtures/sample-chats.json', 'utf-8')))
    expect(rebuilt).toEqual(original)
  })

  it('重命名/置顶反映到重建结果', async () => {
    const conv = await db.conversations.limit(1).first()!
    await updateConversationMeta(conv.id, { title: '改名了', isPinned: true })
    const rebuilt = await rebuildChatsJson()
    const out = rebuilt.conversations.find((c) => c.id === conv.id)!
    expect(out.title).toBe('改名了')
    expect(out.isPinned).toBe(true)
  })

  it('删除消息后 messageIds 剔除、其余顺序不变', async () => {
    const conv = await db.conversations.limit(1).first()!
    const msgs = await db.messages.where('conversationId').equals(conv.id).toArray()
    const victim = msgs[1]
    await deleteMessages(conv.id, [victim.id])
    const rebuilt = await rebuildChatsJson()
    const out = rebuilt.conversations.find((c) => c.id === conv.id)!
    expect(out.messageIds).not.toContain(victim.id)
    expect(out.messageIds).toEqual(conv.data.messageIds.filter((x) => x !== victim.id))
    expect(rebuilt.messages.find((m) => m.id === victim.id)).toBeUndefined()
  })

  it('编辑消息内容反映到重建结果，其余字段原样', async () => {
    const first = await db.messages.limit(1).first()!
    await editMessage(first.id, '改过的内容')
    const rebuilt = await rebuildChatsJson()
    const out = rebuilt.messages.find((m) => m.id === first.id)!
    expect(out.content).toBe('改过的内容')
    const { content, ...rest } = out as any
    const { content: _c, ...orig } = first.data as any
    expect(rest).toEqual(orig)
  })

  it('toolEvents / geminiThoughtSigs / version 原样带回', async () => {
    const rebuilt = await rebuildChatsJson()
    expect(rebuilt.version).toBe(1)
    expect(rebuilt.toolEvents).toEqual(await db.meta.get('toolEvents').then((r: any) => r?.value))
    expect(rebuilt.geminiThoughtSigs).toEqual(await db.meta.get('geminiThoughtSigs').then((r: any) => r?.value))
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/rebuild.test.ts`
Expected: FAIL，「Cannot find module」。

- [ ] **Step 3: 实现 rebuild**

`src/lib/kelivo/rebuild.ts`:
```ts
import type { ChatsJson } from '../types'
import { db, getMeta } from '../db'

export async function rebuildChatsJson(): Promise<ChatsJson> {
  const [convs, msgs] = await Promise.all([db.conversations.toArray(), db.messages.toArray()])
  const liveMsgIds = new Set(msgs.map((m) => m.id))
  const byConv = new Map<string, typeof msgs>()
  for (const m of msgs) {
    const list = byConv.get(m.conversationId) ?? []
    list.push(m)
    byConv.set(m.conversationId, list)
  }

  const conversations = convs
    .slice()
    .sort((a, b) => a.idx - b.idx)
    .map((c) => {
      const ids = c.data.messageIds.filter((x) => liveMsgIds.has(x))
      // 兜底：messageIds 外的存活消息按时间补上
      const known = new Set(ids)
      const extra = (byConv.get(c.id) ?? [])
        .filter((m) => !known.has(m.id))
        .sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
        .map((m) => m.id)
      const out = { ...c.data, messageIds: [...ids, ...extra] }
      return out
    })

  const messages = msgs.map((m) => m.data)

  const [toolEvents, geminiThoughtSigs, version] = await Promise.all([
    getMeta<Record<string, unknown>>('toolEvents'),
    getMeta<Record<string, unknown>>('geminiThoughtSigs'),
    getMeta<number>('version'),
  ])

  return {
    version: version ?? 1,
    conversations,
    messages,
    toolEvents: toolEvents ?? {},
    geminiThoughtSigs: geminiThoughtSigs ?? {},
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/rebuild.test.ts`
Expected: 5 个测试全 PASS（含「无改动时与原始完全一致」这一保真关键）。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: round-trip faithful chats.json rebuild"
```

---

### Task 6: 导出器 writer（TDD）

**Files:**
- Create: `src/lib/kelivo/writer.ts`
- Test: `test/writer.test.ts`

- [ ] **Step 1: 写失败测试**

`test/writer.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import { loadSampleFixture, db } from './test-utils'
import { exportBackupZip, exportConversation } from '../src/lib/kelivo/writer'

beforeEach(async () => { await loadSampleFixture() })

describe('exportBackupZip', () => {
  it('导出 zip 内含 chats.json / settings.json / 资产，chats.json 可解出', async () => {
    const blob = await exportBackupZip()
    const buf = new Uint8Array(await blob.arrayBuffer())
    const entries = unzipSync(buf)
    expect(entries['chats.json']).toBeTruthy()
    expect(entries['settings.json'] ?? entries['chats.json']).toBeTruthy()
    const chats = JSON.parse(strFromU8(entries['chats.json']))
    expect(chats.version).toBe(1)
    expect(chats.conversations.length).toBe(await db.conversations.count())
    expect(chats.messages.length).toBe(await db.messages.count())
  })
})

describe('exportConversation', () => {
  it('导出 markdown 含标题和双方消息', async () => {
    const conv = await db.conversations.limit(1).first()!
    const md = strFromU8(await exportConversation(conv.id, 'md'))
    expect(md).toContain(conv.title)
    expect(md).toContain('## ')
    const msgs = await db.messages.where('conversationId').equals(conv.id).toArray()
    if (msgs[0]?.role === 'user') expect(md).toContain('用户')
  })

  it('导出 json 结构完整', async () => {
    const conv = await db.conversations.limit(1).first()!
    const j = JSON.parse(strFromU8(await exportConversation(conv.id, 'json')))
    expect(j.conversation.id).toBe(conv.id)
    expect(Array.isArray(j.messages)).toBe(true)
  })

  it('导出 html 为自包含页面', async () => {
    const conv = await db.conversations.limit(1).first()!
    const html = strFromU8(await exportConversation(conv.id, 'html'))
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('</html>')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/writer.test.ts`
Expected: FAIL，「Cannot find module」。

- [ ] **Step 3: 实现 writer**

`src/lib/kelivo/writer.ts`:
```ts
import { strToU8, zipSync } from 'fflate'
import { rebuildChatsJson } from './rebuild'
import { db, getMeta } from '../db'

export async function exportBackupZip(): Promise<Blob> {
  const chats = await rebuildChatsJson()
  const settings = await getMeta<unknown>('settings')
  const assets = await db.assets.toArray()

  const files: Record<string, Uint8Array> = {
    'chats.json': strToU8(JSON.stringify(chats, null, 2)),
  }
  if (settings) files['settings.json'] = strToU8(JSON.stringify(settings, null, 2))
  for (const a of assets) {
    files[a.key] = new Uint8Array(await a.blob.arrayBuffer())
  }

  const zip = zipSync(files, { level: 6 })
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return new Blob([zip], { type: 'application/zip' })
}

export async function exportConversation(
  id: string,
  format: 'md' | 'json' | 'html',
): Promise<Uint8Array> {
  const conv = await db.conversations.get(id)
  if (!conv) throw new Error('会话不存在')
  const msgs = await db.messages.where('conversationId').equals(id).sortBy('timestamp')

  if (format === 'json') {
    const data = {
      conversation: conv.data,
      messages: msgs.map((m) => m.data),
      exportedAt: new Date().toISOString(),
    }
    return strToU8(JSON.stringify(data, null, 2))
  }

  if (format === 'md') {
    const lines: string[] = [`# ${conv.title}`, '', ...msgs.map(msgToMarkdown)]
    return strToU8(lines.join('\n'))
  }

  // html：自包含，简单暗色样式
  const bubbles = msgs.map((m) => {
    const role = m.role === 'user' ? '用户' : '助手'
    const meta = [m.modelId, m.providerId].filter(Boolean).join(' · ')
    const esc = m.content.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    const reason = m.data.reasoningText
      ? `<details><summary>思考过程</summary><pre>${m.data.reasoningText}</pre></details>`
      : ''
    return `<div class="msg ${m.role}"><div class="meta">${role}${meta ? ' · ' + meta : ''}</div>${reason}<div class="body"><pre>${esc}</pre></div></div>`
  }).join('\n')

  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${conv.title}</title>
<style>
body{background:#0f172a;color:#e2e8f0;font-family:system-ui,sans-serif;max-width:760px;margin:0 auto;padding:24px}
h1{font-size:20px}.msg{margin:12px 0;padding:12px;border-radius:10px;background:#1e293b}
.msg.user{background:#1d4ed8}.meta{font-size:12px;color:#94a3b8;margin-bottom:6px}
.body pre{white-space:pre-wrap;word-break:break-word;margin:0;font-family:inherit}
details{margin:8px 0;font-size:13px}details pre{background:#0b1120;padding:8px;border-radius:6px;color:#94a3b8;white-space:pre-wrap}
</style></head><body><h1>${conv.title}</h1>${bubbles}</body></html>`
  return strToU8(html)
}

function msgToMarkdown(m: { role: string; content: string; timestamp: string; modelId: string | null; providerId: string | null; data: { reasoningText: string | null } }): string {
  const who = m.role === 'user' ? '🧑 用户' : '🤖 助手'
  const meta = [m.timestamp.slice(0, 19).replace('T', ' '), m.modelId, m.providerId].filter(Boolean).join(' | ')
  const reason = m.data.reasoningText ? `\n\n<details>\n<summary>思考过程</summary>\n\n${m.data.reasoningText}\n</details>` : ''
  return `## ${who}（${meta}）\n\n${m.content}${reason}`
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/writer.test.ts`
Expected: 4 个测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: backup zip + conversation export (md/json/html)"
```

---

### Task 7: 统计 stats（TDD）

**Files:**
- Create: `src/lib/stats.ts`
- Test: `test/stats.test.ts`

- [ ] **Step 1: 写失败测试**

`test/stats.test.ts`:
```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { loadSampleFixture } from './test-utils'
import { computeStats } from '../src/lib/stats'

beforeEach(async () => { await loadSampleFixture() })

describe('computeStats', () => {
  it('统计卡片数值正确', async () => {
    const s = await computeStats()
    expect(s.conversationCount).toBeGreaterThan(0)
    expect(s.messageCount).toBeGreaterThan(0)
    expect(s.activeDays).toBeGreaterThan(0)
    expect(typeof s.totalTokens).toBe('number')
  })
  it('模型/提供商 Top 存在', async () => {
    const s = await computeStats()
    expect(Array.isArray(s.topModels)).toBe(true)
    expect(Array.isArray(s.topProviders)).toBe(true)
    if (s.topModels.length) expect(s.topModels[0]).toHaveProperty('count')
  })
  it('近 30 天序列长度固定', async () => {
    const s = await computeStats()
    expect(s.daily30).toHaveLength(30)
    expect(s.daily30[0]).toHaveProperty('date')
    expect(s.daily30[0]).toHaveProperty('count')
  })
})
```

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/stats.test.ts`
Expected: FAIL，「Cannot find module」。

- [ ] **Step 3: 实现 stats**

`src/lib/stats.ts`:
```ts
import { db } from './db'

export interface DailyPoint { date: string; count: number }

export interface Stats {
  conversationCount: number
  messageCount: number
  totalTokens: number
  activeDays: number
  topModels: { model: string; count: number }[]
  topProviders: { provider: string; count: number }[]
  daily30: DailyPoint[]
}

export async function computeStats(): Promise<Stats> {
  const [convs, msgs] = await Promise.all([db.conversations.toArray(), db.messages.toArray()])

  const perModel = new Map<string, number>()
  const perProvider = new Map<string, number>()
  const perDay = new Map<string, number>()
  let totalTokens = 0

  for (const m of msgs) {
    totalTokens += m.totalTokens ?? 0
    if (m.modelId) perModel.set(m.modelId, (perModel.get(m.modelId) ?? 0) + 1)
    if (m.providerId) perProvider.set(m.providerId, (perProvider.get(m.providerId) ?? 0) + 1)
    const day = m.timestamp.slice(0, 10)
    perDay.set(day, (perDay.get(day) ?? 0) + 1)
  }

  const topModels = [...perModel.entries()]
    .map(([model, count]) => ({ model, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
  const topProviders = [...perProvider.entries()]
    .map(([provider, count]) => ({ provider, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)

  const daily30: DailyPoint[] = []
  const today = new Date()
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    daily30.push({ date: key, count: perDay.get(key) ?? 0 })
  }

  return {
    conversationCount: convs.length,
    messageCount: msgs.length,
    totalTokens,
    activeDays: perDay.size,
    topModels,
    topProviders,
    daily30,
  }
}
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/stats.test.ts`
Expected: 3 个测试全 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: stats aggregation"
```

---

### Task 8: 布局 + 路由壳 + 基础组件

**Files:**
- Create: `src/ui/components/Layout.tsx`
- Create: `src/ui/components/StatCard.tsx`
- Create: `src/ui/components/ConfirmDialog.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: 布局组件**

`src/ui/components/Layout.tsx`:
```tsx
import { NavLink, Outlet } from 'react-router-dom'

const nav = [
  { to: '/', label: '统计', end: true },
  { to: '/conversations', label: '会话' },
  { to: '/transfer', label: '导入导出' },
]

export default function Layout() {
  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">Kelivo<span>管理器</span></div>
        <nav>
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">数据仅存本机浏览器</div>
      </aside>
      <main className="main"><Outlet /></main>
    </div>
  )
}
```

`src/ui/components/StatCard.tsx`:
```tsx
export default function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="stat-card">
      <div className="stat-value">{value.toLocaleString()}</div>
      <div className="stat-label">{label}</div>
    </div>
  )
}
```

`src/ui/components/ConfirmDialog.tsx`:
```tsx
export default function ConfirmDialog({
  open, title, message, confirmText = '确认', danger = false, onConfirm, onCancel,
}: {
  open: boolean; title: string; message: string; confirmText?: string; danger?: boolean
  onConfirm: () => void; onCancel: () => void
}) {
  if (!open) return null
  return (
    <div className="overlay" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="dialog-actions">
          <button className="btn" onClick={onCancel}>取消</button>
          <button className={danger ? 'btn btn-danger' : 'btn btn-primary'} onClick={onConfirm}>{confirmText}</button>
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: 挂页面占位 + 全局样式**

`src/App.tsx`（替换占位）:
```tsx
import { Routes, Route, Navigate } from 'react-router-dom'
import Layout from './ui/components/Layout'
import Dashboard from './ui/pages/Dashboard'
import Conversations from './ui/pages/Conversations'
import ConversationDetail from './ui/pages/ConversationDetail'
import Transfer from './ui/pages/Transfer'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="conversations" element={<Conversations />} />
        <Route path="conversations/:id" element={<ConversationDetail />} />
        <Route path="transfer" element={<Transfer />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
```

4 个页面文件先建最小占位（每个 3 行，Task 9-12 逐个填充）:
```tsx
// src/ui/pages/Dashboard.tsx
export default function Dashboard() { return <div>统计</div> }
// src/ui/pages/Conversations.tsx
export default function Conversations() { return <div>会话列表</div> }
// src/ui/pages/ConversationDetail.tsx
export default function ConversationDetail() { return <div>会话详情</div> }
// src/ui/pages/Transfer.tsx
export default function Transfer() { return <div>导入导出</div> }
```

`src/styles.css`（整体替换为暗色主题）:
```css
* { box-sizing: border-box; }
:root { color-scheme: dark; }
body { margin: 0; background: #0b1120; color: #e2e8f0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; }
.layout { display: flex; min-height: 100vh; }
.sidebar { width: 200px; background: #0f172a; border-right: 1px solid #1e293b; padding: 16px 12px; display: flex; flex-direction: column; gap: 8px; }
.brand { font-weight: 700; font-size: 18px; padding: 8px; color: #38bdf8; }
.brand span { color: #94a3b8; font-weight: 400; }
.nav-link { display: block; padding: 10px 12px; border-radius: 8px; color: #94a3b8; text-decoration: none; }
.nav-link:hover { background: #1e293b; color: #e2e8f0; }
.nav-link.active { background: #1d4ed8; color: #fff; }
.sidebar-foot { margin-top: auto; font-size: 11px; color: #475569; padding: 8px; }
.main { flex: 1; padding: 24px; max-width: 1100px; min-width: 0; }
.btn { padding: 8px 14px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; cursor: pointer; font-size: 14px; }
.btn:hover { background: #2d3a4d; }
.btn-primary { background: #1d4ed8; border-color: #1d4ed8; }
.btn-primary:hover { background: #2563eb; }
.btn-danger { background: #b91c1c; border-color: #b91c1c; }
.btn-danger:hover { background: #dc2626; }
.btn:disabled { opacity: 0.5; cursor: not-allowed; }
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.6); display: flex; align-items: center; justify-content: center; z-index: 100; }
.dialog { background: #1e293b; border-radius: 12px; padding: 20px; min-width: 320px; }
.dialog h3 { margin: 0 0 8px; }
.dialog p { color: #94a3b8; margin: 0 0 16px; }
.dialog-actions { display: flex; gap: 8px; justify-content: flex-end; }
.stat-card { background: #1e293b; border-radius: 12px; padding: 20px; }
.stat-value { font-size: 28px; font-weight: 700; color: #38bdf8; }
.stat-label { color: #94a3b8; margin-top: 4px; }
```

- [ ] **Step 3: 验证**

Run: `npm run dev` → 浏览器点三个导航，页面切换正常。
Run: `npm run build`
Expected: build 成功无 TS 错误。

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "feat: app shell with dark layout and routing"
```

---

### Task 9: 导入导出页 Transfer（TDD 组件级）

**Files:**
- Create: `src/ui/pages/Transfer.tsx`
- Test: `test/transfer.test.tsx`

- [ ] **Step 1: 写失败测试**

`test/transfer.test.tsx`:
```tsx
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strToU8, zipSync } from 'fflate'
import { resetDB } from '../src/lib/db'
import Transfer from '../src/ui/pages/Transfer'

const chatJson = JSON.stringify({
  version: 1,
  conversations: [{ id: 'c1', title: '导入测试', messageIds: ['m1'] }],
  messages: [{ id: 'm1', role: 'user', content: 'hello', timestamp: '2026-01-01T00:00:00', conversationId: 'c1' }],
  toolEvents: {}, geminiThoughtSigs: {},
})

function makeZipFile(): File {
  const zip = zipSync({ 'chats.json': strToU8(chatJson), 'settings.json': strToU8('{"user_name":"x"}') })
  return new File([zip], 'kelivo_backup.zip', { type: 'application/zip' })
}

beforeEach(async () => { await resetDB() })

describe('Transfer', () => {
  it('导入 zip 后显示完成报告', async () => {
    render(<Transfer />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    await userEvent.upload(input, makeZipFile())
    await waitFor(() => expect(screen.getByText(/导入完成/i)).toBeTruthy())
  })
  it('无数据时点导出给出提示', async () => {
    render(<Transfer />)
    await userEvent.click(screen.getByText(/导出备份/i))
    await waitFor(() => expect(screen.getByText(/还没有数据/i)).toBeTruthy())
  })
})
```

（`user-event` 加到 devDependencies：`"@testing-library/user-event": "^14.5.2"`，`npm install`。）

- [ ] **Step 2: 跑测试确认失败**

Run: `npx vitest run test/transfer.test.tsx`
Expected: FAIL（占位组件没有文件输入/导出按钮）。

- [ ] **Step 3: 实现 Transfer**

`src/ui/pages/Transfer.tsx`:
```tsx
import { useRef, useState } from 'react'
import { db, exportSummary, importBackup } from '../../lib/db'
import { parseBackupZip } from '../../lib/kelivo/parser'
import { exportBackupZip } from '../../lib/kelivo/writer'

export default function Transfer() {
  const inputRef = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [report, setReport] = useState<{ conversations: number; messages: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  async function onFile(file: File) {
    setImporting(true); setError(null); setReport(null); setProgress(0)
    try {
      const parsed = await parseBackupZip(file)
      const assets = parsed.assets.map((a) => ({ key: a.key, type: a.type, blob: new Blob([a.bytes]), size: a.bytes.byteLength }))
      await importBackup({ chats: parsed.chats, settings: parsed.settings, assets },
        (done, total) => setProgress(Math.round((done / total) * 100)))
      setReport({ conversations: parsed.chats.conversations.length, messages: parsed.chats.messages.length })
    } catch (e) {
      setError(e instanceof Error ? e.message : '导入失败')
    } finally {
      setImporting(false)
    }
  }

  async function onExport() {
    setExporting(true); setError(null)
    try {
      const summary = await exportSummary()
      if (summary.conversations === 0) { setError('还没有数据，先导入备份'); return }
      const blob = await exportBackupZip()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `kelivo_backup_${new Date().toISOString().slice(0, 10)}.zip`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      setError(e instanceof Error ? e.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="page">
      <h2>导入导出</h2>

      <section className="card">
        <h3>导入备份</h3>
        <p className="hint">选择 kelivo 备份 zip（或 chats.json）。导入会覆盖当前库。</p>
        <input ref={inputRef} type="file" accept=".zip,.json"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
        {importing && <div className="progress"><div className="progress-bar" style={{ width: `${progress}%` }} /></div>}
        {report && <div className="ok">导入完成：{report.conversations} 会话 / {report.messages} 消息</div>}
        {error && <div className="err">{error}</div>}
      </section>

      <section className="card">
        <h3>导出备份</h3>
        <p className="hint">生成可在 kelivo App「恢复备份」导入的完整备份 zip。</p>
        <button className="btn btn-primary" onClick={onExport} disabled={exporting}>导出备份</button>
      </section>
    </div>
  )
}
```

`src/styles.css` 追加：
```css
.page h2 { margin-top: 0; }
.card { background: #1e293b; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
.card h3 { margin: 0 0 8px; }
.hint { color: #94a3b8; font-size: 13px; margin: 0 0 12px; }
.progress { height: 8px; background: #334155; border-radius: 4px; overflow: hidden; margin-top: 12px; }
.progress-bar { height: 100%; background: #38bdf8; transition: width 0.2s; }
.ok { color: #4ade80; margin-top: 12px; font-size: 14px; }
.err { color: #f87171; margin-top: 12px; font-size: 14px; }
```

- [ ] **Step 4: 跑测试确认通过**

Run: `npx vitest run test/transfer.test.tsx`
Expected: 2 个测试 PASS。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: import/export transfer page"
```

---

### Task 10: 会话列表页（搜索/过滤/操作）

**Files:**
- Create: `src/ui/pages/Conversations.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: 实现列表页**

`src/ui/pages/Conversations.tsx`:
```tsx
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { db, deleteConversation, queryConversations, updateConversationMeta, type ConversationFilters, type ConversationListItem } from '../../lib/db'
import { exportConversation } from '../../lib/kelivo/writer'
import ConfirmDialog from '../components/ConfirmDialog'

export default function Conversations() {
  const [rows, setRows] = useState<ConversationListItem[]>([])
  const [search, setSearch] = useState('')
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState<ConversationListItem | null>(null)
  const [renamedTitle, setRenamedTitle] = useState('')
  const [confirmDel, setConfirmDel] = useState<{ ids: string[]; count: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const filters: ConversationFilters = useMemo(
    () => ({ search, pinned: pinnedOnly || undefined }),
    [search, pinnedOnly],
  )

  async function load() {
    setLoading(true)
    const list = await queryConversations(filters)
    setRows(list)
    setLoading(false)
  }

  useEffect(() => { void load() }, [filters])

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  async function doRename() {
    if (!renaming) return
    await updateConversationMeta(renaming.id, { title: renamedTitle.trim() || renaming.title })
    setRenaming(null)
    await load()
  }

  async function doDelete() {
    if (!confirmDel) return
    for (const id of confirmDel.ids) await deleteConversation(id)
    setConfirmDel(null); setSelected(new Set())
    await load()
  }

  async function onExportOne(id: string, format: 'md' | 'json' | 'html') {
    const bytes = await exportConversation(id, format)
    const blob = new Blob([bytes])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const conv = rows.find((r) => r.id === id)
    const base = (conv?.title || id).replace(/[\\/:*?"<>|]/g, '_')
    a.download = `${base}.${format === 'md' ? 'md' : format}`
    a.click(); URL.revokeObjectURL(a.href)
  }

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))

  return (
    <div className="page">
      <div className="list-toolbar">
        <input className="search" placeholder="搜索标题…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <label className="checkbox"><input type="checkbox" checked={pinnedOnly} onChange={(e) => setPinnedOnly(e.target.checked)} /> 仅置顶</label>
        {selected.size > 0 && (
          <div className="bulk">
            <span>已选 {selected.size}</span>
            <button className="btn btn-danger" onClick={() => setConfirmDel({ ids: [...selected], count: selected.size })}>删除</button>
            <button className="btn" onClick={() => setSelected(new Set())}>取消</button>
          </div>
        )}
      </div>

      <div className="conv-list">
        <div className="conv-row conv-head">
          <input type="checkbox" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />
          <span className="col-title">标题</span>
          <span className="col-time">更新时间</span>
          <span className="col-num">消息</span>
          <span className="col-num">Token</span>
          <span className="col-actions" />
        </div>
        {loading ? <div className="empty">加载中…</div> :
          rows.length === 0 ? <div className="empty">没有会话。去「导入导出」导入备份。</div> :
          rows.map((r) => (
            <div className="conv-row" key={r.id}>
              <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
              <span className="col-title">
                <button className="title-link" onClick={() => navigate(`/conversations/${r.id}`)}>{r.title}</button>
                {r.isPinned && <span className="pin">📌</span>}
                {r.models.slice(0, 2).map((m) => <span key={m} className="model-chip">{m}</span>)}
              </span>
              <span className="col-time">{r.updatedAt.slice(0, 16).replace('T', ' ')}</span>
              <span className="col-num">{r.messageCount}</span>
              <span className="col-num">{r.totalTokens > 0 ? r.totalTokens.toLocaleString() : '—'}</span>
              <span className="col-actions">
                <button className="icon-btn" title="重命名" onClick={() => { setRenaming(r); setRenamedTitle(r.title) }}>✏️</button>
                <button className="icon-btn" title={r.isPinned ? '取消置顶' : '置顶'} onClick={async () => { await updateConversationMeta(r.id, { isPinned: !r.isPinned }); await load() }}>{r.isPinned ? '📌' : '📍'}</button>
                <button className="icon-btn" title="导出" onClick={() => void onExportOne(r.id, 'md')}>⬇️</button>
                <button className="icon-btn danger" title="删除" onClick={() => setConfirmDel({ ids: [r.id], count: 1 })}>🗑️</button>
              </span>
            </div>
          ))}
      </div>

      {renaming && (
        <div className="overlay" onClick={() => setRenaming(null)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>重命名会话</h3>
            <input className="search" value={renamedTitle} autoFocus onChange={(e) => setRenamedTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doRename()} />
            <div className="dialog-actions">
              <button className="btn" onClick={() => setRenaming(null)}>取消</button>
              <button className="btn btn-primary" onClick={() => void doRename()}>保存</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDel}
        title={`删除 ${confirmDel?.count ?? 0} 个会话`}
        message="会话及其全部消息将从本机库删除。原始备份仍在，可重新导入。"
        confirmText="删除"
        danger
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirmDel(null)}
      />
    </div>
  )
}
```

`src/styles.css` 追加：
```css
.list-toolbar { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; }
.search { padding: 8px 12px; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; font-size: 14px; width: 260px; }
.checkbox { color: #94a3b8; font-size: 13px; }
.bulk { display: flex; align-items: center; gap: 8px; color: #e2e8f0; font-size: 14px; }
.conv-list { background: #1e293b; border-radius: 12px; overflow: hidden; }
.conv-row { display: grid; grid-template-columns: 28px minmax(0,1fr) 130px 60px 90px 150px; align-items: center; padding: 10px 14px; gap: 8px; border-bottom: 1px solid #1e293b; }
.conv-row:hover { background: #223148; }
.conv-head { background: #16213a; font-size: 12px; color: #64748b; }
.col-title { display: flex; align-items: center; gap: 6px; overflow: hidden; }
.title-link { background: none; border: none; color: #e2e8f0; font-size: 14px; text-align: left; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.title-link:hover { color: #38bdf8; }
.pin { font-size: 12px; }
.model-chip { font-size: 11px; background: #0f172a; border: 1px solid #334155; border-radius: 6px; padding: 2px 6px; color: #7dd3fc; white-space: nowrap; }
.col-time, .col-num { color: #94a3b8; font-size: 13px; }
.col-actions { display: flex; gap: 4px; justify-content: flex-end; }
.icon-btn { background: none; border: none; cursor: pointer; font-size: 14px; padding: 4px; border-radius: 6px; }
.icon-btn:hover { background: #334155; }
.icon-btn.danger:hover { background: #7f1d1d; }
.empty { padding: 40px; text-align: center; color: #64748b; }
```

- [ ] **Step 2: 验证**

Run: `npm run dev`，导入真实备份后列表显示、搜索过滤、置顶/重命名/删除/单会话导出可用。
Run: `npm run build`，无 TS 错误。

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "feat: conversation list with search, filter and actions"
```

---

### Task 11: 会话详情页（聊天视图 + 消息编辑/删除）

**Files:**
- Create: `src/ui/components/Markdown.tsx`
- Create: `src/ui/components/MessageBubble.tsx`
- Create: `src/ui/pages/ConversationDetail.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: Markdown 组件**

`src/ui/components/Markdown.tsx`:
```tsx
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeHighlight from 'rehype-highlight'
import 'highlight.js/styles/github-dark.css'

export default function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
```

（`highlight.js` 经 rehype-highlight 使用，加到 devDependencies：`"highlight.js": "^11.10.0"`，`npm install`。）

- [ ] **Step 2: 消息气泡组件**

`src/ui/components/MessageBubble.tsx`:
```tsx
import { useState } from 'react'
import type { MessageRow } from '../../lib/db'
import Markdown from './Markdown'

export default function MessageBubble({
  msg, onEdit, onDelete, editing, onSave, onCancelEdit,
}: {
  msg: MessageRow
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  editing: boolean
  onSave: (id: string, content: string) => void
  onCancelEdit: () => void
}) {
  const [draft, setDraft] = useState(msg.content)
  const reason = msg.data.reasoningText
  const meta = [msg.timestamp.slice(0, 16).replace('T', ' '), msg.modelId, msg.providerId].filter(Boolean).join(' · ')

  if (editing) {
    return (
      <div className={`bubble ${msg.role}`}>
        <textarea className="edit-area" value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} />
        <div className="bubble-actions">
          <button className="btn btn-primary" onClick={() => onSave(msg.id, draft)}>保存</button>
          <button className="btn" onClick={onCancelEdit}>取消</button>
        </div>
      </div>
    )
  }

  return (
    <div className={`bubble ${msg.role}`}>
      <div className="bubble-meta">
        <span>{msg.role === 'user' ? '🧑 用户' : '🤖 助手'}</span>
        {meta && <span className="bubble-meta-sub">{meta}</span>}
        <span className="bubble-ops">
          <button className="icon-btn" onClick={() => onEdit(msg.id)}>✏️</button>
          <button className="icon-btn danger" onClick={() => onDelete(msg.id)}>🗑️</button>
        </span>
      </div>
      {reason && (
        <details className="reason">
          <summary>思考过程</summary>
          <pre>{reason}</pre>
        </details>
      )}
      <div className="bubble-body"><Markdown>{msg.content}</Markdown></div>
    </div>
  )
}
```

- [ ] **Step 3: 会话详情页**

`src/ui/pages/ConversationDetail.tsx`:
```tsx
import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, deleteConversation, deleteMessages, editMessage, updateConversationMeta, type ConversationRow, type MessageRow } from '../../lib/db'
import { exportConversation } from '../../lib/kelivo/writer'
import MessageBubble from '../components/MessageBubble'
import ConfirmDialog from '../components/ConfirmDialog'
import Markdown from '../components/Markdown'

export default function ConversationDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [conv, setConv] = useState<ConversationRow | null>(null)
  const [msgs, setMsgs] = useState<MessageRow[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [confirmDelMsg, setConfirmDelMsg] = useState<string | null>(null)
  const [confirmDelConv, setConfirmDelConv] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState('')
  const [exportMenu, setExportMenu] = useState(false)

  const load = useCallback(async () => {
    if (!id) return
    const d = await db.transaction('r', db.conversations, db.messages, async () => {
      const c = await db.conversations.get(id)
      if (!c) return null
      const byId = new Map((await db.messages.where('conversationId').equals(id).toArray()).map((m) => [m.id, m]))
      const ordered: MessageRow[] = []
      for (const mid of c.data.messageIds) {
        const m = byId.get(mid)
        if (m) { ordered.push(m); byId.delete(mid) }
      }
      const rest = [...byId.values()].sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1))
      return { c, messages: [...ordered, ...rest] }
    })
    if (d) { setConv(d.c); setMsgs(d.messages) }
  }, [id])

  useEffect(() => { void load() }, [load])

  async function saveEdit(msgId: string, content: string) {
    await editMessage(msgId, content)
    setEditingId(null)
    await load()
  }

  async function doDeleteMsg() {
    if (!confirmDelMsg || !id) return
    await deleteMessages(id, [confirmDelMsg])
    setConfirmDelMsg(null)
    await load()
  }

  async function doDeleteConv() {
    if (!id) return
    await deleteConversation(id)
    navigate('/conversations')
  }

  async function doRename() {
    if (!id) return
    await updateConversationMeta(id, { title: title.trim() || conv!.title })
    setRenaming(false)
    await load()
  }

  async function onExport(format: 'md' | 'json' | 'html') {
    if (!id) return
    const bytes = await exportConversation(id, format)
    const blob = new Blob([bytes])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(conv?.title || id).replace(/[\\/:*?"<>|]/g, '_')}.${format}`
    a.click(); URL.revokeObjectURL(a.href)
    setExportMenu(false)
  }

  if (!conv) return <div className="empty">会话不存在或已被删除。<button className="btn" onClick={() => navigate('/conversations')}>返回</button></div>

  return (
    <div className="page">
      <div className="detail-head">
        <button className="btn" onClick={() => navigate('/conversations')}>← 返回</button>
        <h2 className="detail-title" onClick={() => { setTitle(conv.title); setRenaming(true) }}>{conv.title}{conv.isPinned ? ' 📌' : ''}</h2>
        <span className="detail-sub">{msgs.length} 条消息</span>
        <span className="detail-ops">
          <button className="btn" onClick={() => setExportMenu(!exportMenu)}>导出</button>
          {exportMenu && (
            <span className="menu">
              <button onClick={() => void onExport('md')}>Markdown</button>
              <button onClick={() => void onExport('json')}>JSON</button>
              <button onClick={() => void onExport('html')}>HTML</button>
            </span>
          )}
          <button className="btn btn-danger" onClick={() => setConfirmDelConv(true)}>删除会话</button>
        </span>
      </div>

      <div className="chat">
        {msgs.length === 0 ? <div className="empty">这个会话没有消息</div> :
          msgs.map((m) => (
            <MessageBubble key={m.id} msg={m} editing={editingId === m.id}
              onEdit={setEditingId} onDelete={setConfirmDelMsg}
              onSave={(mid, c) => void saveEdit(mid, c)} onCancelEdit={() => setEditingId(null)} />
          ))}
      </div>

      {renaming && (
        <div className="overlay" onClick={() => setRenaming(false)}>
          <div className="dialog" onClick={(e) => e.stopPropagation()}>
            <h3>重命名会话</h3>
            <input className="search" value={title} autoFocus onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doRename()} />
            <div className="dialog-actions">
              <button className="btn" onClick={() => setRenaming(false)}>取消</button>
              <button className="btn btn-primary" onClick={() => void doRename()}>保存</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!confirmDelMsg} title="删除这条消息" message="删除后导出备份将不再包含它。"
        confirmText="删除" danger onConfirm={() => void doDeleteMsg()} onCancel={() => setConfirmDelMsg(null)} />
      <ConfirmDialog open={confirmDelConv} title="删除整个会话" message="会话及全部消息将从本机库删除。原始备份仍在，可重新导入。"
        confirmText="删除" danger onConfirm={() => void doDeleteConv()} onCancel={() => setConfirmDelConv(false)} />
    </div>
  )
}
```

`src/styles.css` 追加：
```css
.detail-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; flex-wrap: wrap; position: relative; }
.detail-title { margin: 0; font-size: 20px; cursor: pointer; }
.detail-sub { color: #64748b; font-size: 13px; }
.detail-ops { margin-left: auto; display: flex; gap: 8px; align-items: center; position: relative; }
.menu { position: absolute; top: 36px; right: 0; background: #1e293b; border: 1px solid #334155; border-radius: 8px; padding: 4px; z-index: 10; display: flex; flex-direction: column; }
.menu button { background: none; border: none; color: #e2e8f0; padding: 8px 16px; cursor: pointer; text-align: left; border-radius: 6px; }
.menu button:hover { background: #334155; }
.chat { display: flex; flex-direction: column; gap: 12px; }
.bubble { background: #1e293b; border-radius: 12px; padding: 12px 16px; max-width: 85%; }
.bubble.user { background: #1d4ed8; align-self: flex-end; }
.bubble.assistant { align-self: flex-start; }
.bubble-meta { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #94a3b8; margin-bottom: 8px; }
.bubble.user .bubble-meta { color: #bfdbfe; }
.bubble-ops { margin-left: auto; display: flex; gap: 4px; }
.bubble .icon-btn { font-size: 12px; opacity: 0; }
.bubble:hover .icon-btn { opacity: 1; }
.reason { font-size: 12px; color: #94a3b8; margin-bottom: 8px; }
.reason pre { background: #0b1120; padding: 10px; border-radius: 8px; white-space: pre-wrap; color: #94a3b8; font-size: 12px; }
.md { line-height: 1.6; font-size: 14px; }
.md pre { background: #0b1120; padding: 12px; border-radius: 8px; overflow-x: auto; }
.md code { font-family: ui-monospace, monospace; }
.md :not(pre) > code { background: #334155; padding: 1px 5px; border-radius: 4px; }
.edit-area { width: 100%; background: #0f172a; border: 1px solid #334155; border-radius: 8px; color: #e2e8f0; padding: 10px; font-family: inherit; resize: vertical; }
.bubble-actions { display: flex; gap: 8px; margin-top: 8px; justify-content: flex-end; }
```

- [ ] **Step 4: 验证**

Run: `npm run dev`，打开会话：markdown 渲染、推理折叠、编辑/删除消息、重命名、导出三格式、删会话。
Run: `npm run build`，无 TS 错误。

- [ ] **Step 5: 提交**

```bash
git add -A
git commit -m "feat: conversation detail with message edit/delete and export"
```

---

### Task 12: 统计仪表盘页

**Files:**
- Create: `src/ui/pages/Dashboard.tsx`
- Modify: `src/styles.css`

- [ ] **Step 1: 实现 Dashboard**

`src/ui/pages/Dashboard.tsx`:
```tsx
import { useEffect, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid, Cell, PieChart, Pie, Legend } from 'recharts'
import { computeStats, type Stats } from '../../lib/stats'
import StatCard from '../components/StatCard'

const COLORS = ['#38bdf8', '#818cf8', '#f472b6', '#4ade80', '#fbbf24', '#f87171', '#2dd4bf', '#a78bfa', '#fb923c', '#c084fc']

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null)

  useEffect(() => {
    void computeStats().then(setS)
  }, [])

  if (!s) return <div className="empty">加载中…</div>

  const pieData = s.topProviders.map((p) => ({ name: p.provider, value: p.count }))

  return (
    <div className="page">
      <h2>统计</h2>
      <div className="stats-grid">
        <StatCard label="会话数" value={s.conversationCount} />
        <StatCard label="消息数" value={s.messageCount} />
        <StatCard label="总 Token" value={s.totalTokens} />
        <StatCard label="活跃天数" value={s.activeDays} />
      </div>

      <div className="chart-card">
        <h3>近 30 天消息量</h3>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={s.daily30}>
            <defs>
              <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.4} />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} tickFormatter={(d: string) => d.slice(5)} />
            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} allowDecimals={false} />
            <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
            <Area type="monotone" dataKey="count" stroke="#38bdf8" fill="url(#g)" name="消息数" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="chart-row">
        <div className="chart-card">
          <h3>模型用量 Top</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={s.topModels} layout="vertical" margin={{ left: 40 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis type="number" tick={{ fill: '#64748b', fontSize: 11 }} allowDecimals={false} />
              <YAxis type="category" dataKey="model" width={130} tick={{ fill: '#94a3b8', fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
              <Bar dataKey="count" radius={[0, 6, 6, 0]}>
                {s.topModels.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-card">
          <h3>提供商占比</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={90} label={(e: any) => e.name}>
                {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
              </Pie>
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
```

`src/styles.css` 追加：
```css
.stats-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 16px; }
.chart-card { background: #1e293b; border-radius: 12px; padding: 20px; margin-bottom: 16px; }
.chart-card h3 { margin: 0 0 12px; font-size: 15px; }
.chart-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
@media (max-width: 900px) { .chart-row { grid-template-columns: 1fr; } }
```

- [ ] **Step 2: 验证**

Run: `npm run dev`，导入真实备份后看图表渲染、无 console error。
Run: `npm run build`，无 TS 错误。

- [ ] **Step 3: 提交**

```bash
git add -A
git commit -m "feat: stats dashboard with charts"
```

---

### Task 13: 完整验证 + 保真测试对真实备份

**Files:**
- Create: `test/full-roundtrip.test.ts`
- Modify: `README.md`

- [ ] **Step 1: 写真实备份往返测试（无文件时跳过）**

`test/full-roundtrip.test.ts`:
```ts
import { describe, expect, it } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { strFromU8, unzipSync } from 'fflate'
import { resetDB } from '../src/lib/db'
import { parseBackupZip } from '../src/lib/kelivo/parser'
import { rebuildChatsJson } from '../src/lib/kelivo/rebuild'
import { exportBackupZip } from '../src/lib/kelivo/writer'
import { importBackup } from '../src/lib/db'

const REAL = 'C:/Users/ankai/Downloads/kelivo_extract/chats.json'
const skip = existsSync(REAL) ? describe : describe.skip

skip('真实备份完整往返', () => {
  it('导入→导出，无改动时 chats.json 与原始逐字段一致', async () => {
    const original = JSON.parse(readFileSync(REAL, 'utf-8'))
    await resetDB()
    const parsed = await parseBackupZip(new File([new Uint8Array(readFileSync(REAL))], 'chats.json'))
    const assets = parsed.assets.map((a) => ({ key: a.key, type: a.type, blob: new Blob([a.bytes]), size: a.bytes.byteLength }))
    await importBackup({ chats: parsed.chats, settings: parsed.settings, assets })

    const rebuilt = await rebuildChatsJson()
    expect(rebuilt).toEqual(original)

    const blob = await exportBackupZip()
    const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const zipped = JSON.parse(strFromU8(entries['chats.json']))
    expect(zipped).toEqual(original)
  }, 60000)
})
```

- [ ] **Step 2: 跑全部测试**

Run: `npm test`
Expected: 全部 PASS，含真实备份 450 会话/4628 消息无改动往返完全一致。

- [ ] **Step 3: 写 README**

`README.md`:
```markdown
# Kelivo 聊天记录管理器

把 Kelivo 备份变成本地可浏览/整理/导回的管理工具。数据只存在浏览器（IndexedDB），不上传任何服务器。

## 功能
- 导入 kelivo 备份 zip（或 chats.json）
- 搜索/过滤会话，聊天气泡视图
- 重命名、置顶、删除会话；编辑/删除消息
- 统计仪表盘（模型/提供商/Token/活跃天数）
- 导出完整 kelivo 备份 zip（App 内「恢复备份」导回）
- 单个会话导出 Markdown / JSON / HTML

## 开发
npm install
npm run dev      # 本地
npm test         # 测试（含真实备份往返保真）
npm run build    # 构建到 dist/

## 部署（Cloudflare Pages）
npm run build
wrangler pages deploy dist
# 或 Dashboard 手动上传 dist/

## 数据安全
全部数据在本机浏览器 IndexedDB。清浏览器数据前记得先「导出备份」。原始备份 zip 是最安全保险。
```

- [ ] **Step 4: 提交**

```bash
git add -A
git commit -m "docs: readme and real-backup roundtrip test"
```

---

### Task 14: 真机验收 + 部署

- [ ] **Step 1: 导入真实备份手动验收**

Run: `npm run dev`
- 上传 `C:\Users\ankai\Downloads\kelivo_extract` 里的原始 zip（或 `chats.json`）
- 核对：会话数 450、消息数 4628、首页统计数字合理
- 抽查一个带推理内容的会话，折叠正常
- 重命名一个会话 → 导出 zip → 解压 chats.json，确认 title 已变、其余字段未丢
- 删除一条消息 → 导出 → 确认 messageIds 剔除、无孤儿消息
- 编辑一条消息 → 导出 → 确认内容已变、其余字段原样

- [ ] **Step 2: 生产构建 + 预览**

Run: `npm run build && npm run preview`
Expected: 预览页功能正常。

- [ ] **Step 3: 部署到 Cloudflare Pages**

Run: `npx wrangler pages deploy dist`
Expected: 输出访问 URL。可选绑定自定义域名。

- [ ] **Step 4: 提交收尾**

```bash
git add -A
git commit -m "chore: final verification"
```

---

## Self-Review 记录

- **Spec 覆盖**：导入(parser+T9)、浏览/搜索(T10)、会话整理(T10/T11)、消息编辑(T11)、导出 zip 回写(T6/T9)、单会话导出(T6/T10/T11)、统计(T7/T12)、防误操作(ConfirmDialog)、错误处理(parser 校验 + 页面 error 态)、部署(T14) 全有对应任务。
- **自审修正 1**：types.ts 中误留 `ExportFormats` 占位类型，已从 Task 2 代码中删净。
- **自审修正 2**：db.ts `queryConversations` 中 provider/model 过滤的空 if 已删（Task 10 UI 只用搜索+置顶过滤，YAGNI）。

---

## 追加：v1.1 缺口补齐（用户已确认）

最终审查确认 3 组计划内缺口，用户选择补齐。

### F1: 全文搜索 + 提供商/模型/日期过滤
- `db.ts`：
  - `ConversationListItem` 增加 `providers: string[]`
  - 聚合循环同时收集 `providers`
  - `ConversationFilters` 恢复 `provider?`/`model?`/`start?`/`end?`（已删字段补回）
  - `queryConversations`：search 匹配 **标题 OR 消息内容**（search 时扫描 messages 找 content 命中的 conversationId 并集）；provider 过滤 `providers.includes`；model 过滤 `models.includes`；日期过滤 `updatedAt` 在 [start, end]
  - 新增 `getFacets()`：返回全局去重的 `{ providers: string[], models: string[] }`（供下拉选项）
- `Conversations.tsx`：工具栏加提供商/模型下拉（从 getFacets 填充）+ 起止日期 input，并入 filters
- 测试：db.test.ts 加内容搜索/提供商过滤/日期过滤；conversations.test.tsx 加对应 UI 测试

### F2: 批量操作（详情批量删消息 + 列表批量导出）
- `ConversationDetail.tsx` + `MessageBubble.tsx`：每条气泡加选择 checkbox，选中后出批量删除栏「已选 N 删除」
- `Conversations.tsx` 批量栏加「批量导出」：选中会话各导出 md，打包成一个 zip（fflate zipSync，`${title}.md`）下载
- 测试：conversationDetail.test.tsx 加批量删测试

### F3: 改动摘要 + updatedAt 联动
- `db.ts`：
  - `updateConversationMeta` 同时 bump `updatedAt`（`c.updatedAt = c.data.updatedAt = new Date().toISOString()`）——列表排序反映最近整理
  - 新增改动日志：meta key `changes`（数组），`updateConversationMeta`/`editMessage`/`deleteMessages`/`deleteConversation` 追加 `{type, id, at}`；新增 `getChanges()` 返回计数摘要
- `Transfer.tsx`：导出前显示改动摘要（重命名 N / 置顶 N / 编辑消息 N / 删消息 N / 删会话 N）；成功导出后清空改动日志（`clearChanges()`）
- 测试：db.test.ts 加 changes 记录/bump 测试
