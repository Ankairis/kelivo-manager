import { useEffect, useState } from 'react'
import type { MessageRow } from '../../lib/db'
import Markdown from './Markdown'

export default function MessageBubble({
  msg, onEdit, onDelete, editing, onSave, onCancelEdit, selected, onToggleSelect,
}: {
  msg: MessageRow
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  editing: boolean
  onSave: (id: string, content: string) => void
  onCancelEdit: () => void
  selected: boolean
  onToggleSelect: () => void
}) {
  const [draft, setDraft] = useState(msg.content)
  useEffect(() => { if (editing) setDraft(msg.content) }, [editing, msg.content])
  const reason = msg.data.reasoningText
  const meta = [msg.timestamp.slice(0, 16).replace('T', ' '), msg.modelId, msg.providerId].filter(Boolean).join(' · ')

  if (editing) {
    return (
      <div className={`bubble ${msg.role}`}>
        <textarea className="edit-area" value={draft} onChange={(e) => setDraft(e.target.value)} rows={6} />
        <div className="bubble-actions">
          <button className="btn btn-primary" onClick={() => onSave(msg.id, draft)}>保存</button>
          <button className="btn" onClick={onCancelEdit}>取消</button>
        </div>
      </div>
    )
  }

  return (
    <div className={`bubble ${msg.role}`}>
      <div className="bubble-meta">
        <input type="checkbox" className="bubble-select" checked={selected} onChange={onToggleSelect} aria-label="选择消息" />
        <span>{msg.role === 'user' ? '🧑 用户' : '🤖 助手'}</span>
        {meta && <span className="bubble-meta-sub">{meta}</span>}
        <span className="bubble-ops">
          <button className="icon-btn" title="编辑" onClick={() => onEdit(msg.id)}>✏️</button>
          <button className="icon-btn danger" title="删除" onClick={() => onDelete(msg.id)}>🗑️</button>
        </span>
      </div>
      {reason && (
        <details className="reason">
          <summary>思考过程</summary>
          <pre>{reason}</pre>
        </details>
      )}
      <div className="bubble-body"><Markdown>{msg.content}</Markdown></div>
    </div>
  )
}
