import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  AppNotification,
  NotificationInput,
  NotificationList,
  NotificationListParams,
} from '../types/notifications'

/** Surface backend validation details when available. */
export function describeNotificationsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listNotifications(
  params: NotificationListParams = {},
): Promise<NotificationList> {
  const { data } = await api.get<NotificationList>('/api/notifications', { params })
  return data
}

export async function getNotification(id: number): Promise<AppNotification> {
  const { data } = await api.get<AppNotification>(`/api/notifications/${id}`)
  return data
}

export async function setNotificationRead(
  id: number,
  read: boolean,
): Promise<AppNotification> {
  const { data } = await api.patch<AppNotification>(`/api/notifications/${id}`, {
    read,
  })
  return data
}

export async function markAllNotificationsRead(): Promise<{ updated: number }> {
  const { data } = await api.post<{ updated: number }>('/api/notifications/read-all')
  return data
}

export async function createNotification(
  input: NotificationInput,
): Promise<NotificationList> {
  const { data } = await api.post<NotificationList>('/api/notifications', input)
  return data
}
