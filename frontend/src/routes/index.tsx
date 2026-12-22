import { createFileRoute, redirect } from '@tanstack/react-router'

// Resolve the landing page without waiting for a separate redirect component.
export const Route = createFileRoute('/')({
  beforeLoad: () => {
    throw redirect({ to: '/home', replace: true })
  },
})
