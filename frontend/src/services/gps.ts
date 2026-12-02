import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  GpsLatest,
  GpsPosition,
  GpsPositionInput,
  GpsPositionList,
  GpsPositionListParams,
} from '../types/gps'

/** Surface backend validation details (e.g. mismatched bus/trip) when available. */
export function describeGpsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listGpsPositions(
  params: GpsPositionListParams = {},
): Promise<GpsPositionList> {
  const { data } = await api.get<GpsPositionList>('/api/gps-positions', { params })
  return data
}

export async function getLatestGpsPositions(): Promise<GpsLatest> {
  const { data } = await api.get<GpsLatest>('/api/gps-positions/latest')
  return data
}

export async function getGpsPosition(id: number): Promise<GpsPosition> {
  const { data } = await api.get<GpsPosition>(`/api/gps-positions/${id}`)
  return data
}

export async function recordGpsPosition(input: GpsPositionInput): Promise<GpsPosition> {
  const { data } = await api.post<GpsPosition>('/api/gps-positions', input)
  return data
}

export async function getTripTrack(
  tripId: number,
  params: { limit?: number; offset?: number } = {},
): Promise<GpsPositionList> {
  const { data } = await api.get<GpsPositionList>(`/api/trips/${tripId}/track`, { params })
  return data
}
