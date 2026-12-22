import { clsx as cn } from 'clsx'
import { useFormats } from '../lib/format'
import { useTranslation } from 'react-i18next'
import { useId, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, Input, Modal } from 'animal-island-ui'
import {
  CalendarIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  KeyboardIcon,
  CloseIcon,
} from 'naive-icons'
import { addDays, addMonths, calendarMonth } from '../lib/ledger/dates.ts'
import { day } from '../lib/ledger/model.ts'
import { useLedger } from './Ledger'
import '../styles/date-field.css'

type Props = {
  title: string
  value: string
  onChange: (date: string) => void
  error?: string
  optional?: boolean
  max?: string
}

export function DateField(props: Props) {
  const { t } = useTranslation()

  const { weekday } = useFormats()
  const { title, value } = props
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <div className="field date-field">
      <span id={id}>{title}</span>
      <Button
        block
        className="date-trigger"
        aria-labelledby={id}
        aria-invalid={!!props.error}
        aria-describedby={props.error ? id + '-error' : id + '-value'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <CalendarIcon size={20} aria-hidden />
        <span id={id + '-value'}>
          {value ? (
            <>
              {value}
              <small>{weekday(value)}</small>
            </>
          ) : (
            <span className="date-empty">{t('Select date')}</span>
          )}
        </span>
        <ChevronDownIcon size={16} aria-hidden />
      </Button>
      {props.error && (
        <small id={id + '-error'} className="warning" role="alert">
          {props.error}
        </small>
      )}
      {open && <Picker {...props} dismiss={() => setOpen(false)} />}
    </div>
  )
}

const directions = [
  [-12, 'Previous year', ChevronsLeftIcon],
  [-1, 'Previous month', ChevronLeftIcon],
  [1, 'Next month', ChevronRightIcon],
  [12, 'Next year', ChevronsRightIcon],
] as const

function Picker({ title, value, max, optional, onChange, dismiss }: Props & { dismiss: () => void }) {
  const { t } = useTranslation()

  const { month, weekday, daysOfWeek } = useFormats()
  const { today } = useLedger()
  const content = useRef<HTMLDivElement>(null)
  const [cursor, move] = useState(value || today)
  const [manual, setManual] = useState(false)
  const [draft, setDraft] = useState(value)
  const [error, setError] = useState('')
  const { start, end, dates } = calendarMonth(cursor)
  const available = (date: string) => date.length === 10 && date >= '1900-01-01' && (!max || date <= max)
  const close = dismiss
  function choose(date: string) {
    close()
    onChange(date)
  }

  useEffect(() => {
    if (manual) {
      const input = content.current?.querySelector('input')
      input?.focus()
      input?.select()
    } else {
      const target = content.current?.querySelector<HTMLButtonElement>('button[tabindex="0"]')
      target?.focus({ preventScroll: true })
    }
  }, [cursor, manual])

  function navigate(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key]
    const page = { PageUp: -1, PageDown: 1 }[event.key] ?? 0
    if (!step && !page) return
    event.preventDefault()
    const target = step ? addDays(cursor, step) : addMonths(cursor, page * (event.shiftKey ? 12 : 1))
    if (available(target)) move(target)
  }
  function arrow([months, label, Icon]: (typeof directions)[number]) {
    const target = addMonths(cursor, months)
    return (
      <Button
        type="text"
        size="small"
        key={months}
        aria-label={t(label)}
        title={t(label)}
        disabled={!available(addMonths(start, months))}
        onClick={() => move(max && target > max ? max : target)}
      >
        <Icon size={18} />
      </Button>
    )
  }
  function submit() {
    const raw = draft.trim()
    const date = raw.replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3').replaceAll('/', '-')
    if (!day.safeParse(date).success) setError(t('Enter a valid date, for example 2028-02-29.'))
    else if (max && date > max) setError(t('Latest allowed date') + ' ' + max)
    else choose(date)
  }

  return (
    <Modal
      open
      width="min(464px, 96vw)"
      onClose={close}
      typewriter={false}
      className="island-picker"
      title={
        <div className="date-heading">
          <strong>{t('Select {{field}}', { field: title })}</strong>
          <Button type="text" size="small" aria-label={t('Close date picker')} onClick={close}>
            <CloseIcon size={19} />
          </Button>
        </div>
      }
      footer={null}
    >
      <div className="date-paper" ref={content}>
        {manual ? (
          <div className="date-entry">
            <Input
              value={draft}
              aria-invalid={!!error}
              aria-label={t('Enter date')}
              placeholder={t('YYYY-MM-DD')}
              maxLength={10}
              inputMode="numeric"
              autoComplete="off"
              status={error ? 'error' : undefined}
              onChange={(e) => {
                setDraft(e.target.value)
                setError('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
            />
            <Button htmlType="button" type="primary" onClick={submit}>
              {t('OK')}{' '}
            </Button>
            {error ? (
              <p className="warning" role="alert">
                {error}
              </p>
            ) : (
              <p>{t('You can also enter eight digits, for example 20280229.')}</p>
            )}
          </div>
        ) : (
          <>
            <div className="date-nav">
              {directions.slice(0, 2).map(arrow)}
              <strong aria-live="polite">{month(start)} </strong>
              {directions.slice(2).map(arrow)}
            </div>
            <div className="date-grid" onKeyDown={navigate}>
              {daysOfWeek.map((label) => (
                <span key={t(label)}>{label}</span>
              ))}
              {dates.map((date) => (
                <Button
                  key={date}
                  size="small"
                  type={date === value ? 'primary' : 'text'}
                  disabled={!available(date)}
                  tabIndex={date === cursor ? 0 : -1}
                  aria-label={date + ' ' + weekday(date)}
                  aria-current={date === today ? 'date' : undefined}
                  aria-pressed={date === value}
                  className={cn((date < start || date > end) && 'outside')}
                  onClick={() => choose(date)}
                >
                  {Number(date.slice(-2))}
                </Button>
              ))}
            </div>
          </>
        )}
        <footer>
          <Button
            type="text"
            size="small"
            onClick={() => {
              setManual(!manual)
              setDraft(value)
              setError('')
            }}
          >
            {manual ? (
              <>
                <CalendarIcon size={17} />
                {t('Back to calendar')}{' '}
              </>
            ) : (
              <>
                <KeyboardIcon size={17} />
                {t('Enter manually')}{' '}
              </>
            )}
          </Button>
          {optional && value && (
            <Button type="text" size="small" onClick={() => choose('')}>
              {t('Clear')}{' '}
            </Button>
          )}
          <Button size="small" disabled={!available(today)} onClick={() => choose(today)}>
            {t('Today')}{' '}
          </Button>
        </footer>
      </div>
    </Modal>
  )
}
