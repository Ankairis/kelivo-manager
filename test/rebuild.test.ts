import { beforeEach, describe, expect, it } from 'vitest'
import { loadSampleFixture, db } from './test-utils'
import { rebuildChatsJson } from '../src/lib/kelivo/rebuild'
import { updateConversationMeta, deleteMessages, editMessage } from '../src/lib/db'
import type { ChatMessage } from '../src/lib/types'

beforeEach(async () => { await loadSampleFixture() })

describe('rebuildChatsJson', () => {
  it('无改动时与原始 chats.json 完全一致（逐字段 diff）', async () => {
    const rebuilt = await rebuildChatsJson()
    const original = JSON.parse(await import('node:fs').then((fs) =>
      fs.promises.readFile('test/fixtures/sample-chats.json', 'utf-8')))
    expect(rebuilt).toEqual(original)
  })

  it('重命名/置顶反映到重建结果', async () => {
    const conv = (await db.conversations.limit(1).first())!
    await updateConversationMeta(conv.id, { title: '改名了', isPinned: true })
    const rebuilt = await rebuildChatsJson()
    const out = rebuilt.conversations.find((c) => c.id === conv.id)!
    expect(out.title).toBe('改名了')
    expect(out.isPinned).toBe(true)
  })

  it('删除消息后 messageIds 剔除、其余顺序不变', async () => {
    const conv = (await db.conversations.limit(1).first())!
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
    const first = (await db.messages.limit(1).first())!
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

  it('messageIds 外的存活消息按时间序补到 messageIds 末尾', async () => {
    const conv = (await db.conversations.limit(1).first())!
    const orphan: ChatMessage = {
      id: 'extra-1', role: 'user', content: 'extra', timestamp: '2026-03-01T00:00:00',
      modelId: null, providerId: null, totalTokens: null, conversationId: conv.id,
      isStreaming: false, reasoningText: null, reasoningStartAt: null, reasoningFinishedAt: null,
      translation: null, reasoningSegmentsJson: null, groupId: null, version: 0,
      promptTokens: null, completionTokens: null, cachedTokens: null, durationMs: null,
    }
    await db.messages.put({
      id: 'extra-1', conversationId: conv.id, role: 'user', content: 'extra',
      timestamp: '2026-03-01T00:00:00', modelId: null, providerId: null, totalTokens: null,
      data: orphan,
    })
    const rebuilt = await rebuildChatsJson()
    const out = rebuilt.conversations.find((c) => c.id === conv.id)!
    expect(out.messageIds).toContain('extra-1')
    expect(out.messageIds[out.messageIds.length - 1]).toBe('extra-1')
    expect(rebuilt.messages.some((m) => m.id === 'extra-1')).toBe(true)
  })

  it('conversationId 无对应会话的消息仍保留（按 id 兜底）', async () => {
    const dangling: ChatMessage = {
      id: 'dangle-1', role: 'assistant', content: 'ghost', timestamp: '2026-02-01T00:00:00',
      conversationId: 'no-such-conv', modelId: null, providerId: null, totalTokens: null,
      isStreaming: false, reasoningText: null, reasoningStartAt: null, reasoningFinishedAt: null,
      translation: null, reasoningSegmentsJson: null, groupId: null, version: 0,
      promptTokens: null, completionTokens: null, cachedTokens: null, durationMs: null,
    }
    await db.messages.put({
      id: 'dangle-1', conversationId: 'no-such-conv', role: 'assistant', content: 'ghost',
      timestamp: '2026-02-01T00:00:00', modelId: null, providerId: null, totalTokens: null,
      data: dangling,
    })
    const rebuilt = await rebuildChatsJson()
    expect(rebuilt.messages.some((m) => m.id === 'dangle-1')).toBe(true)
  })

  it('meta 缺失时用默认值 version=1 / 空对象', async () => {
    await db.meta.clear()
    const rebuilt = await rebuildChatsJson()
    expect(rebuilt.version).toBe(1)
    expect(rebuilt.toolEvents).toEqual({})
    expect(rebuilt.geminiThoughtSigs).toEqual({})
  })
})
