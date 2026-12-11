// Nur Entwicklung: /vorschau?app=winterdex&seite=schadenfall-akte[&zustand=voll|leer|gratis|fehlt][&teil=pdf]
//                  /vorschau?app=winterdex&seite=winterdienst-plan
// Seite „Schadenfall-Akte“ und die beiden PDFs mit Beispieldaten (erfundener Betrieb, kein Server, kein Login). Unter der
// Seite steht das PDF (HTML) in einem Rahmen; „Akte erstellen“ öffnet es wie im Betrieb im Druckfenster.
import { useMemo, type CSSProperties } from 'react';
import { APPS } from '../apps/registry';
import { SchadenfallAkteInhalt, type AkteApi } from '../winterdex/pages/SchadenfallAkte';
import { withWatermark } from '../winterdex/pro';
import { buildAkteHtml } from '../winterdex/schadenfallAkte';
import { buildPlanHtml } from '../winterdex/winterdienstPlan';
import { akteBeispiel, BEISPIEL_OBJEKTE, BEISPIEL_ZEITPUNKT, planBeispiel } from './akteBeispiel';

type Zustand = 'voll' | 'leer' | 'gratis' | 'fehlt';

function akteVorschauHtml(zustand: Zustand): string {
  return withWatermark(buildAkteHtml(akteBeispiel(zustand)), zustand !== 'gratis');
}

export function AkteVorschau({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as CSSProperties;
  const z = params.get('zustand');
  const zustand: Zustand = z === 'leer' || z === 'gratis' || z === 'fehlt' ? z : 'voll';
  const plan = params.get('seite') === 'winterdienst-plan';
  const html = useMemo(() => (plan ? buildPlanHtml(planBeispiel()) : akteVorschauHtml(zustand)), [plan, zustand]);
  const api = useMemo<AkteApi>(
    () => ({
      objekte: () => new Promise((r) => setTimeout(() => r(BEISPIEL_OBJEKTE), 150)),
      html: () => new Promise((r) => setTimeout(() => r(akteVorschauHtml(zustand)), 300)),
    }),
    [zustand],
  );
  const rahmen = <iframe title={plan ? 'Winterdienst-Plan (PDF)' : 'Schadenfall-Akte (PDF)'} srcDoc={html} style={{ width: '100%', height: '100vh', border: '1px solid #9CA5AD', background: '#fff' }} />;
  if (plan || params.get('teil') === 'pdf') return rahmen;
  return (
    <div className="app-scope" style={style}>
      <main className="app-main" style={{ maxWidth: 980, margin: '0 auto' }}>
        <SchadenfallAkteInhalt org={{ land: 'AT' }} api={api} jetzt={BEISPIEL_ZEITPUNKT + 8 * 86_400_000} />
        <h2 style={{ marginTop: 28 }}>PDF (Beispiel: Do 03.12.2026, 07:40 Uhr, WEG Lindenweg 4)</h2>
        {rahmen}
      </main>
    </div>
  );
}
