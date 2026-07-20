// Profile picture helpers. Stored per-user in localStorage as a small
// center-cropped JPEG data URL (128px), so it works with or without Supabase.

const key = (userId) => `acpl_avatar_${userId}`

export const loadAvatar = (userId) => localStorage.getItem(key(userId))
export const saveAvatar = (userId, dataUrl) => localStorage.setItem(key(userId), dataUrl)
export const clearAvatar = (userId) => localStorage.removeItem(key(userId))

/** Reads an image file, center-crops to a square and shrinks it to 128px. */
export function fileToAvatar(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      return reject(new Error('Please choose an image file.'))
    }
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const size = 128
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const s = Math.min(img.width, img.height)
      canvas.getContext('2d').drawImage(
        img,
        (img.width - s) / 2, (img.height - s) / 2, s, s,
        0, 0, size, size
      )
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read that image.'))
    }
    img.src = url
  })
}
