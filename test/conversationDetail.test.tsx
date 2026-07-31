import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { loadSampleFixture, db } from './test-utils'
import ConversationDetail from '../src/ui/pages/ConversationDetail'

beforeEach(async () => { await loadSampleFixture() })

async function firstConvId() {
  const rows = await db.conversations.toArray()
  return rows.sort((a, b) => a.idx - b.idx)[0].id
}

function renderPage(id: string) {
  return render(
    <MemoryRouter initialEntries={[`/conversations/${id}`]}>
      <Routes>
        <Route path="/conversations/:id" element={<ConversationDetail />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ConversationDetail 详情页', () => {
  it('渲染会话标题和消息气泡', async () => {
    const id = await firstConvId()
    renderPage(id)
    expect(await screen.findByRole('heading', { name: /新对话/ })).toBeInTheDocument()
    expect(await screen.findByText(/用户询问示例问题/)).toBeInTheDocument()
    expect(screen.getAllByText('🧑 用户').length).toBeGreaterThan(0)
  })

  it('编辑消息后气泡显示新内容', async () => {
    const id = await firstConvId()
    renderPage(id)
    await screen.findByText(/用户询问示例问题/)

    await userEvent.click(screen.getAllByTitle('编辑')[0])
    const textarea = screen.getByRole('textbox')
    await userEvent.clear(textarea)
    await userEvent.type(textarea, '已编辑的消息内容')
    await userEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => {
      expect(screen.getByText(/已编辑的消息内容/)).toBeInTheDocument()
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    })
  })

  it('删除消息后气泡消失', async () => {
    const id = await firstConvId()
    renderPage(id)
    await screen.findByText(/用户询问示例问题/)

    await userEvent.click(screen.getAllByTitle('删除')[0])
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: '删除' }))

    await waitFor(() => {
      expect(screen.queryByText(/用户询问示例问题/)).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('批量删除消息', async () => {
    const id = await firstConvId()
    renderPage(id)
    await screen.findByText(/用户询问示例问题/)

    // 第一会话共 5 条消息 → 5 个 checkbox；点前两个
    const boxes = screen.getAllByRole('checkbox')
    expect(boxes).toHaveLength(5)
    await userEvent.click(boxes[0])
    await userEvent.click(boxes[1])
    expect(screen.getByText(/已选 2 条/i)).toBeTruthy()

    await userEvent.click(screen.getByRole('button', { name: '删除' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: '删除' }))

    await waitFor(() => {
      expect(screen.queryByText(/已选 2 条/i)).toBeNull()
      // 删掉 2 条后剩 3 条 → 3 个 checkbox
      expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    })
  })
})
