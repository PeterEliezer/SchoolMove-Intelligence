import type { BusStatus, RouteStatus } from './fleet'
import type { PersonStatus } from './people'

export type AssignmentStatus = 'active' | 'inactive'

export interface StudentBrief {
  id: number
  student_code: string
  first_name: string
  last_name: string
  class_name: string | null
  status: PersonStatus
}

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

export interface StopBrief {
  id: number
  name: string
  sequence_number: number
}

export interface Assignment {
  id: number
  student_id: number
  route_id: number
  bus_id: number | null
  pickup_stop_id: number | null
  dropoff_stop_id: number | null
  effective_date: string
  status: AssignmentStatus
  student: StudentBrief
  route: RouteBrief
  bus: BusBrief | null
  pickup_stop: StopBrief | null
  dropoff_stop: StopBrief | null
}

export interface AssignmentInput {
  student_id: number
  route_id: number
  bus_id?: number | null
  pickup_stop_id?: number | null
  dropoff_stop_id?: number | null
  effective_date: string
  status?: AssignmentStatus
}

export interface AssignmentList {
  items: Assignment[]
  total: number
  limit: number
  offset: number
}

export interface AssignmentListParams {
  q?: string
  status?: AssignmentStatus
  student_id?: number
  route_id?: number
  bus_id?: number
  limit?: number
  offset?: number
}
