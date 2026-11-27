import { api } from './api'
import type { MetaResponse } from '../types/meta'

export async function getMeta(): Promise<MetaResponse> {
  const { data } = await api.get<MetaResponse>('/api/meta')
  return data
}
