import { useIsMutating, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { flash, reload, request } from '../../../components/Ledger'
import type { ServiceFields, ServiceInfo } from '../lib/service-schema'

export const serviceKey = ['admin', 'config'] as const

export function useServiceConfig() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const busy = useIsMutating({ mutationKey: serviceKey }) > 0
  const {
    data: info,
    error,
    refetch,
  } = useQuery({
    queryKey: serviceKey,
    meta: { errorToast: false },
    queryFn: ({ signal }) => request<ServiceInfo>('admin/config', 'GET', undefined, { signal }),
    gcTime: 0,
  })

  async function save(patch: ServiceFields) {
    const saved = await request<ServiceInfo>('admin/config', 'PATCH', patch)
    client.setQueryData(serviceKey, saved)
    void reload().catch(() => flash(t('Saved. Refresh to see the latest status.'), true))
  }
  return { info, error, refetch, busy, save }
}
