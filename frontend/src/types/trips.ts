import type { BusStatus, RouteStatus } from './fleet'
import type { PersonStatus } from './people'

export type TripStatus = 'scheduled' | 'active' | 'completed' | 'cancelled' | 'delayed'
export type TripType = 'morning' | 'afternoon' | 'other'

export interface RouteBrief {
  id: number
  name: string
  status: RouteStatus
}

export interface BusBrief {
  id: number
  registration_number: string
  name: string | null
  status: BusStatus
}

export interface DriverBrief {
  id: number
  driver_code: string
  name: string
  status: PersonStatus
}

export interface Trip {
  id: number
  route_id: number
  bus_id: number
  driver_id: number
  trip_type: TripType
  scheduled_start: string
  actual_start: string | null
  actual_end: string | null
  status: TripStatus
  created_at: string
  route: RouteBrief
  bus: BusBrief
  driver: DriverBrief
}

export interface TripInput {
  route_id: number
  bus_id: number
  driver_id: number
  trip_type: TripType
  scheduled_start: string
}

export interface TripList {
  items: Trip[]
  total: number
  limit: number
  offset: number
}

export interface TripListParams {
  q?: string
  status?: TripStatus
  trip_type?: TripType
  driver_id?: number
  route_id?: number
  bus_id?: number
  limit?: number
  offset?: number
}
