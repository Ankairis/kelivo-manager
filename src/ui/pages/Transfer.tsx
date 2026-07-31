import { useEffect, useState } from 'react'
import { exportSummary, importBackup, getChanges, clearChanges, type ChangesSummary } from '../../lib/db'
import { parseBackupZip } from '../../lib/kelivo/parser'
import { exportBackupZip } from '../../lib/kelivo/writer'
import ConfirmDialog from '../components/ConfirmDialog'

export default function Transfer() {
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState(0)
  const [report, setReport] = useState<{ conversations: number; messages: number } | null>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportOk, setExportOk] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [confirmImport, setConfirmImport] = useState(false)
  const [changes, setChanges] = useState<ChangesSummary | null>(null)

  useEffect(() => { void getChanges().then(setChanges) }, [])

  async function onFile(file: File) {
    setImporting(true); setImportError(null); setReport(null); setProgress(0)
    try {
      const parsed = await parseBackupZip(file)
      const assets = parsed.assets.map((a) => ({ key: a.key, type: a.type, blob: new Blob([new Uint8Array(a.bytes)]), size: a.bytes.byteLength }))
      await importBackup({ chats: parsed.chats, settings: parsed.settings, assets },
        (done, total) => setProgress(total === 0 ? 100 : Math.round((done / total) * 100)))
      setReport({ conversations: parsed.chats.conversations.length, messages: parsed.chats.messages.length })
      setChanges(await getChanges())
    } catch (e) {
      setImportError(e instanceof Error ? e.message : '导入失败')
    } finally {
      setImporting(false)
    }
  }

  async function onExport() {
    setExporting(true); setExportError(null); setExportOk(false)
    try {
      const summary = await exportSummary()
      if (summary.conversations === 0) { setExportError('还没有数据，先导入备份'); return }
      const blob = await exportBackupZip()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `kelivo_backup_${new Date().toISOString().slice(0, 10)}.zip`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      await clearChanges()
      setChanges(await getChanges())
      setExportOk(true)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : '导出失败')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="page">
      <h2>导入导出</h2>

      <section className="card">
        <h3>导入备份</h3>
        <p className="hint">选择 kelivo 备份 zip（或 chats.json）。导入会覆盖当前库。</p>
        <input type="file" accept=".zip,.json" disabled={importing || exporting}
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const summary = await exportSummary()
            if (summary.conversations > 0) { setPendingFile(f); setConfirmImport(true) }
            else void onFile(f)
          }} />
        {importing && <div className="progress"><div className="progress-bar" style={{ width: `${progress}%` }} /></div>}
        {report && <div className="ok">导入完成：{report.conversations} 会话 / {report.messages} 消息</div>}
        {importError && <div className="err">{importError}</div>}
      </section>

      <section className="card">
        <h3>导出备份</h3>
        <p className="hint">生成可在 kelivo App「恢复备份」导入的完整备份 zip。</p>
        {changes && (changes.renamed + changes.pinned + changes.unpinned + changes.editMessage + changes.deleteMessage + changes.deleteConversation) > 0 && (
          <div className="changes-summary">
            <h4>整理改动摘要</h4>
            <ul>
              {changes.renamed > 0 && <li>重命名 {changes.renamed} 个会话</li>}
              {changes.pinned > 0 && <li>置顶 {changes.pinned} 个会话</li>}
              {changes.unpinned > 0 && <li>取消置顶 {changes.unpinned} 个会话</li>}
              {changes.editMessage > 0 && <li>编辑 {changes.editMessage} 条消息</li>}
              {changes.deleteMessage > 0 && <li>删除 {changes.deleteMessage} 条消息</li>}
              {changes.deleteConversation > 0 && <li>删除 {changes.deleteConversation} 个会话</li>}
            </ul>
          </div>
        )}
        <button className="btn btn-primary" onClick={onExport} disabled={exporting || importing}>导出备份</button>
        {exportOk && <div className="ok">导出成功，文件已下载</div>}
        {exportError && <div className="err">{exportError}</div>}
      </section>

      <ConfirmDialog
        open={confirmImport}
        title="覆盖当前库？"
        message="当前已有数据（含整理改动）。导入将清空并覆盖，原始备份 zip 仍在，可随时重新导入还原。"
        confirmText="覆盖导入"
        danger
        onConfirm={() => { setConfirmImport(false); if (pendingFile) void onFile(pendingFile) }}
        onCancel={() => { setConfirmImport(false); setPendingFile(null) }}
      />
    </div>
  )
}
