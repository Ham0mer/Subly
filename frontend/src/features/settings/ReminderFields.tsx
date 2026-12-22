import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { TimePicker } from 'animal-island-ui'
import { Field, Select } from '../../components/Ledger'
import { settingsSchema, type Settings } from '../../lib/ledger/model.ts'

const zones = Object.fromEntries(['UTC', ...Intl.supportedValuesOf('timeZone')].map((z) => [z, z]))

export function ReminderFields({
  timezone,
  time,
  timeError,
  zoneError,
  patch,
}: {
  timezone: string
  time: string
  timeError?: string
  zoneError?: string
  patch: (fields: Partial<Settings>) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  // Intl accepts legacy IANA aliases and offsets beyond supportedValuesOf.
  const options = { ...zones, [timezone]: timezone }
  if (
    search &&
    !Object.hasOwn(options, search) &&
    settingsSchema.shape.timezone.safeParse(search).success
  )
    options[search] = search
  return (
    <>
      <Field error={zoneError && t('Enter a valid time zone.')} title={t('Time zone')}>
        <Select
          label={t('Time zone')}
          searchable
          onSearch={setSearch}
          notFoundContent={t('Enter a valid time zone.')}
          options={options}
          value={timezone}
          onChange={(zone) => patch({ timezone: zone })}
        />
      </Field>
      <Field group error={timeError} title={t('Daily reminder time')}>
        <div className="ledger-time" data-time-zone={timezone}>
          <TimePicker
            aria-label={t('Daily reminder time')}
            allowClear={false}
            format="HH:mm"
            value={time + ':00'}
            onChange={(value) => {
              if (value) patch({ time: value.slice(0, 5) })
            }}
          />
        </div>
      </Field>
    </>
  )
}
