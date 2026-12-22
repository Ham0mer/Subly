import { Problem } from '../../errors.ts'
import { manualRate } from './schema.ts'
import Decimal from 'decimal.js'
import {
  local,
  currencies,
  mainCurrencies,
  type RateSnapshot,
  type ExchangeStatus,
} from '../../domain/model.ts'
import { services } from '../../config/services.ts'
import { ExchangeError, latestRates } from './provider.ts'
import type { Store } from '../../database/store.ts'

export function rateService(
  store: Store,
  request: typeof fetch = fetch,
  clock: () => number = Date.now,
) {
  const currentKey = () => services(store).exchangeKey
  let running: Promise<void> | undefined
  const cached = (): RateSnapshot & { invalidKey?: boolean } =>
    JSON.parse(store.get('exchange') || '{"rates":{}}')
  const status = (): ExchangeStatus => ({
    invalidKey: false,
    ...cached(),
    configured: !!currentKey(),
    refreshing: !!running,
  })

  async function sync(previous: RateSnapshot, key: string) {
    const generation = store.generation
    let next: RateSnapshot & { invalidKey?: boolean }
    try {
      const settings = store.settings()
      const main = new Set<string>(mainCurrencies)
      const extra = new Set(
        [
          ...(settings.tracked ?? []),
          ...Object.keys(settings.rates),
          ...store.items().map((item) => item.currency),
        ].filter((c) => !main.has(c)),
      )
      const data = await latestRates(
        'CNY',
        key,
        (url, options) => {
          // A key may have been removed while waiting for Retry-After.
          if (generation !== store.generation || currentKey() !== key)
            throw new Error('Exchange key changed')
          return request(url, options)
        },
        undefined,
        extra.size > 0,
      )
      const rates: RateSnapshot['rates'] = {}
      // The provider gives foreign units per CNY. The ledger stores CNY per foreign unit.
      const retained: string[] = []
      for (const code of currencies) {
        if (code === 'CNY') continue
        const raw = data.rates[code]
        if (!raw && !main.has(code) && !extra.has(code)) continue
        const rate = raw ? new Decimal(1).div(raw).toDecimalPlaces(12).toNumber() : 0
        if (!rate || rate > 100000 || data.stale?.[code] || data.unavailable?.includes(code)) {
          if (main.has(code)) throw new Error('Invalid rate')
          if (previous.rates[code]) {
            rates[code] = previous.rates[code]
            retained.push(code)
          }
          continue
        }
        rates[code] = rate
      }
      const now = clock()
      next = {
        rates,
        retained,
        checkedAt: now,
        syncedAt: now,
        observedAt: data.data_updated_at,
        delayedMinutes: data.delayed_minutes,
      }
    } catch (error) {
      const now = clock()
      next = { ...previous, checkedAt: now, retryAt: undefined, error: '汇率更新失败，请稍后再试。' }
      if (error instanceof ExchangeError) {
        if (error.status === 401) {
          next.invalidKey = true
          next.error = '汇率密钥缺失或无效，已停止更新。请在服务与安全中更换密钥。'
        } else if (error.status === 429) {
          const seconds = error.retryAfter
          if (seconds) next.retryAt = Math.min(now + seconds * 1000, Number.MAX_SAFE_INTEGER)
          next.error =
            seconds && seconds > 60
              ? '接口限流，需等待 ' + seconds + ' 秒，超过 60 秒，已停止本次更新。'
              : '接口限流，已停止本次更新。'
        } else if (!error.status) next.error = '汇率不完整或已过期，本次数据未采用。'
      }
    }
    if (generation === store.generation && currentKey() === key)
      store.set('exchange', JSON.stringify(next))
  }
  async function refresh(force = false) {
    if (running) return running
    const key = currentKey()
    const previous = cached()
    if (!key || previous.invalidKey) return
    const now = clock()
    if ((previous.retryAt || 0) > now) return
    if (!force) {
      // The scheduler ticks every minute and on startup. Only the ledger's midnight is eligible.
      const zone = store.settings().timezone
      const today = local(new Date(now), zone)
      if (today.time !== '00:00') return
      if (previous.checkedAt != null && local(new Date(previous.checkedAt), zone).date === today.date)
        return
    }
    running = sync(previous, key).finally(() => {
      running = undefined
    })
    return running
  }
  return { status, refresh }
}
export type RateService = ReturnType<typeof rateService>

export function addManualRate(store: Store, body: unknown) {
  const { currency, rate } = manualRate.parse(body)
  const current = store.settings()
  if (current.rates[currency] !== undefined) throw new Problem('汇率已配置，请刷新后重试')
  current.rates[currency] = rate
  store.set('settings', JSON.stringify(current))
  return { ok: true }
}
