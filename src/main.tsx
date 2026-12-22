import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { installChunkReload } from './lib/chunkReload'
import { fremdEingebettet } from './lib/einbettSchutz'
import { seitenSprache } from './i18n/index.ts'

// Nach einem Deploy fehlen die alten nachgeladenen Teile → bei Netz einmal neu laden (statt weißer Seite)
installChunkReload()

// index.html sagt fest „de“: Sonst bietet der Browser bei englischer Oberfläche „Aus dem Deutschen übersetzen“ an, und
// Vorleseprogramme lesen in der falschen Sprache.
document.documentElement.lang = seitenSprache()

const root = document.getElementById('root')!
if (fremdEingebettet()) {
  // Schutz gegen Einbetten in fremde Seiten (Klick-Fallen auf „Mitglied entfernen“, Kasse …): statt des Dashboards nur ein
  // Link, der es in einem eigenen Fenster öffnet. GitHub Pages kann keinen X-Frame-Options-Kopf senden.
  const p = document.createElement('p')
  p.style.cssText = 'font:16px system-ui,sans-serif;margin:24px;color:#f6f5f7'
  const a = document.createElement('a')
  a.href = window.location.href
  a.target = '_blank'
  a.rel = 'noopener'
  a.textContent = 'Dexware-Dashboard in eigenem Fenster öffnen'
  a.style.color = '#8fb0ff'
  p.append(a)
  root.replaceChildren(p)
} else {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
