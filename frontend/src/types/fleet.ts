import type { AuthUser } from './auth'
import type { PersonStatus } from './people'

export type BusStatus = 'active' | 'maintenance' | 'inactive'
export type AssignmentStatus = 'active' | 'inactive'
export type RouteStatus = 'active' | 'inactive' | 'archived'

/** A driver attached to a bus, as returned on the bus record. */
export interface DriverLink {
  id: number
  driver_code: string
  name: string
  effective_date: string
  status: AssignmentStatus
}

export interface Bus {
  id: number
  registration_number: string
  name: string | null
  capacity: number
  device_id: string | null
  status: BusStatus
  drivers: DriverLink[]
}

/** A bus attached to a driver, as returned on the driver record. */
export interface BusLink {
  id: number
  registration_number: string
  name: string | null
  status: BusStatus
  effective_date: string
}

export interface Driver {
  id: number
  user_id: number
  driver_code: string
  phone: string
  status: PersonStatus
  buses: BusLink[]
}

export interface Stop {
  id: number
  route_id: number
  name: string
  latitude: number
  longitude: number
  sequence_number: number
}

export interface Route {
  id: number
  name: string
  description: string | null
  status: RouteStatus
  stops: Stop[]
  student_count: number
}

export interface BusList {
  items: Bus[]
  total: number
  limit: number
  offset: number
}

export interface DriverList {
  items: Driver[]
  total: number
  limit: number
  offset: number
}

export interface RouteList {
  items: Route[]
  total: number
  limit: number
  offset: number
}

export interface BusInput {
  registration_number: string
  name?: string | null
  capacity?: number
  device_id?: string | null
  status?: BusStatus
}

export interface DriverInput {
  user_id: number
  driver_code: string
  phone: string
  status?: PersonStatus
}

export interface DriverLinkInput {
  driver_id: number
  effective_date: string
  status?: AssignmentStatus
}

export interface RouteInput {
  name: string
  description?: string | null
  status?: RouteStatus
}

export interface StopInput {
  name: string
  latitude: number
  longitude: number
  sequence_number: number
}

/** Active driver accounts available when assigning a driver record. */
export type DriverUser = AuthUser
