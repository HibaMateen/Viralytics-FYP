import crypto from 'node:crypto'

const cookie = 'viralytics_session'
const ttl = 7 * 24 * 60 * 60 * 1000
const sign = (value) => crypto.createHmac('sha256', Buffer.from(process.env.ENCRYPTION_KEY, 'hex')).update('session:' + value).digest()
const options = { httpOnly: true, sameSite: 'lax', secure: process.env.IG_REDIRECT_URI?.startsWith('https:') || process.env.NODE_ENV === 'production', path: '/' }

export function startSession(res, id, publishing = false) {
  const value = id + '.' + (Date.now() + ttl) + '.' + Number(publishing)
  res.cookie(cookie, value + '.' + sign(value).toString('hex'), { ...options, maxAge: ttl })
}

export function sessionUser(req) {
  const match = /^(\d+)\.(\d+)\.([01])\.([a-f0-9]{64})$/.exec(req.cookies[cookie] || '')
  if (!match || Number(match[2]) <= Date.now()) return null
  return crypto.timingSafeEqual(Buffer.from(match[4], 'hex'), sign(match.slice(1,4).join('.'))) ? { id:match[1], publishing:match[3]==='1' } : null
}

export function endSession(res) {
  res.clearCookie(cookie, options)
}
