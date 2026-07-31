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

export type ChangeType = 'rename' | 'pin' | 'unpin' | 'editMessage' | 'deleteMessage' | 'deleteConversation'

export interface ChangeEntry {
  type: ChangeType
  id: string
  at: string
}

export interface ChangesSummary {
  renamed: number
  pinned: number
  unpinned: number
  editMessage: number
  deleteMessage: number
  deleteConversation: number
}

function nowIso(): string {
  const d = new Date()
  const p = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}000`
}

async function appendChange(type: ChangeType, id: string) {
  const changes = ((await db.meta.get('changes'))?.value as ChangeEntry[] | undefined) ?? []
  changes.push({ type, id, at: nowIso() })
  await db.meta.put({ key: 'changes', value: changes })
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
  providers: string[]
}

export async function queryConversations(filters: ConversationFilters): Promise<ConversationListItem[]> {
  const convs = await db.conversations.toArray()
  const msgs = await db.messages.toArray()

  const agg = new Map<string, { count: number; tokens: number; models: Set<string>; providers: Set<string> }>()
  for (const m of msgs) {
    const a = agg.get(m.conversationId) ?? { count: 0, tokens: 0, models: new Set<string>(), providers: new Set<string>() }
    a.count++
    a.tokens += m.totalTokens ?? 0
    if (m.modelId) a.models.add(m.modelId)
    if (m.providerId) a.providers.add(m.providerId)
    agg.set(m.conversationId, a)
  }

  const q = filters.search?.trim().toLowerCase()
  // 消息内容命中集合（全文搜索）
  const contentHit = new Set<string>()
  if (q) {
    for (const m of msgs) {
      if (m.content.toLowerCase().includes(q)) contentHit.add(m.conversationId)
    }
  }

  const list: ConversationListItem[] = []
  for (const c of convs) {
    if (filters.pinned && !c.isPinned) continue
    const a = agg.get(c.id)
    if (filters.provider && !a?.providers.has(filters.provider)) continue
    if (filters.model && !a?.models.has(filters.model)) continue
    if (filters.start && c.updatedAt < filters.start) continue
    if (filters.end && c.updatedAt > filters.end) continue
    if (q) {
      const titleHit = c.title.toLowerCase().includes(q)
      if (!titleHit && !contentHit.has(c.id)) continue
    }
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
      providers: a ? [...a.providers] : [],
    })
  }
  list.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1))
  return list
}

export async function getFacets(): Promise<{ providers: string[]; models: string[] }> {
  const msgs = await db.messages.toArray()
  const providers = new Set<string>()
  const models = new Set<string>()
  for (const m of msgs) {
    if (m.providerId) providers.add(m.providerId)
    if (m.modelId) models.add(m.modelId)
  }
  return { providers: [...providers].sort(), models: [...models].sort() }
}

export interface ConversationDetail {
  conversation: ConversationRow
  messages: MessageRow[]
}

export async function getConversation(id: string): Promise<ConversationDetail | undefined> {
  return db.transaction('r', db.conversations, db.messages, async () => {
    const conversation = await db.conversations.get(id)
    if (!conversation) return undefined
    const byId = new Map((await db.messages.where('conversationId').equals(id).toArray()).map((m) => [m.id, m]))
    const ordered: MessageRow[] = []
    for (const mid of conversation.data.messageIds) {
      const m = byId.get(mid)
      if (m) { ordered.push(m); byId.delete(mid) }
    }
    const rest = [...byId.values()].sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0))
    return { conversation, messages: [...ordered, ...rest] }
  })
}

export async function updateConversationMeta(id: string, patch: { title?: string; isPinned?: boolean }) {
  await db.transaction('rw', db.conversations, db.meta, async () => {
    const c = await db.conversations.get(id)
    if (!c) return
    let changed = false
    if (patch.title !== undefined && patch.title !== c.title) {
      c.title = patch.title
      c.data.title = patch.title
      changed = true
      await appendChange('rename', id)
    }
    if (patch.isPinned !== undefined && patch.isPinned !== !!c.isPinned) {
      c.isPinned = patch.isPinned ? 1 : 0
      c.data.isPinned = patch.isPinned
      changed = true
      await appendChange(patch.isPinned ? 'pin' : 'unpin', id)
    }
    if (changed) {
      const t = nowIso()
      c.updatedAt = t
      c.data.updatedAt = t
    }
    await db.conversations.put(c)
  })
}

export async function deleteConversation(id: string) {
  // 只删会话与消息，绝不动资产：kelivo 的方括号引用格式（如
  // [image:/data/user/0/com.psyche.kelivo/app_flutter/upload/13799.jpg]、
  // [file:...|name|mime]）无法被 markdown 链接正则解析，按引用扫描来
  // 清理"孤儿"资产会误删真实上传文件，破坏导出的完整备份。删除会话
  // 时保留全部资产，多余文件只是 zip 里几个无害的条目。
  await db.transaction('rw', db.conversations, db.messages, db.meta, async () => {
    await db.messages.where('conversationId').equals(id).delete()
    await db.conversations.delete(id)
    await appendChange('deleteConversation', id)
  })
}

export async function editMessage(id: string, content: string) {
  await db.transaction('rw', db.messages, db.conversations, db.meta, async () => {
    const m = await db.messages.get(id)
    if (!m || m.content === content) return
    m.content = content
    m.data.content = content
    await db.messages.put(m)
    const conv = await db.conversations.get(m.conversationId)
    if (conv) {
      const t = nowIso()
      conv.updatedAt = t
      conv.data.updatedAt = t
      await db.conversations.put(conv)
    }
    await appendChange('editMessage', id)
  })
}

export async function deleteMessages(conversationId: string, ids: string[]) {
  if (ids.length === 0) return
  await db.transaction('rw', db.messages, db.conversations, db.meta, async () => {
    const live = await db.messages.where('id').anyOf(ids).and((m) => m.conversationId === conversationId).toArray()
    if (live.length === 0) return
    const liveIds = live.map((m) => m.id)
    await db.messages.bulkDelete(liveIds)
    const conv = await db.conversations.get(conversationId)
    if (conv) {
      const t = nowIso()
      conv.updatedAt = t
      conv.data.updatedAt = t
      await db.conversations.put(conv)
    }
    for (const id of liveIds) await appendChange('deleteMessage', id)
  })
}

export async function getChanges(): Promise<ChangesSummary> {
  const changes = ((await db.meta.get('changes'))?.value as ChangeEntry[] | undefined) ?? []
  const s: ChangesSummary = { renamed: 0, pinned: 0, unpinned: 0, editMessage: 0, deleteMessage: 0, deleteConversation: 0 }
  for (const c of changes) {
    if (c.type === 'rename') s.renamed++
    else if (c.type === 'pin') s.pinned++
    else if (c.type === 'unpin') s.unpinned++
    else if (c.type === 'editMessage') s.editMessage++
    else if (c.type === 'deleteMessage') s.deleteMessage++
    else if (c.type === 'deleteConversation') s.deleteConversation++
  }
  return s
}

export async function clearChanges() {
  await db.meta.put({ key: 'changes', value: [] })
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
  const total = chats.messages.length + chats.conversations.length + parsed.assets.length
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
    const rows: MessageRow[] = chats.messages.map((m) => ({
      id: m.id, conversationId: m.conversationId, role: m.role, content: m.content,
      timestamp: m.timestamp, modelId: m.modelId ?? null, providerId: m.providerId ?? null,
      totalTokens: m.totalTokens ?? null, data: m,
    }))
    for (let i = 0; i < rows.length; i += 500) {
      await db.messages.bulkPut(rows.slice(i, i + 500))
      done += Math.min(500, rows.length - i); onProgress?.(done, total)
    }
    await db.meta.bulkPut([
      { key: 'toolEvents', value: chats.toolEvents ?? {} },
      { key: 'geminiThoughtSigs', value: chats.geminiThoughtSigs ?? {} },
      { key: 'version', value: chats.version },
      { key: 'settings', value: parsed.settings ?? null },
      { key: 'imported', value: true },
      { key: 'importedAt', value: new Date().toISOString() },
    ])
    await db.assets.bulkPut(parsed.assets); done += parsed.assets.length; onProgress?.(done, total)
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
