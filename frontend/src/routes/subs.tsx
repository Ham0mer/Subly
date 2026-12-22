import { createFileRoute } from '@tanstack/react-router'
import { Inventory } from '../features/inventory/Inventory'

export const Route = createFileRoute('/subs')({ component: () => <Inventory assets={false} /> })
