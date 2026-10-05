/** Average colour of an image (as #RRGGBB), ignoring near-white and near-black pixels. Browser only. */
export function averageColor(url: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const size = 48
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        if (!ctx) return resolve(null)
        ctx.drawImage(img, 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size).data
        let r = 0, g = 0, b = 0, n = 0
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] + data[i + 1] + data[i + 2]) / 3
          if (data[i + 3] < 200 || lum > 245 || lum < 8) continue
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n++
        }
        if (!n) return resolve(null)
        const hex = [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, '0')).join('')
        resolve(`#${hex.toUpperCase()}`)
      } catch {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}
