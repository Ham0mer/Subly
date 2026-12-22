import { create } from 'zustand'
import i18n from '../i18n'
import type { Language } from '../i18n/languages'

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Private sessions keep the in-memory preference. */
  }
}
interface Preferences {
  ios: boolean
  toggleIOS: (value: boolean) => void
  setLanguage: (code: Language) => void
}
export const usePreferences = create<Preferences>((set) => ({
  ios: read('subly.ios') === 'yes',
  toggleIOS(value) {
    set({ ios: value })
    save('subly.ios', value ? 'yes' : 'no')
  },
  setLanguage(code) {
    save('subly.language', code)
    void i18n.changeLanguage(code)
  },
}))
