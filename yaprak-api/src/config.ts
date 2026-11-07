import { randomBytes } from 'node:crypto'
import path from 'node:path'
import { z } from 'zod'

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().default(8787),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DATA_DIR: z.string().default('./data'),
  /** Folder that holds the catalog's static images (e.g. /images/sofa-milano.jpg). */
  ASSETS_DIR: z.string().default('../yaprak-studio/public'),
  /** Built frontend (Vite dist). When set, this server also serves the website, so one container is enough. */
  WEB_DIR: z.string().optional(),

  JWT_SECRET: z.string().min(32).optional(),
  ADMIN_EMAIL: z.string().email().default('admin@yaprak.ir'),
  ADMIN_PASSWORD: z.string().min(8).optional(),
  /** true: put the ADMIN_PASSWORD back on the owner account at boot even if the password was changed in the panel (lost-password recovery). */
  RESET_ADMIN_PASSWORD: z.enum(['true', 'false']).optional(),

  /** OpenRouter is the only AI service (images, chat, room analysis). Without a key the app runs offline until one is entered here or in Admin > Settings. */
  OPENROUTER_API_KEY: z.string().min(10).optional(),
  OPENROUTER_BASE_URL: z.string().url().default('https://openrouter.ai/api/v1'),
  /** Defaults for the models; the admin panel overrides them. Only models from src/openrouter/catalog.ts are accepted. */
  OPENROUTER_IMAGE_MODEL: z.string().optional(),
  OPENROUTER_IMAGE_FALLBACK_MODEL: z.string().optional(),
  OPENROUTER_CHAT_MODEL: z.string().optional(),
  OPENROUTER_CHAT_FALLBACK_MODEL: z.string().optional(),

  /** Public origin of this API (e.g. https://api.yaprak.ir). When set, the image provider fetches photos from it directly instead of using an upload host. */
  PUBLIC_BASE_URL: z.string().url().optional(),
  /** true: bot messages are only recorded, never sent (the default outside production). Set false to message for real while developing. */
  MESSAGING_DRY_RUN: z.enum(['true', 'false']).optional(),
  /** Encrypts saved bot tokens; falls back to JWT_SECRET (changing either one means re-entering the tokens). */
  MESSAGING_SECRET_KEY: z.string().min(16).optional(),

  /** Default of the catalog quality gate (customers see only items the AI can reproduce); the admin panel overrides it. */
  REQUIRE_COMPLETE_CATALOG: z.enum(['true', 'false']).optional(),

  /** Images a visitor may create on one device before signing up (editable in the admin panel). */
  FREE_GENERATIONS: z.coerce.number().int().min(0).max(1000).default(2),

  SMSIR_API_KEY: z.string().min(10).optional(),
  SMSIR_LINE_NUMBER: z.coerce.number().int().positive().optional(),
  SMSIR_OTP_TEMPLATE_ID: z.coerce.number().int().positive().optional(),

  GENERATION_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(2),
  GENERATION_TIMEOUT_MS: z.coerce.number().int().min(1000).default(150_000),
  GENERATION_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),
  /** All attempts of one picture together. The customer's page waits a little longer than this, so it always hears the end. */
  GENERATION_BUDGET_MS: z.coerce.number().int().min(10_000).default(240_000),
  DAILY_GENERATIONS_PER_CLIENT: z.coerce.number().int().min(1).default(30),
  MOCK_DELAY_MS: z.coerce.number().int().min(0).default(2500),
})

export type Config = Omit<z.infer<typeof schema>, 'JWT_SECRET' | 'ADMIN_PASSWORD'> & {
  JWT_SECRET: string
  /** Set when the admin password was generated at boot (development only). */
  ADMIN_PASSWORD: string
  generatedAdminPassword: boolean
  dataDir: string
  assetsDir: string
  webDir?: string
  messagingDryRun: boolean
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // "KEY=" lines copied from .env.example mean "not set", not an invalid empty value
  const parsed = schema.safeParse(Object.fromEntries(Object.entries(env).filter(([, v]) => v !== '')))
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')
    throw new Error(`Invalid environment: ${issues}`)
  }
  const e = parsed.data
  const production = e.NODE_ENV === 'production'

  if (production && (!e.JWT_SECRET || !e.ADMIN_PASSWORD)) {
    throw new Error('JWT_SECRET (32+ chars) and ADMIN_PASSWORD (8+ chars) are required in production.')
  }

  return {
    ...e,
    JWT_SECRET: e.JWT_SECRET ?? randomBytes(32).toString('hex'),
    ADMIN_PASSWORD: e.ADMIN_PASSWORD ?? randomBytes(9).toString('base64url'),
    generatedAdminPassword: !e.ADMIN_PASSWORD,
    dataDir: path.resolve(e.DATA_DIR),
    assetsDir: path.resolve(e.ASSETS_DIR),
    webDir: e.WEB_DIR ? path.resolve(e.WEB_DIR) : undefined,
    messagingDryRun: e.MESSAGING_DRY_RUN ? e.MESSAGING_DRY_RUN === 'true' : !production,
  }
}
