import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { StoredSettings } from '../settings'
import type { AdminUser, Collection, Customer, Fabric, GenerationJob, Product, Upload } from '../contracts'

interface Data {
  products: Product[]
  fabrics: Fabric[]
  collections: Collection[]
  uploads: Upload[]
  generations: GenerationJob[]
  users: AdminUser[]
  customers: Customer[]
  settings: StoredSettings[]
}

const empty = (): Data => ({ products: [], fabrics: [], collections: [], uploads: [], generations: [], users: [], customers: [], settings: [] })

export class Table<T extends { id: string }> {
  constructor(
    private readonly rows: T[],
    private readonly persist: () => void
  ) {}
  list(): T[] {
    return this.rows.map((r) => structuredClone(r))
  }
  get(id: string): T | undefined {
    const r = this.rows.find((x) => x.id === id)
    return r ? structuredClone(r) : undefined
  }
  find(pred: (row: T) => boolean): T | undefined {
    const r = this.rows.find(pred)
    return r ? structuredClone(r) : undefined
  }
  filter(pred: (row: T) => boolean): T[] {
    return this.rows.filter(pred).map((r) => structuredClone(r))
  }
  upsert(row: T): T {
    const i = this.rows.findIndex((x) => x.id === row.id)
    if (i >= 0) this.rows[i] = structuredClone(row)
    else this.rows.push(structuredClone(row))
    this.persist()
    return structuredClone(row)
  }
  remove(id: string): boolean {
    const i = this.rows.findIndex((x) => x.id === id)
    if (i < 0) return false
    this.rows.splice(i, 1)
    this.persist()
    return true
  }
  get size() {
    return this.rows.length
  }
}

export interface Db {
  products: Table<Product>
  fabrics: Table<Fabric>
  collections: Table<Collection>
  uploads: Table<Upload>
  generations: Table<GenerationJob>
  users: Table<AdminUser>
  customers: Table<Customer>
  settings: Table<StoredSettings>
  flush(): Promise<void>
}

/**
 * Tiny JSON-file database: whole dataset in memory, atomic writes (temp file + rename).
 * Fine for the MVP; swap for Postgres behind the same Table API when the data outgrows it.
 * Without a file path it is purely in memory (tests).
 */
export async function createDb(file?: string): Promise<Db> {
  let data = empty()
  if (file) {
    try {
      data = { ...empty(), ...(JSON.parse(await readFile(file, 'utf8')) as Partial<Data>) }
    } catch {
      /* first run */
    }
  }

  let timer: NodeJS.Timeout | undefined
  let writing: Promise<void> = Promise.resolve()
  const write = () => {
    if (!file) return Promise.resolve()
    writing = writing.then(async () => {
      await mkdir(path.dirname(file), { recursive: true })
      const tmp = `${file}.${process.pid}.tmp`
      await writeFile(tmp, JSON.stringify(data))
      await rename(tmp, file)
    })
    return writing
  }
  const schedule = () => {
    if (!file) return
    clearTimeout(timer)
    timer = setTimeout(() => void write(), 150)
    timer.unref()
  }

  return {
    products: new Table(data.products, schedule),
    fabrics: new Table(data.fabrics, schedule),
    collections: new Table(data.collections, schedule),
    uploads: new Table(data.uploads, schedule),
    generations: new Table(data.generations, schedule),
    users: new Table(data.users, schedule),
    customers: new Table(data.customers, schedule),
    settings: new Table(data.settings, schedule),
    async flush() {
      clearTimeout(timer)
      await write()
    },
  }
}
