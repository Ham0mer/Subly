import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addMonths } from '../src/domain/dates.ts'
import { blank, events, indexAt, nextDue, occurrence, renewalFromStart } from '../src/domain/model.ts'

test('起始日期推算不会向日期选择器返回超出四位年份的日期', () => {
  const item = { ...blank('subscription', '2026-12-22'), start: '9999-12-31' }
  assert.equal(renewalFromStart(item, '2026-12-22'), '')
})

test('手动订阅起始日与首次待续费日独立，二月续费后恢复原始月底', () => {
  const item = {
    ...blank('subscription', '2027-02-28'),
    id: 'month-end',
    start: '2027-01-31',
    mode: 'manual' as const,
  }
  assert.equal(nextDue(item, [], '2027-02-01'), '2027-02-28')
  assert.equal(occurrence(item, 1), '2027-03-31')
  assert.equal(occurrence({ ...item, due: '2027-02-25' }, 1), '2027-03-25')
  assert.deepEqual(
    events([{ ...item, mode: 'auto' }], [], '2027-01-01', '2027-04-30').map((e) => e.date),
    ['2027-02-28', '2027-03-31', '2027-04-30'],
  )
})

test('账期始终按最初日期推算，短月后能恢复到月末', () => {
  const item = { ...blank('subscription', '2023-08-31'), every: 3 }
  assert.equal(indexAt(item, '2024-02-01'), 2)
  assert.equal(occurrence(item, 2), '2024-02-29')
  assert.equal(occurrence(item, 3), '2024-05-31')
  assert.equal(addMonths('2025-03-31', -1), '2025-02-28')
  assert.equal(addMonths('2024-02-29', 48), '2028-02-29')
})
