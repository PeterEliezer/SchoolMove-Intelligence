import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  FingerprintEnrollment,
  FingerprintEnrollmentInput,
  FingerprintEnrollmentList,
  FingerprintEnrollmentListParams,
} from '../types/fingerprints'

/** Surface backend validation/conflict details when available. */
export function describeFingerprintsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listEnrollments(
  params: FingerprintEnrollmentListParams = {},
): Promise<FingerprintEnrollmentList> {
  const { data } = await api.get<FingerprintEnrollmentList>('/api/fingerprint-enrollments', {
    params,
  })
  return data
}

export async function createEnrollment(
  input: FingerprintEnrollmentInput,
): Promise<FingerprintEnrollment> {
  const { data } = await api.post<FingerprintEnrollment>('/api/fingerprint-enrollments', input)
  return data
}

export async function updateEnrollment(
  id: number,
  input: Partial<Omit<FingerprintEnrollmentInput, 'student_id'>>,
): Promise<FingerprintEnrollment> {
  const { data } = await api.patch<FingerprintEnrollment>(`/api/fingerprint-enrollments/${id}`, input)
  return data
}

export async function deleteEnrollment(id: number): Promise<void> {
  await api.delete(`/api/fingerprint-enrollments/${id}`)
}
