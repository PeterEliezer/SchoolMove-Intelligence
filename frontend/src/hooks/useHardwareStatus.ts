import { useEffect, useState } from 'react'
import { getHealth } from '../services/api'

export interface HardwareStatus {
  connected: boolean
  devicesOnline: number
  known: boolean
}

const initialStatus: HardwareStatus = {
  connected: false,
  devicesOnline: 0,
  known: false,
}

let snapshot = initialStatus
let lastFetch = 0
let inflight: Promise<void> | null = null
const listeners = new Set<(value: HardwareStatus) => void>()

function publish(next: HardwareStatus) {
  snapshot = next
  listeners.forEach((listener) => listener(next))
}

function refresh(): Promise<void> {
  if (inflight) return inflight
  inflight = (async () => {
    try {
      const health = await getHealth()
      publish({
        connected: Boolean(health.hardware_connected),
        devicesOnline: health.devices_online ?? 0,
        known: true,
      })
    } catch {
      // A sleeping or unreachable backend must never be shown as connected.
      publish({ ...snapshot, connected: false, known: false })
    } finally {
      lastFetch = Date.now()
      inflight = null
    }
  })()
  return inflight
}

/**
 * Shared health probe for hardware status. A device only counts as connected
 * when the backend has heard a recent authenticated heartbeat.
 */
export function useHardwareStatus(refreshMs = 60000): HardwareStatus {
  const [status, setStatus] = useState(snapshot)

  useEffect(() => {
    listeners.add(setStatus)
    if (Date.now() - lastFetch > 15000) void refresh()
    const timer = window.setInterval(() => void refresh(), refreshMs)
    return () => {
      listeners.delete(setStatus)
      window.clearInterval(timer)
    }
  }, [refreshMs])

  return status
}
