import { API_ENABLED, apiFetch } from '@/lib/api'

export interface StaffPreviewJob {
  id: string
  status: 'queued' | 'running' | 'succeeded' | 'failed'
  progress: number
  roomPhotoUrl: string
  result: { imageUrl: string } | null
  error: { message: string } | null
}

export interface IStaffPreviewService {
  uploadRoomPhoto(customerId: string, file: File): Promise<{ id: string; url: string }>
  create(customerId: string, input: { roomPhotoId: string; productId: string; fabricId: string; notes?: string }): Promise<StaffPreviewJob>
  status(jobId: string): Promise<StaffPreviewJob>
}

const http: IStaffPreviewService = {
  uploadRoomPhoto: (customerId, file) => {
    const form = new FormData()
    form.append('file', file)
    return apiFetch(`/api/admin/crm/customers/${customerId}/room-photo`, { method: 'POST', body: form })
  },
  create: (customerId, input) => apiFetch<StaffPreviewJob>(`/api/admin/crm/customers/${customerId}/previews`, { method: 'POST', json: input }),
  status: (jobId) => apiFetch<StaffPreviewJob>(`/api/admin/crm/previews/${jobId}`),
}

const needsServer = () => Promise.reject(new Error('ساخت پیش‌نمایش برای مشتری فقط با اتصال به سرور ممکن است.'))

export const staffPreviewService: IStaffPreviewService = API_ENABLED ? http : { uploadRoomPhoto: needsServer, create: needsServer, status: needsServer }
