// Provider-neutral storage: provider badalna ho to sirf ye file badalti hai.
// Composer ko sirf uploadVideo() se matlab hai, andar wale provider se nahi.
const PROVIDER = 'cloudinary'
const CLOUDINARY_CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || (import.meta.env.DEV ? 'keiflrz6' : '')
const CLOUDINARY_UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || (import.meta.env.DEV ? 'viralytics_unsigned' : '')

export const canUploadVideo = Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_UPLOAD_PRESET)

export async function uploadVideo(file, onProgress) {
  if (PROVIDER === 'cloudinary') return uploadToCloudinary(file, onProgress)
  throw new Error('Unknown storage provider: ' + PROVIDER)
}

function uploadToCloudinary(file, onProgress) {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET)

    const xhr = new XMLHttpRequest()
    xhr.open('POST', `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let data = {}
      try { data = JSON.parse(xhr.responseText) } catch { /* ignore */ }
      if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
        resolve({ url: data.secure_url, provider: 'cloudinary', providerId: data.public_id })
      } else {
        reject(new Error((data.error && data.error.message) || 'Upload failed (' + xhr.status + ')'))
      }
    }
    xhr.onerror = () => reject(new Error('Upload failed: network error'))
    xhr.send(form)
  })
}
