import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// Hardware status polls the public health endpoint. Tests must not make real
// network calls; individual suites can still override this mock.
vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api')>()
  return {
    ...actual,
    getHealth: vi.fn().mockRejectedValue(new Error('backend offline in tests')),
  }
})

// Vitest reuses the jsdom document within a worker, so unmount explicitly.
afterEach(() => {
  cleanup()
})
