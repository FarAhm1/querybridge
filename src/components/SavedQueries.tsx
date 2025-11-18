import { useQueryStore } from '../store/useQueryStore'

// SavedQueries: lists saved queries; allows load into editor or delete
export default function SavedQueries() {
  const { saved, dbLabels } = useQueryStore()
  const del = useQueryStore((s) => s.deleteSaved)
  const load = useQueryStore((s) => s.loadSavedIntoEditor)

  if (!saved.length) return <div className="saved"><em>No saved queries yet.</em></div>

  return (
    <div className="saved">
      <h3>Saved Queries</h3>
      <ul>
        {saved.map((q) => (
          <li key={q.id}>
            <div className="item">
              <div className="meta">
                <strong>{q.name}</strong>
                <span className="db">{dbLabels[q.database] ?? q.database}</span>
              </div>
              <div className="actions">
                <button onClick={() => load(q.id)}>Load</button>
                <button onClick={() => del(q.id)}>Delete</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
