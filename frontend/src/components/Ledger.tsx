import { clsx as cn } from 'clsx'
import { useTranslation } from 'react-i18next'
import { useId, useState, type ReactNode, type ComponentProps } from 'react'
import { useMutation, useQueryClient, type MutationKey } from '@tanstack/react-query'
import { useFormContext, type FieldErrors } from 'react-hook-form'
import { Button, Input, Select as IslandSelect } from 'animal-island-ui'
import { GlobeIcon, ServerIcon, LayersIcon, ShieldCheckIcon, ExternalLinkIcon } from 'naive-icons'
import {
  siNetflix,
  siApple,
  siSpotify,
  siYoutube,
  siNotion,
  siGithub,
  siClaude,
  siGooglegemini,
} from 'simple-icons'
import { storeId } from '../lib/ledger/icons.ts'
import { days, type Input as Fields } from '../lib/ledger/model.ts'
import { createLedgerStore } from '../stores/ledger.ts'

import { flash, handleServerError, localMessage } from '../lib/errors'
export { flash }
import i18n from '../i18n'
import { apiUrl, origin, request, queryClient } from '../lib/client'
export { request }

export const templates = [
  ['ChatGPT Plus', 'AI 工具', 'https://chatgpt.com', null],
  ['YouTube Premium', '影音娱乐', 'https://www.youtube.com/paid_memberships', siYoutube],
  ['Claude Pro', 'AI 工具', 'https://claude.ai', siClaude],
  ['Netflix', '影音娱乐', 'https://www.netflix.com/account', siNetflix],
  ['Spotify', '影音娱乐', 'https://www.spotify.com/account', siSpotify],
  ['iCloud+', '云存储', 'https://www.icloud.com', siApple],
  ['GitHub Pro', '开发工具', 'https://github.com/settings/billing', siGithub],
  ['Notion', '效率办公', 'https://www.notion.com', siNotion],
  ['Gemini', 'AI 工具', 'https://gemini.google.com', siGooglegemini],
] as const
type IconItem = Pick<Fields, 'kind' | 'logo'> & Partial<Pick<Fields, 'name' | 'url' | 'provider'>>
export function Brand(props: IconItem) {
  const { kind, logo } = props
  const catalog = useAppStore((s) => s.icons.catalog)
  const id = catalog.resolve(props)
  const [failed, fail] = useState('')
  const brand = templates.find((t) => t[0] === (logo || props.name))
  const icon = brand?.[3]
  function artwork() {
    if (id && failed !== id)
      return (
        <img
          className={cn(storeId.test(id) ? 'app-icon' : 'brand-icon')}
          src={apiUrl('icons/image/' + encodeURIComponent(id))}
          crossOrigin={origin ? 'use-credentials' : undefined}
          loading="lazy"
          alt=""
          onError={() => fail(id)}
        />
      )
    if (icon) {
      const logo = icon.svg.replace('<svg ', '<svg fill="#' + icon.hex + '" ')
      return <img className="brand-icon" alt="" src={'data:image/svg+xml,' + encodeURIComponent(logo)} />
    }
    if (brand) return <img className="legacy-icon" src="/openai.svg" width={24} alt="" />
    if (kind === 'domain') return <GlobeIcon size={30} />
    if (kind === 'server') return <ServerIcon size={30} />
    if (kind === 'cert') return <ShieldCheckIcon />
    return <LayersIcon />
  }
  return (
    <span aria-hidden="true" className={cn('brand', kind)}>
      {artwork()}
    </span>
  )
}
export function RateSource() {
  return (
    <a className="rate-source" href="https://exchangerate.dev" target="_blank" rel="noreferrer">
      exchangerate.dev <ExternalLinkIcon size={15} aria-hidden />
    </a>
  )
}
export function Art({ name }: { name: string }) {
  return <span aria-hidden className={cn('art', name)} />
}
export function Logo() {
  const { t } = useTranslation()

  return (
    <div className="logo">
      <Art name="palm" />
      {t('Subly')}{' '}
    </div>
  )
}
export function invalidForm(errors: FieldErrors) {
  const first = Object.values(errors)[0]
  flash(
    typeof first?.message === 'string' ? localMessage(first.message) : i18n.t('Please check the form'),
    true,
  )
}
export const useAppStore = createLedgerStore({
  session: () => request('session'),
  // A refresh after a save must never share an older in-flight snapshot.
  state: () => request('state', 'GET', undefined, { dedupe: false }),
  catalog: () => request('icons/catalog'),
})
export const { edit, reload, initialize } = useAppStore.getState()

export function signOut() {
  queryClient.clear()
  useAppStore.getState().signOut()
}
// Only pages inside the authenticated route tree read a ledger.
export function useLedger() {
  const { t } = useTranslation()

  const session = useAppStore((s) => s.session)
  if (session.status !== 'ready') throw new Error(t('Ledger unavailable'))
  return session
}

export function useTask(sharedKey?: MutationKey) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const id = useId()
  const mutationKey = sharedKey ?? ['task', id]
  const {
    isPending: busy,
    mutateAsync,
    reset,
  } = useMutation({
    mutationKey,
    mutationFn: (task: () => Promise<void>) => task(),
    meta: { errorToast: false },
  })
  async function run(task: () => Promise<void>, fieldError?: (error: unknown) => boolean) {
    // The cache enters pending before React has rendered the disabled button.
    if (client.isMutating({ mutationKey, exact: true })) return
    try {
      await mutateAsync(task)
    } catch (e) {
      if (!fieldError?.(e)) handleServerError(e, t('Action failed'))
    } finally {
      // Release form closures immediately, including any one-time credentials.
      reset()
    }
  }
  return { busy, run }
}
export function Select({
  searchable,
  onSearch,
  notFoundContent,
  label,
  options,
  placeholder,
  value,
  onChange,
}: {
  label: string
  searchable?: boolean
  onSearch?: (value: string) => void
  notFoundContent?: string
  options: Record<string, string>
  placeholder?: string
  value: string
  onChange: (v: string) => void
}) {
  const { t } = useTranslation()
  // Empty string is a real “all” option in filters. IslandSelect reserves it for placeholders.
  const keyOf = (v: string) => 'v-' + encodeURIComponent(v)
  return (
    <IslandSelect
      className="ledger-select"
      showSearch={searchable}
      aria-label={label}
      placeholder={placeholder ?? label}
      value={Object.hasOwn(options, value) ? keyOf(value) : ''}
      onChange={(key) => onChange(decodeURIComponent(key.slice(2)))}
      options={Object.entries(options).map(([key, label]) => ({ key: keyOf(key), label }))}
      onSearch={onSearch}
      notFoundContent={notFoundContent ?? t('No matching currencies')}
    />
  )
}
export function Field({
  error,
  name,
  title,
  children,
  wide = false,
  group = false,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  group?: boolean
  error?: string
  name?: string
}) {
  const form = useFormContext()
  const { t } = useTranslation()
  const issue = name ? form?.formState.errors[name] : undefined
  const child = Array.isArray(issue) ? issue.find(Boolean) : issue
  const detail = error || child?.message
  // A label activates the first nested button when a composite picker opens.
  const Container = group ? 'div' : 'label'
  return (
    <Container className={cn('field', wide && 'full')}>
      <span>{title}</span>
      {children}
      {detail && (
        <small role="alert" className="warning">
          {t(localMessage(String(detail)))}
        </small>
      )}
    </Container>
  )
}
// Island Input is single-line. Preserve line breaks and native form serialization.
export function TextArea(props: Omit<ComponentProps<'textarea'>, 'className'>) {
  return <textarea className="ledger-multiline" {...props} />
}
export function OffsetInput({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const { t } = useTranslation()

  return (
    <Input
      defaultValue={value.join(', ')}
      placeholder={t('e.g. 7, 3, 1')}
      pattern="[0-9 ,，]*"
      onChange={(e) =>
        onChange([
          ...new Set(
            e.target.value
              .split(/[,， ]+/)
              .filter(Boolean)
              .map(Number),
          ),
        ])
      }
    />
  )
}
export function When({ date }: { date: string }) {
  const { t } = useTranslation()

  const { today } = useLedger()
  const d = days(date, today)
  let tone = 'green'
  if (d <= 3) tone = 'red'
  else if (d <= 10) tone = 'orange'
  else if (d <= 20) tone = 'yellow'
  function reminder(): string {
    if (d === -1) return t('{{count}} day overdue', { count: 1 })
    if (d < 0) return t('{{count}} days overdue', { count: -d })
    if (!d) return t('Today')
    if (d === 1) return t('Tomorrow')
    return t('In {{count}} days', { count: d })
  }
  return <span className={cn('when', tone)}>{reminder()}</span>
}
export function Add({ kind = 'subscription' }: { kind?: Fields['kind'] }) {
  const { t } = useTranslation()

  return (
    <Button type="primary" onClick={() => edit({ type: 'form', kind })}>
      {kind === 'subscription' ? t('Add subscription') : t('Add asset')}
    </Button>
  )
}
