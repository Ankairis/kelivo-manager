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
