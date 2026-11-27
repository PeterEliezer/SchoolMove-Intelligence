import { useCallback, useEffect, useState } from 'react'
import { describeApiError } from '../services/api'
import { getMeta } from '../services/meta'
import type { MetaResponse } from '../types/meta'

type MetaState =
  | { kind: 'loading' }
  | { kind: 'success'; data: MetaResponse }
  | { kind: 'error'; message: string }

export function useMeta() {
  const [state, setState] = useState<MetaState>({ kind: 'loading' })

  const reload = useCallback(async () => {
    setState({ kind: 'loading' })
    try {
      const data = await getMeta()
      setState({ kind: 'success', data })
    } catch (error) {
      setState({ kind: 'error', message: describeApiError(error) })
    }
  }, [])

  useEffect(() => {
    void reload()
  }, [reload])

  return { ...state, reload }
}
