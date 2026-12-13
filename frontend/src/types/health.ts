export interface DatabaseStatus {
  status: 'ok' | 'unavailable'
  backend: string
  detail: string
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  app: string
  version: string
  timestamp: string
  database: DatabaseStatus
  hardware_connected: boolean
  devices_online?: number
}
