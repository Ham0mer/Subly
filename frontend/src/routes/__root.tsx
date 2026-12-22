import { useFormats } from '../lib/format'
import { useTranslation } from 'react-i18next'
import { useLayoutEffect } from 'react'
import {
  createRootRoute,
  redirect,
  Link,
  Navigate,
  Outlet,
  useLocation,
  useMatches,
  useNavigate,
} from '@tanstack/react-router'
import { Button, Badge, Card } from 'animal-island-ui'
import {
  HomeIcon,
  LayersIcon,
  WalletIcon,
  CalendarIcon,
  BarChartIcon,
  BellIcon,
  SettingsIcon,
  UserCircleIcon,
  SunIcon,
  PlusIcon,
  ChevronRightIcon,
} from 'naive-icons'

import { Art, Logo, edit, useLedger, useAppStore } from '../components/Ledger'
import EditorDrawer from '../features/items/EditorDrawer'

const pages = [
  { path: '/home', title: 'Overview', short: 'Home', icon: HomeIcon },
  {
    path: '/subs',
    title: 'My subscriptions',
    short: 'Plans',
    icon: LayersIcon,
  },
  {
    path: '/assets',
    title: 'Digital assets',
    short: 'Assets',
    icon: WalletIcon,
  },
  { path: '/calendar', title: 'Renewal calendar', short: 'Dates', icon: CalendarIcon },
  { path: '/analysis', title: 'Spending analysis', short: 'Stats', icon: BarChartIcon },
  { path: '/notifications', title: 'Notification center', short: 'Notifications', icon: BellIcon },
  { path: '/settings', title: 'System settings', short: 'Settings', icon: SettingsIcon },
] as const

export const Route = createRootRoute({
  beforeLoad: ({ location }) => {
    if (location.pathname !== '/' && useAppStore.getState().session.status !== 'ready')
      throw redirect({ to: '/', replace: true })
  },
  component: Shell,
  errorComponent: function RouteError({ reset }) {
    const { t } = useTranslation()
    return (
      <main className="login">
        <Card type="dashed" className="panel" role="alert">
          <Logo />
          <h1>{t('Failed to load the page')}</h1>
          <Button onClick={reset}>{t('Try again')}</Button>
        </Card>
      </main>
    )
  },
  notFoundComponent: function MissingPage() {
    // Old bookmarks use #settings. Only redirect known page names to their canonical hash.
    const name = useLocation({ select: (location) => location.pathname })
    const match = pages.find((page) => page.path.slice(1) === name)
    return <Navigate to={match?.path ?? '/home'} replace />
  },
})

function Shell() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  // The address changes before a lazy page is ready. Keep its title and actions with the visible rows.
  const activeRoute = useMatches({ select: (matches) => matches.at(-1)?.routeId })
  const {
    data: { settings, notices },
    today,
    hour,
  } = useLedger()
  useLayoutEffect(() => {
    edit(null)
    window.scrollTo(0, 0)
    document.querySelector('.content')?.scrollTo(0, 0)
  }, [activeRoute])
  const { day } = useFormats()
  const date = day(today, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
  const page = pages.find((entry) => entry.path === activeRoute)
  if (!page) return <Outlet />
  const greeting = [
    [6, t('Still up?')],
    [12, t('Good morning')],
    [14, t('Hello')],
    [18, t('Good afternoon')],
    [24, t('Good evening')],
  ] as const
  const unread = notices.filter((n) => !n.read).length
  const links = (mobile = false) =>
    pages.map(({ path, title, short, icon: Icon }) => (
      <Link
        aria-label={mobile && i18n.resolvedLanguage === 'en' ? t(title) : undefined}
        key={path}
        to={path}
        activeOptions={{ exact: true }}
        activeProps={{ className: 'active' }}
      >
        <Icon size={26} />
        <span>{t(title)}</span>
        <small>{t(short)}</small>
        {path === '/notifications' && unread > 0 && <Badge dot />}
      </Link>
    ))
  return (
    <div className="shell">
      <Card type="dashed" role="complementary" className="sidebar panel">
        <Logo />
        <nav aria-label={t('Main navigation')}>{links()}</nav>
        <div className="grow" />
        <Art name="island" />
        <Link className="profile" to="/settings">
          <UserCircleIcon size={38} />
          <strong>{settings.name}</strong>
          <ChevronRightIcon size={20} />
        </Link>
      </Card>
      <main className="content">
        <header>
          <Logo />
          <div className="heading">
            <h1>
              {page.path === '/home' ? (
                <>
                  {t('{{greeting}}, {{name}}', {
                    greeting: greeting.find(([limit]) => hour < limit)?.[1],
                    name: settings.name,
                  })}
                  <SunIcon size={34} />
                </>
              ) : (
                t(page.title)
              )}
            </h1>
            <p>{date}</p>
          </div>
          <Button
            onClick={() => navigate({ to: '/notifications' })}
            className="bell"
            aria-label={t('Notifications, {{count}} unread', { count: unread })}
          >
            <Badge dot={unread > 0}>
              <BellIcon size={25} />
            </Badge>
          </Button>
          <Button
            type="primary"
            className="add"
            aria-label={page.path === '/assets' ? t('Add asset') : t('Add subscription')}
            onClick={() =>
              edit({ type: 'form', kind: page.path === '/assets' ? 'domain' : 'subscription' })
            }
            icon={<PlusIcon size={22} />}
          >
            {page.path === '/assets' ? t('Add asset') : t('Add subscription')}
          </Button>
        </header>
        <Outlet />
      </main>
      <Card type="dashed" role="navigation" aria-label={t('Mobile navigation')} className="mobile">
        {links(true)}
      </Card>
      <EditorDrawer />
    </div>
  )
}
