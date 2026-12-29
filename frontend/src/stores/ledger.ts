import { create } from 'zustand'
import { createCatalog, type BrandList, type Catalog } from '../lib/ledger/icons.ts'
import { local, type Input, type Item, type Payment, type State } from '../lib/ledger/model.ts'

export type PaymentTarget =
  | { item: Item; date: string; payment?: never }
  | { payment: Payment; item?: never; date?: never }

type Editor =
  | { type: 'form'; item?: Item; kind: Input['kind'] }
  | { type: 'detail'; id: string; date?: string }
  | ({ type: 'pay' } & PaymentTarget)

type Session =
  | { status: 'loading' | 'setup' | 'login' | 'error' }
  | { status: 'ready'; data: State; today: string; hour: number }

type LedgerClient = {
  session: () => Promise<{ setup: boolean; authenticated: boolean }>
  state: () => Promise<State>
  catalog: () => Promise<BrandList>
}

type LedgerStore = {
  session: Session
  icons: { catalog: Catalog; catalogError: boolean }
  modal: Editor | null
  edit: (modal: Editor | null) => void
  signOut: () => void
  initialize: () => Promise<void>
  reload: () => Promise<void>
}

export function createLedgerStore(client: LedgerClient) {
  return create<LedgerStore>((set, get) => {
    let requested = 0
    let applied = 0
    let generation = 0

    async function loadIcons() {
      const session = generation
      try {
        const catalog = createCatalog(await client.catalog())
        if (session !== generation) return
        set({ icons: { catalog, catalogError: false } })
      } catch {
        if (session !== generation) return
        set({ icons: { ...get().icons, catalogError: true } })
      }
    }

    async function reload() {
      const revision = ++requested
      const data = await client.state()
      // A background refresh can finish after a more recent save.
      if (revision < applied) return
      applied = revision
      const first = get().session.status !== 'ready'
      const { date, time } = local(new Date(), data.settings.timezone)
      set({ session: { status: 'ready', data, today: date, hour: Number(time.slice(0, 2)) } })
      if (first) void loadIcons()
    }

    return {
      session: { status: 'loading' },
      icons: { catalog: createCatalog({}), catalogError: false },
      modal: null,
      edit: (modal) => set({ modal }),
      reload,
      signOut() {
        generation++
        applied = ++requested
        set({
          session: { status: 'login' },
          modal: null,
          icons: { catalog: createCatalog({}), catalogError: false },
        })
      },
      async initialize() {
        if (get().session.status === 'error') set({ session: { status: 'loading' } })
        const initial = generation
        try {
          const session = await client.session()
          if (initial !== generation) return
          if (session.authenticated) await reload()
          else set({ session: { status: session.setup ? 'setup' : 'login' } })
        } catch {
          if (initial === generation) set({ session: { status: 'error' } })
        }
      },
    }
  })
}
