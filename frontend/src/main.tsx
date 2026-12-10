import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { ThemeProvider } from './context/ThemeContext'
import MuiThemeProvider from './theme/MuiThemeProvider'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <MuiThemeProvider>
        <App />
      </MuiThemeProvider>
    </ThemeProvider>
  </StrictMode>,
)
