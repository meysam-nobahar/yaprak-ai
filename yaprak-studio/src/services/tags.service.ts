import { API_ENABLED, apiFetch } from '@/lib/api'

export interface TagUsage { name: string; products: number; customers: number; registered: boolean }

const needsServer = () => Promise.reject(new Error('مدیریت برچسب فقط وقتی برنامه به سرور وصل است کار می‌کند.'))

export const tagsService = {
  list: (): Promise<TagUsage[]> => (API_ENABLED ? apiFetch<TagUsage[]>('/api/admin/tags') : Promise.resolve([])),
  add: (name: string): Promise<TagUsage[]> => (API_ENABLED ? apiFetch<TagUsage[]>('/api/admin/tags', { method: 'POST', json: { name } }) : needsServer()),
  /** Renames everywhere; an existing name merges the two tags. */
  rename: (from: string, to: string): Promise<TagUsage[]> => (API_ENABLED ? apiFetch<TagUsage[]>('/api/admin/tags', { method: 'PUT', json: { from, to } }) : needsServer()),
  remove: (name: string): Promise<TagUsage[]> => (API_ENABLED ? apiFetch<TagUsage[]>(`/api/admin/tags?name=${encodeURIComponent(name)}`, { method: 'DELETE' }) : needsServer()),
}
