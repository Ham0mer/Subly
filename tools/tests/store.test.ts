import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createLedgerStore } from '../../frontend/src/stores/ledger.ts'
import { defaults, type State } from '../../frontend/src/lib/ledger/model.ts'
import { openStore } from '../../backend/src/database/store.ts'
import { api } from '../../backend/src/app.ts'
import { setupAccount } from '../../backend/tests/setup.ts'

test('Zustand 根据实际会话区分首次设密、登录和恢复，不提前读取账本或重复加载目录', async (t) => {
  const db = openStore(':memory:')
  const app = await api(db)
  t.after(async () => {
    await app.close()
    db.close()
  })
  const calls: string[] = []
  let cookie = ''
  async function read<T>(path: string): Promise<T> {
    calls.push(path)
    const result = await app.inject({ url: '/api/' + path, headers: cookie ? { cookie } : {} })
    assert.equal(result.statusCode, 200)
    return result.json<T>()
  }
  const connect = () =>
    createLedgerStore({
      session: () => read('session'),
      state: () => read('state'),
      catalog: () => read('icons/catalog'),
    })
  const store = connect()
  await store.getState().initialize()
  assert.equal(store.getState().session.status, 'setup')
  const account = await setupAccount(app)
  const guest = connect()
  await guest.getState().initialize()
  assert.equal(guest.getState().session.status, 'login')
  assert.deepEqual(calls, ['session', 'session'])

  cookie = account.cookie
  await store.getState().reload()
  assert.equal(store.getState().session.status, 'ready')
  store.getState().edit({ type: 'form', kind: 'domain' })
  await store.getState().reload()
  assert.deepEqual(store.getState().modal, { type: 'form', kind: 'domain' })
  assert.deepEqual(calls.slice(2), ['state', 'icons/catalog', 'state'])
  await t.waitFor(() => assert.ok(store.getState().icons.catalog.ready))
  const restored = connect()
  await restored.getState().initialize()
  assert.equal(restored.getState().session.status, 'ready')
  assert.equal(restored.getState().modal, null)
  await t.waitFor(() => assert.ok(restored.getState().icons.catalog.ready))
})

const snapshot = (name: string): State => ({
  items: [],
  payments: [],
  notices: [],
  smtp: false,
  settings: { ...defaults, name },
})

test('后台刷新晚于保存返回时保留最新账本，图标加载失败不影响账本', async () => {
  const pending: Array<(data: State) => void> = []
  const store = createLedgerStore({
    session: async () => ({ authenticated: true, setup: false }),
    state: () => new Promise((resolve) => pending.push(resolve)),
    catalog: async () => {
      throw new Error('offline')
    },
  })
  const older = store.getState().reload()
  const newer = store.getState().reload()
  pending[1](snapshot('已保存'))
  await newer
  pending[0](snapshot('保存前'))
  await older
  const { session, icons } = store.getState()
  assert.equal(session.status, 'ready')
  assert.equal(session.data.settings.name, '已保存')
  assert.equal(icons.catalogError, true)
})

test('首次读取账本失败时显示连接错误，后续刷新失败则保留已经加载的数据', async () => {
  const store = createLedgerStore({
    session: async () => ({ authenticated: true, setup: false }),
    state: async () => {
      throw new Error('offline')
    },
    catalog: async () => ({}),
  })
  await store.getState().initialize()
  assert.equal(store.getState().session.status, 'error')
  const retry = store.getState().initialize()
  assert.equal(store.getState().session.status, 'loading')
  await retry
  assert.equal(store.getState().session.status, 'error')
  let online = true
  const connected = createLedgerStore({
    session: async () => ({ authenticated: true, setup: false }),
    state: async () => {
      if (!online) throw new Error('offline')
      return snapshot('当前账本')
    },
    catalog: async () => ({}),
  })
  await connected.getState().initialize()
  const current = connected.getState().session
  assert.equal(current.status, 'ready')
  online = false
  const refresh = connected.getState().reload()
  assert.equal(connected.getState().session, current)
  await assert.rejects(refresh, /offline/)
  assert.equal(connected.getState().session, current)
})

test('退出登录后，仍在传输的刷新结果不能恢复旧账本或编辑抽屉', async () => {
  let resolve!: (state: State) => void
  const pending = new Promise<State>((complete) => {
    resolve = complete
  })
  const store = createLedgerStore({
    session: async () => ({ setup: false, authenticated: true }),
    state: () => pending,
    catalog: async () => ({}),
  })
  store.getState().edit({ type: 'form', kind: 'domain' })
  const task = store.getState().reload()
  store.getState().signOut()
  resolve(snapshot('old'))
  await task
  assert.deepEqual(store.getState().session, { status: 'login' })
  assert.equal(store.getState().modal, null)
})
