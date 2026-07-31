import { strToU8, zipSync } from 'fflate'
import { rebuildChatsJson } from './rebuild'
import { db, getConversation, getMeta } from '../db'

export async function exportBackupZip(): Promise<Blob> {
  const chats = await rebuildChatsJson()
  const settings = await getMeta<unknown>('settings')
  const assets = await db.assets.toArray()

  const files: Record<string, Uint8Array> = {
    'chats.json': strToU8(JSON.stringify(chats, null, 2)),
  }
  if (settings !== undefined && settings !== null) files['settings.json'] = strToU8(JSON.stringify(settings, null, 2))
  for (const a of assets) {
    if (a.key === 'chats.json' || a.key === 'settings.json') continue
    files[a.key] = new Uint8Array(await a.blob.arrayBuffer())
  }

  const zip = zipSync(files, { level: 6 })
  return new Blob([zip], { type: 'application/zip' })
}

export async function exportConversation(
  id: string,
  format: 'md' | 'json' | 'html',
): Promise<Uint8Array> {
  const conv = await db.conversations.get(id)
  if (!conv) throw new Error('会话不存在')
  const detail = await getConversation(id)
  const msgs = detail?.messages ?? []

  if (format === 'json') {
    const exportedIds = new Set(msgs.map((m) => m.id))
    const data = {
      conversation: { ...conv.data, messageIds: conv.data.messageIds.filter((id) => exportedIds.has(id)) },
      messages: msgs.map((m) => m.data),
      exportedAt: new Date().toISOString(),
    }
    return strToU8(JSON.stringify(data, null, 2))
  }

  if (format === 'md') {
    const lines: string[] = [`# ${conv.title}`, '', ...msgs.map(msgToMarkdown)]
    return strToU8(lines.join('\n'))
  }

  // html：自包含，简单暗色样式
  const title = escHtml(conv.title)
  const bubbles = msgs.map((m) => {
    const role = m.role === 'user' ? '用户' : '助手'
    const cls = m.role === 'user' ? 'user' : 'assistant'
    const meta = [m.modelId, m.providerId].filter((x): x is string => Boolean(x)).map(escHtml).join(' · ')
    const esc = escHtml(m.content)
    const reason = m.data.reasoningText
      ? `<details><summary>思考过程</summary><pre>${escHtml(m.data.reasoningText)}</pre></details>`
      : ''
    return `<div class="msg ${cls}"><div class="meta">${role}${meta ? ' · ' + meta : ''}</div>${reason}<div class="body"><pre>${esc}</pre></div></div>`
  }).join('\n')

  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${title}</title>
<style>
body{background:#0f172a;color:#e2e8f0;font-family:system-ui,sans-serif;max-width:760px;margin:0 auto;padding:24px}
h1{font-size:20px}.msg{margin:12px 0;padding:12px;border-radius:10px;background:#1e293b}
.msg.user{background:#1d4ed8}.meta{font-size:12px;color:#94a3b8;margin-bottom:6px}
.body pre{white-space:pre-wrap;word-break:break-word;margin:0;font-family:inherit}
details{margin:8px 0;font-size:13px}details pre{background:#0b1120;padding:8px;border-radius:6px;color:#94a3b8;white-space:pre-wrap}
</style></head><body><h1>${title}</h1>${bubbles}</body></html>`
  return strToU8(html)
}

function msgToMarkdown(m: { role: string; content: string; timestamp: string; modelId: string | null; providerId: string | null; data: { reasoningText: string | null } }): string {
  const who = m.role === 'user' ? '🧑 用户' : '🤖 助手'
  const meta = [m.timestamp.slice(0, 19).replace('T', ' '), m.modelId, m.providerId].filter(Boolean).join(' | ')
  const reason = m.data.reasoningText ? `\n\n<details>\n<summary>思考过程</summary>\n\n${m.data.reasoningText}\n</details>` : ''
  return `## ${who}（${meta}）\n\n${m.content}${reason}`
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
