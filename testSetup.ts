import '@testing-library/jest-dom/vitest'
import { vi } from 'vitest'

// Minimal clipboard mock for tests running in JSDOM
if (!('clipboard' in navigator)) {
  // @ts-expect-error augment navigator for tests
  navigator.clipboard = { writeText: vi.fn(async () => {}) }
}
