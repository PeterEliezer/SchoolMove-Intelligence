import axios, { AxiosError } from 'axios'
import type { HealthResponse } from '../types/health'
import { getAccessToken } from './token'

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:8000'

export const api = axios.create({
  baseURL: API_BASE_URL,
  // Generous enough for a free-tier backend cold start (Render can take ~60s).
  timeout: 60000,
  headers: { Accept: 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = getAccessToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export function describeApiError(error: unknown): string {
  if (error instanceof AxiosError) {
    if (error.response) return `Backend responded with HTTP ${error.response.status}.`
    if (error.code === 'ECONNABORTED') return 'The backend did not respond in time.'
    return 'Cannot reach the backend. Is the FastAPI server running on port 8000?'
  }
  return 'Unexpected error while contacting the backend.'
}

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await api.get<HealthResponse>('/api/health')
  return data
}
