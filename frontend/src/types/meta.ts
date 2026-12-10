export interface ModuleInfo {
  key: string
  name: string
  status: 'available' | 'planned'
}

export interface MetaResponse {
  app: string
  version: string
  modules: ModuleInfo[]
}
