import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { createDb } from '../src/db/store'

const tmp = () => mkdtempSync(path.join(tmpdir(), 'yaprak-db-'))

describe('json database', () => {
  it('treats a missing file as a first run and saves on flush', async () => {
    const file = path.join(tmp(), 'db.json')
    const db = await createDb(file)
    db.customers.upsert({ id: 'c1', username: 'ali', name: 'Ali', passwordHash: 'x', createdAt: new Date().toISOString() })
    await db.flush()
    expect(JSON.parse(readFileSync(file, 'utf8')).customers).toHaveLength(1)
  })

  it('refuses to start on a corrupt file and leaves it untouched', async () => {
    const file = path.join(tmp(), 'db.json')
    writeFileSync(file, '{"customers": [ {"id": "c1"')
    await expect(createDb(file)).rejects.toThrow(/unreadable/)
    expect(readFileSync(file, 'utf8')).toBe('{"customers": [ {"id": "c1"')
  })

  it('keeps a dated backup of an existing database', async () => {
    const dir = tmp()
    const file = path.join(dir, 'db.json')
    writeFileSync(file, JSON.stringify({ customers: [{ id: 'c1', username: 'ali', name: 'Ali', passwordHash: 'x', createdAt: '2026-01-01' }] }))
    await createDb(file)
    await new Promise((r) => setTimeout(r, 200))
    const backups = readdirSync(dir).filter((f) => f.startsWith('db.json.bak-'))
    expect(backups).toHaveLength(1)
    expect(JSON.parse(readFileSync(path.join(dir, backups[0]), 'utf8')).customers[0].id).toBe('c1')
  })
})
