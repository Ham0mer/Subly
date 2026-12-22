import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ServerError } from './errors'

// Only accept known field names. A server response must not select arbitrary form paths.
export function fieldError<T extends FieldValues>(
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
) {
  return (error: unknown): boolean => {
    if (!(error instanceof ServerError)) return false
    const key = error.field?.replace(/\.\d+$/, '')
    const name = fields.find((field) => field === key)
    if (!name) return false
    setError(name, { type: 'server', message: error.message }, { shouldFocus: true })
    return true
  }
}
