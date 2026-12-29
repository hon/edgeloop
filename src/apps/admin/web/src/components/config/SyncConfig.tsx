import { useState, useEffect, useCallback } from 'react'
import { fetchSyncConfig, updateSyncConfig } from '../../api/sync'
import { useApiCall } from '@hon/edgeloop-shared-ui'

/**
 * 同步配置管理页面。
 *
 * 提供 JSON 编辑器（textarea）展示和编辑同步配置，
 * 支持保存和重置操作。
 */
export function SyncConfig() {
  const configCall = useApiCall(fetchSyncConfig)
  const [configText, setConfigText] = useState('')
  const [saveStatus, setSaveStatus] = useState<string | null>(null)
  const [originalText, setOriginalText] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    configCall.execute()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (configCall.state.data) {
      const text = JSON.stringify(configCall.state.data, null, 2)
      setConfigText(text)
      setOriginalText(text)
    }
  }, [configCall.state.data])

  const handleSave = useCallback(async () => {
    try {
      const parsed = JSON.parse(configText)
      setSaving(true)
      setSaveStatus(null)
      await updateSyncConfig(parsed)
      setSaveStatus('✅ 配置已保存')
      setOriginalText(configText)
    } catch (err) {
      if (err instanceof SyntaxError) {
        setSaveStatus('❌ JSON 格式错误')
      } else {
        setSaveStatus(`❌ 保存失败：${err instanceof Error ? err.message : '未知错误'}`)
      }
    } finally {
      setSaving(false)
    }
  }, [configText])

  const handleReset = useCallback(() => {
    configCall.execute()
    setSaveStatus('🔄 已重置为服务器配置')
  }, [configCall])

  const isModified = configText !== originalText

  return (
    <div style={styles.container}>
      <div style={styles.card}>
        <div style={styles.headerRow}>
          <h3 style={styles.title}>同步配置 — sync.config.json</h3>
          <div style={styles.actions}>
            {isModified && <span style={{ color: '#ff9800', fontSize: '13px' }}>已修改</span>}
            <button onClick={handleSave} disabled={saving} style={styles.saveBtn}>
              {saving ? '保存中…' : '保存'}
            </button>
            <button onClick={handleReset} style={styles.resetBtn}>重置</button>
          </div>
        </div>

        {configCall.state.loading && <p>加载配置中…</p>}
        {configCall.state.error && <p style={{ color: '#f44336' }}>加载失败：{configCall.state.error}</p>}

        <textarea
          value={configText}
          onChange={e => setConfigText(e.target.value)}
          style={styles.editor}
          spellCheck={false}
          rows={25}
        />

        {saveStatus && (
          <p style={{
            marginTop: '12px',
            color: saveStatus.includes('❌') ? '#f44336' : saveStatus.includes('✅') ? '#4caf50' : '#1976d2',
          }}>
            {saveStatus}
          </p>
        )}
      </div>
    </div>
  )
}

const styles: Record<string, React.CSSProperties> = {
  container: { padding: '24px' },
  card: { backgroundColor: '#fff', border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px' },
  headerRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' },
  title: { margin: 0, fontSize: '16px' },
  actions: { display: 'flex', alignItems: 'center', gap: '12px' },
  saveBtn: { padding: '8px 20px', backgroundColor: '#1976d2', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '14px', fontWeight: 600 },
  resetBtn: { padding: '8px 20px', backgroundColor: '#f5f5f5', color: '#333', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', fontSize: '14px' },
  editor: {
    width: '100%',
    fontFamily: '"SF Mono", Monaco, "Cascadia Code", monospace',
    fontSize: '12px',
    lineHeight: '1.5',
    padding: '12px',
    border: '1px solid #ddd',
    borderRadius: '4px',
    resize: 'vertical',
    backgroundColor: '#fafafa',
    color: '#333',
    boxSizing: 'border-box',
  },
}
