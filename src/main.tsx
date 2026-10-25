import { StrictMode, Suspense, lazy, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/instrument-sans/index.css'
import './styles/global.css'
import { installExitWatcher } from './ui/depart.ts'
import { startMotion } from './ui/motion.ts'
import { bootStore } from './store/boot.ts'
import { startClock } from './store/clock.ts'
import { useStore } from './store/store.ts'
import { onUser } from './supabase/auth.ts'
import { startSync } from './supabase/listen.ts'
import { App } from './ui/App.tsx'
import { isDemo, seedDemo } from './dev/demo.ts'

// The probe is a connection test page, so it loads only when opened.
const Probe = lazy(() => import('./probe/Probe.tsx').then((m) => ({ default: m.Probe })))

startMotion()
installExitWatcher()
bootStore()
startClock()

let stopSync = () => {}
if (isDemo()) seedDemo()
else onUser((user) => {
  useStore.setState({ user })
  stopSync()
  stopSync = user ? startSync(user.id) : () => {}
})

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

function Root() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash, () => '')
  if (hash === '#probe')
    return (
      <Suspense fallback={null}>
        <Probe />
      </Suspense>
    )
  return <App />
}

const root = document.getElementById('root')
if (!root) throw new Error('root missing')

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
