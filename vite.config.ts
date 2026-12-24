import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import ts from 'typescript'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
// @ts-expect-error — JavaScript-Werkzeug ohne Typen (Wortliste der App, Überlagerung en-US)
import { ueberlagerung } from './tools/i18n/enUS.mjs'

// Teile, die der WinterDex-Außendienst ohne Netz braucht (Einstieg kommt automatisch dazu) — samt allen statisch
// geladenen Teilen, CSS und eingebundenen Dateien. Alles andere legt der Service Worker erst bei Nutzung ab.
const SHELL_MODULES = ['/src/winterdex/WinterdexArea.tsx', '/src/winterdex/aussendienst/Karte.tsx']
// Dateien aus public/, die zur Hülle gehören (Schrift, Symbole, Manifest)
const SHELL_STATIC = [
  '/fonts/inter-latin-var.woff2',
  '/favicon.png',
  '/dexware.webp',
  '/icons/winterdex.png',
  '/icons/winterdex-180.png',
  '/icons/winterdex-192.png',
  '/icons/winterdex-512.png',
  '/winterdex.webmanifest',
]
const SW_TEMPLATE = new URL('./pwa/sw.js', import.meta.url)

/**
 * Service Worker ohne Zusatzpaket: Vorlage pwa/sw.js + Dateiliste der App-Hülle + Fassungskennung → dist/sw.js.
 * Die Fassung ist ein Fingerabdruck über Dateinamen (mit Inhalts-Kennung), index.html, Manifest und Vorlage — jeder
 * Deploy mit Änderung ergibt einen neuen Service Worker, der Browser holt ihn beim nächsten Öffnen.
 */
function serviceWorker(): Plugin {
  return {
    name: 'dex-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle)
      const chunks = new Map(files.flatMap((f) => (f.type === 'chunk' ? [[f.fileName, f] as const] : [])))
      const css = new Map(files.flatMap((f) => (f.type === 'asset' ? [[f.fileName, f] as const] : [])))
      const want = new Set<string>()
      const addAsset = (name: string) => {
        if (want.has(name)) return
        want.add(name)
        for (const a of css.get(name)?.viteMetadata?.importedAssets ?? []) want.add(a)
      }
      const visit = (name: string) => {
        const c = chunks.get(name)
        if (!c || want.has(name)) return
        want.add(name)
        for (const f of c.viteMetadata?.importedCss ?? []) addAsset(f)
        for (const f of c.viteMetadata?.importedAssets ?? []) addAsset(f)
        for (const f of c.imports) visit(f)
      }
      for (const c of chunks.values()) {
        const id = c.facadeModuleId?.replace(/\\/g, '/') ?? ''
        if (c.isEntry || SHELL_MODULES.some((m) => id.endsWith(m))) visit(c.fileName)
      }
      const found = SHELL_MODULES.filter((m) => [...chunks.values()].some((c) => (c.facadeModuleId ?? '').replace(/\\/g, '/').endsWith(m)))
      if (found.length !== SHELL_MODULES.length) this.error(`Service Worker: Teil nicht im Build gefunden (${SHELL_MODULES.join(', ')})`)

      const precache = ['/index.html', ...[...want].sort().map((f) => `/${f}`), ...SHELL_STATIC]
      const template = readFileSync(SW_TEMPLATE, 'utf8')
      const html = css.get('index.html')?.source ?? ''
      const manifest = readFileSync(new URL('./public/winterdex.webmanifest', import.meta.url), 'utf8')
      const version = createHash('sha256').update([precache.join('\n'), String(html), manifest, template].join('\0')).digest('hex').slice(0, 12)
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template.replace("'__DEX_VERSION__'", JSON.stringify(version)).replace('self.__DEX_PRECACHE__', JSON.stringify(precache)),
      })
    },
  }
}

// --- Mehrsprachigkeit WinterDex-Bereich (16.12.2026) ------------------------------------------------------------------
const I18N = new URL('./src/i18n/', import.meta.url)

/** Wörterbuch-Skripte je Sprache (außer Deutsch): Englisch vollständig, die übrigen Sprachen = Englisch + was die App hat. */
function woerterbuecher(): Map<string, string> {
  const lies = (code: string): Record<string, string> => {
    const dir = new URL(`./${code}/`, I18N)
    if (!existsSync(dir)) return {}
    const teile = readdirSync(dir).filter((f) => f.endsWith('.json')).sort()
    return Object.assign({}, ...teile.map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as Record<string, string>))
  }
  const en = lies('en')
  const codes = readdirSync(I18N, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de')
    .map((d) => d.name)
    .sort()
  return new Map(
    codes.map((c) => {
      const w = c === 'en' ? en : { ...en, ...lies(c) }
      // meldet sich unter seiner Sprache an (__dexwareWb, auch nachgeladen für Nachweise in der Berichtssprache); als
      // Sprache der Seite nur, wenn das Inline-Skript genau diese gewollt hat
      const C = JSON.stringify(c)
      // Englisch ist britisch; die amerikanische Überlagerung (src/i18n/index.ts usTabelle) kommt nur mit dem englischen Skript
      const us = c === 'en' ? `window.__dexwareEnUS=${JSON.stringify(ueberlagerung(en))};` : ''
      return [c, `${us}(function(w){var g=window;(g.__dexwareWb=g.__dexwareWb||{})[${C}]=w;if(g.__dexwareSpracheGewollt===${C}&&!g.__dexwareWoerter){g.__dexwareSprache=${C};g.__dexwareWoerter=w}})(${JSON.stringify(w)});\n`] as const
    }),
  )
}

/** Inline-Skript für index.html: entscheidet die Sprache (src/i18n/wahl.ts) und lädt nur für Nicht-Deutsch das Wörterbuch. */
function wahlSkript(dateien: Record<string, string>): string {
  const quelle = readFileSync(new URL('./wahl.ts', I18N), 'utf8')
  const js = ts.transpileModule(quelle, { compilerOptions: { target: ts.ScriptTarget.ES2017, module: ts.ModuleKind.ESNext, removeComments: true } }).outputText
  const fn = /export function spracheErmitteln[\s\S]*?\n}\n/.exec(js)?.[0]?.replace(/^export /, '')
  const linkFn = /export function linkSprache[\s\S]*?\n}\n/.exec(js)?.[0]?.replace(/^export /, '')
  const speicher = /export const SPRACH_SPEICHER = ('[^']+')/.exec(js)?.[1]
  const linkSpeicher = /export const LINK_SPEICHER = ('[^']+')/.exec(js)?.[1]
  if (!fn || !linkFn || !speicher || !linkSpeicher) throw new Error('dexSprache: spracheErmitteln/linkSprache/SPRACH_SPEICHER/LINK_SPEICHER in src/i18n/wahl.ts nicht gefunden')
  return (
    `(function(){try{${fn}${linkFn}var D=${JSON.stringify(dateien)};var g=null;try{g=localStorage.getItem(${speicher})}catch(e){}` +
    `var z='';try{z=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}` +
    `var n=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||''];` +
    `var k=null;try{var l=linkSprache(location.pathname,location.search);if(l)sessionStorage.setItem(${linkSpeicher},l);k=sessionStorage.getItem(${linkSpeicher})}catch(e){}` +
    `var s=spracheErmitteln({pfad:location.pathname,suche:location.search,link:k,gespeichert:g,browser:n,zone:z});` +
    `window.__dexwareSpracheGewollt=s;window.__dexwareSprachDateien=D;if(s!=='de'&&D[s]){document.documentElement.lang=s;document.write('<script src="'+D[s]+'"><\\/script>')}` +
    `}catch(e){}})();`
  )
}

/**
 * Sprache des WinterDex-Bereichs: Wörterbücher als eigene Dateien (assets/sprache-<code>-<kennung>.js, der Service Worker
 * legt sie bei Nutzung ab wie alle /assets/), dazu das Inline-Skript ganz oben in index.html. Für Deutsch wird nichts geladen.
 */
function dexSprache(): Plugin {
  let dateien: Record<string, string> = {}
  let dev = false
  return {
    name: 'dex-sprache',
    configResolved(c) {
      dev = c.command === 'serve'
    },
    buildStart() {
      dateien = {}
      for (const [c, src] of woerterbuecher()) {
        if (dev) {
          dateien[c] = `/__dex-sprache/${c}.js`
          continue
        }
        const fileName = `assets/sprache-${c}-${createHash('sha256').update(src).digest('hex').slice(0, 10)}.js`
        this.emitFile({ type: 'asset', fileName, source: src })
        dateien[c] = `/${fileName}`
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const m = /^\/__dex-sprache\/([a-z]{2})\.js$/.exec((req.url ?? '').split('?')[0])
        if (!m) return next()
        const src = woerterbuecher().get(m[1])
        if (!src) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(src)
      })
    },
    transformIndexHtml: {
      order: 'pre',
      handler: () => [{ tag: 'script', children: wahlSkript(dateien), injectTo: 'head-prepend' }],
    },
  }
}

/** Schalter in src/lib/ganzjahr.ts, die der Probekauf vor dem Start braucht (Quelltext bleibt unverändert auf false). */
const GANZJAHR_PROBE_SCHALTER = [
  ['export const GANZJAHR_PAKET_LIVE = false;', 'export const GANZJAHR_PAKET_LIVE = true;'],
  ['export const OBJEKTDEX_OEFFENTLICH = false;', 'export const OBJEKTDEX_OEFFENTLICH = true;'],
] as const

/**
 * NUR Dev-Server (npm run dev auf localhost): Sandbox-Probekauf Ganzjahres-Paket/Kombi VOR dem Start.
 * Mit VITE_GANZJAHR_PROBE=1 in .env.local (von git ignoriert, *.local) liefert der Dev-Server src/lib/ganzjahr.ts mit
 * GANZJAHR_PAKET_LIVE und OBJEKTDEX_OEFFENTLICH auf true aus — die Datei auf der Platte bleibt, wie sie ist. In jedem
 * Bau (npm run build, Deploy) wirkt das nie (apply: 'serve'). Ablauf: docs/paddle-kasse.md „Probekauf Ganzjahres-Paket“.
 */
function ganzjahrProbe(an: boolean): Plugin {
  return {
    name: 'dex-ganzjahr-probe',
    apply: 'serve',
    configureServer() {
      if (an) console.warn('\n  Ganzjahr-Probe AN (VITE_GANZJAHR_PROBE=1): Paket-/Kombi-Kasse sichtbar, nur hier im Dev-Server.\n')
    },
    transform(code, id) {
      if (!an || !id.replace(/\\/g, '/').split('?')[0].endsWith('/src/lib/ganzjahr.ts')) return null
      let neu = code
      for (const [alt, ein] of GANZJAHR_PROBE_SCHALTER) {
        if (!neu.includes(alt)) this.error(`Ganzjahr-Probe: „${alt}“ nicht gefunden (Schalter schon umgelegt?)`)
        neu = neu.replace(alt, ein)
      }
      return { code: neu, map: null }
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), dexSprache(), serviceWorker(), ganzjahrProbe(loadEnv(mode, process.cwd(), 'VITE_').VITE_GANZJAHR_PROBE === '1')],
}))
