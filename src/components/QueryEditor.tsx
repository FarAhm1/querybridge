import { useEffect, useState } from 'react'
import { useQueryStore } from '../store/useQueryStore'
import { Copy } from 'lucide-react'

// QueryEditor: lets user pick DB, type boolean expression, and format/preview
export default function QueryEditor() {
  const {
    databases,
    dbLabels,
    selectedDb,
    setDb,
    raw,
    setRaw,
    formatNow,
    formatted,
    loading,
    error,
    init,
    refreshRules,
  } = useQueryStore()

  const [name, setName] = useState('')
  const saveCurrent = useQueryStore((s) => s.saveCurrent)

  useEffect(() => {
    // Load rules and saved queries on first mount
    init()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="editor">
      <h3>Query Editor</h3>
      <div className="row">
        <label>Database</label>
        <select value={selectedDb} onChange={(e) => setDb(e.target.value)}>
          {databases.map((db) => (
            <option key={db} value={db}>
              {dbLabels[db] ?? db}
            </option>
          ))}
        </select>
      </div>

      <div className="row">
        <label>Raw Boolean Query</label>
        <textarea
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
          placeholder="e.g. (heart OR cardiac) AND (surgery NOT pediatric)"
          rows={5}
          spellCheck={false}
        />
      </div>

      <div className="row actions">
        <button onClick={formatNow} disabled={loading}>
          {loading ? 'Formatting…' : 'Format'}
        </button>
        <button onClick={refreshRules} disabled={loading} title="Reload rules from academic_database_query_rules.json">
          Reload rules
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="section-divider"></div>

      <div className="row">
        <label>Formatted Output</label>
        <textarea value={formatted} readOnly rows={4} />
        <div className="mini-actions">
          <button
            onClick={() => navigator.clipboard.writeText(formatted)}
            disabled={!formatted}
            title="Copy to clipboard"
            aria-label="Copy to clipboard"
          >
            <Copy size={16} />
          </button>
        </div>
      </div>

      <div className="section-divider"></div>

      <div className="row save-section">
        <label>Save Query</label>
        <div className="save-controls">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Query name" />
          <button onClick={() => name && saveCurrent(name)} disabled={!name || !raw.trim()}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
