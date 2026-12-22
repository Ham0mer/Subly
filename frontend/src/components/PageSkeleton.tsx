import type { ReactElement, ReactNode } from 'react'
import { useLocation, useRouterState } from '@tanstack/react-router'
import { Card, Skeleton, SkeletonAvatar, SkeletonButton, SkeletonInput } from 'animal-island-ui'
import { Art, Logo } from './Ledger'
import { Stats } from './Stats'
import { FieldPlaceholders, GraphPlaceholders, LoadingRegion, RowPlaceholders } from './Skeletons'

function UpcomingRows() {
  return (
    <div className="records">
      <div className="record tablehead">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i}>
            <Skeleton width="44%" heightValue={13} />
          </span>
        ))}
      </div>
      {Array.from({ length: 5 }, (_, i) => (
        <div className="record" key={i}>
          <div className="brand">
            <SkeletonAvatar shape="square" size="small" />
          </div>
          <Skeleton width={i % 2 ? '54%' : '68%'} />
          <div className="category">
            <Skeleton width="46%" />
          </div>
          <Skeleton className="due" width="60%" heightValue={13} />
          <div className="category">
            <Skeleton width="52%" />
          </div>
          <Skeleton className="justify-self-end" width={60} />
        </div>
      ))}
    </div>
  )
}

function ListPlaceholder({ count = 5, upcoming = false }: { count?: number; upcoming?: boolean }) {
  return (
    <Card type="dashed" className="panel">
      <div className="panel-head">
        <Skeleton width="min(160px, 45%)" heightValue={22} />
        <SkeletonButton />
      </div>
      {upcoming ? <UpcomingRows /> : <RowPlaceholders count={count} />}
    </Card>
  )
}

function PageContent({ path }: { path: string }) {
  if (path === '/settings')
    return (
      <div className="settings">
        <Card type="dashed" className="panel">
          <Skeleton width="38%" heightValue={24} />
          <FieldPlaceholders pairs={3} />
        </Card>
        <ListPlaceholder count={7} />
      </div>
    )
  if (path === '/calendar')
    return (
      <div className="renewals">
        <Card type="dashed" className="panel">
          <Skeleton width="35%" heightValue={28} />
          <div className="mt-5 grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }, (_, i) => (
              <Skeleton key={i} variant="rect" heightValue="clamp(36px, 5vw, 76px)" />
            ))}
          </div>
        </Card>
        <ListPlaceholder />
      </div>
    )
  if (path === '/subs' || path === '/assets')
    return (
      <Card type="dashed" className="panel">
        <div className="toolbar">
          <div>
            <SkeletonInput style={{ width: '100%' }} />
          </div>
          <SkeletonButton size="small" />
          <SkeletonButton size="small" />
          <SkeletonButton size="small" />
        </div>
        <RowPlaceholders count={8} />
      </Card>
    )
  if (path !== '/home' && path !== '/' && path !== '/analysis') return <ListPlaceholder count={8} />
  return (
    <div className="grid gap-[var(--gap)] min-[971px]:gap-[17px]">
      {path === '/analysis' && (
        <div className="panel-head">
          <SkeletonButton />
          <SkeletonButton />
        </div>
      )}
      <Stats loading />
      {path !== '/analysis' && <ListPlaceholder upcoming />}
      <GraphPlaceholders />
      {path === '/analysis' && <ListPlaceholder />}
    </div>
  )
}

// During the initial pending delay there is no previous page to keep on screen.
function InitialRoute({ children }: { children: ReactNode }): ReactElement {
  const path = useRouterState({
    select: ({ matches, location }) => {
      if (matches.length) return null
      return location.pathname === '/' ? '/home' : location.pathname
    },
  })
  return (
    <>
      {path && <AppSkeleton path={path} />}
      {children}
    </>
  )
}

function PendingPage() {
  const path = useLocation({ select: (location) => location.pathname })
  return (
    <LoadingRegion>
      <PageContent path={path} />
    </LoadingRegion>
  )
}

export const pageLoading = {
  InnerWrap: InitialRoute,
  defaultPendingComponent: PendingPage,
  defaultPendingMs: 150,
  defaultPendingMinMs: 0,
}

export function AppSkeleton({ path }: { path: string }) {
  if (path === '/')
    return (
      <LoadingRegion>
        <main className="login">
          <Card type="dashed" className="panel">
            <div className="grid justify-items-center gap-5">
              <Logo />
              <Art name="island" />
              <Skeleton width="52%" heightValue={24} />
              <SkeletonInput style={{ width: '100%' }} />
              <SkeletonButton size="large" style={{ width: '100%' }} />
            </div>
          </Card>
        </main>
      </LoadingRegion>
    )
  return (
    <LoadingRegion>
      <div className="shell">
        <Card type="dashed" className="sidebar panel">
          <Logo />
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-3">
              <SkeletonAvatar size="small" />
              <Skeleton width="60%" />
            </div>
          ))}
          <div className="grow" />
          <Art name="island" />
          <RowPlaceholders count={1} />
        </Card>
        <main className="content">
          <header>
            <Logo />
            <div className="heading flex min-h-[clamp(58px,calc(3vw+28px),71px)] flex-col justify-center max-[740px]:min-h-0">
              <Skeleton width="min(220px, 80%)" heightValue={28} />
              <Skeleton width="min(156px, 58%)" style={{ marginBottom: 0 }} />
            </div>
            <SkeletonAvatar />
            <div className="w-32 max-[740px]:w-11">
              <SkeletonButton style={{ width: '100%' }} />
            </div>
          </header>
          <PageContent path={path} />
        </main>
        <Card type="dashed" className="mobile min-h-[73px] items-center justify-evenly">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Skeleton variant="circle" widthValue={26} />
              <Skeleton width={28} heightValue={10} style={{ marginBottom: 0 }} />
            </div>
          ))}
        </Card>
      </div>
    </LoadingRegion>
  )
}
