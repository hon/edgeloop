import { useState, useEffect, useCallback } from 'react'
import { fetchSyncLogs, fetchLogContent } from '../../api/sync'
import { useApiCall } from '@hon/edgeloop/shared-ui'
import type { SyncLogEntry, LogContentResponse } from '../../types'

/**
 * 同步日志查看页面。
 *
 * 提供日志文件列表和内容预览，支持调整查看行数。
 */
export function SyncLogs() {
  const logsCall = useApiCall(fetchSyncLogs)
  const [selectedFile, setSelectedFile] = useState<string | null>(null)
  const [logContent, setLogContent] = useState<LogContentResponse | null>(null)
  const [loadingContent, setLoadingContent] = useState(false)
  const [lines, setLines] = useState(100)

  useEffect(() => {
    logsCall.execute()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectFile = useCallback(async (filename: string) => {
    setSelectedFile(filename)
    setLoadingContent(true)
    try {
      const content = await fetchLogContent(filename, lines)
      setLogContent(content)
    } catch {
      setLogContent(null)
    } finally {
      setLoadingContent(false)
    }
  }, [lines])

  const logs = logsCall.state.data?.logs ?? []

  return (
    <div style={styles.container}>
      <div style={styles.splitLayout}>
        {/* 日志文件列表 */}
        <div style={styles.fileList}>
          <h3 style={styles.title}>日志文件</h3>
          {logsCall.state.loading && <p>加载中…</p>}
          {logsCall.state.error && <p style={{ color: '#f44336' }}>{logsCall.state.error}</p>}

          {logs.length === 0 && !logsCall.state.loading && (
            <p style={{ color: '#999' }}>暂无日志文件</p>
          )}

          <ul style={styles.list}>
            {logs.map((entry: SyncLogEntry) => (
              <li
                key={entry.filename}
                style={{
                  ...styles.fileItem,
                  ...(selectedFile === entry.filename ? styles.fileItemActive : {}),
                }}
                onClick={() => handleSelectFile(entry.filename)}
                onKeyDown={e => e.key === 'Enter' && handleSelectFile(entry.filename)}
              >
                <div style={styles.fileName}>{entry.filename}</div>
                <div style={styles.fileMeta}>
                  {formatBytes(entry.sizeBytes)} · {new Date(entry.modifiedAt).toLocaleString('zh-CN')}
                </div>
              </li>
            ))}
          </ul>
        </div>

        {/* 内容预览 */}
        <div style={styles.contentArea}>
          <div style={styles.contentHeader}>
            <h3 style={styles.title}>
              {selectedFile ? `内容预览 — ${selectedFile}` : '选择日志文件查看'}
            </h3>
            {selectedFile && (
              <label style={styles.linesLabel}>
                行数：
                <input
                  type="number"
                  value={lines}
                  min={10}
                  max={1000}
                  onChange={e => {
                    const val = Math.min(1000, Math.max(10, Number(e.target.value) || 100))
                    setLines(val)
                  }}
                  style={styles.linesInput}
                />
                <button
                  onClick={() => handleSelectFile(selectedFile)}
                  style={styles.refreshBtn}
                >
                  刷新
                </button>
              </label>
            )}
          </div>

          {loadingContent && <p>加载中…</p>}

          {logContent && (
            <pre style={styles.logContent}>{logContent.content}</pre>
          )}

          {!loadingContent && !logContent && selectedFile && (
            <p style={{ color: '#999' }}>无内容或加载失败</p>
          )}

          {!selectedFile && (
            <p style={{ color: '#999', textAlign: 'center', marginTop: '40px' }}>
              👈 从左侧列表选择日志文件
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: '24px', height: 'calc(100vh - 60px)' },
  splitLayout: { display: 'flex', gap: '16px', height: '100%' },
  fileList: { width: '300px', flexShrink: 0, backgroundColor: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', overflow: 'auto' },
  contentArea: { flex: 1, backgroundColor: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '16px', display: 'flex', flexDirection: 'column', overflow: 'auto' },
  title: { margin: '0 0 12px', fontSize: '16px' },
  contentHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' },
  list: { listStyle: 'none', padding: 0, margin: 0 },
  fileItem: { padding: '10px', borderBottom: '1px solid #f0f0f0', cursor: 'pointer', borderRadius: '4px' },
  fileItemActive: { backgroundColor: '#e3f2fd' },
  fileName: { fontSize: '13px', fontWeight: 500, wordBreak: 'break-all' },
  fileMeta: { fontSize: '11px', color: '#999', marginTop: '4px' },
  linesLabel: { display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px' },
  linesInput: { width: '60px', padding: '4px 8px', border: '1px solid #ccc', borderRadius: '4px', fontSize: '13px' },
  refreshBtn: { padding: '4px 12px', backgroundColor: '#f5f5f5', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' },
  logContent: {
    flex: 1,
    margin: 0,
    padding: '12px',
    backgroundColor: '#1e1e1e',
    color: '#d4d4d4',
    fontFamily: '"SF Mono", Monaco, "Cascadia Code", monospace',
    fontSize: '11px',
    lineHeight: '1.6',
    borderRadius: '4px',
    overflow: 'auto',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-all',
  },
}
