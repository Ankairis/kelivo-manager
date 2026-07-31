import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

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
mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, JSON.stringify(sample, null, 2), 'utf-8')
console.log(`fixture 写入 ${OUT}: ${convs.length} 会话 / ${messages.length} 消息`)
