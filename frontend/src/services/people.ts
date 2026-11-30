import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  Guardian,
  GuardianInput,
  GuardianLink,
  GuardianLinkInput,
  GuardianList,
  PersonStatus,
  Student,
  StudentInput,
  StudentList,
} from '../types/people'

export interface PeopleListParams {
  q?: string
  status?: PersonStatus
  limit?: number
  offset?: number
}

/** Surface backend validation details (e.g. duplicate student code) when available. */
export function describePeopleError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listStudents(params: PeopleListParams = {}): Promise<StudentList> {
  const { data } = await api.get<StudentList>('/api/students', { params })
  return data
}

export async function createStudent(input: StudentInput): Promise<Student> {
  const { data } = await api.post<Student>('/api/students', input)
  return data
}

export async function updateStudent(id: number, input: Partial<StudentInput>): Promise<Student> {
  const { data } = await api.patch<Student>(`/api/students/${id}`, input)
  return data
}

export async function deleteStudent(id: number): Promise<void> {
  await api.delete(`/api/students/${id}`)
}

export async function listStudentGuardians(studentId: number): Promise<GuardianLink[]> {
  const { data } = await api.get<GuardianLink[]>(`/api/students/${studentId}/guardians`)
  return data
}

export async function linkGuardian(
  studentId: number,
  input: GuardianLinkInput,
): Promise<GuardianLink> {
  const { data } = await api.post<GuardianLink>(
    `/api/students/${studentId}/guardians`,
    input,
  )
  return data
}

export async function unlinkGuardian(studentId: number, guardianId: number): Promise<void> {
  await api.delete(`/api/students/${studentId}/guardians/${guardianId}`)
}

export async function listGuardians(params: PeopleListParams = {}): Promise<GuardianList> {
  const { data } = await api.get<GuardianList>('/api/guardians', { params })
  return data
}

export async function createGuardian(input: GuardianInput): Promise<Guardian> {
  const { data } = await api.post<Guardian>('/api/guardians', input)
  return data
}

export async function updateGuardian(
  id: number,
  input: Partial<GuardianInput>,
): Promise<Guardian> {
  const { data } = await api.patch<Guardian>(`/api/guardians/${id}`, input)
  return data
}

export async function deleteGuardian(id: number): Promise<void> {
  await api.delete(`/api/guardians/${id}`)
}

export async function getMyGuardianProfile(): Promise<Guardian> {
  const { data } = await api.get<Guardian>('/api/guardians/me')
  return data
}
