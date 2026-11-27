import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'
// No test may reach Firebase. The SDK modules are mocked per test; anything unmocked would fail rather than connect.
afterEach(() => { cleanup(); vi.clearAllMocks() })
