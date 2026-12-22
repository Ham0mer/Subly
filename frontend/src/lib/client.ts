import { useEffect, useState } from 'react'
import { QueryClient, QueryCache, MutationCache, useQuery } from '@tanstack/react-query'
import i18n from '../i18n'
import axios from 'axios'
import { createServerError, requireServerSuccess, handleServerError } from './errors'

export const origin = import.meta.env.VITE_API_ORIGIN?.trim().replace(/\/$/, '') || ''
if (origin && (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin))
  throw new Error('VITE_API_ORIGIN 需为完整的 HTTP(S) 来源，不含路径')
export const apiUrl = (path: string) => origin + '/api/' + path

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        if (query.meta?.errorToast !== false) handleServerError(error)
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _ctx, mutation) => {
        if (!mutation.options.onError && mutation.meta?.errorToast !== false) handleServerError(error)
      },
    }),
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        networkMode: 'always',
      },
      mutations: { retry: false, gcTime: 0, networkMode: 'always' },
    },
  })
}
export const queryClient = createAppQueryClient()
export const api = axios.create({
  baseURL: apiUrl(''),
  withCredentials: true,
  headers: { 'X-Subly': '1' },
  transitional: { silentJSONParsing: false },
})
api.interceptors.response.use(undefined, async (error: unknown) => {
  if (axios.isCancel(error)) throw new DOMException('Cancelled', 'AbortError')
  if (!axios.isAxiosError(error) || !error.response) throw new Error(i18n.t('Network unavailable'))
  const { status, data } = error.response
  if (status === 401) {
    queryClient.clear()
    window.dispatchEvent(new Event('subly:unauthorized'))
  }
  const detail = data instanceof Blob ? await new Response(data).json().catch(() => null) : data
  throw createServerError(detail, undefined, status)
})

export function request<T = unknown>(
  path: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal,
  responseType: 'json' | 'blob' = 'json',
  dedupe = true,
): Promise<T> {
  const send = async (abort?: AbortSignal) => {
    const result = await api.request<T>({ url: path, method, data: body, signal: abort, responseType })
    if (result.status === 204) return undefined as T
    return requireServerSuccess(result.data)
  }
  // Queries with a caller-owned signal are already coordinated by their own useQuery.
  if (method !== 'GET' || !dedupe || signal) return send(signal)
  return queryClient.fetchQuery({
    queryKey: ['api', path, responseType],
    queryFn: ({ signal }) => send(signal),
    gcTime: 0,
    meta: { errorToast: false },
  })
}

// A changed search must never display (or select) a result from the previous term.
export function useLookup<T>(path: string, delay: number) {
  const [ready, setReady] = useState('')
  useEffect(() => {
    if (!path) return
    const timer = setTimeout(() => setReady(path), delay)
    return () => clearTimeout(timer)
  }, [path, delay])
  const enabled = !!path && ready === path
  const query = useQuery({
    queryKey: ['lookup', path],
    queryFn: ({ signal }) => request<T>(path, 'GET', undefined, signal),
    enabled,
    meta: { errorToast: false },
    staleTime: 60_000,
    gcTime: 60_000,
  })
  return {
    busy: !!path && (!enabled || query.isFetching),
    info: enabled ? query.data : undefined,
    error: enabled ? query.error?.message : undefined,
    retry: () => void query.refetch(),
  }
}
