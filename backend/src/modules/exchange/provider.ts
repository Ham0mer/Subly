import { setTimeout as delay } from 'node:timers/promises'
import { z } from 'zod'

const pairs = { USD: 'EUR,GBP', CNY: 'USD,EUR,GBP,CAD,AUD,JPY,TRY' } as const
const keyError = 'exchangerate.dev API key is missing or not valid.'
const maxRetries = 2
export class ExchangeError extends Error {
  status: number
  retryAfter?: number
  constructor(message: string, status = 0, retryAfter?: number) {
    super(message)
    this.status = status
    this.retryAfter = retryAfter
  }
}
const quote = z.object({
  base: z.enum(['USD', 'CNY']),
  result: z.literal('success').optional(),
  rates: z.record(z.string(), z.number().positive()),
  stale: z.record(z.string(), z.boolean()).optional(),
  unavailable: z.array(z.string()).optional(),
  delayed_minutes: z.int().nonnegative().optional(),
  data_updated_at: z.iso.datetime({ offset: true }).optional(),
})

export async function latestRates(
  base: keyof typeof pairs,
  key: string,
  request: typeof fetch = fetch,
  wait: (ms: number) => Promise<void> = delay,
  allCurrencies = false,
) {
  if (!key || !/^[\x21-\x7e]+$/.test(key)) throw new ExchangeError(keyError, 401)

  const endpoint =
    'https://api.exchangerate.dev/v1/latest/' + base + (allCurrencies ? '' : '?symbols=' + pairs[base])
  for (let retries = 0; ; retries++) {
    let response: Response
    try {
      response = await request(endpoint, {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + key },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
      })
    } catch {
      // A transport error can contain request information.
      throw new Error('exchangerate.dev request failed.')
    }
    if (response.ok) {
      const result = quote.safeParse(await response.json().catch(() => null))
      if (!result.success || result.data.base !== base)
        throw new ExchangeError('Invalid rates from exchangerate.dev.')
      const symbols = pairs[base].split(',')
      if (
        symbols.some(
          (c) => !result.data.rates[c] || result.data.stale?.[c] || result.data.unavailable?.includes(c),
        )
      )
        throw new ExchangeError('Missing or stale rates from exchangerate.dev.')
      return result.data
    }

    await response.body?.cancel().catch(() => {})
    if (response.status === 401) throw new ExchangeError(keyError, 401)
    if (response.status !== 429)
      throw new ExchangeError('exchangerate.dev HTTP ' + response.status, response.status)

    const header = response.headers.get('Retry-After')?.trim()
    if (!header || !/^\d+$/.test(header))
      throw new ExchangeError('HTTP 429 without a valid Retry-After. Stopped.', 429)
    const seconds = Number(header)
    if (seconds > 60)
      throw new ExchangeError(
        'HTTP 429 requires a wait of ' + seconds + ' seconds, exceeding 60 seconds. Stopped.',
        429,
        seconds,
      )
    if (retries >= maxRetries)
      throw new ExchangeError('HTTP 429 after ' + maxRetries + ' retries. Stopped.', 429, seconds)
    await wait(seconds * 1000)
  }
}

if (import.meta.main) {
  try {
    const { openStore } = await import('../../database/store.ts')
    const { services } = await import('../../config/services.ts')
    process.umask(0o077)
    const store = openStore()
    let key: string
    try {
      key = services(store).exchangeKey
    } finally {
      store.close()
    }
    const { rates } = await latestRates('USD', key)
    console.log('1 USD = %s EUR = %s GBP · https://exchangerate.dev', rates.EUR, rates.GBP)
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Exchange rate request failed.')
    process.exitCode = 1
  }
}
