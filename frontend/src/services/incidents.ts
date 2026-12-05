import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  Incident,
  IncidentInput,
  IncidentList,
  IncidentListParams,
  IncidentUpdate,
} from '../types/incidents'

/** Surface backend validation details (e.g. scoping errors) when available. */
export function describeIncidentsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listIncidents(
  params: IncidentListParams = {},
): Promise<IncidentList> {
  const { data } = await api.get<IncidentList>('/api/incidents', { params })
  return data
}

export async function getIncident(id: number): Promise<Incident> {
  const { data } = await api.get<Incident>(`/api/incidents/${id}`)
  return data
}

export async function createIncident(input: IncidentInput): Promise<Incident> {
  const { data } = await api.post<Incident>('/api/incidents', input)
  return data
}

export async function updateIncident(
  id: number,
  input: IncidentUpdate,
): Promise<Incident> {
  const { data } = await api.patch<Incident>(`/api/incidents/${id}`, input)
  return data
}
