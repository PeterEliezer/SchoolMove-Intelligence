import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  Assignment,
  AssignmentInput,
  AssignmentList,
  AssignmentListParams,
} from '../types/assignments'

/** Surface backend validation details (e.g. duplicate assignments) when available. */
export function describeAssignmentsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listTransportAssignments(
  params: AssignmentListParams = {},
): Promise<AssignmentList> {
  const { data } = await api.get<AssignmentList>('/api/transport-assignments', { params })
  return data
}

export async function createTransportAssignment(input: AssignmentInput): Promise<Assignment> {
  const { data } = await api.post<Assignment>('/api/transport-assignments', input)
  return data
}

export async function updateTransportAssignment(
  id: number,
  input: Partial<AssignmentInput>,
): Promise<Assignment> {
  const { data } = await api.patch<Assignment>(`/api/transport-assignments/${id}`, input)
  return data
}

export async function deleteTransportAssignment(id: number): Promise<void> {
  await api.delete(`/api/transport-assignments/${id}`)
}
