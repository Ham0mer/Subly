import { z } from 'zod'
import type { Config } from '../../config/services.ts'
import type { PushChannel } from '../../domain/model.ts'

export const channels = ['bark', 'telegram', 'scmax'] as const
export function configured(config: Config, channel: PushChannel) {
  if (channel === 'telegram') return !!(config.telegramToken && config.telegramChat)
  return !!config[channel === 'bark' ? 'barkKey' : 'scmaxKey']
}

export async function push(
  config: Config,
  channel: PushChannel,
  title: string,
  text: string,
  request: typeof fetch = fetch,
) {
  if (!configured(config, channel)) throw new Error('Channel unavailable')
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  let url: string
  let payload: object
  if (channel === 'telegram') {
    url = 'https://api.telegram.org/bot' + config.telegramToken + '/sendMessage'
    payload = {
      chat_id: config.telegramChat,
      text: title + '\n' + text,
      link_preview_options: { is_disabled: true },
    }
  } else if (channel === 'scmax') {
    const uid = /^scx-(\d{1,20})-/.exec(config.scmaxKey)?.[1]
    if (!uid) throw new Error('Invalid SendKey')
    url = 'https://' + uid + '.max.ft07.com/v1/send'
    headers.Authorization = 'Bearer ' + config.scmaxKey
    payload = { title, desp: text, noip: true }
  } else {
    url = 'https://api.day.app/push'
    payload = { device_key: config.barkKey, title, body: text, group: 'Subly' }
  }
  const response = await request(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(12000),
    redirect: 'error',
  })
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw new Error('Push failed')
  }
  const result = await response.json()
  const responses = {
    bark: z.object({ code: z.literal(200) }),
    telegram: z.object({ ok: z.literal(true) }),
    scmax: z.object({ message_id: z.string().min(1), pushid: z.string().min(1) }),
  }
  if (!responses[channel].safeParse(result).success) throw new Error('Push rejected')
}
