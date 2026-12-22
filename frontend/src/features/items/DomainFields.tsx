import { ExternalLinkIcon } from 'naive-icons'
import { useFormats } from '../../lib/format'
import { useTranslation } from 'react-i18next'
import { useLookup } from '../../lib/client'
import { Button, Input, Card, Skeleton } from 'animal-island-ui'
import { currencies, currencyDigits, type Input as Fields, type Item } from '../../lib/ledger/model.ts'
import { matchQuote, type DomainLookup, type DomainQuote } from '../../lib/ledger/domain.ts'
import { flash, Select } from '../../components/Ledger'
import { LoadingRegion } from '../../components/Skeletons'
import '../../styles/domain.css'

type Update = (patch: Partial<Fields>) => void
function Prices({ quote, update }: { quote: DomainQuote; update?: Update }) {
  const { t } = useTranslation()

  const { money } = useFormats()
  const currency = currencies.find((c) => c === quote.currency)
  function cell(kind: 'register' | 'renew') {
    const title = kind === 'register' ? t('Registration') : t('Renewal')
    const original = quote[kind]
    const cny = kind === 'register' ? quote.registerCny : quote.renewCny
    const displayed = cny === null ? original + ' ' + quote.currency : money(cny)
    const target = currency || 'CNY'
    const value = currency ? original : cny
    return (
      <div>
        <span>{t('{{kind}} price', { kind: title })}</span>
        <strong>{original === null ? t('Not applicable') : displayed}</strong>
        {quote.currency !== 'CNY' && original !== null && cny !== null && (
          <small>
            {original} {quote.currency}
          </small>
        )}
        {update && original !== null && value !== null && (
          <Button
            htmlType="button"
            type="text"
            size="small"
            onClick={() => {
              update({ amount: Number(value.toFixed(currencyDigits(target))), currency: target })
              flash(t('Applied {{kind}} price. Check the amount and cycle.', { kind: title }))
            }}
          >
            {t('Use {{kind}} price', { kind: title })}{' '}
          </Button>
        )}
      </div>
    )
  }
  return (
    <section className="domain-prices" aria-label={t('Standard domain prices')}>
      <div className="domain-caption">
        <b>
          {quote.registrar} · .{quote.suffix}
        </b>
        <a
          href={'https://www.nazhumi.com/domain/' + encodeURIComponent(quote.suffix)}
          target="_blank"
          rel="noreferrer"
        >
          {t('Nazhumi')} <ExternalLinkIcon aria-hidden size={14} />{' '}
        </a>
      </div>
      <div className="domain-pair">
        {cell('register')}
        {cell('renew')}
      </div>
      <small>
        {t('Updated')} {quote.updatedAt}
        {t(' (Beijing time)')}
      </small>
      <small>{t('Standard prices only. Your registrar determines the actual cost.')}</small>
    </section>
  )
}

function useDomain(host: string) {
  const term = host.trim()
  const enabled = /^[^\s/:?#@]+\.[^\s/:?#@.]+\.?$/u.test(term)
  const path = enabled ? 'domains/lookup?' + new URLSearchParams({ host: term }) : ''
  return { enabled, ...useLookup<DomainLookup>(path, 600) }
}

export function DomainFields({
  v,
  item,
  update,
  error: fieldIssue,
}: {
  v: Fields
  item?: Item
  update: Update
  error?: string
}) {
  const { t } = useTranslation()

  const { info, busy, enabled, error, retry } = useDomain(v.host)
  const saved = item?.host === v.host ? item : undefined
  const detected = info?.registrar || saved?.registrar
  const quotes = info?.quotes || []
  const registrar = v.provider.trim() || detected
  const failed = error || info?.quoteError
  const noMatch = registrar
    ? t('No matching registrar. Choose one above.')
    : t('Choose a registrar above to see registration and renewal prices.')
  const matched = matchQuote(quotes, registrar)
  const stored = saved?.domainQuote
  const quote = matched || (failed && stored ? matchQuote([stored], registrar) : undefined)
  return (
    <>
      <div className="field full">
        <span>{t('Registrar')}</span>
        <div className="domain-provider">
          <Input
            aria-label={t('Registrar')}
            aria-invalid={!!fieldIssue}
            maxLength={150}
            value={v.provider}
            placeholder={
              detected
                ? t('Detected ·') + ' ' + (matched?.registrar || detected)
                : t('Registrar name or code')
            }
            title={detected && t('Registry ·') + ' ' + detected}
            onChange={(e) => update({ provider: e.target.value })}
          />
          {quotes.length > 0 && (
            <Select
              label={t('Choose a registrar by price')}
              value=""
              placeholder={matched ? t('Change registrar') : t('Choose registrar')}
              options={{
                ...(v.provider ? { auto: t('Detect automatically') } : {}),
                ...Object.fromEntries(quotes.map((q) => [q.code, q.registrar])),
              }}
              onChange={(code) =>
                update({ provider: quotes.find((q) => q.code === code)?.registrar || '' })
              }
            />
          )}
        </div>
        {fieldIssue && (
          <small role="alert" className="warning">
            {fieldIssue}
          </small>
        )}
      </div>
      {enabled && (
        <Card pattern="app-teal" className="domain-panel full" aria-live="polite">
          {busy && !info ? (
            <LoadingRegion label={t('Checking registration date and prices…')}>
              <div className="grid grid-cols-2 gap-3">
                <Skeleton variant="paragraph" rows={2} rowWidths={['65%', '85%']} />
                <Skeleton variant="paragraph" rows={2} rowWidths={['65%', '85%']} />
              </div>
            </LoadingRegion>
          ) : (
            <>
              <div className="domain-pair domain-dates">
                <div>
                  <span>
                    {t('Registration date')}
                    {info?.issuer && ' · ' + info.issuer}
                  </span>
                  <b>{info?.registered || saved?.registered || t('Not found')}</b>
                </div>
                <div>
                  <span>{t('Registry expiry')}</span>
                  <b>{info?.detected || saved?.detected || t('Not found')}</b>
                </div>
              </div>
              {info?.error && <p className="warning">{info.error}</p>}
              {failed && (
                <div className="domain-caption">
                  <p className="warning">
                    {failed}
                    {quote ? t('. Using the previous quote.') : ''}
                  </p>
                  <Button htmlType="button" size="small" onClick={retry}>
                    {t('Retry')}{' '}
                  </Button>
                </div>
              )}
              {quote ? (
                <Prices quote={quote} update={v.mode === 'none' ? undefined : update} />
              ) : (
                !failed &&
                info?.suffix && (
                  <p>{!quotes.length ? t('Nazhumi has no prices for this suffix.') : noMatch}</p>
                )
              )}
            </>
          )}
        </Card>
      )}
    </>
  )
}

export function DomainPrices({ item }: { item: Item }) {
  const { t } = useTranslation()

  return (
    <>
      {item.quoteError && (
        <p className="warning">
          {item.quoteError}
          {item.domainQuote ? t('. Using the previous quote.') : ''}
        </p>
      )}
      {item.domainQuote ? (
        <Card pattern="app-teal" className="domain-panel">
          <Prices quote={item.domainQuote} />
        </Card>
      ) : (
        !item.quoteError &&
        item.checked && <p>{t('No matching quote. Choose a registrar when editing.')}</p>
      )}
    </>
  )
}

// The same drawer hosts the long edit form and the saved domain details.
export function showDomainStart(element: HTMLElement | null) {
  element?.scrollIntoView({ block: 'start', inline: 'nearest' })
}
