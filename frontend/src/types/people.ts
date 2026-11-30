export type PersonStatus = 'active' | 'inactive' | 'suspended' | 'archived'

export interface GuardianLink {
  id: number
  name: string
  phone: string
  relationship_label: string | null
  is_primary: boolean
}

export interface StudentSummary {
  id: number
  student_code: string
  first_name: string
  last_name: string
  class_name: string | null
  status: PersonStatus
}

export interface Student extends StudentSummary {
  date_of_birth: string | null
  created_at: string
  guardians: GuardianLink[]
}

export interface Guardian {
  id: number
  user_id: number | null
  name: string
  phone: string
  email: string | null
  created_at: string
  students: StudentSummary[]
}

export interface StudentList {
  items: Student[]
  total: number
  limit: number
  offset: number
}

export interface GuardianList {
  items: Guardian[]
  total: number
  limit: number
  offset: number
}

export interface StudentInput {
  student_code: string
  first_name: string
  last_name: string
  class_name?: string | null
  date_of_birth?: string | null
  status?: PersonStatus
}

export interface GuardianInput {
  name: string
  phone: string
  email?: string | null
  user_id?: number | null
}

export interface GuardianLinkInput {
  guardian_id: number
  relationship_label?: string | null
  is_primary?: boolean
}
