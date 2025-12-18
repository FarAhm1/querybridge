import { useQueryStore } from '../store/useQueryStore'
import { Upload, Trash2 } from 'lucide-react'

// SavedQueries: lists saved queries; allows load into editor or delete
export default function SavedQueries() {
  const { saved, dbLabels } = useQueryStore()
  const del = useQueryStore((s) => s.deleteSaved)
  const load = useQueryStore((s) => s.loadSavedIntoEditor)

  if (!saved.length) return (
    <div className="saved">
      <h3>Saved Queries</h3>
      <div className="empty-state">
        <em>No saved queries yet.</em>
        <p>Save a query from the editor to see it here.</p>
      </div>
    </div>
  )

  return (
    <div className="saved">
      <h3>Saved Queries</h3>
      <ul>
        {saved.map((q) => (
          <li key={q.id}>
            <div className="item">
              <div className="meta">
                <strong>{q.name}</strong>
                <span className="db-badge">{dbLabels[q.database] ?? q.database}</span>
              </div>
              <div className="actions">
                <button onClick={() => load(q.id)} title="Load query" aria-label="Load query">
                  <Upload size={16} />
                </button>
                <button onClick={() => del(q.id)} title="Delete query" aria-label="Delete query">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
