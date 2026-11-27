export interface ModuleInfo {
  key: string
  name: string
  phase: number
  status: 'available' | 'planned'
}

export interface MetaResponse {
  app: string
  version: string
  phase: number
  phase_name: string
  modules: ModuleInfo[]
}
