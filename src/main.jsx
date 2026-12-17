import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { installServerMaintenanceNotice } from './utils/serverMaintenanceNotice.js'

installServerMaintenanceNotice()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
