import { beforeEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { loadSampleFixture, db } from './test-utils'
import { getConversation, queryConversations, getFacets, editMessage, deleteMessages, deleteConversation, importBackup, updateConversationMeta, getChanges, clearChanges } from '../src/lib/db'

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
    const first = (await db.messages.limit(1).first())!
    await editMessage(first.id, '新内容')
    const row = await db.messages.get(first.id)
    expect(row!.content).toBe('新内容')
    expect(row!.data.content).toBe('新内容')
  })

  it('deleteMessages 物理删除并保持会话 messageIds 原始', async () => {
    const first = (await db.messages.limit(1).first())!
    await deleteMessages(first.conversationId, [first.id])
    expect(await db.messages.get(first.id)).toBeUndefined()
    const conv = await db.conversations.get(first.conversationId)
    expect(conv!.data.messageIds).toContain(first.id) // 原始数组不动，rebuild 时过滤
  })

  it('getConversation 返回会话+按 messageIds 排序的消息', async () => {
    const conv = (await db.conversations.limit(1).first())!
    const detail = await getConversation(conv.id)
    expect(detail!.messages.length).toBeGreaterThan(0)
    expect(detail!.messages[0].id).toBe(conv.data.messageIds[0])
  })

  it('deleteConversation 保留全部资产（kelivo 方括号引用格式不误删）', async () => {
    const conv = (await db.conversations.limit(1).first())!
    await db.assets.bulkPut([
      { key: 'upload/13799.jpg', type: 'upload', blob: new Blob(['jpg']), size: 3 },
      { key: 'avatars/assistant.png', type: 'avatars', blob: new Blob(['png']), size: 3 },
      { key: 'images/background.jpg', type: 'images', blob: new Blob(['bg']), size: 2 },
    ])
    // 真实 kelivo 引用格式：方括号 image:/file:，非 markdown 链接
    const msg = (await db.messages.where('conversationId').equals(conv.id).toArray())[0]
    await db.messages.put({ ...msg, content: '看看 [image:/data/user/0/com.psyche.kelivo/app_flutter/upload/13799.jpg] 和 [file:/data/user/0/com.psyche.kelivo/app_flutter/upload/a.txt|名.txt|text/plain]' })
    await deleteConversation(conv.id)
    expect(await db.assets.count()).toBe(3) // 一个都不该被删
  })

  it('updateConversationMeta 同步 title/isPinned 到 data', async () => {
    const conv = (await db.conversations.limit(1).first())!
    await updateConversationMeta(conv.id, { title: '新标题', isPinned: true })
    const row = (await db.conversations.get(conv.id))!
    expect(row.title).toBe('新标题')
    expect(row.data.title).toBe('新标题')
    expect(row.isPinned).toBe(1)
    expect(row.data.isPinned).toBe(true)
  })

  it('importBackup 清空旧库并写入 meta/progress', async () => {
    const chats = JSON.parse(readFileSync('test/fixtures/sample-chats.json', 'utf-8'))
    const progress: number[] = []
    await importBackup(
      { chats, settings: { user_name: 'me' }, assets: [{ key: 'upload/a.jpg', type: 'upload', blob: new Blob(['x']), size: 1 }] },
      (done, total) => progress.push(Math.round((done / total) * 100)),
    )
    expect(progress[progress.length - 1]).toBe(100)
    expect(await db.meta.get('settings')).toMatchObject({ value: { user_name: 'me' } })
    expect(await db.meta.get('imported')).toMatchObject({ value: true })
    expect(await db.assets.count()).toBe(1)
  })

  it('全文搜索命中消息内容', async () => {
    const rows = await queryConversations({ search: 'antml' })
    expect(rows.length).toBeGreaterThan(0)
    // 标题均不含 antml，命中必然来自消息内容全文搜索
    for (const r of rows) expect(r.title.toLowerCase()).not.toContain('antml')
    for (const r of rows) {
      const msgs = await db.messages.where('conversationId').equals(r.id).toArray()
      expect(msgs.some((m) => m.content.toLowerCase().includes('antml'))).toBe(true)
    }
  })

  it('提供商过滤', async () => {
    const rows = await queryConversations({ provider: 'DeepSeek' })
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(r.providers).toContain('DeepSeek')
  })

  it('模型过滤', async () => {
    const rows = await queryConversations({ model: 'deepseek-v4-flash' })
    expect(rows.length).toBeGreaterThan(0)
    for (const r of rows) expect(r.models).toContain('deepseek-v4-flash')
  })

  it('日期范围过滤', async () => {
    const conv = (await db.conversations.toArray())[0]
    const day = conv.updatedAt.slice(0, 10)
    const start = `${day}T00:00:00`
    const end = `${day}T23:59:59`
    const rows = await queryConversations({ start, end })
    // 行内的 updatedAt 必须落在 [start, end] 内，且当天会话必须在内
    for (const r of rows) expect(r.updatedAt >= start && r.updatedAt <= end).toBe(true)
    expect(rows.some((r) => r.id === conv.id)).toBe(true)
    // 空档日必须全部排除（回归：过滤不生效时会返回所有行）
    const emptyDay = `${day.slice(0, 8)}01`
    const empty = await queryConversations({ start: `${emptyDay}T00:00:00`, end: `${emptyDay}T23:59:59` })
    expect(empty.length).toBe(0)
  })

  it('getFacets 返回去重列表', async () => {
    const f = await getFacets()
    expect(f.providers.length).toBeGreaterThan(0)
    expect(f.models.length).toBeGreaterThan(0)
    expect(new Set(f.providers).size).toBe(f.providers.length)
    expect(new Set(f.models).size).toBe(f.models.length)
  })

  it('updateConversationMeta 记录改动并 bump updatedAt', async () => {
    const conv = (await db.conversations.toArray())[0]
    // 拨回一个明确早于当前时钟的时间点：fixture 的 updatedAt 是本地时间字面量，
    // 与 nowIso()（UTC 字符串）直接比较会随机器时钟/时区变化而不稳定
    conv.updatedAt = '2000-01-01T00:00:00.000'
    conv.data.updatedAt = '2000-01-01T00:00:00.000'
    await db.conversations.put(conv)
    const before = conv.updatedAt
    await new Promise((r) => setTimeout(r, 5)) // 确保时间前进
    await updateConversationMeta(conv.id, { title: '改名', isPinned: true })
    const row = (await db.conversations.get(conv.id))!
    expect(row.updatedAt > before).toBe(true)
    expect(row.data.updatedAt > before).toBe(true)
    const s = await getChanges()
    expect(s.renamed).toBe(1)
    expect(s.pinned).toBe(1)
  })

  it('无实际变更不记录', async () => {
    const conv = (await db.conversations.toArray())[0]
    await updateConversationMeta(conv.id, { title: conv.title, isPinned: !!conv.isPinned })
    const s = await getChanges()
    expect(s.renamed).toBe(0)
    expect(s.pinned).toBe(0)
  })

  it('编辑/删除消息记录改动', async () => {
    const conv = (await db.conversations.toArray())[0]
    const msgs = await db.messages.where('conversationId').equals(conv.id).toArray()
    await editMessage(msgs[0].id, '改过')
    await deleteMessages(conv.id, [msgs[1].id])
    const s = await getChanges()
    expect(s.editMessage).toBe(1)
    expect(s.deleteMessage).toBe(1)
  })

  it('clearChanges 清空改动', async () => {
    const conv = (await db.conversations.toArray())[0]
    await updateConversationMeta(conv.id, { title: 'x' })
    await clearChanges()
    const s = await getChanges()
    expect(s.renamed).toBe(0)
  })

  it('删除会话记录 deleteConversation 改动', async () => {
    const conv = (await db.conversations.toArray())[0]
    await deleteConversation(conv.id)
    const s = await getChanges()
    expect(s.deleteConversation).toBe(1)
  })

  it('编辑/删除消息 bump 会话 updatedAt', async () => {
    const conv = (await db.conversations.toArray())[0]
    const msgs = await db.messages.where('conversationId').equals(conv.id).toArray()
    // 抹平时间保证可比较
    await db.conversations.put({ ...conv, updatedAt: '2000-01-01T00:00:00.000000', data: { ...conv.data, updatedAt: '2000-01-01T00:00:00.000000' } })
    await editMessage(msgs[0].id, '编辑过')
    let row = (await db.conversations.get(conv.id))!
    expect(row.updatedAt > '2000-01-01T00:00:00.000000').toBe(true)
    await db.conversations.put({ ...row, updatedAt: '2000-01-01T00:00:00.000000', data: { ...row.data, updatedAt: '2000-01-01T00:00:00.000000' } })
    await deleteMessages(conv.id, [msgs[1].id])
    row = (await db.conversations.get(conv.id))!
    expect(row.updatedAt > '2000-01-01T00:00:00.000000').toBe(true)
  })

  it('重命名后会话排到列表顶部', async () => {
    const conv = (await db.conversations.toArray())[0]
    await db.conversations.put({ ...conv, updatedAt: '2000-01-01T00:00:00.000000', data: { ...conv.data, updatedAt: '2000-01-01T00:00:00.000000' } })
    await updateConversationMeta(conv.id, { title: '最近改名' })
    const rows = await queryConversations({})
    expect(rows[0].id).toBe(conv.id)
    expect(rows[0].title).toBe('最近改名')
  })
})
