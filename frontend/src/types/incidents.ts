import type { BusBrief } from './assignments'
import type { DriverBrief } from './trips'

export type IncidentType =
  | 'vehicle_breakdown'
  | 'delayed_trip'
  | 'accident'
  | 'route_deviation'
  | 'student_safety_concern'
  | 'hardware_failure'
  | 'other'

export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'closed'

export interface IncidentTripBrief {
  id: number
  route_name: string
  bus_registration_number: string
  scheduled_start: string
  status: string
}

export interface Incident {
  id: number
  trip_id: number | null
  bus_id: number | null
  driver_id: number | null
  incident_type: IncidentType
  description: string
  latitude: number | null
  longitude: number | null
  reported_at: string
  status: IncidentStatus
  trip: IncidentTripBrief | null
  bus: BusBrief | null
  driver: DriverBrief | null
}

export interface IncidentInput {
  trip_id?: number | null
  bus_id?: number | null
  incident_type: IncidentType
  description: string
  latitude?: number | null
  longitude?: number | null
}

export interface IncidentUpdate {
  status?: IncidentStatus
  description?: string
}

export interface IncidentList {
  items: Incident[]
  total: number
  limit: number
  offset: number
}

export interface IncidentListParams {
  q?: string
  incident_type?: IncidentType
  status?: IncidentStatus
  trip_id?: number
  bus_id?: number
  driver_id?: number
  limit?: number
  offset?: number
}
