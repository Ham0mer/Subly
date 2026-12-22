import { useTranslation } from 'react-i18next'
import { createRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/client'
import { useEffect } from 'react'
import { createHashHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'
import { Login } from './features/auth/Login'
import { Button, Background } from 'animal-island-ui'
import { AppSkeleton, pageLoading } from './components/PageSkeleton'
import { initialize, reload, useAppStore } from './components/Ledger'
import 'animal-island-ui/style'
import './styles/style.css'

const router = createRouter({
  routeTree,
  history: createHashHistory(),
  ...pageLoading,
})
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

function App() {
  const { t } = useTranslation()

  const status = useAppStore((s) => s.session.status)
  useEffect(() => {
    const signOut = useAppStore.getState().signOut
    window.addEventListener('subly:unauthorized', signOut)
    void initialize()
    return () => window.removeEventListener('subly:unauthorized', signOut)
  }, [])
  useEffect(() => {
    if (status !== 'ready') return
    const refresh = () => {
      if (!document.hidden) void reload().catch(() => {})
    }
    const timer = setInterval(refresh, 60000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [status])
  if (status === 'error')
    return (
      <main className="login">
        <Button onClick={() => void initialize()}>{t('Connection failed. Try again')}</Button>
      </main>
    )
  if (status === 'loading') return <AppSkeleton path={router.history.location.pathname} />
  if (status !== 'ready') return <Login setup={status === 'setup'} />
  return <RouterProvider router={router} />
}

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <Background className="workspace">
      <App />
    </Background>
  </QueryClientProvider>,
)
