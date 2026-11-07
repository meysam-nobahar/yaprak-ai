import { copyFile, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { StoredSettings } from '../settings'
import type { Category } from '../catalog/categories'
import type { ChannelConfig, ChannelIdentity, LinkToken } from '../messaging/types'
import type { AuditEntry, PromptVersion } from '../audit/types'
import type { Booking } from '../bookings/types'
import type { WaConfig, WaMessage } from '../whatsapp/service'
import type { Quote, QuoteSettings } from '../quotes/types'
import type { StudioScene } from '../studio/types'
import type { AdminBotCode, AdminBotConfig, AdminBotLink, AdminBotMemory, AdminBotPending, AdminBotReminder, AdminBotThread, AdminBotUsage } from '../adminbot/types'
import type { AdminUser, ChatMessageRecord, Collection, Conversation, Customer, Fabric, GenerationJob, OtpRecord, Product, SmsLogEntry, Upload } from '../contracts'

interface Data {
  products: Product[]
  fabrics: Fabric[]
  collections: Collection[]
  uploads: Upload[]
  generations: GenerationJob[]
  users: AdminUser[]
  customers: Customer[]
  settings: StoredSettings[]
  otps: OtpRecord[]
  smsLog: SmsLogEntry[]
  conversations: Conversation[]
  messages: ChatMessageRecord[]
  categories: Category[]
  channels: ChannelConfig[]
  identities: ChannelIdentity[]
  linkTokens: LinkToken[]
  quotes: Quote[]
  quoteSettings: QuoteSettings[]
  promptVersions: PromptVersion[]
  auditLog: AuditEntry[]
  bookings: Booking[]
  waOutbox: WaMessage[]
  waConfig: WaConfig[]
  studioScenes: StudioScene[]
  adminBots: AdminBotConfig[]
  adminBotLinks: AdminBotLink[]
  adminBotCodes: AdminBotCode[]
  adminBotThreads: AdminBotThread[]
  adminBotPending: AdminBotPending[]
  adminBotMemory: AdminBotMemory[]
  adminBotReminders: AdminBotReminder[]
  adminBotUsage: AdminBotUsage[]
  tagRegistry: TagRow[]
}

/** A tag the team made on purpose (so it can be offered before anything uses it). The id is the tag itself. */
export interface TagRow {
  id: string
  createdAt: string
  by?: string
}

const empty = (): Data => ({ products: [], fabrics: [], collections: [], uploads: [], generations: [], users: [], customers: [], settings: [], otps: [], smsLog: [], conversations: [], messages: [], categories: [], channels: [], identities: [], linkTokens: [], quotes: [], quoteSettings: [], promptVersions: [], auditLog: [], bookings: [], waOutbox: [], waConfig: [], studioScenes: [], adminBots: [], adminBotLinks: [], adminBotCodes: [], adminBotThreads: [], adminBotPending: [], adminBotMemory: [], adminBotReminders: [], adminBotUsage: [], tagRegistry: [] })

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
  otps: Table<OtpRecord>
  smsLog: Table<SmsLogEntry>
  conversations: Table<Conversation>
  messages: Table<ChatMessageRecord>
  categories: Table<Category>
  channels: Table<ChannelConfig>
  identities: Table<ChannelIdentity>
  linkTokens: Table<LinkToken>
  quotes: Table<Quote>
  quoteSettings: Table<QuoteSettings>
  promptVersions: Table<PromptVersion>
  auditLog: Table<AuditEntry>
  bookings: Table<Booking>
  waOutbox: Table<WaMessage>
  waConfig: Table<WaConfig>
  studioScenes: Table<StudioScene>
  adminBots: Table<AdminBotConfig>
  adminBotLinks: Table<AdminBotLink>
  adminBotCodes: Table<AdminBotCode>
  adminBotThreads: Table<AdminBotThread>
  adminBotPending: Table<AdminBotPending>
  adminBotMemory: Table<AdminBotMemory>
  adminBotReminders: Table<AdminBotReminder>
  adminBotUsage: Table<AdminBotUsage>
  tagRegistry: Table<TagRow>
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
    let raw: string | undefined
    try {
      raw = await readFile(file, 'utf8')
    } catch (e) {
      // only a missing file means "first run"; any other read error must not be treated as an empty database
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
    }
    if (raw !== undefined) {
      try {
        data = { ...empty(), ...(JSON.parse(raw) as Partial<Data>) }
      } catch (e) {
        // starting empty here would overwrite the real data on the next save
        throw new Error(`Database file ${file} is unreadable (${e instanceof Error ? e.message : 'invalid JSON'}). Not starting so nothing is overwritten; restore it from a ${path.basename(file)}.bak-* copy.`)
      }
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

  // one dated copy per day, last 7 kept (the file is replaced atomically, so a copy is always whole)
  const backup = async () => {
    if (!file) return
    try {
      const stamp = new Date().toISOString().slice(0, 10)
      const target = `${file}.bak-${stamp}`
      await copyFile(file, target).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== 'ENOENT') throw e
      })
      const dir = path.dirname(file)
      const prefix = `${path.basename(file)}.bak-`
      const old = (await readdir(dir)).filter((f) => f.startsWith(prefix)).sort().slice(0, -7)
      await Promise.all(old.map((f) => rm(path.join(dir, f), { force: true })))
    } catch {
      /* a failed backup must never stop the app */
    }
  }
  if (file) {
    void backup()
    setInterval(() => void backup(), 6 * 60 * 60 * 1000).unref()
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
    otps: new Table(data.otps, schedule),
    smsLog: new Table(data.smsLog, schedule),
    conversations: new Table(data.conversations, schedule),
    messages: new Table(data.messages, schedule),
    categories: new Table(data.categories, schedule),
    channels: new Table(data.channels, schedule),
    identities: new Table(data.identities, schedule),
    linkTokens: new Table(data.linkTokens, schedule),
    quotes: new Table(data.quotes, schedule),
    quoteSettings: new Table(data.quoteSettings, schedule),
    promptVersions: new Table(data.promptVersions, schedule),
    auditLog: new Table(data.auditLog, schedule),
    bookings: new Table(data.bookings, schedule),
    waOutbox: new Table(data.waOutbox, schedule),
    waConfig: new Table(data.waConfig, schedule),
    studioScenes: new Table(data.studioScenes, schedule),
    adminBots: new Table(data.adminBots, schedule),
    adminBotLinks: new Table(data.adminBotLinks, schedule),
    adminBotCodes: new Table(data.adminBotCodes, schedule),
    adminBotThreads: new Table(data.adminBotThreads, schedule),
    adminBotPending: new Table(data.adminBotPending, schedule),
    adminBotMemory: new Table(data.adminBotMemory, schedule),
    adminBotReminders: new Table(data.adminBotReminders, schedule),
    adminBotUsage: new Table(data.adminBotUsage, schedule),
    tagRegistry: new Table(data.tagRegistry, schedule),
    async flush() {
      clearTimeout(timer)
      await write()
    },
  }
}
