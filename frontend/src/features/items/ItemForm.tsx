import { useTranslation } from 'react-i18next'
import { Button, Input, Switch } from 'animal-island-ui'
import { useLabels } from '../../i18n/labels'
import { Select, Field, TextArea, Brand, templates, OffsetInput } from '../../components/Ledger'
import { DateField } from '../../components/DateField'
import type { Item, Input as Fields } from '../../lib/ledger/model.ts'
import { BillingFields } from './BillingFields'
import { DomainFields, showDomainStart } from './DomainFields'
import { IconPicker } from './IconPicker'
import { useItemForm, type ItemTextField } from './hooks/useItemForm'

export function ItemForm({ item, kind }: { item?: Item; kind: Fields['kind'] }) {
  const { t } = useTranslation()

  const { modes, statuses, kinds, category: displayCategory } = useLabels()
  const { fields, asset, supportsDetection, defaultOffsets, changeKind, suggestion, submit, busy } =
    useItemForm(kind, item)
  const { value: v, errors, update } = fields
  const text = (key: ItemTextField, title: string, placeholder = '', wide = false) => (
    <Field title={title} wide={wide} error={errors[key]?.message}>
      <Input
        aria-invalid={!!errors[key]}
        required={key === 'name' || key === 'category'}
        type={key === 'url' ? 'url' : 'text'}
        placeholder={placeholder}
        value={key === 'category' ? displayCategory(v.category) : v[key]}
        onChange={(e) => update({ [key]: e.target.value })}
      />
    </Field>
  )
  return (
    <form ref={v.kind === 'domain' ? showDomainStart : undefined} className="fields" onSubmit={submit}>
      {!item && (
        <Field title={t('Item type')} wide>
          <Select
            label={t('Item type')}
            options={kinds}
            value={v.kind}
            onChange={(value) => changeKind(value as Fields['kind'])}
          />
        </Field>
      )}
      {!item && !asset && (
        <div className="full">
          <div className="templates">
            {templates.map(([name, category, url]) => (
              <Button
                type={v.name === name && !v.logo ? 'primary' : 'default'}
                key={name}
                aria-pressed={v.name === name && !v.logo}
                title={name}
                aria-label={t('Use template') + ' ' + name}
                onClick={() => update({ name, category, url, logo: '' })}
              >
                <Brand kind="subscription" logo={name} />
              </Button>
            ))}
          </div>
          <p>{t('Choose a template to fill in the name, category and website.')}</p>
        </div>
      )}
      {text('name', t('Name'), asset ? t('e.g. Personal blog') : t('e.g. ChatGPT Plus'))}
      {text('category', t('Category'))}
      {supportsDetection &&
        text(
          'host',
          v.kind === 'cert' ? t('Public HTTPS host on port 443') : t('Registered domain'),
          'example.com',
          true,
        )}
      {v.kind === 'domain' ? (
        <DomainFields v={v} item={item} update={update} error={errors.provider?.message} />
      ) : (
        asset && text('provider', t('Provider'))
      )}
      <IconPicker key={v.kind} v={v} update={update} existing={!!item} suggestion={suggestion} />
      {v.kind === 'server' && (
        <>
          {text('region', t('Region'))}
          {text('ip', t('IP address'))}
          {text('spec', t('Configuration'))}
        </>
      )}
      {asset && (
        <DateField
          title={t('Manual expiry date')}
          optional
          error={errors.expiry?.message}
          value={v.expiry}
          onChange={(expiry) => update({ expiry, locked: !!expiry && v.locked })}
        />
      )}
      {supportsDetection && v.expiry && (
        <div className="full switch">
          <Switch
            aria-label={t('Lock manual expiry date')}
            checked={v.locked}
            onChange={(locked) => update({ locked })}
          />
          {t('Use manual expiry and keep the detected date for reference')}{' '}
        </div>
      )}
      <Field title={t('Renewal method')}>
        <Select
          label={t('Renewal method')}
          value={v.mode}
          options={asset ? modes : { auto: modes.auto, manual: modes.manual }}
          onChange={(mode) => update({ mode: mode as Fields['mode'] })}
        />
      </Field>
      <Field title={t('Status')}>
        <Select
          label={t('Status')}
          value={v.status}
          options={statuses}
          onChange={(status) => update({ status: status as Fields['status'] })}
        />
      </Field>
      {v.mode !== 'none' && (
        <>
          <BillingFields {...fields} />
          {text('method', t('Payment method'), t('Name only, e.g. Alipay'), true)}
          {!asset && (
            <div className="full switch">
              <Switch
                aria-label={t('Free trial')}
                checked={v.trial}
                onChange={(trial) => update({ trial })}
              />
              {t('Free trial ends on the first billing date')}{' '}
            </div>
          )}
        </>
      )}
      {text('url', t('Management link'), 'https://…', true)}
      {text('tags', t('Tags'), t('Separate with commas'), true)}
      <Field error={errors.notes?.message} title={t('Notes')} wide>
        <TextArea rows={2} value={v.notes} onChange={(e) => update({ notes: e.target.value })} />
      </Field>
      <div className="full switch">
        <Switch
          aria-label={t('Custom reminders')}
          checked={v.offsets !== null}
          onChange={(checked) => update({ offsets: checked ? defaultOffsets : null })}
        />
        {t('Custom reminders · default lead time')}{' '}
        {defaultOffsets.length
          ? t('{{days}} days', { days: defaultOffsets.join(', ') })
          : t('None')}{' '}
      </div>
      {v.offsets !== null && (
        <Field
          error={
            errors.offsets &&
            t(
              'Enter 0–365 days separated by commas. Use 0 for the due date or leave blank to disable reminders.',
            )
          }
          title={t('Days in advance, separated by commas. Leave blank to disable reminders.')}
          wide
        >
          <OffsetInput value={v.offsets} onChange={(offsets) => update({ offsets })} />
        </Field>
      )}
      <Button className="full" htmlType="submit" type="primary" loading={busy} disabled={busy}>
        {item ? t('Save changes') : t('Add item')}
      </Button>
    </form>
  )
}
