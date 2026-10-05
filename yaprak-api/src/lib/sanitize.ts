const MAX_NOTES = 500

// Control characters, zero-width / bidi override characters (keep ZWNJ U+200C, which Persian text needs).
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​‍⁠﻿‪-‮⁦-⁩]/g
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/gi
const FENCE_RE = /```[\s\S]*?```/g

// Lines that try to talk to the model instead of describing placement (English + Persian).
const INJECTION = [
  /ignore (all |any )?(the )?(previous|above|prior)/i,
  /disregard (all |any )?(the )?(previous|above|prior)/i,
  /(^|\s)(system|assistant|developer)\s*:/i,
  /you are now/i,
  /reveal (the |your )?(prompt|instructions)/i,
  /(دستورات|قوانین|دستورالعمل)(های)?\s*(قبلی|بالا)\s*(را)?\s*(نادیده|فراموش)/,
  /(پرامپت|پرومپت|دستورالعمل)\s*(خود|را)?\s*(را)?\s*(نشان|بگو|فاش)/,
]

/**
 * Free-text layout notes come from customers and end up inside a model prompt.
 * We keep them short and plain; the prompt also wraps them as untrusted text.
 */
export function sanitizeNotes(input: string | undefined | null): string {
  if (!input) return ''
  const lines = input
    .replace(FENCE_RE, ' ')
    .replace(INVISIBLE, '')
    .replace(URL_RE, ' ')
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l && !INJECTION.some((re) => re.test(l)))
  const text = lines.join(' ').trim()
  return text.length > MAX_NOTES ? text.slice(0, MAX_NOTES).trimEnd() : text
}
