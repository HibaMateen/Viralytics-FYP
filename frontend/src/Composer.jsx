import { useEffect, useRef, useState } from 'react'
import { Upload, Clock, Trash2, RefreshCw, CheckCircle2, AlertCircle, Info } from 'lucide-react'
import { uploadVideo, canUploadVideo } from './storage.js'
import { api } from './provider.js'
import { addDays, dateKey, pkTime, weekKey } from './analytics.js'

const MAX_SIZE_MB = 300

function nextSlot(day, window) {
  const now = pkTime(Date.now())
  let date = addDays(weekKey(dateKey()), day)
  const time = 'T' + String(window * 6).padStart(2,'0') + ':00'
  if (date + time <= now) date = addDays(date, 7)
  return date + time
}

function probeVideo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.onloadedmetadata = () => {
      const info = { duration: v.duration, width: v.videoWidth, height: v.videoHeight }
      URL.revokeObjectURL(url)
      resolve(info)
    }
    v.onerror = () => { URL.revokeObjectURL(url); resolve(null) }
    v.src = url
  })
}

export default function Composer({d,a}) {
  const [uploadState, setUploadState] = useState('idle')
  const [progress, setProgress] = useState(0)
  const [fileName, setFileName] = useState('')
  const [media, setMedia] = useState(null)
  const [warn, setWarn] = useState('')
  const [caption, setCaption] = useState('')
  const [when, setWhen] = useState('')
  const [bestNote, setBestNote] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const enabled = d.account?.publishing && d.account?.active && canUploadVideo
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const [list, setList] = useState([])
  const fileRef = useRef(null)

  async function loadList() {
    try {
      const rows = await api('/api/scheduled')
      setList(rows)
    } catch (err) { setMsg({ type:'error', text:err.message }) }
  }

  useEffect(() => {
    loadList()
    const t = setInterval(loadList, 15000)
    return () => clearInterval(t)
  }, [])

  async function onFile(e) {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    setMsg(null)
    setWarn('')
    setMedia(null)

    const lower = (file.name || '').toLowerCase()
    const okFormat = /\.(mp4|mov)$/.test(lower) || file.type === 'video/mp4' || file.type === 'video/quicktime'
    if (!okFormat) {
      setUploadState('error')
      setMsg({ type: 'error', text: 'Only MP4 or MOV videos are accepted for Reels.' })
      return
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      setUploadState('error')
      setMsg({ type: 'error', text: `Video is too large. Maximum size is ${MAX_SIZE_MB} MB.` })
      return
    }

    setFileName(file.name)
    setUploadState('checking')
    const info = await probeVideo(file)
    if (info && info.duration) {
      if (info.duration < 3) {
        setUploadState('error')
        setMsg({ type: 'error', text: 'Video is too short. A Reel must be at least 3 seconds.' })
        return
      }
      if (info.duration > 15 * 60) {
        setUploadState('error')
        setMsg({ type: 'error', text: 'Video is too long. A Reel can be at most 15 minutes.' })
        return
      }
      if (info.width && info.height) {
        const ratio = info.width / info.height
        if (Math.abs(ratio - 9 / 16) > 0.05) {
          setWarn('Note: this video is not 9:16 vertical (1080 x 1920 recommended). Instagram may crop it or add blank space.')
        }
      }
    }

    setUploadState('uploading')
    setProgress(0)
    try {
      const out = await uploadVideo(file, setProgress)
      setMedia(out)
      setUploadState('done')
    } catch (err) {
      setUploadState('error')
      setMsg({ type: 'error', text: 'Upload failed: ' + err.message })
    }
  }

  function applyBestTime() {
    const best = a.topSlots[0]
    if (!best) return
    setWhen(nextSlot(best.day, best.window))
    setBestNote(best.group + ' PKT, based on ' + best.eligible + ' measured posts.')
  }

  async function schedule() {
    if (!media || !when || !confirmed || !enabled) return
    if (when <= pkTime(Date.now())) { setMsg({type:'error',text:'Choose a future PKT time.'}); return }
    setBusy(true)
    setMsg(null)
    try {
      await api('/api/schedule', 'POST', {media_url:media.url,caption,scheduled_at:new Date(when+'+05:00').toISOString(),confirm_publish:true})
      setMsg({ type:'ok', text:'Reel scheduled for Instagram publishing.' })
      setMedia(null); setCaption(''); setWhen(''); setBestNote(''); setWarn(''); setConfirmed(false)
      setUploadState('idle'); setFileName(''); setProgress(0)
      if (fileRef.current) fileRef.current.value = ''
      await loadList()
    } catch (err) { setMsg({ type:'error', text:err.message }) }
    finally { setBusy(false) }
  }

  async function cancel(id) {
    try { await api('/api/scheduled/'+id,'DELETE'); await loadList() }
    catch (err) { setMsg({type:'error',text:err.message}) }
  }

  const canSchedule = enabled && confirmed && uploadState === 'done' && Boolean(when) && !busy

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">Upload and Schedule</h2>
          <p className="page-sub">Reels only. Photo posts are not published by this tool.</p>
        </div>
      </div>

      {!enabled&&<div className="alert alert--warn">Publishing requires an active account with publishing permission and matching Cloudinary configuration.</div>}
      <div className="split">
        <div className="card">
          <input ref={fileRef} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" onChange={onFile} style={{ display: 'none' }} />
          <div className="row">
            <button className="btn btn--lime" disabled={!enabled || busy || uploadState === 'uploading' || uploadState === 'checking'} onClick={() => fileRef.current && fileRef.current.click()}>
              <Upload size={16} /> Choose video
            </button>
            {fileName && <span className="filename">{fileName}</span>}
          </div>

          <div className="reqs">
            <div className="reqs-title"><Info size={15} /> Video requirements (Instagram Reels)</div>
            <ul>
              <li>Format: MP4 or MOV (H.264 or HEVC video, AAC audio)</li>
              <li>Size: up to 300 MB</li>
              <li>Duration: 3 seconds to 15 minutes</li>
              <li>Best size: vertical 9:16, 1080 x 1920 (max width 1920 px)</li>
              <li>Frame rate: 23 to 60 FPS</li>
              <li>Music must already be inside the video. Trending Instagram audio cannot be added here.</li>
            </ul>
          </div>

          {uploadState === 'checking' && <div className="alert alert--warn">Checking video...</div>}
          {uploadState === 'uploading' && (
            <div className="field">
              <div className="progress"><div className="progress-bar" style={{ width: progress + '%' }} /></div>
              <div className="hint" style={{ marginTop: 6 }}>Uploading... {progress}%</div>
            </div>
          )}
          {warn && uploadState !== 'error' && <div className="alert alert--warn">{warn}</div>}
          {uploadState === 'done' && media && (
            <div className="field">
              <div className="alert alert--ok" style={{ marginTop: 0, marginBottom: 12 }}>
                <CheckCircle2 size={16} /> Uploaded
              </div>
              <video className="preview" src={media.url} controls />
            </div>
          )}

          <div className="field">
            <label className="field-label" htmlFor="reel-caption">Caption</label>
            <textarea id="reel-caption" maxLength={2200} className="input" value={caption} onChange={(e) => setCaption(e.target.value)} rows={3}
              placeholder="Write a caption..." />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="reel-time">Publish at (PKT)</label>
            <div className="row">
              <input className="input" style={{ width: 'auto' }} id="reel-time" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
              <button className="btn btn--yellow" disabled={!a.topSlots.length} onClick={applyBestTime}>
                <Clock size={16} /> Use Best Time
              </button>
            </div>
            {bestNote && <div className="hint" style={{ marginTop: 6 }}>{bestNote}</div>}
          </div>

          {msg && (
            <div className={'alert ' + (msg.type === 'ok' ? 'alert--ok' : 'alert--error')}>
              {msg.type === 'ok' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />} {msg.text}
            </div>
          )}

          <label className="row filters"><input type="checkbox" checked={confirmed} disabled={!enabled} onChange={e=>setConfirmed(e.target.checked)}/> I confirm this Reel may publish to Instagram.</label>
          <div style={{ marginTop: 18 }}>
            <button className="btn btn--purple" onClick={schedule} disabled={!canSchedule}>
              {busy ? 'Scheduling...' : 'Schedule Post'}
            </button>
          </div>
        </div>

        <div>
          <div className="sched-head">
            <h3 className="card-title" style={{ margin: 0, fontSize: 16 }}>Scheduled Posts</h3>
            <button className="btn btn--sm" onClick={loadList}>
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          {list.length === 0 && <div className="empty">No scheduled posts yet.</div>}
          {list.map((p) => (
            <div key={p.id} className="sched-item">
              <div>
                <div className="sched-caption">{p.caption || '(no caption)'}</div>
                <div className="hint">{pkTime(p.scheduled_at).replace('T',' ') + ' PKT'}</div>
                {p.status === 'failed' && p.error && <div className="sched-err">{p.error}</div>}
              </div>
              <div className="sched-side">
                <span className={'badge badge--' + p.status}>{p.status}</span>
                {p.status === 'scheduled' && (
                  <button className="btn btn--sm" onClick={() => cancel(p.id)}>
                    <Trash2 size={14} /> Cancel
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
