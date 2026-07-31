import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteConversation, getFacets, queryConversations, updateConversationMeta, type ConversationFilters, type ConversationListItem } from '../../lib/db'
import { exportConversation } from '../../lib/kelivo/writer'
import { zipSync } from 'fflate'
import ConfirmDialog from '../components/ConfirmDialog'

export default function Conversations() {
  const [rows, setRows] = useState<ConversationListItem[]>([])
  const [search, setSearch] = useState('')
  const [provider, setProvider] = useState('')
  const [model, setModel] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [facets, setFacets] = useState<{ providers: string[]; models: string[] }>({ providers: [], models: [] })
  const [pinnedOnly, setPinnedOnly] = useState(false)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [renaming, setRenaming] = useState<ConversationListItem | null>(null)
  const [renamedTitle, setRenamedTitle] = useState('')
  const [confirmDel, setConfirmDel] = useState<{ ids: string[]; count: number } | null>(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  // date 输入给 'YYYY-MM-DD'，而 updatedAt 是全量 ISO；start 补 00:00:00、end 补
  // T24:00:00（词法上大于当天任意 23:59:59.xxx 时间戳），整天才被包含
  const filters: ConversationFilters = useMemo(
    () => ({
      search,
      pinned: pinnedOnly || undefined,
      provider: provider || undefined,
      model: model || undefined,
      start: start ? `${start}T00:00:00` : undefined,
      end: end ? `${end}T24:00:00` : undefined,
    }),
    [search, pinnedOnly, provider, model, start, end],
  )

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const seqRef = useRef(0)

  async function load() {
    const seq = ++seqRef.current
    setLoading(true)
    try {
      const [list, f] = await Promise.all([queryConversations(filters), getFacets()])
      if (seq === seqRef.current) {
        setRows(list)
        setFacets(f)
        const visible = new Set(list.map((r) => r.id))
        setSelected((prev) => new Set([...prev].filter((id) => visible.has(id))))
      }
    } finally {
      if (seq === seqRef.current) setLoading(false)
    }
  }

  // 首屏立即加载
  useEffect(() => { void load() }, [])

  // 筛选变化时防抖 250ms，避免每次击键全量扫消息表；顺序令牌防旧响应覆盖新结果
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => { void load() }, 250)
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current) }
  }, [filters])

  useEffect(() => {
    if (!renaming) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setRenaming(null) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [renaming])

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  async function doRename() {
    if (!renaming) return
    await updateConversationMeta(renaming.id, { title: renamedTitle.trim() || renaming.title })
    setRenaming(null)
    await load()
  }

  async function doDelete() {
    if (!confirmDel) return
    for (const id of confirmDel.ids) await deleteConversation(id)
    setConfirmDel(null); setSelected(new Set())
    await load()
  }

  async function onExportOne(id: string, format: 'md' | 'json' | 'html') {
    const bytes = await exportConversation(id, format)
    const blob = new Blob([new Uint8Array(bytes)])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const conv = rows.find((r) => r.id === id)
    const base = (conv?.title || id).replace(/[\\/:*?"<>|]/g, '_')
    a.download = `${base}.${format === 'md' ? 'md' : format}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  async function onBatchExport() {
    if (selected.size === 0) return
    const files: Record<string, Uint8Array> = {}
    const used = new Set<string>()
    for (const id of selected) {
      const row = rows.find((r) => r.id === id)
      let base = (row?.title || id).replace(/[\\/:*?"<>|]/g, '_')
      let name = `${base}.md`
      let n = 2
      while (used.has(name)) { name = `${base}_${n++}.md` }  // 同名标题去重
      used.add(name)
      files[name] = await exportConversation(id, 'md')
    }
    const zip = zipSync(files)
    const blob = new Blob([zip], { type: 'application/zip' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `kelivo_export_${new Date().toISOString().slice(0, 10)}.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const allChecked = rows.length > 0 && rows.every((r) => selected.has(r.id))

  return (
    <div className="page">
      <div className="list-toolbar">
        <input className="search" placeholder="搜索标题或内容…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="search" aria-label="提供商" value={provider} onChange={(e) => setProvider(e.target.value)}>
          <option value="">全部提供商</option>
          {facets.providers.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <select className="search" aria-label="模型" value={model} onChange={(e) => setModel(e.target.value)}>
          <option value="">全部模型</option>
          {facets.models.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <input type="date" className="search" value={start} onChange={(e) => setStart(e.target.value)} title="开始日期" />
        <span className="checkbox">—</span>
        <input type="date" className="search" value={end} onChange={(e) => setEnd(e.target.value)} title="结束日期" />
        <label className="checkbox"><input type="checkbox" checked={pinnedOnly} onChange={(e) => setPinnedOnly(e.target.checked)} /> 仅置顶</label>
        {selected.size > 0 && (
          <div className="bulk">
            <span>已选 {selected.size}</span>
            <button className="btn" onClick={() => void onBatchExport()}>批量导出</button>
            <button className="btn btn-danger" onClick={() => setConfirmDel({ ids: [...selected], count: selected.size })}>删除</button>
            <button className="btn" onClick={() => setSelected(new Set())}>取消</button>
          </div>
        )}
      </div>

      <div className="conv-list">
        <div className="conv-row conv-head">
          <input type="checkbox" checked={allChecked} onChange={(e) => setSelected(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} />
          <span className="col-title">标题</span>
          <span className="col-time">更新时间</span>
          <span className="col-num">消息</span>
          <span className="col-num">Token</span>
          <span className="col-actions" />
        </div>
        {loading ? <div className="empty">加载中…</div> :
          rows.length === 0 ? <div className="empty">没有会话。去「导入导出」导入备份。</div> :
          rows.map((r) => (
            <div className="conv-row" key={r.id}>
              <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
              <span className="col-title">
                <button className="title-link" onClick={() => navigate(`/conversations/${r.id}`)}>{r.title}</button>
                {r.isPinned && <span className="pin">📌</span>}
                {r.models.slice(0, 2).map((m) => <span key={m} className="model-chip">{m}</span>)}
              </span>
              <span className="col-time">{r.updatedAt.slice(0, 16).replace('T', ' ')}</span>
              <span className="col-num">{r.messageCount}</span>
              <span className="col-num">{r.totalTokens > 0 ? r.totalTokens.toLocaleString() : '—'}</span>
              <span className="col-actions">
                <button className="icon-btn" title="重命名" onClick={() => { setRenaming(r); setRenamedTitle(r.title) }}>✏️</button>
                <button className="icon-btn" title={r.isPinned ? '取消置顶' : '置顶'} onClick={async () => { await updateConversationMeta(r.id, { isPinned: !r.isPinned }); await load() }}>{r.isPinned ? '📌' : '📍'}</button>
                <button className="icon-btn" title="导出" onClick={() => void onExportOne(r.id, 'md')}>⬇️</button>
                <button className="icon-btn danger" title="删除" onClick={() => setConfirmDel({ ids: [r.id], count: 1 })}>🗑️</button>
              </span>
            </div>
          ))}
      </div>

      {renaming && (
        <div className="overlay" onClick={() => setRenaming(null)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="重命名会话" onClick={(e) => e.stopPropagation()}>
            <h3>重命名会话</h3>
            <input className="search" value={renamedTitle} autoFocus onChange={(e) => setRenamedTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doRename()} />
            <div className="dialog-actions">
              <button className="btn" onClick={() => setRenaming(null)}>取消</button>
              <button className="btn btn-primary" onClick={() => void doRename()}>保存</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!confirmDel}
        title={`删除 ${confirmDel?.count ?? 0} 个会话`}
        message="会话及其全部消息将从本机库删除。原始备份仍在，可重新导入。"
        confirmText="删除"
        danger
        onConfirm={() => void doDelete()}
        onCancel={() => setConfirmDel(null)}
      />
    </div>
  )
}
