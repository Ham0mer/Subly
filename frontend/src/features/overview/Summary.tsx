import { lazy, Suspense, type ComponentProps } from 'react'
import { GraphPlaceholders, LoadingRegion } from '../../components/Skeletons'
const LazyGraphs = lazy(() => import('../analysis/Graphs'))
export function Graphs(props: ComponentProps<typeof LazyGraphs>) {
  return (
    <Suspense
      fallback={
        <LoadingRegion>
          <GraphPlaceholders />
        </LoadingRegion>
      }
    >
      <LazyGraphs {...props} />
    </Suspense>
  )
}
export const sum = (rows: { value: number }[]) => rows.reduce((n, r) => n + r.value, 0)
