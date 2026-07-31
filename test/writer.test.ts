import { beforeEach, describe, expect, it } from 'vitest'
import { Blob as NodeBlob } from 'node:buffer'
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
    const chats = JSON.parse(strFromU8(entries['chats.json']))
    expect(chats.version).toBe(1)
    expect(chats.conversations.length).toBe(await db.conversations.count())
    expect(chats.messages.length).toBe(await db.messages.count())
  })

  it('导出 zip 含 settings.json 和资产条目', async () => {
    await db.meta.put({ key: 'settings', value: { user_name: 'me' } })
    // jsdom Blob 经 structuredClone 会退化成空对象，assets 表 round-trip 用原生 Blob 存真实字节
    const nodeBlob = (s: string) => new NodeBlob([s]) as unknown as Blob
    await db.assets.bulkPut([
      { key: 'upload/a.jpg', type: 'upload', blob: nodeBlob('jpg'), size: 3 },
      { key: 'avatars/b.png', type: 'avatars', blob: nodeBlob('png'), size: 3 },
    ])
    const entries = unzipSync(new Uint8Array(await (await exportBackupZip()).arrayBuffer()))
    expect(JSON.parse(strFromU8(entries['settings.json'])).user_name).toBe('me')
    expect(strFromU8(entries['upload/a.jpg'])).toBe('jpg')
    expect(strFromU8(entries['avatars/b.png'])).toBe('png')
  })
})

describe('exportConversation', () => {
  it('导出 markdown 含标题和双方消息', async () => {
    const conv = (await db.conversations.limit(1).first())!
    const md = strFromU8(await exportConversation(conv.id, 'md'))
    expect(md).toContain(conv.title)
    expect(md).toContain('## ')
    expect(md).toContain('用户')
    expect(md).toContain('助手')
  })

  it('导出 json 结构完整', async () => {
    const conv = (await db.conversations.limit(1).first())!
    const j = JSON.parse(strFromU8(await exportConversation(conv.id, 'json')))
    expect(j.conversation.id).toBe(conv.id)
    expect(Array.isArray(j.messages)).toBe(true)
  })

  it('导出 html 为自包含页面', async () => {
    const conv = (await db.conversations.limit(1).first())!
    const html = strFromU8(await exportConversation(conv.id, 'html'))
    expect(html).toContain('<!doctype html>')
    expect(html).toContain('</html>')
  })

  it('导出不存在的会话报错', async () => {
    await expect(exportConversation('no-such-id', 'md')).rejects.toThrow('会话不存在')
  })

  it('html 导出对恶意内容转义', async () => {
    const conv = (await db.conversations.limit(1).first())!
    await db.transaction('rw', db.messages, async () => {
      const first = (await db.messages.where('conversationId').equals(conv.id).first())!
      await db.messages.put({ ...first, content: '<img src=x onerror=alert(1)>', data: { ...first.data, content: '<img src=x onerror=alert(1)>' } })
    })
    const html = strFromU8(await exportConversation(conv.id, 'html'))
    expect(html).not.toContain('<img src=x onerror=alert(1)>')
    expect(html).toContain('&lt;img')
  })
})
