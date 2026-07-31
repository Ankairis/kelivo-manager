import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { unzipSync } from 'fflate'
import { loadSampleFixture } from './test-utils'
import { getFacets } from '../src/lib/db'
import Conversations from '../src/ui/pages/Conversations'

beforeEach(async () => { await loadSampleFixture() })

function renderPage() {
  return render(<MemoryRouter><Conversations /></MemoryRouter>)
}

// 等待首屏会话列表加载完成（fixture 中有两条「新对话」）
async function waitForRows() {
  await screen.findAllByRole('button', { name: '新对话' })
}

describe('Conversations 列表页', () => {
  it('渲染所有会话标题', async () => {
    renderPage()
    await waitForRows()
    expect(screen.getAllByRole('button', { name: '新对话' })).toHaveLength(2)
    expect(screen.getByRole('button', { name: '网络连通测试' })).toBeInTheDocument()
  })

  it('搜索过滤出匹配的会话', async () => {
    renderPage()
    await waitForRows()
    const input = screen.getByPlaceholderText('搜索标题或内容…')
    await userEvent.type(input, '网络连通')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '网络连通测试' })).toBeInTheDocument()
      expect(screen.queryAllByRole('button', { name: '新对话' })).toHaveLength(0)
    })
  })

  it('提供商下拉过滤列表', async () => {
    renderPage()
    await waitForRows()
    // 等 facets 异步加载出选项
    await screen.findByRole('option', { name: 'DeepSeek' })
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '提供商' }), 'DeepSeek')
    await waitFor(() => {
      // DeepSeek 只用于两条「新对话」，网络连通测试用的 OpenAI - opkaa 应消失
      expect(screen.getAllByRole('button', { name: '新对话' })).toHaveLength(2)
      expect(screen.queryByRole('button', { name: '网络连通测试' })).not.toBeInTheDocument()
    })
    // 恢复全部
    await userEvent.selectOptions(screen.getByRole('combobox', { name: '提供商' }), '')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '网络连通测试' })).toBeInTheDocument()
    })
  })

  it('下拉选项来自 getFacets 去重结果', async () => {
    renderPage()
    await waitForRows()
    const facets = await getFacets()
    const combobox = screen.getByRole('combobox', { name: '提供商' })
    const options = within(combobox).getAllByRole('option').map((o) => o.textContent)
    for (const p of facets.providers) expect(options).toContain(p)
    expect(new Set(options).size).toBe(options.length)
  })

  it('重命名会话', async () => {
    renderPage()
    await waitForRows()
    await userEvent.click(screen.getAllByTitle('重命名')[0])
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByRole('textbox')
    await userEvent.clear(input)
    await userEvent.type(input, '改后标题')
    await userEvent.keyboard('{Enter}')
    await waitFor(() => {
      expect(screen.getByRole('button', { name: '改后标题' })).toBeInTheDocument()
      expect(screen.getAllByRole('button', { name: '新对话' })).toHaveLength(1)
    })
  })

  it('选中后出现批量导出按钮', async () => {
    renderPage()
    await waitForRows()
    const boxes = screen.getAllByRole('checkbox')
    await userEvent.click(boxes[2])  // 第一个数据行 checkbox（[0]仅置顶 [1]表头 [2..]数据行）
    expect(screen.getByRole('button', { name: '批量导出' })).toBeTruthy()
  })

  it('批量导出生成 zip 含各会话 md', async () => {
    const created: Blob[] = []
    const origCreate = URL.createObjectURL
    URL.createObjectURL = ((b: Blob) => { created.push(b); return 'blob:test' }) as typeof URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    URL.revokeObjectURL = () => {}
    try {
      renderPage()
      await waitForRows()
      const boxes = screen.getAllByRole('checkbox')
      await userEvent.click(boxes[2])  // 第一个数据行 checkbox（[0]仅置顶 [1]表头 [2..]数据行）
      await userEvent.click(screen.getByRole('button', { name: '批量导出' }))
      await waitFor(() => expect(created.length).toBe(1))
      const entries = unzipSync(new Uint8Array(await created[0].arrayBuffer()))
      const names = Object.keys(entries)
      expect(names.length).toBe(1)
      expect(names[0]).toMatch(/\.md$/)
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })

  it('批量删除会话', async () => {
    renderPage()
    await waitForRows()
    const checkboxes = screen.getAllByRole('checkbox')
    // [0] 仅置顶, [1] 表头全选, [2..4] 三行数据
    expect(checkboxes).toHaveLength(5)
    await userEvent.click(checkboxes[2])
    expect(screen.getByText('已选 1')).toBeInTheDocument()
    const bulkBar = screen.getByText('已选 1').closest('.bulk') as HTMLElement
    await userEvent.click(within(bulkBar).getByRole('button', { name: '删除' }))
    const dialog = await screen.findByRole('dialog')
    await userEvent.click(within(dialog).getByRole('button', { name: '删除' }))
    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: '新对话' })).toHaveLength(1)
      expect(screen.getByRole('button', { name: '网络连通测试' })).toBeInTheDocument()
      expect(screen.queryByText(/已选/)).not.toBeInTheDocument()
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
