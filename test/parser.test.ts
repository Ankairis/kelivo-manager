import { describe, it, expect } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { parseBackupZip } from '../src/lib/kelivo/parser'

function toFile(name: string, data: Uint8Array): File {
  return new File([new Uint8Array(data)], name)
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

  it('chats.json 损坏时报错', async () => {
    const zip = zipSync({ 'chats.json': strToU8('{not valid json') })
    await expect(parseBackupZip(toFile('badjson.zip', zip))).rejects.toThrow('解析失败')
  })

  it('chats.json 结构非法时报错', async () => {
    const zip = zipSync({ 'chats.json': strToU8('{"version":1}') })
    await expect(parseBackupZip(toFile('badshape.zip', zip))).rejects.toThrow('结构非法')
  })

  it('zip 文件损坏时报错', async () => {
    await expect(
      parseBackupZip(toFile('corrupt.zip', strToU8('this is definitely not a zip file'))),
    ).rejects.toThrow('解压失败')
  })
})
