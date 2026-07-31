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
  if (!data || typeof data !== 'object') {
    throw new Error('chats.json 结构非法：缺少 conversations/messages')
  }
  const chats = data as ChatsJson
  if (chats.version !== 1) throw new Error(`不支持备份版本(version: ${chats.version})，仅支持 1`)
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
  let settings: unknown = null
  if (settingsEntry) {
    try {
      settings = JSON.parse(strFromU8(settingsEntry))
    } catch {
      console.warn('settings.json 解析失败，已忽略（导出将不含 settings.json）')
    }
  }

  const assets: ParsedAsset[] = []
  for (const [path, bytes] of Object.entries(entries)) {
    const top = path.split('/')[0]
    if (ASSET_DIRS.includes(top) && bytes.byteLength > 0) {
      assets.push({ key: path, type: top, name: path.split('/').slice(1).join('/'), bytes })
    }
  }

  return { chats, settings, assets }
}
