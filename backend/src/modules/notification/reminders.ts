import { channels, configured, push } from './push.ts'
import type { Delivery, PushChannel } from '../../domain/model.ts'
import nodemailer from 'nodemailer'
import { services } from '../../config/services.ts'
import { addDays, days, events, eventLabel, local, money, type Notice } from '../../domain/model.ts'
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
  for (const channel of channels) {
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
  if (time < settings.time && !store.get('lastRun')) return
  const scheduled = time >= settings.time ? date : addDays(date, -1)
  const last = store.get('lastRun')
  if (last === scheduled) return
  const start = last && last < scheduled ? addDays(last, 1) : scheduled
  const items = store.items()
  const largest = Math.max(
    0,
    ...settings.subs,
    ...settings.assets,
    ...items.flatMap((i) => i.offsets || []),
  )
  const list = events(items, store.payments(), start, addDays(scheduled, largest), true)
  for (const e of list) {
    const i = e.item
    const offsets = i.offsets ?? (i.kind === 'subscription' ? settings.subs : settings.assets)
    const left = days(e.date, scheduled)
    if (!offsets.length || (left < 0 && e.date < start)) continue
    const offset = offsets.filter((d) => d >= left).sort((a, b) => a - b)[0]
    if (offset === undefined) continue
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
type Channel = 'mail' | PushChannel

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
  const notices = store.notices()
  const ready = new Map<Channel, Notice[]>()
  let payments: ReturnType<Store['payments']> | undefined
  for (const n of notices) {
    for (const channel of ['mail', ...channels] as const) {
      const job = delivery(n, channel)
      if (job?.status !== 'pending') continue
      const active =
        config[`${channel}Enabled`] &&
        (channel === 'mail' ? email && smtpReady(store) : configured(config, channel))
      if (
        active &&
        (job.nextTry > now.getTime() ||
          (!job.attempts &&
            clock.time < time &&
            local(new Date(n.created), timezone).date >= clock.date))
      )
        continue
      const [id, kind, date, offset] = n.key.split(':')
      const item = store.item(id === 'error' ? kind : id)
      const offsets = item?.offsets ?? (item?.kind === 'subscription' ? subs : assets)
      const valid =
        item?.status === 'active' &&
        (id === 'error'
          ? !!item.error
          : offsets.includes(Number(offset)) &&
            events([item], (payments ??= store.payments()), date, date).some((e) => e.kind === kind))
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
            const attempts = job.attempts + 1
            let status: Delivery['status'] = 'pending'
            if (ok) status = 'sent'
            else if (attempts >= 4) status = 'failed'
            record(store, current, channel, {
              status,
              attempts,
              nextTry: status === 'pending' ? now.getTime() + [5, 30, 120][attempts - 1] * 60000 : 0,
            })
          }
        })()
      }
    }),
  )
}
