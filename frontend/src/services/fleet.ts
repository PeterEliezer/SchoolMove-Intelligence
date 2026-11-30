import { AxiosError } from 'axios'
import { api, describeApiError } from './api'
import type { PersonStatus } from '../types/people'
import type {
  Bus,
  BusInput,
  BusList,
  BusStatus,
  Driver,
  DriverInput,
  DriverLink,
  DriverLinkInput,
  DriverList,
  DriverUser,
  Route,
  RouteInput,
  RouteList,
  RouteStatus,
  Stop,
  StopInput,
} from '../types/fleet'

export interface FleetListParams {
  q?: string
  status?: BusStatus | RouteStatus | PersonStatus
  limit?: number
  offset?: number
}

/** Surface backend validation details (e.g. duplicate registration) when available. */
export function describeFleetError(error: unknown): string {
  if (error instanceof AxiosError) {
    const detail = error.response?.data as { detail?: unknown } | undefined
    if (typeof detail?.detail === 'string') return detail.detail
  }
  return describeApiError(error)
}

export async function listBuses(params: FleetListParams = {}): Promise<BusList> {
  const { data } = await api.get<BusList>('/api/buses', { params })
  return data
}

export async function createBus(input: BusInput): Promise<Bus> {
  const { data } = await api.post<Bus>('/api/buses', input)
  return data
}

export async function updateBus(id: number, input: Partial<BusInput>): Promise<Bus> {
  const { data } = await api.patch<Bus>(`/api/buses/${id}`, input)
  return data
}

export async function deleteBus(id: number): Promise<void> {
  await api.delete(`/api/buses/${id}`)
}

export async function listBusDrivers(busId: number): Promise<DriverLink[]> {
  const { data } = await api.get<DriverLink[]>(`/api/buses/${busId}/drivers`)
  return data
}

export async function linkDriver(busId: number, input: DriverLinkInput): Promise<DriverLink> {
  const { data } = await api.post<DriverLink>(`/api/buses/${busId}/drivers`, input)
  return data
}

export async function unlinkDriver(busId: number, driverId: number): Promise<void> {
  await api.delete(`/api/buses/${busId}/drivers/${driverId}`)
}

export async function listDrivers(params: FleetListParams = {}): Promise<DriverList> {
  const { data } = await api.get<DriverList>('/api/drivers', { params })
  return data
}

export async function createDriver(input: DriverInput): Promise<Driver> {
  const { data } = await api.post<Driver>('/api/drivers', input)
  return data
}

export async function updateDriver(id: number, input: Partial<DriverInput>): Promise<Driver> {
  const { data } = await api.patch<Driver>(`/api/drivers/${id}`, input)
  return data
}

export async function deleteDriver(id: number): Promise<void> {
  await api.delete(`/api/drivers/${id}`)
}

export async function getMyDriverProfile(): Promise<Driver> {
  const { data } = await api.get<Driver>('/api/drivers/me')
  return data
}

/** The driver form selects from active accounts with the driver role. */
export async function listDriverUsers(): Promise<DriverUser[]> {
  const { data } = await api.get<DriverUser[]>('/api/users')
  return data.filter((user) => user.role === 'driver' && user.is_active)
}

export async function listRoutes(params: FleetListParams = {}): Promise<RouteList> {
  const { data } = await api.get<RouteList>('/api/routes', { params })
  return data
}

export async function createRoute(input: RouteInput): Promise<Route> {
  const { data } = await api.post<Route>('/api/routes', input)
  return data
}

export async function updateRoute(id: number, input: Partial<RouteInput>): Promise<Route> {
  const { data } = await api.patch<Route>(`/api/routes/${id}`, input)
  return data
}

export async function deleteRoute(id: number): Promise<void> {
  await api.delete(`/api/routes/${id}`)
}

export async function listRouteStops(routeId: number): Promise<Stop[]> {
  const { data } = await api.get<Stop[]>(`/api/routes/${routeId}/stops`)
  return data
}

export async function createStop(routeId: number, input: StopInput): Promise<Stop> {
  const { data } = await api.post<Stop>(`/api/routes/${routeId}/stops`, input)
  return data
}

export async function updateStop(stopId: number, input: Partial<StopInput>): Promise<Stop> {
  const { data } = await api.patch<Stop>(`/api/stops/${stopId}`, input)
  return data
}

export async function deleteStop(stopId: number): Promise<void> {
  await api.delete(`/api/stops/${stopId}`)
}
