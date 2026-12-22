import { CheckIcon, SearchIcon, ExternalLinkIcon } from 'naive-icons'
import { useLabels } from '../../i18n/labels'
import { usePreferences } from '../../stores/preferences'
import { useTranslation } from 'react-i18next'
import { useState } from 'react'
import { useLookup } from '../../lib/client'
import { Button, Input, Switch, Card } from 'animal-island-ui'
import {
  appName,
  exactApp,
  sources,
  storeId,
  storeLink,
  storeQuery,
  type StoreResult,
} from '../../lib/ledger/icons.ts'
import type { Input as Fields } from '../../lib/ledger/model.ts'
import { Brand, Select, useAppStore } from '../../components/Ledger'
import { LoadingRegion, RowPlaceholders } from '../../components/Skeletons'
import '../../styles/icon-picker.css'

function useApps(term: string, region: string): { apps: StoreResult[]; busy: boolean; error?: string } {
  // Share links supply the app ID. The picker controls the storefront.
  const q = storeQuery(term, region)?.id ?? term
  const path = q ? 'icons/apps?' + new URLSearchParams({ q, region }) : ''
  const { info, busy, error } = useLookup<StoreResult[]>(path, 550)
  return { apps: info ?? [], busy, error }
}

// Local names, providers and links stay on this device. Only send a plain, new app name after opt-in.
export function useSuggestedIcon(v: Fields, existing: boolean) {
  const { catalog, catalogError } = useAppStore((s) => s.icons)
  const enabled = usePreferences((s) => s.ios)
  const toggle = usePreferences((s) => s.toggleIOS)
  const [region, setRegion] = useState('cn')
  const local = catalog.resolve(v)
  const eligible =
    !existing && !v.logo && v.kind === 'subscription' && !local && !catalogError && catalog.ready
  const name = appName(v.name)
  const term =
    enabled && eligible && name.length >= 2 && name.length <= 48 && /^[\p{L}\p{N} &+_'’!-]+$/u.test(name)
      ? name
      : ''
  const results = useApps(term, region)
  const match = exactApp(term, results.apps)
  return {
    local,
    match,
    results,
    term,
    enabled,
    region,
    setRegion,
    toggle,
  }
}
const source = (id: string) => sources[id.split(':')[0] as keyof typeof sources] || ''
export function StoreBadge({ id }: { id: string }) {
  const href = storeLink(id)
  return href ? (
    <a className="store-link" href={href} rel="noreferrer" target="_blank">
      App Store <ExternalLinkIcon aria-hidden size={14} />
    </a>
  ) : null
}

export function IconPicker({
  v,
  update,
  existing,
  suggestion,
}: {
  v: Fields
  update: (patch: Partial<Fields>) => void
  existing: boolean
  suggestion: ReturnType<typeof useSuggestedIcon>
}) {
  const { t } = useTranslation()

  const { catalog, catalogError } = useAppStore((s) => s.icons)
  const { stores } = useLabels()
  const [mode, setMode] = useState<'local' | 'apps' | null>(null)
  const [query, setQuery] = useState('')
  const { local, match, results, term, enabled, toggle, region, setRegion } = suggestion
  const id = match?.id || local
  const apps = useApps(mode === 'apps' ? query.trim() : '', region)
  const searching = apps.busy && !apps.apps.length
  const search = (next: 'apps' | 'local') => {
    if (next === mode) return
    let value = v.provider || v.name
    if (next === 'apps') value = v.kind === 'subscription' ? appName(v.name) : ''
    setQuery(next === 'apps' && (!storeQuery(value, region) || value.includes('.')) ? '' : value)
    setMode(next)
  }
  function choose(logo: string, title?: string) {
    update({ logo, ...(!v.name.trim() && title ? { name: title.slice(0, 150) } : {}) })
    setMode(null)
  }
  const label = match?.name || catalog.title(id) || (storeId.test(id) ? t('iOS app') : '')
  function previewTitle() {
    if (v.logo === 'none') return t('Default icon')
    if (id) return (v.logo ? t('Selected') : t('Matched')) + ' · ' + label
    return results.busy ? t('Looking for an iOS icon…') : t('Match automatically')
  }
  function previewHint() {
    if (id && storeId.test(id)) return <StoreBadge id={id} />
    if (id) return <small>{source(id)}</small>
    if (v.logo === 'none') return <small>{t('Use the item type')}</small>
    return (
      <small>
        {v.kind === 'subscription'
          ? t('Match by name or management link')
          : t('Match by provider, name or management link')}
      </small>
    )
  }
  const initialMode = storeId.test(id) ? 'apps' : 'local'
  const options = query.trim()
    ? catalog.search(query)
    : [
        'logos:openai-icon',
        'logos:claude-icon',
        'logos:spotify-icon',
        'logos:netflix-icon',
        'logos:youtube-icon',
        'si:icloud',
        'lobe:alibabacloud',
        'lobe:tencentcloud',
        'logos:aws',
        'logos:cloudflare-icon',
        'si:neteasecloudmusic',
        'lobe:bilibili',
      ].map((id) => ({ id, title: catalog.title(id) }))
  return (
    <Card type="dashed" role="region" className="full icon-picker" aria-label={t('Subscription icon')}>
      <div className="icon-preview">
        <Brand {...v} logo={id || v.logo} />
        <div className="grow" aria-live="polite">
          <strong>{previewTitle()}</strong>
          {previewHint()}
        </div>
        <Button
          size="small"
          aria-expanded={!!mode}
          onClick={() => (mode ? setMode(null) : search(initialMode))}
        >
          {mode ? t('Collapse') : t('Choose icon')}
        </Button>
      </div>
      {catalogError && (
        <p className="warning">
          {t('The icon library could not load. Restart the service and refresh.')}
        </p>
      )}
      {!existing && v.kind === 'subscription' && !v.logo && (
        <div className="auto-app">
          <Switch
            size="small"
            aria-label={t('App Store suggestions')}
            checked={enabled}
            onChange={toggle}
          />
          <span>{t('App Store suggestions')}</span>
          {enabled ? (
            <Select
              label={t('Suggestion region')}
              options={stores}
              value={region}
              onChange={setRegion}
            />
          ) : (
            <small>{t('Only unmatched app names are sent')}</small>
          )}
        </div>
      )}
      {term && !results.busy && !match && !mode && (
        <p>
          {results.error || t('No unique match found.')}{' '}
          <Button
            type="text"
            size="small"
            htmlType="button"
            className="store-link"
            onClick={() => search('apps')}
          >
            {t('Search manually')}{' '}
          </Button>
        </p>
      )}
      {mode && (
        <div className="icon-browser">
          <div className="icon-tabs">
            <Button
              size="small"
              type={mode === 'local' ? 'primary' : 'default'}
              aria-pressed={mode === 'local'}
              onClick={() => search('local')}
            >
              {t('Brands')}{' '}
            </Button>
            <Button
              size="small"
              type={mode === 'apps' ? 'primary' : 'default'}
              aria-pressed={mode === 'apps'}
              onClick={() => search('apps')}
            >
              App Store
            </Button>
          </div>
          <div className="icon-query">
            <Input
              aria-label={t('Search icons')}
              placeholder={mode === 'local' ? t('App, provider or domain') : t('App name, link or ID')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              prefix={<SearchIcon size={16} />}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.preventDefault()
              }}
              allowClear
              clearAriaLabel={t('Clear icon search')}
              onClear={() => setQuery('')}
            />
            {mode === 'apps' && (
              <Select
                label={t('App Store region')}
                value={region}
                options={stores}
                onChange={setRegion}
              />
            )}
          </div>
          {mode === 'local' ? (
            <div className="brand-grid" key={query}>
              {options.map((icon) => (
                <Button
                  type="text"
                  key={icon.id}
                  size="small"
                  title={icon.title + ' · ' + source(icon.id)}
                  aria-label={icon.title + ' · ' + source(icon.id)}
                  aria-pressed={icon.id === id}
                  onClick={() => choose(icon.id, icon.title)}
                >
                  <Brand kind="subscription" logo={icon.id} />
                  <span>{icon.title}</span>
                  {icon.id === id && <CheckIcon size={13} />}
                </Button>
              ))}
              {!options.length && <p className="full">{t('No brand found. Try the App Store.')}</p>}
            </div>
          ) : (
            <div className="app-list" key={query + region} aria-live="polite">
              {!query.trim() && <p>{t('Enter a search term or paste an App Store link.')}</p>}
              {query.trim() && searching && (
                <LoadingRegion label={t('Searching the App Store…')}>
                  <RowPlaceholders count={3} />
                </LoadingRegion>
              )}
              {query.trim() && !searching && apps.error && <p className="warning">{apps.error}</p>}
              {query.trim() && !searching && !apps.error && !apps.apps.length && (
                <p>{t('No results. Try a different region or name.')}</p>
              )}
              {query.trim() &&
                !searching &&
                !apps.error &&
                apps.apps.map((app) => (
                  <div className="app-row" key={app.id}>
                    <Button
                      type="text"
                      size="small"
                      aria-pressed={id === app.id}
                      onClick={() => choose(app.id, app.name.split(/\s*[-—:：｜|]/)[0])}
                    >
                      <Brand kind="subscription" logo={app.id} />
                      <span>
                        <b>{app.name}</b>
                        <small>{app.developer}</small>
                      </span>
                      {app.id === id && <CheckIcon size={16} />}
                    </Button>
                    <StoreBadge id={app.id} />
                  </div>
                ))}
            </div>
          )}
          <div className="icon-foot">
            <Button type="text" size="small" htmlType="button" onClick={() => choose('')}>
              {t('Restore automatic matching')}{' '}
            </Button>
            <Button type="text" size="small" htmlType="button" onClick={() => choose('none')}>
              {t('Default icon')}{' '}
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
