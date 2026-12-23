import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'

import App from './App'
import { ErrorBoundary } from './features/shell/ErrorBoundary'
import { ScrollToTop } from './features/shell/ScrollToTop'
import './i18n'
import { QueryProvider } from './lib/QueryProvider'
import { setupPwa } from './lib/pwa'
import './styles/index.css'
import { segueixElMobil } from './ui/nit'

const container = document.getElementById('root')
if (!container) throw new Error('#root not found in index.html')

segueixElMobil()

createRoot(container).render(
  <StrictMode>
    {/* Per fora del router i del client de dades a posta: així també atrapa el
        que peti muntant-los, que és quan no hi hauria res per a ensenyar. */}
    <ErrorBoundary>
      <BrowserRouter>
        <ScrollToTop />
        <QueryProvider>
          <App />
        </QueryProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)

setupPwa()
