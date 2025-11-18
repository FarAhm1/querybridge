import { useMemo, useState } from 'react'
import { useQueryStore } from '../store/useQueryStore'

// Preview: shows current rules for selected DB and live formatted output
// Also provides a Helper tab with human-friendly guidance from the academic rules file,
// and an optional multi-database compare section.
export default function Preview() {
  const {
    rules,
    selectedDb,
    formatted,
    dbLabels,
    databases,
    selectedCompareDbs,
    batchFormatted,
    toggleCompareDb,
    selectAllCompare,
    clearCompare,
    academicRaw,
  } = useQueryStore()
  const rule = rules?.[selectedDb]
  const [tab, setTab] = useState<'preview' | 'helper'>('preview')

  const otherDbs = useMemo(() => databases.filter((d) => d !== selectedDb), [databases, selectedDb])

  return (
    <div className="preview">
      <div className="tabs">
        <button className={tab === 'preview' ? 'tab active' : 'tab'} onClick={() => setTab('preview')}>Preview</button>
        <button className={tab === 'helper' ? 'tab active' : 'tab'} onClick={() => setTab('helper')}>Helper</button>
      </div>

      {tab === 'preview' && (
        <div>
          {rule ? (
            <div className="rulebox">
              <div><strong>AND</strong>: {rule.and}</div>
              <div><strong>OR</strong>: {rule.or}</div>
              <div><strong>NOT</strong>: {rule.not}</div>
              <div><strong>Phrase quote</strong>: {rule.phrase_quote}</div>
            </div>
          ) : (
            <em>Loading rules…</em>
          )}
          <div className="formatted">
            <h4>Main ({dbLabels[selectedDb] ?? selectedDb})</h4>
            <code>{formatted || 'Format to see output'}</code>
          </div>

          {otherDbs.length > 0 && (
            <div className="compare">
              <div className="compare-header">
                <strong>Compare across databases</strong>
                <div className="compare-actions">
                  <button onClick={selectAllCompare}>Select all</button>
                  <button onClick={clearCompare}>Clear</button>
                </div>
              </div>
              <ul className="compare-list" aria-label="Databases to compare">
                {otherDbs.map((db) => (
                  <li key={db}>
                    <label>
                      <input
                        type="checkbox"
                        checked={selectedCompareDbs.includes(db)}
                        onChange={() => toggleCompareDb(db)}
                      />
                      <span className="db-label">{dbLabels[db] ?? db}</span>
                    </label>
                  </li>
                ))}
              </ul>
              {Object.keys(batchFormatted).length > 0 && (
                <div className="compare-results">
                  {Object.entries(batchFormatted).map(([db, out]) => (
                    <div className="formatted card" key={db}>
                      <h4>{dbLabels[db] ?? db}</h4>
                      <code>{out}</code>
                      <div className="mini-actions">
                        <button onClick={() => navigator.clipboard.writeText(out)}>Copy</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'helper' && (
        <div className="helper">
          {!academicRaw ? (
            <em>Loading rules…</em>
          ) : (
            <HelperDetails academicRaw={academicRaw} selectedKey={selectedDb} label={dbLabels[selectedDb] ?? selectedDb} formatterRule={rule} />
          )}
        </div>
      )}
    </div>
  )
}

function HelperDetails({ academicRaw, selectedKey, label, formatterRule }: { academicRaw: Record<string, any>, selectedKey: string, label: string, formatterRule: any }) {
  // academicRaw keys may be human names (e.g., PubMed), while our selectedKey is normalized.
  // Try to find a matching entry by case-insensitive comparison.
  const entry = useMemo(() => {
    const entries = Object.entries(academicRaw)
    const byKey = entries.find(([k]) => k.toLowerCase().replace(/\s+/g, '') === selectedKey.toLowerCase())
    return byKey?.[1] as any
  }, [academicRaw, selectedKey])

  if (!entry) {
    return <div>
      <h3>{label}</h3>
      <p>Details not found in the academic rules file for this database.</p>
    </div>
  }

  const boolOps: string[] = entry.boolean_operators || []
  const phrase = entry.phrase_searching
  const truncationSymbol = entry.truncation?.symbol
  const wildcards = entry.wildcards
  const proximity = entry.proximity_search
  const fields = entry.field_searching
  const nesting = entry.nesting

  return (
    <div>
      <h3>{label} — Helper</h3>
      <ul>
        {boolOps.length > 0 && (
          <li><strong>Boolean operators:</strong> {boolOps.join(', ')}</li>
        )}
        {phrase && (
          <li><strong>Phrase searching:</strong> {String(phrase)} (formatter quotes with {formatterRule?.phrase_quote})</li>
        )}
        {truncationSymbol && (
          <li><strong>Truncation:</strong> symbol {truncationSymbol}</li>
        )}
        {wildcards && (
          <li><strong>Wildcards:</strong> {Object.entries(wildcards).map(([k, v]) => `${k}: ${v}`).join('; ')}</li>
        )}
        {proximity && (
          <li><strong>Proximity:</strong> {typeof proximity === 'string' ? proximity : Object.entries(proximity).map(([k, v]) => `${k}: ${v}`).join('; ')}</li>
        )}
        {fields && (
          <li><strong>Field searching:</strong>
            <ul>
              {Object.entries(fields).map(([k, v]) => (
                <li key={k}><em>{k}</em>: <code>{String(v)}</code></li>
              ))}
            </ul>
          </li>
        )}
        {nesting && (
          <li><strong>Nesting:</strong> {String(nesting)}</li>
        )}
      </ul>
      <p className="note">Tip: You can use the Compare section in the Preview tab to see how your query renders across multiple databases.</p>
    </div>
  )
}
