import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { badRequest, notFound } from '../lib/errors'

export interface Storage {
  put(key: string, data: Buffer): Promise<{ key: string; url: string }>
  get(key: string): Promise<Buffer>
  exists(key: string): Promise<boolean>
  /** Deletes a file; a file that is already gone is not an error. */
  remove(key: string): Promise<void>
}

const safeKey = (key: string) => {
  const clean = path.posix.normalize(key).replace(/^\/+/, '')
  if (clean.startsWith('..') || clean.includes('\0')) throw badRequest('INVALID_PATH', 'مسیر فایل معتبر نیست.')
  return clean
}

/** Files live under <root>/files and are served at /files/<key>. Swap for S3/R2 behind the same interface. */
export function createLocalStorage(root: string): Storage {
  const base = path.join(root, 'files')
  const resolve = (key: string) => path.join(base, safeKey(key))
  return {
    async put(key, data) {
      const k = safeKey(key)
      const file = resolve(k)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, data)
      return { key: k, url: `/files/${k}` }
    },
    async get(key) {
      try {
        return await readFile(resolve(key))
      } catch {
        throw notFound('فایل پیدا نشد.')
      }
    },
    async remove(key) {
      await rm(resolve(key), { force: true })
    },
    async exists(key) {
      try {
        await stat(resolve(key))
        return true
      } catch {
        return false
      }
    },
  }
}

export function createMemoryStorage(): Storage {
  const files = new Map<string, Buffer>()
  return {
    async put(key, data) {
      const k = safeKey(key)
      files.set(k, data)
      return { key: k, url: `/files/${k}` }
    },
    async get(key) {
      const f = files.get(safeKey(key))
      if (!f) throw notFound('فایل پیدا نشد.')
      return f
    },
    async remove(key) {
      files.delete(safeKey(key))
    },
    async exists(key) {
      return files.has(safeKey(key))
    },
  }
}

/**
 * Resolves an image URL stored in the catalog to bytes.
 * Only our own files (/files/...) and the static catalog assets are allowed; remote URLs are refused (SSRF).
 */
export async function loadImageByUrl(url: string, opts: { storage: Storage; assetsDir: string }): Promise<Buffer> {
  if (url.startsWith('/files/')) return opts.storage.get(url.slice('/files/'.length))
  if (url.startsWith('/') && !url.startsWith('//')) {
    const file = path.resolve(opts.assetsDir, '.' + path.posix.normalize(url))
    if (!file.startsWith(path.resolve(opts.assetsDir) + path.sep)) throw badRequest('INVALID_PATH', 'مسیر تصویر معتبر نیست.')
    try {
      return await readFile(file)
    } catch {
      throw notFound('تصویر پیدا نشد.')
    }
  }
  throw badRequest('REMOTE_IMAGE_REFUSED', 'تصویر باید از فایل‌های خود سامانه باشد.')
}
