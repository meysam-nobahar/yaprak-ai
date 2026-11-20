import type { ProjectSummary, SampleRoom, SavedProject } from '../types/journey'
import { mockRecentProjects, mockSampleRooms } from '../data/journey'
import { delay } from './delay'

export interface IProjectService {
  getSampleRooms(): Promise<SampleRoom[]>
  getRecentProjects(): Promise<ProjectSummary[]>
  /** Keeps the project, or updates it when one with the same id is already kept. Newest first in the list. */
  saveProject(project: SavedProject): Promise<SavedProject>
  getSavedProjects(): Promise<SavedProject[]>
  removeProject(id: string): Promise<void>
  requestConsultation(projectTitle: string): Promise<{ ok: true }>
}

/* ---------- mock: projects kept on this device ---------- */

const KEY = 'yaprak-saved-projects'

const read = (): SavedProject[] => {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SavedProject[]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}
const write = (list: SavedProject[]) => {
  try { localStorage.setItem(KEY, JSON.stringify(list)) } catch { /* private mode: kept for this visit only */ }
}

export const projectService: IProjectService = {
  getSampleRooms: () => delay(mockSampleRooms),
  getRecentProjects: () => delay(mockRecentProjects),
  saveProject: (project) => {
    write([project, ...read().filter((p) => p.id !== project.id)])
    return delay(project, 300)
  },
  getSavedProjects: () => delay(read().sort((a, b) => b.savedAt.localeCompare(a.savedAt)), 150),
  removeProject: (id) => {
    write(read().filter((p) => p.id !== id))
    return delay(undefined, 150)
  },
  requestConsultation: () => delay({ ok: true as const }, 500),
}
