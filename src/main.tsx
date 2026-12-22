import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { fullscreenOnFirstTap } from './lib/screen'

import { StartupCheck } from './StartupCheck'

function supportsGraphics() {
  const gl = document.createElement('canvas').getContext('webgl2', { antialias:true, powerPreference:'high-performance' })
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return !!gl
}
fullscreenOnFirstTap()
const graphics = supportsGraphics()
const check = new URLSearchParams(location.search).has('check')
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {graphics && !check ? <App /> : <StartupCheck graphics={graphics} />}
  </StrictMode>,
)
