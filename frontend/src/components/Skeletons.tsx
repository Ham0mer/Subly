import type { ReactNode } from 'react'
import { clsx as cn } from 'clsx'
import { useTranslation } from 'react-i18next'
import { Card, Skeleton, SkeletonAvatar, SkeletonButton, SkeletonInput } from 'animal-island-ui'

export function LoadingRegion({ label, children }: { label?: string; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <div className="w-full min-w-0">
      <span role="status" className="sr-only">
        {label ?? t('Loading…')}
      </span>
      <div aria-hidden="true" inert>
        {children}
      </div>
    </div>
  )
}

export function RowPlaceholders({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <div key={i} className="flex items-center gap-3 py-2.5">
      <SkeletonAvatar shape="square" size="small" />
      <div className="min-w-0 flex-1">
        <Skeleton variant="paragraph" rows={2} rowWidths={[i % 2 ? '58%' : '72%', '40%']} />
      </div>
      <Skeleton width="18%" />
    </div>
  ))
}

export function FieldPlaceholders({ pairs }: { pairs: number }) {
  return (
    <div className="fields">
      {Array.from({ length: pairs * 2 + 1 }, (_, i) => (
        <div className={cn({ full: i === 0 })} key={i}>
          <Skeleton width="min(86px, 60%)" />
          <SkeletonInput style={{ width: '100%' }} />
        </div>
      ))}
      <div className="full">
        <SkeletonButton style={{ width: '100%' }} />
      </div>
    </div>
  )
}

export function GraphPlaceholders() {
  return (
    <div className="graphs">
      <Card type="dashed" className="panel">
        <div className="panel-head">
          <Skeleton width="40%" heightValue={21} />
          <SkeletonButton size="small" />
        </div>
        <div className="mt-5 flex flex-col items-center gap-6">
          <Skeleton variant="rect" heightValue={232} />
          <Skeleton width="46%" />
        </div>
      </Card>
      <Card type="dashed" className="panel">
        <div className="panel-head">
          <Skeleton width="40%" heightValue={21} />
          <Skeleton width="22%" />
        </div>
        <div className="mt-5 flex h-[278px] flex-col items-center justify-evenly">
          <Skeleton variant="circle" widthValue={186} />
          <Skeleton width="70%" />
        </div>
      </Card>
    </div>
  )
}
