import path from 'node:path'
import type { Config } from '../../config'
import { GeminiProvider } from './gemini'
import { KieProvider } from './kie'
import { MockProvider } from './mock'
import { OpenRouterProvider } from './openrouter'
import type { ImageProvider } from './types'

export function createProvider(config: Config): ImageProvider {
  if (config.provider === 'kie') return new KieProvider({ apiKey: config.KIE_API_KEY!, model: config.KIE_IMAGE_MODEL, cacheFile: path.join(config.dataDir, 'kie-uploads.json') })
  if (config.provider === 'openrouter' && config.OPENROUTER_API_KEY) return new OpenRouterProvider({ apiKey: config.OPENROUTER_API_KEY, model: config.OPENROUTER_IMAGE_MODEL, baseUrl: config.OPENROUTER_BASE_URL })
  if (config.provider === 'gemini') return new GeminiProvider({ apiKey: config.GEMINI_API_KEY!, model: config.GEMINI_IMAGE_MODEL })
  return new MockProvider(config.MOCK_DELAY_MS)
}

export * from './types'
export { GeminiProvider } from './gemini'
export { MockProvider } from './mock'
export { KieProvider } from './kie'
export { OpenRouterProvider } from './openrouter'
