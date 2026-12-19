window.global = window // fix "global is not defined" error in react-image-lightbox

import ReactDOM from 'react-dom'
import './index.css'
import App from './App'
import { registerSW } from 'virtual:pwa-register'
import { initNimiShellForNativeRenderer } from './nimi/shell-bootstrap'
import { attachNavidromeIntegrationProvider } from './nimi/library-provider'

initNimiShellForNativeRenderer()
attachNavidromeIntegrationProvider()

if (typeof window !== 'undefined' && !window.navidromeHost) {
  registerSW({ immediate: true })
}

ReactDOM.render(<App />, document.getElementById('root'))
