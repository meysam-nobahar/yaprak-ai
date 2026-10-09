import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'

const key = (secret: string) => Buffer.from(hkdfSync('sha256', secret, 'yaprak-messaging', 'channel-token', 32))

/** AES-256-GCM, so a copy of the database file alone does not reveal a bot token. Format: iv.tag.data, all base64url. */
export function encryptSecret(plain: string, secret: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(secret), iv)
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString('base64url')).join('.')
}

/** Returns undefined when the value cannot be read (a different server secret, or a damaged value). */
export function decryptSecret(stored: string, secret: string): string | undefined {
  try {
    const [iv, tag, data] = stored.split('.').map((p) => Buffer.from(p, 'base64url'))
    const decipher = createDecipheriv('aes-256-gcm', key(secret), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
  } catch {
    return undefined
  }
}
