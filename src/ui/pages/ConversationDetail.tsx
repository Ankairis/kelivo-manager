import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { deleteConversation, deleteMessages, editMessage, getConversation, updateConversationMeta, type ConversationRow, type MessageRow } from '../../lib/db'
import { exportConversation } from '../../lib/kelivo/writer'
import MessageBubble from '../components/MessageBubble'
import ConfirmDialog from '../components/ConfirmDialog'

export default function ConversationDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [conv, setConv] = useState<ConversationRow | null>(null)
  const [msgs, setMsgs] = useState<MessageRow[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [confirmBulkDel, setConfirmBulkDel] = useState(false)
  const [confirmDelMsg, setConfirmDelMsg] = useState<string | null>(null)
  const [confirmDelConv, setConfirmDelConv] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState('')
  const [exportMenu, setExportMenu] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!id) return
    setLoading(true); setError(null)
    try {
      const d = await getConversation(id)
      if (d) { setConv(d.conversation); setMsgs(d.messages) }
    } catch (e) {
      setError(e instanceof Error ? e.message : '加载失败')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { void load() }, [load])

  // 切换会话时清空消息多选
  useEffect(() => { setSelectedIds(new Set()) }, [id])

  function toggleSelect(msgId: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(msgId)) next.delete(msgId); else next.add(msgId)
      return next
    })
  }

  async function doBulkDelete() {
    if (!id || selectedIds.size === 0) return
    await deleteMessages(id, [...selectedIds])
    setConfirmBulkDel(false)
    setSelectedIds(new Set())
    await load()
  }

  async function saveEdit(msgId: string, content: string) {
    await editMessage(msgId, content)
    setEditingId(null)
    await load()
  }

  async function doDeleteMsg() {
    if (!confirmDelMsg || !id) return
    await deleteMessages(id, [confirmDelMsg])
    setConfirmDelMsg(null)
    await load()
  }

  async function doDeleteConv() {
    if (!id) return
    await deleteConversation(id)
    navigate('/conversations')
  }

  async function doRename() {
    if (!id) return
    await updateConversationMeta(id, { title: title.trim() || conv!.title })
    setRenaming(false)
    await load()
  }

  async function onExport(format: 'md' | 'json' | 'html') {
    if (!id) return
    const bytes = await exportConversation(id, format)
    const blob = new Blob([new Uint8Array(bytes)])
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${(conv?.title || id).replace(/[\\/:*?"<>|]/g, '_')}.${format}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    setExportMenu(false)
  }

  useEffect(() => {
    if (!exportMenu) return
    const close = () => setExportMenu(false)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExportMenu(false) }
    window.addEventListener('click', close)
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('click', close); window.removeEventListener('keydown', onKey) }
  }, [exportMenu])

  if (loading) return <div className="empty">加载中…</div>
  if (error) return <div className="empty">{error}<br/><button className="btn" onClick={() => navigate('/conversations')}>返回</button></div>
  if (!conv) return <div className="empty">会话不存在或已被删除。<button className="btn" onClick={() => navigate('/conversations')}>返回</button></div>

  return (
    <div className="page">
      <div className="detail-head">
        <button className="btn" onClick={() => navigate('/conversations')}>← 返回</button>
        <h2 className="detail-title" title="点击重命名" onClick={() => { setTitle(conv.title); setRenaming(true) }}>{conv.title}{conv.isPinned ? ' 📌' : ''}</h2>
        <span className="detail-sub">{msgs.length} 条消息</span>
        <span className="detail-ops">
          <button className="btn" onClick={(e) => { e.stopPropagation(); setExportMenu(!exportMenu) }}>导出</button>
          {exportMenu && (
            <span className="menu">
              <button onClick={() => void onExport('md')}>Markdown</button>
              <button onClick={() => void onExport('json')}>JSON</button>
              <button onClick={() => void onExport('html')}>HTML</button>
            </span>
          )}
          <button className="btn btn-danger" onClick={() => setConfirmDelConv(true)}>删除会话</button>
        </span>
      </div>

      {selectedIds.size > 0 && (
        <div className="bulk" style={{ marginBottom: 12 }}>
          <span>已选 {selectedIds.size} 条</span>
          <button className="btn btn-danger" onClick={() => setConfirmBulkDel(true)}>删除</button>
          <button className="btn" onClick={() => setSelectedIds(new Set())}>取消</button>
        </div>
      )}

      <div className="chat">
        {msgs.length === 0 ? <div className="empty">这个会话没有消息</div> :
          msgs.map((m) => (
            <MessageBubble key={m.id} msg={m} editing={editingId === m.id}
              onEdit={setEditingId} onDelete={setConfirmDelMsg}
              onSave={(mid, c) => void saveEdit(mid, c)} onCancelEdit={() => setEditingId(null)}
              selected={selectedIds.has(m.id)} onToggleSelect={() => toggleSelect(m.id)} />
          ))}
      </div>

      {renaming && (
        <div className="overlay" onClick={() => setRenaming(false)}>
          <div className="dialog" role="dialog" aria-modal="true" aria-label="重命名会话" onClick={(e) => e.stopPropagation()}>
            <h3>重命名会话</h3>
            <input className="search" value={title} autoFocus onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void doRename()} />
            <div className="dialog-actions">
              <button className="btn" onClick={() => setRenaming(false)}>取消</button>
              <button className="btn btn-primary" onClick={() => void doRename()}>保存</button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog open={!!confirmDelMsg} title="删除这条消息" message="删除后导出备份将不再包含它。"
        confirmText="删除" danger onConfirm={() => void doDeleteMsg()} onCancel={() => setConfirmDelMsg(null)} />
      <ConfirmDialog open={confirmBulkDel} title={`删除 ${selectedIds.size} 条消息`} message="删除后导出备份将不再包含这些消息。"
        confirmText="删除" danger onConfirm={() => void doBulkDelete()} onCancel={() => setConfirmBulkDel(false)} />
      <ConfirmDialog open={confirmDelConv} title="删除整个会话" message="会话及全部消息将从本机库删除。原始备份仍在，可重新导入。"
        confirmText="删除" danger onConfirm={() => void doDeleteConv()} onCancel={() => setConfirmDelConv(false)} />
    </div>
  )
}
