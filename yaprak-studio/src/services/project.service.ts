import type { ProjectSummary, SampleRoom } from '../types/journey'
import { mockRecentProjects, mockSampleRooms } from '../data/journey'
import { delay } from './delay'

export interface IProjectService {
  getSampleRooms(): Promise<SampleRoom[]>
  getRecentProjects(): Promise<ProjectSummary[]>
  saveProject(title: string): Promise<{ id: string }>
  requestConsultation(projectTitle: string): Promise<{ ok: true }>
}

export const projectService: IProjectService = {
  getSampleRooms: () => delay(mockSampleRooms),
  getRecentProjects: () => delay(mockRecentProjects),
  saveProject: () => delay({ id: `prj-${Date.now()}` }, 400),
  requestConsultation: () => delay({ ok: true as const }, 500),
}
