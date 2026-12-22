import { Card, Skeleton } from 'animal-island-ui'
import { clsx as cn } from 'clsx'
import { useFormats } from '../lib/format'
import { Art } from './Ledger'

const cards = [
  ['app-green', 'purse'],
  ['app-yellow', 'coins'],
  ['app-orange', 'tickets'],
  ['app-blue', 'clock'],
] as const

type StatsProps = { loading: true } | { loading?: false; labels: string[]; values: (string | number)[] }

export function Stats(props: StatsProps) {
  const { number } = useFormats()
  return (
    <div className="stats">
      {cards.map(([pattern, art], i) => {
        const value = props.loading ? undefined : props.values[i]
        return (
          <Card
            role="article"
            pattern={pattern}
            className={cn('stat', 's' + i, {
              amount: typeof value === 'string',
              long: String(value).length > 10,
            })}
            key={pattern}
          >
            <Art name={art} />
            {props.loading ? (
              <div className="flex flex-col gap-1">
                <Skeleton width="48%" />
                <Skeleton width="54%" heightValue={24} />
              </div>
            ) : (
              <>
                <div>{props.labels[i]}</div>
                <strong>{typeof value === 'number' ? number(value) : value}</strong>
              </>
            )}
          </Card>
        )
      })}
    </div>
  )
}
