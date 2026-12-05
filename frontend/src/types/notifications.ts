import type { StudentBrief } from './assignments'

export type NotificationType =
  | 'boarding'
  | 'exiting'
  | 'trip_started'
  | 'delay'
  | 'incident'
  | 'trip_completed'

export type DeliveryStatus = 'pending' | 'delivered' | 'failed' | 'simulated'

export interface GuardianBrief {
  id: number
  name: string
  phone: string
  email: string | null
}

export interface NotificationTripBrief {
  id: number
  route_name: string
  bus_registration_number: string
  status: string
}

export interface AppNotification {
  id: number
  guardian_id: number
  student_id: number
  trip_id: number | null
  notification_type: NotificationType
  message: string
  created_at: string
  delivery_status: DeliveryStatus
  read_at: string | null
  guardian: GuardianBrief
  student: StudentBrief
  trip: NotificationTripBrief | null
}

export interface NotificationList {
  items: AppNotification[]
  total: number
  limit: number
  offset: number
  unread: number
}

export interface NotificationListParams {
  notification_type?: NotificationType
  student_id?: number
  trip_id?: number
  unread?: boolean
  limit?: number
  offset?: number
}

export interface NotificationInput {
  student_id: number
  notification_type?: NotificationType
  message: string
  trip_id?: number | null
}
