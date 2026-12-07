import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type {
  AttendanceParams,
  AttendanceReport,
  ChildrenHistory,
  ChildrenHistoryParams,
  IncidentReport,
  ReportOverview,
  TripHistory,
  TripHistoryParams,
} from '../types/reports'

/** Surface backend validation details (e.g. reversed date ranges) when available. */
export function describeReportsError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function getReportOverview(params: {
  since?: string
  until?: string
} = {}): Promise<ReportOverview> {
  const { data } = await api.get<ReportOverview>('/api/reports/overview', { params })
  return data
}

export async function getTripHistory(
  params: TripHistoryParams = {},
): Promise<TripHistory> {
  const { data } = await api.get<TripHistory>('/api/reports/trips', { params })
  return data
}

export async function getIncidentReport(params: {
  since?: string
  until?: string
} = {}): Promise<IncidentReport> {
  const { data } = await api.get<IncidentReport>('/api/reports/incidents', { params })
  return data
}

export async function getAttendanceReport(
  params: AttendanceParams = {},
): Promise<AttendanceReport> {
  const { data } = await api.get<AttendanceReport>('/api/reports/attendance', {
    params,
  })
  return data
}

export async function getChildrenHistory(
  params: ChildrenHistoryParams = {},
): Promise<ChildrenHistory> {
  const { data } = await api.get<ChildrenHistory>('/api/reports/children', {
    params,
  })
  return data
}
