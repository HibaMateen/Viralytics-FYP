import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'

export default function Posts() {
  const [posts, setPosts] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function load() {
    const res = await fetch('/api/posts')
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'failed')
    setPosts(data)
  }

  useEffect(() => {
    load().catch((e) => setError(e.message))
  }, [])

  async function syncPosts() {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/sync-posts', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'sync failed')
      await load()
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">Posts ({posts.length})</h2>
          <p className="page-sub">Click a post to open it on Instagram.</p>
        </div>
        <button className="btn btn--yellow" onClick={syncPosts} disabled={loading}>
          <RefreshCw size={16} /> {loading ? 'Syncing posts...' : 'Sync posts'}
        </button>
      </div>

      {error && <div className="alert alert--error" style={{ marginBottom: 18 }}>{error}</div>}

      {posts.length === 0 && !error && <div className="empty">No posts yet. Hit "Sync posts".</div>}

      <div className="post-grid">
        {posts.map((p) => (
          <a
            key={p.ig_media_id}
            href={p.permalink}
            target="_blank"
            rel="noreferrer"
            className="post-card"
          >
            {(p.thumbnail_url || p.media_url) && (
              <img
                className="post-thumb"
                src={p.thumbnail_url || p.media_url}
                referrerPolicy="no-referrer"
                alt=""
              />
            )}

            <div className="post-body">
              <div className="post-meta">
                <span className="badge">{p.media_type}</span>
                <span>{new Date(p.posted_at).toLocaleDateString()}</span>
              </div>
              <div className="post-stats">
                <div className="post-stat"><b>{p.like_count ?? '–'}</b><span>Likes</span></div>
                <div className="post-stat"><b>{p.comments_count ?? '–'}</b><span>Comments</span></div>
                <div className="post-stat"><b>{p.reach ?? '–'}</b><span>Reach</span></div>
                <div className="post-stat"><b>{p.saved ?? '–'}</b><span>Saves</span></div>
                <div className="post-stat"><b>{p.shares ?? '–'}</b><span>Shares</span></div>
              </div>
            </div>
          </a>
        ))}
      </div>
    </>
  )
}
