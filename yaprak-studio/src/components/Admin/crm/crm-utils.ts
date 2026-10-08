const TINTS = [
  'bg-brand-sage/60 text-brand-green',
  'bg-info/10 text-info',
  'bg-warning/10 text-warning',
  'bg-success/10 text-success',
  'bg-chart-3/20 text-text-primary',
] as const

/** The same name always gets the same soft colour, so a customer is easy to spot across the board. */
export function avatarTint(name: string): string {
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TINTS[h % TINTS.length]
}

const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' })
const dateTime = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' })

export const dateFa = (iso: string) => date.format(new Date(iso))
export const dateTimeFa = (iso: string) => dateTime.format(new Date(iso))
