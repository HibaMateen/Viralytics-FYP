import { useEffect, useState } from 'react'
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'

const INK = '#111111'
const LIME = '#c6ff3d'
const PURPLE = '#a78bfa'
const BLUE = '#7dd3fc'

const axisProps = {
  tick: { fontSize: 12, fontFamily: 'Inter, sans-serif', fill: INK },
  axisLine: { stroke: INK, strokeWidth: 2 },
  tickLine: false,
}

const tooltipProps = {
  contentStyle: {
    border: '2.5px solid ' + INK,
    borderRadius: 0,
    boxShadow: '3px 3px 0 ' + INK,
    background: '#fffdf7',
    fontFamily: 'Inter, sans-serif',
    fontSize: 13,
  },
  labelStyle: { fontWeight: 700 },
  cursor: { fill: 'rgba(0,0,0,0.06)' },
}

function Stat({ label, value, sub, color = '', big = false, span = 's3' }) {
  return (
    <div className={`card ${color} ${span}`}>
      <div className="stat-label">{label}</div>
      <div className={'stat-value' + (big ? ' big' : '')}>{value}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  )
}

function ChartCard({ title, span, children }) {
  return (
    <div className={`card ${span}`}>
      <div className="card-title">{title}</div>
      {children}
    </div>
  )
}

export default function Dashboard() {
  const [ov, setOv] = useState(null)
  const [fm, setFm] = useState([])
  const [bt, setBt] = useState([])
  const [tr, setTr] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    (async () => {
      try {
        const urls = ['/api/analytics/overview', '/api/analytics/formats', '/api/analytics/best-time', '/api/analytics/trends']
        const [o, f, b, t] = await Promise.all(urls.map(async (u) => {
          const r = await fetch(u); const d = await r.json()
          if (!r.ok) throw new Error(d.error || u)
          return d
        }))
        setOv(o); setFm(f); setBt(b); setTr(t)
      } catch (e) { setError(e.message) }
    })()
  }, [])

  if (error) return <div className="alert alert--error">{error}</div>
  if (!ov || !tr) return <div className="alert alert--warn">Loading analytics...</div>

  const reliable = bt.find((x) => x.posts >= 2) || bt[0]
  const fmtDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  const fmtWeek = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit' })
  const followersData = tr.followers.map((x) => ({ date: fmtDate(x.date), followers: x.followers }))
  const weeklyData = tr.weekly.map((x) => ({ week: fmtWeek(x.week), engagement: x.engagement, reach: x.reach }))

  return (
    <>
      <div className="page-head">
        <div>
          <h2 className="page-title">Analytics</h2>
          <p className="page-sub">Your Instagram numbers at a glance.</p>
        </div>
      </div>

      <div className="bento">
        <Stat span="s4" color="bg-lime" big label="Followers" value={ov.followers} />
        <Stat
          span="s4"
          color="bg-purple"
          big
          label="Engagement Rate (by Reach)"
          value={`${ov.err}%`}
          sub={`E/F ratio: ${ov.ef_ratio}%`}
        />
        {reliable && (
          <div className="card bg-yellow s4">
            <div className="stat-label">Best time to post (Pakistan Time)</div>
            <div className="stat-value">{reliable.day}, {reliable.hour}:00</div>
            <div className="stat-sub">
              Based on {reliable.posts} posts, average engagement {reliable.avg_engagement}.
              {bt[0] && bt[0] !== reliable && <> Highest single slot: {bt[0].day} {bt[0].hour}:00 (only {bt[0].posts} post, treat with care).</>}
            </div>
          </div>
        )}

        <Stat
          label="Posts Analyzed"
          value={ov.posts}
          sub={`Reach data on ${ov.posts_with_reach} of ${ov.posts} posts`}
        />
        <Stat label="Average Reach" value={ov.avg_reach} />
        <Stat label="Total Reach" value={ov.total_reach} />
        <Stat label="Avg Engagement / Post" value={ov.avg_engagement} sub="Likes + Comments + Saves + Shares" />

        <ChartCard title="Followers Trend" span="s7">
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={followersData}>
              <CartesianGrid stroke={INK} strokeOpacity={0.15} strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="date" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} />
              <Tooltip {...tooltipProps} />
              <Line
                type="monotone"
                dataKey="followers"
                stroke={INK}
                strokeWidth={3}
                dot={{ r: 5, stroke: INK, strokeWidth: 2, fill: LIME }}
                activeDot={{ r: 7, stroke: INK, strokeWidth: 2, fill: LIME }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Format Performance (Avg Engagement)" span="s5">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={fm}>
              <CartesianGrid stroke={INK} strokeOpacity={0.15} strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="format" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} />
              <Tooltip {...tooltipProps} />
              <Bar dataKey="avg_engagement" fill={BLUE} stroke={INK} strokeWidth={2} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Weekly Engagement" span="s12">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={weeklyData}>
              <CartesianGrid stroke={INK} strokeOpacity={0.15} strokeDasharray="4 4" vertical={false} />
              <XAxis dataKey="week" {...axisProps} />
              <YAxis allowDecimals={false} {...axisProps} />
              <Tooltip {...tooltipProps} />
              <Bar dataKey="engagement" fill={PURPLE} stroke={INK} strokeWidth={2} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
    </>
  )
}
