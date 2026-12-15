import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  RfidCard,
  RfidCardInput,
  RfidCardList,
  RfidCardListParams,
} from '../types/rfid'

/** Surface backend validation/conflict details when available. */
export function describeRfidError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listCards(
  params: RfidCardListParams = {},
): Promise<RfidCardList> {
  const { data } = await api.get<RfidCardList>('/api/rfid-cards', { params })
  return data
}

export async function createCard(input: RfidCardInput): Promise<RfidCard> {
  const { data } = await api.post<RfidCard>('/api/rfid-cards', input)
  return data
}

export async function updateCard(
  id: number,
  input: Partial<Omit<RfidCardInput, 'student_id'>>,
): Promise<RfidCard> {
  const { data } = await api.patch<RfidCard>(`/api/rfid-cards/${id}`, input)
  return data
}

export async function deleteCard(id: number): Promise<void> {
  await api.delete(`/api/rfid-cards/${id}`)
}
