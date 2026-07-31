import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { strToU8, zipSync } from 'fflate'
import { resetDB, db, updateConversationMeta } from '../src/lib/db'
import { loadSampleFixture } from './test-utils'
import Transfer from '../src/ui/pages/Transfer'

const chatJson = JSON.stringify({
  version: 1,
  conversations: [{ id: 'c1', title: '导入测试', messageIds: ['m1'] }],
  messages: [{ id: 'm1', role: 'user', content: 'hello', timestamp: '2026-01-01T00:00:00', conversationId: 'c1' }],
  toolEvents: {}, geminiThoughtSigs: {},
})

function makeZipFile(): File {
  const zip = zipSync({ 'chats.json': strToU8(chatJson), 'settings.json': strToU8('{"user_name":"x"}') })
  return new File([zip], 'kelivo_backup.zip', { type: 'application/zip' })
}

beforeEach(async () => { await resetDB() })

describe('Transfer', () => {
  it('导入 zip 后显示完成报告', async () => {
    render(<Transfer />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    await userEvent.upload(input, makeZipFile())
    await waitFor(() => expect(screen.getByText(/导入完成/i)).toBeTruthy())
  })
  it('无数据时点导出给出提示', async () => {
    render(<Transfer />)
    await userEvent.click(screen.getByRole('button', { name: /导出备份/i }))
    await waitFor(() => expect(screen.getByText(/还没有数据/i)).toBeTruthy())
  })
  it('导入损坏文件显示友好错误', async () => {
    render(<Transfer />)
    const input = document.querySelector('input[type=file]') as HTMLInputElement
    await userEvent.upload(input, new File(['not a zip at all'], 'bad.zip', { type: 'application/zip' }))
    await waitFor(() => expect(screen.getByText(/解压失败/i)).toBeTruthy())
  })
  it('显示整理改动摘要', async () => {
    await loadSampleFixture()
    // 造一个改动（摘要只在挂载时拉取，须先改动再渲染）
    const conv = (await db.conversations.toArray())[0]
    await updateConversationMeta(conv.id, { title: '改动测试' })
    render(<Transfer />)
    await waitFor(() => expect(screen.getByText(/重命名 1 个会话/i)).toBeTruthy())
  })
})
