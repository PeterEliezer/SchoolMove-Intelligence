import type { StudentSummary } from './people'

export type RfidCardStatus = 'pending' | 'enrolled' | 'disabled'

export interface RfidCard {
  id: number
  student_id: number
  uid: string
  label: string | null
  status: RfidCardStatus
  assigned_at: string | null
  disabled_at: string | null
  student: StudentSummary
}

export interface RfidCardInput {
  student_id: number
  uid: string
  label: string | null
  status: RfidCardStatus
}

export interface RfidCardList {
  items: RfidCard[]
  total: number
  limit: number
  offset: number
}

export interface RfidCardListParams {
  q?: string
  status?: RfidCardStatus
  student_id?: number
  limit?: number
  offset?: number
}
