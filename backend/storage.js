import crypto from 'node:crypto';

// Provider-neutral storage cleanup: provider badalna ho to sirf ye file badalti hai.
export async function deleteVideoByUrl(mediaUrl) {
  let u
  try { u = new URL(mediaUrl) } catch { return { deleted: false, skipped: 'bad url' } }
  if (u.hostname === 'res.cloudinary.com') return deleteFromCloudinary(u)
  return { deleted: false, skipped: 'not a cloudinary url' }
}

function cloudinaryPublicId(u) {
  const parts = u.pathname.split('/').filter(Boolean)
  // parts: [cloud_name, 'video', 'upload', 'v123', ...folders, 'file.mp4']
  const up = parts.indexOf('upload')
  if (up < 0) return null
  let rest = parts.slice(up + 1)
  if (rest.length && /^v\d+$/.test(rest[0])) rest = rest.slice(1)
  if (!rest.length) return null
  return decodeURIComponent(rest.join('/')).replace(/\.[^.]+$/, '')
}

async function deleteFromCloudinary(u) {
  const cloud = process.env.CLOUDINARY_CLOUD_NAME
  const key = process.env.CLOUDINARY_API_KEY
  const secret = process.env.CLOUDINARY_API_SECRET
  if (!cloud || !key || !secret) return { deleted: false, skipped: 'cloudinary keys not set in .env' }

  const publicId = cloudinaryPublicId(u)
  if (!publicId) return { deleted: false, skipped: 'could not parse public_id' }

  const timestamp = Math.floor(Date.now() / 1000)
  const toSign = `public_id=${publicId}&timestamp=${timestamp}`
  const signature = crypto.createHash('sha1').update(toSign + secret).digest('hex')

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/video/destroy`, {
    method: 'POST',
    body: new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: key, signature }),
  })
  const data = await res.json().catch(() => ({}))
  if (data.result === 'ok') return { deleted: true, providerId: publicId }
  return { deleted: false, skipped: 'cloudinary: ' + (data.result || res.status) }
}
