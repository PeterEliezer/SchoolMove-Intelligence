import type { StopBrief, StudentBrief } from './assignments'
import type { Trip, TripStatus } from './trips'

export type BoardingEventType = 'boarding' | 'exiting'
export type EventStatus = 'recorded' | 'corrected' | 'void'
export type VerificationMethod = 'fingerprint' | 'manual'
export type PassengerState = 'pending' | 'boarded' | 'exited'

export interface BoardingTripBrief {
  id: number
  route_name: string
  bus_registration_number: string
  scheduled_start: string
  status: TripStatus
}

export interface BoardingEvent {
  id: number
  student_id: number
  trip_id: number
  bus_id: number
  event_type: BoardingEventType
  event_timestamp: string
  latitude: number | null
  longitude: number | null
  verification_method: VerificationMethod
  device_id: string | null
  status: EventStatus
  student: StudentBrief
  trip: BoardingTripBrief
}

export interface BoardingEventInput {
  student_id: number
  trip_id: number
  verification_method?: VerificationMethod
  device_id?: string | null
  latitude?: number | null
  longitude?: number | null
}

export interface BoardingEventUpdate {
  verification_method?: VerificationMethod
  device_id?: string | null
  latitude?: number | null
  longitude?: number | null
  status?: EventStatus
}

export interface BoardingEventList {
  items: BoardingEvent[]
  total: number
  limit: number
  offset: number
}

export interface BoardingEventListParams {
  q?: string
  event_type?: BoardingEventType
  status?: EventStatus
  trip_id?: number
  student_id?: number
  limit?: number
  offset?: number
}

export interface PassengerManifestEntry {
  student: StudentBrief
  assignment_id: number
  pickup_stop: StopBrief | null
  dropoff_stop: StopBrief | null
  boarding: BoardingEvent | null
  exiting: BoardingEvent | null
  state: PassengerState
}

export interface PassengerManifest {
  trip: Trip
  items: PassengerManifestEntry[]
  expected: number
  boarded: number
  exited: number
}
