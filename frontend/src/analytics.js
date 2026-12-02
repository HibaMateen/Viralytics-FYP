export const formats = ['Reel', 'Carousel', 'Static Post']
export const niches = ['Lifestyle', 'Fashion', 'Food', 'Education', 'Technology', 'Beauty', 'Travel']
export const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const windows = ['00–06', '06–12', '12–18', '18–24']
export const labels = ['Positive', 'Neutral', 'Negative']
export const dayMs = 86400000
const pk = 5 * 3600000
export const dateKey = (value = Date.now()) => new Date(+new Date(value) + pk).toISOString().slice(0, 10)
export const addDays = (key, n) => new Date(+new Date(key + 'T00:00:00Z') + n * dayMs).toISOString().slice(0, 10)
export const weekKey = (key) => addDays(key, -((new Date(key).getUTCDay() + 6) % 7))
export const pkTime = (value) => new Date(+new Date(value) + pk).toISOString().slice(0, 16)
export const number = (x) => x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x)
export const formatOf = (p) => p.product_type === 'REELS' || p.media_type === 'VIDEO' ? 'Reel' : p.media_type === 'CAROUSEL_ALBUM' ? 'Carousel' : p.media_type === 'IMAGE' ? 'Static Post' : 'Other'
export const plus = (a, b) => a == null || b == null ? null : a + b
export const avg = (values) => values.length ? values.reduce((s, v) => s + v, 0) / values.length : null
export function median(values) {
  const sorted = [...values].sort((a,b) => a-b)
  const i = Math.floor(sorted.length / 2)
  return sorted.length ? sorted.length % 2 ? sorted[i] : (sorted[i-1] + sorted[i])/2 : null
}
const known = (rows, field) => rows.map(p => p[field]).filter(v => v != null)
export const total = (rows, field) => {
  const values = known(rows, field)
  return values.length ? values.reduce((a,b) => a+b,0) : null
}
export const fmt = (x) => x == null ? '—' : new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(x)
export const pct = (x) => x == null ? '—' : fmt(x) + '%'

const topicWords = {
  Food: /chai|food|recipe|biryani|cafe|café|street eats/i,
  Travel: /travel|trip|trail|murree|hunza|hike/i,
  Fashion: /fashion|outfit|wardrobe|style|kurta/i,
  Education: /study|learn|tutorial|notes|exam/i,
  Technology: /tech|app\b|phone|editing|gadget/i,
  Beauty: /beauty|skin|makeup|spf/i,
  Lifestyle: /routine|lifestyle|morning|weekend|home/i,
}
export function sentiment(text) {
  const clean = String(text).toLowerCase().replace(/[^\p{L}\s]/gu, ' ')
  const positive = clean.match(/\b(?:zabardast|acha|achhi|amazing|love|helpful|useful|great|mazay|kamal|pasand|best|nice)\b/g) || []
  const negative = clean.match(/\b(?:bura|boring|mehnga|confusing|slow|bekaar|bad|hate|disappointing|unclear|waste)\b/g) || []
  const negated = /\b(?:nahi|nahin|not)\s+(?:acha|achhi|helpful|great|good|useful|clear|nice)\b/.test(clean)
  const score = positive.length - negative.length - (negated ? 2 : 0)
  return {
    label: score > 0 ? 'Positive' : score < 0 ? 'Negative' : 'Neutral',
    explanation: negated ? 'Matched a negated phrase.' : [...positive, ...negative].length ? 'Matched ' + [...positive, ...negative].join(', ') + '.' : 'No clear sentiment cues matched.',
  }
}
export const distribution = (comments) => Object.fromEntries(labels.map(label => [label, comments.filter(c => c.label === label).length]))
export const commentsFor = (comments, posts) => {
  const ids = new Set(posts.map(p => p.id))
  return comments.filter(c => ids.has(c.postId))
}
export function normalize(profile, rows, comments) {
  const followers = number(profile?.followers_count)
  const posts = rows.filter(p => p.posted_at && Number.isFinite(+new Date(p.posted_at))).map(p => {
    const engagement = plus(number(p.like_count), number(p.comments_count))
    const local = pkTime(p.posted_at)
    const date = local.slice(0, 10)
    const topic = p.topic || Object.keys(topicWords).find(key => topicWords[key].test(p.caption || '')) || 'Uncategorized'
    return {
      id: String(p.ig_media_id), caption: p.caption || '', topic, format: formatOf(p),
      image: p.thumbnail_url || (p.media_type !== 'VIDEO' ? p.media_url : null), permalink: p.permalink,
      date, week: weekKey(date), day: (new Date(date).getUTCDay() + 6) % 7, window: Math.floor(Number(local.slice(11,13))/6),
      likes: number(p.like_count), comments: number(p.comments_count), reach: number(p.reach),
      saves: number(p.saved), shares: number(p.shares), engagement,
      ef: engagement != null && followers > 0 ? 100 * engagement / followers : null,
    }
  }).sort((a,b) => b.date.localeCompare(a.date))
  return {
    profile, followers, posts,
    comments: comments.map(c => ({
      id: String(c.ig_comment_id), postId: String(c.ig_media_id), user: c.username, text: c.text || '',
      date: c.posted_at ? dateKey(c.posted_at) : null,
      ...sentiment(c.text || ''), ...(c.label ? { label: c.label, explanation:'Predefined demo label for this example.' } : {}),
    })),
  }
}

function stats(rows, group) {
  const values = known(rows, 'ef')
  return { group, count: rows.length, eligible: values.length, avg: avg(values), median: median(values),
    likes: total(rows,'likes'), comments: total(rows,'comments'), rows }
}
function groups(rows, key) {
  return [...new Set(rows.map(p => p[key]))].map(group => stats(rows.filter(p => p[key] === group), group))
    .sort((a,b) => (b.median ?? -1) - (a.median ?? -1))
}
export function analytics(posts, comments) {
  const overall = stats(posts, 'All posts')
  const byFormat = groups(posts,'format')
  const byTopic = groups(posts,'topic')
  const byWeek = groups(posts,'week').sort((a,b) => a.group.localeCompare(b.group))
    .map(({group,rows,count,median: ef}) => ({ week: group, count, ef, engagement: total(rows,'engagement'),
      reach: total(rows,'reach'), ...distribution(comments.filter(c => c.date && weekKey(c.date) === group)) }))
  const slots = days.flatMap((day,d) => windows.map((window,w) => ({
    ...stats(posts.filter(p => p.day === d && p.window === w), day + ' ' + window), day: d, window: w,
  })))
  const topSlots = slots.filter(s => s.eligible >= 2).sort((a,b) => b.median-a.median || b.eligible-a.eligible).slice(0,3)
  const ranked = posts.filter(p => p.ef != null).sort((a,b) => b.ef-a.ef)
  return { overall, byFormat, byTopic, byWeek, slots, topSlots, ranked, mood: distribution(comments),
    engagementMedian: median(known(posts,'engagement')), ...Object.fromEntries(['reach','likes','comments','saves','shares'].map(f => [f,total(posts,f)])) }
}

export function weekly(posts, comments, week) {
  return [week, addDays(week,-7)].map(start => {
    const end = addDays(start,6)
    const rows = posts.filter(p => p.date >= start && p.date <= end)
    const sample = comments.filter(c => c.date >= start && c.date <= end)
    const mood = distribution(sample)
    return { start, end, rows, mood, engagement: total(rows,'engagement'), reach: total(rows,'reach'),
      median: median(known(rows,'ef')), negative: sample.length ? mood.Negative / sample.length * 100 : null,
      top: rows.filter(p => p.ef != null).sort((a,b) => b.ef-a.ef)[0] }
  })
}

export function recommendations(a, current) {
  const slot = a.topSlots[0]
  const format = a.byFormat.find(f => f.eligible >= 2)
  const topic = a.byTopic.filter(t => t.eligible >= 2 && t.group !== 'Uncategorized').at(-1)
  const top = a.ranked[0]
  const captionSample = a.ranked.slice(0,5).filter(p => p.caption)
  const moodCount = Object.values(a.mood).reduce((x,y) => x+y,0)
  return [
    slot && ['Test a proven posting window', slot.group + ' PKT reached ' + pct(slot.median) + ' median E/F across ' + slot.eligible + ' posts.', 'Schedule the next comparable post in this window.', 'best-time', slot.rows],
    format && ['Prioritize ' + format.group, pct(format.median) + ' median E/F across ' + format.eligible + ' eligible posts.', 'Test this format with the same topic before changing the mix.', 'engagement', format.rows],
    captionSample.length > 1 && ['Test your caption length', 'The top ' + captionSample.length + ' posts with captions averaged ' + fmt(avg(captionSample.map(p => p.caption.length))) + ' characters.', 'Try a comparable length with a specific opening hook.', 'posts', captionSample],
    moodCount > 0 && ['Review audience reactions', a.mood.Negative + ' of ' + moodCount + ' observed comments were labeled negative.', 'Open the negative comments and check for repeated feedback.', 'sentiment', []],
    current.rows.length > 0 && ['Keep a weekly cadence', current.rows.length + ' posts published in the selected week.', 'Prepare one repeatable slot per successful format.', 'planner', current.rows],
    topic && a.byTopic.filter(t => t.eligible >= 2 && t.group !== 'Uncategorized').length > 1 && ['Rework ' + topic.group, pct(topic.median) + ' median E/F across ' + topic.eligible + ' posts.', 'Keep the topic and test a different opening or format.', 'topics', topic.rows],
    top && ['Repeat a strong pattern', top.format + ' about ' + top.topic + ' reached ' + pct(top.ef) + ' E/F.', 'Create a follow-up and compare it against this post.', 'posts', [top]],
  ].filter(Boolean)
}

export function makeAlerts(a, [current, previous], lastPost, asOf) {
  const result = []
  const add = (id,title,severity,detail,route) => result.push({ id: current.start + '-' + id, date: asOf, title, severity, detail, route })
  if (previous.engagement > 0 && current.engagement != null) {
    const change = (current.engagement - previous.engagement) / previous.engagement
    if (change <= -.2) add('drop','Weekly engagement dropped','High',pct(-change*100) + ' fewer likes + comments.', 'weekly')
    if (Math.abs(change) >= .4) add('change','Unusual weekly shift','Medium',pct(Math.abs(change)*100) + ' change in likes + comments.', 'weekly')
  }
  if (current.negative != null && previous.negative != null && current.negative - previous.negative >= 5) add('mood','More negative comments','Medium',fmt(current.negative-previous.negative) + ' percentage point increase.', 'sentiment')
  const top = current.top
  if (top && a.overall.median > 0 && top.ef >= a.overall.median*1.25) add('strong','High-performing post','Info',top.format + ' reached ' + pct(top.ef) + ' E/F.', 'posts/' + encodeURIComponent(top.id))
  const low = current.rows.find(p => p.ef != null && a.overall.median > 0 && p.ef <= a.overall.median*.75)
  if (low) add('low','Post below usual E/F','Medium',low.format + ' reached ' + pct(low.ef) + ' E/F.', 'posts/' + encodeURIComponent(low.id))
  if (lastPost && asOf >= addDays(lastPost.date,7)) add('idle','Posting inactivity','Medium','No posts in seven or more days.', 'planner')
  return result
}

export function classify(a, input) {
  const format = a.byFormat.find(x => x.group === input.format && x.eligible >= 2)
  if (a.engagementMedian == null || !format) return { label: 'Insufficient data', reasons: ['At least two measurable posts in this format are required.'] }
  const slot = a.slots.find(s => s.day === Number(input.day) && s.window === Math.floor(Number(input.hour)/6) && s.eligible >= 2)
  const comparable = format.rows.filter(p => p.engagement != null)
  const match = comparable.filter(p => p.caption && Math.abs(p.caption.length - Number(input.length)) <= 50 && Math.abs((p.caption.match(/#/g) || []).length - Number(input.tags)) <= 2)
  const base = median(known(match.length >= 2 ? match : comparable, 'engagement'))
  const slotAdjustment = slot && a.overall.median > 0 ? slot.median/a.overall.median : 1
  return { label: base*slotAdjustment >= a.engagementMedian ? 'High' : 'Low',
    reasons: [
      fmt(a.engagementMedian) + ' likes + comments is the creator median. At or above median is High.',
      fmt(base) + ' median likes + comments for ' + (match.length >= 2 ? match.length + ' matching caption-length and hashtag examples.' : comparable.length + ' format examples. Caption and hashtag range has insufficient matches.'),
      slot ? slot.group + ' PKT contributes a ' + fmt(slotAdjustment) + '× historical adjustment.' : 'No supported adjustment for this PKT window.',
    ] }
}
