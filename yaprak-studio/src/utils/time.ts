import { toFa } from './format'

export const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

export function timeAgoFa(iso: string): string {
  const diff = Math.max(0, Date.now() - new Date(iso).getTime())
  const min = Math.floor(diff / 60_000)
  if (min < 1) return 'همین الان'
  if (min < 60) return `${toFa(min)} دقیقه پیش`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${toFa(hours)} ساعت پیش`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'دیروز'
  return `${toFa(days)} روز پیش`
}

export function clockFa(iso: string): string {
  const d = new Date(iso)
  return toFa(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`)
}
