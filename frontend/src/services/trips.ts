import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type { Trip, TripInput, TripList, TripListParams } from '../types/trips'

/** Surface backend validation details (e.g. illegal transitions) when available. */
export function describeTripsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listTrips(params: TripListParams = {}): Promise<TripList> {
  const { data } = await api.get<TripList>('/api/trips', { params })
  return data
}

export async function createTrip(input: TripInput): Promise<Trip> {
  const { data } = await api.post<Trip>('/api/trips', input)
  return data
}

export async function updateTrip(id: number, input: Partial<TripInput>): Promise<Trip> {
  const { data } = await api.patch<Trip>(`/api/trips/${id}`, input)
  return data
}

export async function deleteTrip(id: number): Promise<void> {
  await api.delete(`/api/trips/${id}`)
}

export async function startTrip(id: number): Promise<Trip> {
  const { data } = await api.post<Trip>(`/api/trips/${id}/start`)
  return data
}

export async function completeTrip(id: number): Promise<Trip> {
  const { data } = await api.post<Trip>(`/api/trips/${id}/complete`)
  return data
}

export async function cancelTrip(id: number): Promise<Trip> {
  const { data } = await api.post<Trip>(`/api/trips/${id}/cancel`)
  return data
}

export async function delayTrip(id: number): Promise<Trip> {
  const { data } = await api.post<Trip>(`/api/trips/${id}/delay`)
  return data
}
