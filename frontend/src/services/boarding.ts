import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  BoardingEvent,
  BoardingEventInput,
  BoardingEventList,
  BoardingEventListParams,
  BoardingEventUpdate,
  PassengerManifest,
} from '../types/boarding'

/** Surface backend validation details (e.g. duplicate events) when available. */
export function describeBoardingError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listBoardingEvents(
  params: BoardingEventListParams = {},
): Promise<BoardingEventList> {
  const { data } = await api.get<BoardingEventList>('/api/boarding-events', { params })
  return data
}

export async function recordBoarding(input: BoardingEventInput): Promise<BoardingEvent> {
  const { data } = await api.post<BoardingEvent>('/api/events/boarding', input)
  return data
}

export async function recordExiting(input: BoardingEventInput): Promise<BoardingEvent> {
  const { data } = await api.post<BoardingEvent>('/api/events/exiting', input)
  return data
}

export async function updateBoardingEvent(
  id: number,
  input: BoardingEventUpdate,
): Promise<BoardingEvent> {
  const { data } = await api.patch<BoardingEvent>(`/api/boarding-events/${id}`, input)
  return data
}

export async function getPassengerManifest(tripId: number): Promise<PassengerManifest> {
  const { data } = await api.get<PassengerManifest>(`/api/trips/${tripId}/passengers`)
  return data
}
