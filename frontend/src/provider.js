import { useEffect, useMemo, useState } from 'react'
import { demoData } from './demo.js'
import { normalize, dateKey, weekKey, addDays } from './analytics.js'

export const apiBase = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')
export const liveAvailable = Boolean(apiBase || import.meta.env.DEV)
export async function api(path, method = 'GET', body) {
  if (!liveAvailable) throw new Error('Live backend is not configured.')
  const response = await fetch(apiBase + path, { credentials:'include', method, ...(body && {headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}) })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed (' + response.status + ')'), {status:response.status})
  return data
}

export function useStored(key, initial) {
  const read = () => {
    try { return JSON.parse(localStorage.getItem('viralytics:' + key)) ?? initial } catch { return initial }
  }
  const [state,setState] = useState(read)
  useEffect(() => {
    try { localStorage.setItem('viralytics:' + key, JSON.stringify(state)) } catch { /* storage unavailable */ }
  },[key,state])
  return [state,setState]
}

const oauth = new URLSearchParams(location.search).get('instagram')
export function useProvider() {
  const [mode,setMode] = useStored('mode','demo')
  const live = liveAvailable && mode === 'live'
  const [sample] = useState(demoData)
  const [raw,setRaw] = useState(null)
  const [busy,setBusy] = useState(false)
  const [demoSynced,setDemoSynced] = useState(null)
  const [notice,setNotice] = useState(oauth && oauth !== 'connected' ? 'Instagram connection ' + oauth + '. Try connecting again.' : '')
  async function load(sync = false) {
    setBusy(true)
    setNotice('')
    try {
      const account = await api('/api/account')
      const warnings = []
      if (sync && account.active) {
        for (const path of ['/api/sync','/api/sync-posts','/api/sync-comments']) {
          try {
            const result = await api(path,'POST')
            if (result.insightsFailed || result.failed) warnings.push(path + ' returned partial results.')
          } catch (error) { warnings.push(error.message) }
        }
      }
      const results = await Promise.allSettled(['/api/profile','/api/posts','/api/comments','/api/analytics/trends'].map(path => api(path)))
      const [profile,posts,comments,trends] = results.map((result,index) => {
        if (result.status === 'fulfilled') return result.value
        if (result.reason.status !== 404 || index !== 0) warnings.push(result.reason.message)
        return index === 0 ? {} : []
      })
      setRaw({profile:{username:account.username,...profile},posts,comments,followers:trends?.followers||[],account})
      if (!account.active) warnings.unshift('Instagram token expired. Reconnect to sync.')
      if (!profile.snapshot_at && !sync) warnings.push('Use Sync Now to import account data.')
      setNotice(warnings.join(' '))
    } catch (error) { setRaw(null); setNotice(error.message) }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (oauth) history.replaceState(null,'',location.pathname)
    if (oauth === 'connected') setMode('live')
  },[setMode])
  useEffect(() => { if (live) void load() },[live])
  const active = live ? raw : sample
  const data = useMemo(() => normalize(active?.profile,active?.posts || [],active?.comments || []),[active])
  const today = dateKey()
  return { ...data, followersHistory:active?.followers||[], demoSynced, live, busy, notice, setNotice, account:live ? raw?.account : null, asOf:today,
    referenceWeek:live ? addDays(weekKey(today),-7) : sample.referenceWeek,
    sync:() => { if (live) return load(true); setDemoSynced(new Date()); setNotice('Demo dataset refreshed.') },
    showLive:() => setMode('live'), showDemo:() => { setRaw(null); setMode('demo') },
    disconnect:async () => {
      try { await api('/auth/logout','POST'); setMode('demo'); setRaw(null); setNotice('Instagram disconnected.') }
      catch (error) { setNotice(error.message) }
    },
  }
}
