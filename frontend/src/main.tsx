import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ToastProvider } from './components/ui'
import { AuthPreviewProvider } from './features/auth/AuthPreviewContext'
import App from './App'
import './index.css'

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root was not found')

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthPreviewProvider>
          <App />
        </AuthPreviewProvider>
      </ToastProvider>
    </BrowserRouter>
  </StrictMode>,
)
