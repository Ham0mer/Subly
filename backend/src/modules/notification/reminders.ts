import { configured, push } from './push.ts'
import nodemailer from 'nodemailer'
import { services } from '../../config/services.ts'
import {
  addDays,
  days,
  events,
  eventLabel,
  local,
  money,
  paidPeriods,
  pushChannels,
  type Delivery,
  type Notice,
} from '../../domain/model.ts'
import type { Store } from '../../database/store.ts'

export function smtpReady(store: Store) {
  const { smtpHost, smtpFrom } = services(store)
  return !!(smtpHost && smtpFrom)
}
export async function send(store: Store, to: string, subject: string, text: string) {
  const { smtpPort: port, smtpHost, smtpUser, smtpPass, smtpFrom } = services(store)
  const mail = nodemailer.createTransport({
    host: smtpHost,
    disableFileAccess: true,
    disableUrlAccess: true,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    connectionTimeout: 15000,
    socketTimeout: 30000,
    greetingTimeout: 15000,
    auth: smtpUser ? { user: smtpUser, pass: smtpPass } : undefined,
  })
  await mail.sendMail({ to, subject, text, from: smtpFrom })
}
export function notice(store: Store, key: string, title: string, message: string, now: Date) {
  if (store.notice(key)) return
  const config = services(store)
  const jobs: Notice['push'] = {}
  for (const channel of pushChannels) {
    if (config[`${channel}Enabled`] && configured(config, channel))
      jobs[channel] = { status: 'pending', attempts: 0, nextTry: 0 }
  }
  store.notify({
    push: jobs,
    key,
    title,
    message,
    created: now.toISOString(),
    read: false,
    attempts: 0,
    nextTry: 0,
    mail: config.mailEnabled && smtpReady(store) && store.settings().email ? 'pending' : 'off',
  })
}
export function collect(store: Store, now: Date) {
  const settings = store.settings()
  const { date, time } = local(now, settings.timezone)
  const last = store.get('lastRun')
  if (time < settings.time && !last) return
  const scheduled = time >= settings.time ? date : addDays(date, -1)
  if (last === scheduled) return
  const start = last && last < scheduled ? addDays(last, 1) : scheduled
  const items = store.items()
  let largest = Math.max(0, ...settings.subs, ...settings.assets)
  for (const item of items) if (item.offsets) largest = Math.max(largest, ...item.offsets)
  const list = events(items, store.payments(), start, addDays(scheduled, largest), true)
  for (const e of list) {
    const i = e.item
    const offsets = i.offsets ?? (i.kind === 'subscription' ? settings.subs : settings.assets)
    const left = days(e.date, scheduled)
    if (e.date < start) continue
    const offset = Math.min(...offsets.filter((d) => d >= left))
    if (!Number.isFinite(offset)) continue
    const when = days(e.date, date)
    let text = '今天'
    if (when < 0) text = '已过期'
    else if (when > 0) text = when + ' 天后'
    const amount = e.kind === 'expiry' ? '' : ' · ' + money(i.amount, i.currency)
    notice(
      store,
      [i.id, e.kind, e.date, offset].join(':'),
      i.name + ' · ' + eventLabel(e),
      text + '（' + e.date + '）' + amount,
      now,
    )
  }
  store.set('lastRun', scheduled)
}
const channels = ['mail', ...pushChannels] as const
type Channel = (typeof channels)[number]

function deliveryResult(attempts: number, sent: boolean, now: number): Delivery {
  if (sent) return { status: 'sent', attempts, nextTry: 0 }
  const minutes = [5, 30, 120][attempts - 1]
  if (!minutes) return { status: 'failed', attempts, nextTry: 0 }
  return { status: 'pending', attempts, nextTry: now + minutes * 60000 }
}

function delivery(n: Notice, channel: Channel): Delivery | undefined {
  if (channel !== 'mail') return n.push?.[channel]
  return { status: n.mail, attempts: n.attempts, nextTry: n.nextTry }
}

function record(store: Store, n: Notice, channel: Channel, result: Delivery) {
  if (channel === 'mail')
    store.notify({ ...n, mail: result.status, attempts: result.attempts, nextTry: result.nextTry })
  else store.notify({ ...n, push: { ...n.push, [channel]: result } })
}

// Keep each push below the payload limit, even for multibyte item names.
function batches(rows: Notice[], channel: Channel) {
  if (channel === 'mail') return [rows]
  const groups: Notice[][] = []
  let bytes = 0
  for (const row of rows) {
    const size = Buffer.byteLength(JSON.stringify(row.title + '\n' + row.message)) + 4
    if (!groups.length || bytes + size > 3000) {
      groups.push([])
      bytes = 0
    }
    groups.at(-1)!.push(row)
    bytes += size
  }
  return groups
}

export async function deliver(
  store: Store,
  now: Date,
  sender = send.bind(null, store),
  request: typeof fetch = fetch,
) {
  const { email, time, timezone, subs, assets } = store.settings()
  const generation = store.generation
  const config = services(store)
  const clock = local(now, timezone)
  const mailReady = !!email && smtpReady(store)
  const ready = new Map<Channel, Notice[]>()
  let paid: ReturnType<typeof paidPeriods> | undefined
  function stillDue(key: string) {
    const [id, kind, date, offset] = key.split(':')
    const item = store.item(id === 'error' ? kind : id)
    if (item?.status !== 'active') return false
    if (id === 'error') return !!item.error
    const offsets = item.offsets ?? (item.kind === 'subscription' ? subs : assets)
    if (!offsets.includes(Number(offset))) return false
    paid ??= paidPeriods(store.payments())
    return events([item], paid, date, date).some((event) => event.kind === kind)
  }
  for (const n of store.notices()) {
    let valid: boolean | undefined
    for (const channel of channels) {
      const job = delivery(n, channel)
      if (job?.status !== 'pending') continue
      const active =
        config[`${channel}Enabled`] && (channel === 'mail' ? mailReady : configured(config, channel))
      if (
        active &&
        (job.nextTry > now.getTime() ||
          (!job.attempts &&
            clock.time < time &&
            local(new Date(n.created), timezone).date >= clock.date))
      )
        continue
      if (active) valid ??= stillDue(n.key)
      if (!active || !valid) {
        record(store, store.notice(n.key)!, channel, { ...job, status: 'off' })
        continue
      }
      if (!ready.has(channel)) ready.set(channel, [])
      ready.get(channel)!.push(n)
    }
  }
  await Promise.all(
    [...ready].map(async ([channel, rows]) => {
      for (const batch of batches(rows, channel)) {
        if (
          store.generation !== generation ||
          JSON.stringify(services(store)) !== JSON.stringify(config)
        )
          return
        const subject = 'Subly · ' + batch.length + ' 条续费与到期提醒'
        const text = batch.map((n) => n.title + '\n' + n.message).join('\n\n')
        let ok = false
        try {
          if (channel === 'mail') await sender(email, subject, text)
          else await push(config, channel, subject, text, request)
          ok = true
        } catch {
          // Transport errors can contain credentials, recipients and message contents.
        }
        if (store.generation !== generation) return
        store.sqlite.transaction(() => {
          for (const n of batch) {
            const current = store.notice(n.key)
            if (!current) continue
            const job = delivery(current, channel)
            if (job?.status !== 'pending') continue
            record(store, current, channel, deliveryResult(job.attempts + 1, ok, now.getTime()))
          }
        })()
      }
    }),
  )
}
