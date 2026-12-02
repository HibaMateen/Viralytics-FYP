import { analytics, classify, commentsFor, dateKey, makeAlerts, normalize, recommendations, sentiment, weekKey, weekly, addDays, formats, niches } from '../frontend/src/analytics.js'
import { answer, generate, languages } from '../frontend/src/studio.js'
import pool from './db.js'

const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(+new Date(value)) && new Date(value).toISOString().slice(0,10) === value
const text = (value,max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const whole = (x,min,max) => Number.isInteger(x) && x >= min && x <= max
export async function prototype(feature, body, userId) {
  if (feature === 'sentiment') return text(body.text,2000) ? sentiment(body.text) : null
  if (feature === 'captions' || feature === 'ideas') {
    const {topic,format,tone,language,audience,length,keywords,niche,round=0} = body
    if (!text(topic,100) || !formats.includes(format) || !['Friendly','Bold','Helpful'].includes(tone) ||
      !languages.includes(language) || !text(audience,75) || !['Short','Medium','Long'].includes(length) ||
      typeof keywords !== 'string' || keywords.length > 150 || !niches.includes(niche) || !whole(round,0,1000)) return null
    return generate({topic,format,tone,language,audience,length,keywords,niche},round)
  }
  const {from,through,week} = body
  if ([from,through,week].some(x=>x!==undefined&&!validDate(x)) || (from&&through&&from>through)) return null
  const [p,m,c] = await Promise.all([
    pool.query('SELECT username, display_name, profile_picture_url, followers_count, snapshot_at FROM staging.profiles WHERE user_id = $1 ORDER BY snapshot_at DESC, id DESC LIMIT 1',[userId]),
    pool.query('SELECT ig_media_id, caption, media_type, product_type, permalink, thumbnail_url, media_url, posted_at, like_count, comments_count, reach, saved, shares FROM staging.posts WHERE user_id = $1 ORDER BY posted_at DESC LIMIT 250',[userId]),
    pool.query('SELECT ig_comment_id, ig_media_id, username, text, posted_at FROM staging.comments WHERE user_id = $1 ORDER BY posted_at DESC LIMIT 100',[userId]),
  ])
  const data = normalize(p.rows[0],m.rows,c.rows)
  const posts = data.posts.filter(x=>(!from||x.date>=from)&&(!through||x.date<=through))
  const a = analytics(posts,commentsFor(data.comments,posts))
  const today = dateKey()
  const weeks = weekly(data.posts,data.comments,week?weekKey(week):addDays(weekKey(today),-7))
  switch (feature) {
    case 'dashboard': case 'report': return {profile:data.profile ?? null,analytics:a}
    case 'post': return posts.find(x=>x.id===body.id) || null
    case 'best-time': return {slots:a.slots, recommended:a.topSlots}
    case 'recommendations': return recommendations(a,weeks[0])
    case 'weekly': return weeks
    case 'alerts': return makeAlerts(a,weeks,posts[0],today)
    case 'topics': case 'niche': return feature==='niche'&&niches.includes(body.niche)?a.byTopic.filter(x=>x.group===body.niche):a.byTopic
    case 'assistant': return text(body.question,300)&&languages.includes(body.language)?answer(body.question,a,weeks,body.language):null
    case 'engagement': return formats.includes(body.format)&&whole(body.day,0,6)&&whole(body.hour,0,23)&&whole(body.length,0,2200)&&whole(body.tags,0,30)?classify(a,body):null
    default: return null
  }
}
