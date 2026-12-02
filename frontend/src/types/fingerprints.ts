import type { PersonStatus } from './people'

export type EnrollmentStatus = 'pending' | 'enrolled' | 'disabled'

export interface EnrollmentStudentBrief {
  id: number
  student_code: string
  first_name: string
  last_name: string
  class_name: string | null
  status: PersonStatus
}

export interface FingerprintEnrollment {
  id: number
  student_id: number
  sensor_template_id: string
  sensor_device_id: string | null
  status: EnrollmentStatus
  enrolled_at: string | null
  disabled_at: string | null
  student: EnrollmentStudentBrief
}

export interface FingerprintEnrollmentInput {
  student_id: number
  sensor_template_id: string
  sensor_device_id?: string | null
  status?: EnrollmentStatus
}

export interface FingerprintEnrollmentList {
  items: FingerprintEnrollment[]
  total: number
  limit: number
  offset: number
}

export interface FingerprintEnrollmentListParams {
  q?: string
  status?: EnrollmentStatus
  student_id?: number
  limit?: number
  offset?: number
}
