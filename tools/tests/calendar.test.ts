import assert from 'node:assert/strict'
import { test } from 'node:test'
import { local } from '../../frontend/src/lib/ledger/model.ts'
import { addDays, calendarMonth, days, weekday } from '../../frontend/src/lib/ledger/dates.ts'
test('日历按周一到周日排满整周，覆盖闰月、四周和六周月份', () => {
  const feb = calendarMonth('2024-02-28')
  assert.equal(feb.start, '2024-02-01')
  assert.equal(feb.end, '2024-02-29')
  assert.equal(feb.dates[0], '2024-01-29')
  assert.equal(feb.dates.at(-1), '2024-03-03')
  assert.equal(weekday(feb.start), '周四')
  assert.equal(calendarMonth('2021-02-14').dates.length, 28)
  const month = calendarMonth('2025-03-02')
  assert.equal(month.dates.length, 42)
  assert.equal(weekday(month.dates[0]), '周一')
  assert.equal(weekday(month.dates.at(-1)!), '周日')
})

test('设备时区、夏令时和跨日界线不改变账本日历，今天取自账本时区', () => {
  const original = process.env.TZ
  try {
    for (const tz of ['UTC', 'Asia/Shanghai', 'America/Los_Angeles', 'Pacific/Apia']) {
      process.env.TZ = tz
      assert.equal(addDays('2024-03-10', 1), '2024-03-11')
      assert.equal(addDays('2024-11-04', -1), '2024-11-03')
      assert.equal(days('2024-03-11', '2024-03-09'), 2)
      assert.equal(days('2024-11-02', '2024-11-04'), -2)
      assert.equal(addDays('2011-12-29', 1), '2011-12-30')
      assert.ok(calendarMonth('2011-12-30').dates.includes('2011-12-30'))
      const now = new Date('2026-12-31T16:30:00Z')
      assert.equal(local(now, 'Asia/Shanghai').date, '2027-01-01')
      assert.equal(local(now, 'America/Los_Angeles').date, '2026-12-31')
    }
  } finally {
    if (original === undefined) delete process.env.TZ
    else process.env.TZ = original
  }
})
