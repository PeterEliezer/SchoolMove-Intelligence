import type { StudentBrief } from './assignments'
import type { TripStatus, TripType } from './trips'

export interface ReportTotals {
  students: number
  guardians: number
  buses: number
  drivers: number
  routes: number
  trips: number
  notifications: number
  incidents: number
  inspections: number
}

export interface AttendanceSummary {
  boarding_events: number
  exiting_events: number
  completed_trips: number
  trips_with_inspection: number
  trips_missing_inspection: number
  inspections_with_discrepancy: number
}

export interface ReportOverview {
  generated_at: string
  since: string | null
  until: string | null
  totals: ReportTotals
  trips_by_status: Record<string, number>
  incidents_by_type: Record<string, number>
  incidents_by_status: Record<string, number>
  attendance: AttendanceSummary
}

export interface TripHistoryItem {
  id: number
  route_id: number
  bus_id: number
  driver_id: number
  route_name: string
  bus_registration_number: string
  driver_name: string
  trip_type: TripType
  scheduled_start: string
  actual_start: string | null
  actual_end: string | null
  status: TripStatus
  expected_passengers: number
  boarded: number
  exited: number
  inspection_completed: boolean
  inspection_discrepancy: boolean
  inspection_completed_at: string | null
}

export interface TripHistory {
  items: TripHistoryItem[]
  total: number
  limit: number
  offset: number
  since: string | null
  until: string | null
}

export interface TripHistoryParams {
  status?: TripStatus
  route_id?: number
  bus_id?: number
  driver_id?: number
  since?: string
  until?: string
  limit?: number
  offset?: number
}

export interface IncidentReport {
  generated_at: string
  since: string | null
  until: string | null
  total: number
  open: number
  investigating: number
  resolved: number
  closed: number
  by_type: Record<string, number>
  by_status: Record<string, number>
}

export interface AttendanceItem {
  student: StudentBrief
  trips: number
  boarding_events: number
  exiting_events: number
  last_event_at: string | null
}

export interface AttendanceReport {
  items: AttendanceItem[]
  total: number
  limit: number
  offset: number
  since: string | null
  until: string | null
}

export interface AttendanceParams {
  route_id?: number
  bus_id?: number
  since?: string
  until?: string
  limit?: number
  offset?: number
}

export interface ChildTripEntry {
  trip_id: number
  route_name: string
  bus_registration_number: string
  scheduled_start: string
  status: TripStatus
  boarded_at: string | null
  exited_at: string | null
  state: 'pending' | 'boarded' | 'exited'
}

export interface ChildHistory {
  student: StudentBrief
  trips: number
  items: ChildTripEntry[]
}

export interface ChildrenHistory {
  children: ChildHistory[]
  since: string | null
  until: string | null
}

export interface ChildrenHistoryParams {
  since?: string
  until?: string
  limit?: number
}
