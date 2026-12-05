import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  Inspection,
  InspectionInput,
  InspectionList,
  InspectionListParams,
} from '../types/inspections'

/** Surface backend validation details (e.g. incomplete trips) when available. */
export function describeInspectionsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export function isNotFoundError(error: unknown): boolean {
  return error instanceof AxiosError && error.response?.status === 404
}

export async function listInspections(
  params: InspectionListParams = {},
): Promise<InspectionList> {
  const { data } = await api.get<InspectionList>('/api/inspections', { params })
  return data
}

/** Returns `null` when the trip has not been inspected yet. */
export async function getTripInspection(tripId: number): Promise<Inspection | null> {
  try {
    const { data } = await api.get<Inspection>(`/api/trips/${tripId}/inspection`)
    return data
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw error
  }
}

export async function createTripInspection(
  tripId: number,
  input: InspectionInput,
): Promise<Inspection> {
  const { data } = await api.post<Inspection>(
    `/api/trips/${tripId}/inspection`,
    input,
  )
  return data
}

export async function updateInspection(
  id: number,
  input: InspectionInput,
): Promise<Inspection> {
  const { data } = await api.patch<Inspection>(`/api/inspections/${id}`, input)
  return data
}
