import type { BusBrief, TripStatus } from './trips'

export type GpsSource = 'device' | 'simulation' | 'manual'

export interface GpsTripBrief {
  id: number
  route_name: string
  status: TripStatus
}

export interface GpsPosition {
  id: number
  bus_id: number
  trip_id: number | null
  latitude: number
  longitude: number
  recorded_at: string
  source: GpsSource
  accuracy: number | null
  bus: BusBrief
  trip: GpsTripBrief | null
}

export interface GpsPositionInput {
  bus_id: number
  trip_id?: number | null
  latitude: number
  longitude: number
  accuracy?: number | null
  recorded_at?: string | null
  source?: GpsSource
}

export interface GpsPositionList {
  items: GpsPosition[]
  total: number
  limit: number
  offset: number
}

export interface GpsLatest {
  items: GpsPosition[]
  count: number
}

export interface GpsPositionListParams {
  bus_id?: number
  trip_id?: number
  source?: GpsSource
  since?: string
  until?: string
  limit?: number
  offset?: number
}
