import type { ChatConversation, ChatMessage, ChatsJson } from '../types'
import { db, getMeta, type MessageRow } from '../db'

/**
 * 从 Dexie 库重建出与原始备份 chats.json 字节级一致的 ChatsJson。
 *
 * 保真要点：
 * 1. conversations 按 idx 排序 —— 即导入时的原始顺序；
 * 2. 每条会话的 messageIds 先剔除已删除消息（保持原顺序），再按 timestamp
 *    追加库中存在但不在 messageIds 里的消息（编辑产生的孤儿/新消息）；
 * 3. messages 数组顺序按「会话 idx → 会话内 messageIds 顺序」重建，与 kelivo
 *    自身序列化一致。不能直接用 db.messages.toArray()（IndexedDB 按主键 id
 *    排序，会打乱原始顺序，破坏无改动时的逐字节一致）。
 * 4. 顶层 version/toolEvents/geminiThoughtSigs 从 meta 原样带回。
 */
export async function rebuildChatsJson(): Promise<ChatsJson> {
  const [convRows, msgRows] = await Promise.all([db.conversations.toArray(), db.messages.toArray()])
  const liveMsgIds = new Set(msgRows.map((m) => m.id))
  const msgById = new Map(msgRows.map((m) => [m.id, m]))
  const byConv = new Map<string, MessageRow[]>()
  for (const m of msgRows) {
    const list = byConv.get(m.conversationId) ?? []
    list.push(m)
    byConv.set(m.conversationId, list)
  }

  const conversations: ChatConversation[] = []
  const messages: ChatMessage[] = []
  const used = new Set<string>()

  const convs = convRows.slice().sort((a, b) => a.idx - b.idx)
  for (const c of convs) {
    const ids = (c.data.messageIds ?? []).filter((x) => liveMsgIds.has(x))
    const known = new Set(ids)
    const extra = (byConv.get(c.id) ?? [])
      .filter((m) => !known.has(m.id))
      .sort((a, b) => (a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0))
    conversations.push({ ...c.data, messageIds: [...ids, ...extra.map((m) => m.id)] })

    for (const id of ids) {
      const m = msgById.get(id)
      if (m && !used.has(m.id)) {
        messages.push(m.data)
        used.add(m.id)
      }
    }
    for (const m of extra) {
      if (!used.has(m.id)) {
        messages.push(m.data)
        used.add(m.id)
      }
    }
  }

  // 兜底：不属于任何会话的消息（异常数据）按 id 排序追加，确保不丢数据
  const orphans = msgRows
    .filter((m) => !used.has(m.id))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
  for (const m of orphans) {
    messages.push(m.data)
    used.add(m.id)
  }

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
