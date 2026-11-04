import { useEffect, useState } from 'react'

export default function App() {
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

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
    <div style={{ padding: 32, fontFamily: 'sans-serif' }}>
      <h1>Viralytics</h1>
      {profile && (
        <>
          <p>@{profile.username}</p>
          <h2>{profile.followers_count} followers</h2>
          <small>Last synced: {new Date(profile.snapshot_at).toLocaleString()}</small>
        </>
      )}
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      <p>
        <button onClick={sync} disabled={loading}>
          {loading ? 'Syncing...' : 'Sync now'}
        </button>
      </p>
    </div>
  )
}