// Keep browser tests deterministic across devices and CI locales.
import { vi } from 'vitest'
if (typeof window !== 'undefined') {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['zh-CN'])
}
