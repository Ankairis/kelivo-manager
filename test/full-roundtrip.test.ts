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
    const assets = parsed.assets.map((a) => ({ key: a.key, type: a.type, blob: new Blob([new Uint8Array(a.bytes)]), size: a.bytes.byteLength }))
    await importBackup({ chats: parsed.chats, settings: parsed.settings, assets })

    const rebuilt = await rebuildChatsJson()
    expect(rebuilt).toEqual(original)

    const blob = await exportBackupZip()
    const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    const zipped = JSON.parse(strFromU8(entries['chats.json']))
    expect(zipped).toEqual(original)
  }, 60000)
})
