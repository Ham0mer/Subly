import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as backend from '../../backend/src/domain/currencies.ts'
import * as frontend from '../../frontend/src/lib/ledger/currencies.ts'

test('前后端标准货币目录、原币精度一致，排除测试和无币种占位符', () => {
  assert.deepEqual(frontend.currencies, backend.currencies)
  assert.equal(new Set(backend.currencies).size, 176)
  for (const code of frontend.currencies) {
    assert.match(code, /^[A-Z]{3}$/)
    assert.ok(!['XXX', 'XTS'].includes(code))
    assert.equal(frontend.currencyDigits(code), backend.currencyDigits(code))
  }
  assert.equal(frontend.currencyDigits('CLF'), 4)
  assert.equal(frontend.currencyDigits('BHD'), 3)
  assert.equal(frontend.currencyDigits('CNY'), 2)
})
