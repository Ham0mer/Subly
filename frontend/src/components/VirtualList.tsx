import { useRef, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'

// Keep short lists in the natural page flow. Measure wrapped rows for long lists.
export function VirtualList<T extends { id: string }>({
  rows,
  children,
}: {
  rows: readonly T[]
  children: (row: T) => ReactNode
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const enabled = rows.length > 50
  const virtual = useVirtualizer({
    enabled,
    count: rows.length,
    getScrollElement: () => viewport.current,
    getItemKey: (index) => rows[index].id,
    estimateSize: () => 82,
    overscan: 5,
  })
  if (!enabled) return <>{rows.map(children)}</>
  return (
    <div className="virtual-viewport" ref={viewport}>
      <div role="list" style={{ height: virtual.getTotalSize(), position: 'relative' }}>
        {virtual.getVirtualItems().map(({ index, start, key }) => (
          <div
            role="listitem"
            aria-posinset={index + 1}
            aria-setsize={rows.length}
            key={key}
            data-index={index}
            ref={virtual.measureElement}
            style={{ transform: 'translateY(' + start + 'px)' }}
          >
            {children(rows[index])}
          </div>
        ))}
      </div>
    </div>
  )
}
