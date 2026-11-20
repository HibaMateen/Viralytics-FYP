import { useEffect, useState } from 'react'
import { LayoutDashboard, Images, Upload, RefreshCw } from 'lucide-react'
import Posts from './Posts.jsx'
import Dashboard from './Dashboard.jsx'
import Composer from './Composer.jsx'

const NAV = [
  { key: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
  { key: 'posts', label: 'Posts', Icon: Images },
  { key: 'upload', label: 'Upload', Icon: Upload },
]

export default function App() {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [view, setView] = useState('dashboard')

  async function load() {
    const res = await fetch('/api/profile')
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'failed')
    setProfile(data)
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [])

  async function sync() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/sync', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'sync failed')
      await load()
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">Viralytics</div>
        <nav className="nav">
          {NAV.map(({ key, label, Icon }) => (
            <button
              key={key}
              className={'nav-btn' + (view === key ? ' is-active' : '')}
              onClick={() => setView(key)}
            >
              <Icon size={18} /> {label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">FYP · 23FYP08</div>
      </aside>

      <main className="main">
        <section className="profile">
          <div className="profile-main">
            {profile ? (
              <>
                <span className="profile-user">@{profile.username}</span>
                <span className="pill">{profile.followers_count} followers</span>
                <span className="profile-sync">
                  Last synced: {new Date(profile.snapshot_at).toLocaleString()}
                </span>
              </>
            ) : (
              <span className="profile-user">Viralytics</span>
            )}
          </div>
          <button className="btn btn--lime" onClick={sync} disabled={loading}>
            <RefreshCw size={16} /> {loading ? 'Syncing...' : 'Sync now'}
          </button>
        </section>

        {error && <div className="alert alert--error">{error}</div>}

        {view === 'dashboard' && <Dashboard />}
        {view === 'posts' && <Posts />}
        {view === 'upload' && <Composer />}
      </main>
    </div>
  )
}
