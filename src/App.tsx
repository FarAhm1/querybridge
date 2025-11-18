import './App.css'
import QueryEditor from './components/QueryEditor'
import SavedQueries from './components/SavedQueries'
import Preview from './components/Preview'

function App() {
  return (
    <div className="container">
      <header>
        <h1>QueryBridge</h1>
        <p className="subtitle">Create, format, and save boolean queries for PubMed, Scopus, ScienceDirect, and Web of Science.</p>
      </header>
      <main className="layout">
        <aside className="left">
          <SavedQueries />
        </aside>
        <section className="center">
          <QueryEditor />
        </section>
        <aside className="right">
          <Preview />
        </aside>
      </main>
    </div>
  )
}

export default App
