import type { DriverBrief } from './trips'

export interface InspectionTripBrief {
  id: number
  route_name: string
  bus_registration_number: string
  scheduled_start: string
  status: string
}

export interface Inspection {
  id: number
  trip_id: number
  driver_id: number
  passenger_reconciled: boolean
  bus_physically_inspected: boolean
  discrepancy_reported: boolean
  notes: string | null
  completed_at: string | null
  trip: InspectionTripBrief
  driver: DriverBrief
}

export interface InspectionInput {
  passenger_reconciled?: boolean
  bus_physically_inspected?: boolean
  discrepancy_reported?: boolean
  notes?: string | null
}

export interface InspectionList {
  items: Inspection[]
  total: number
  limit: number
  offset: number
}

export interface InspectionListParams {
  trip_id?: number
  driver_id?: number
  discrepancy_reported?: boolean
  limit?: number
  offset?: number
}
