// Nur Entwicklung: /vorschau?app=winterdex&seite=schadenfall-akte[&zustand=voll|leer|gratis|fehlt][&teil=pdf]
//                  /vorschau?app=winterdex&seite=winterdienst-plan
//                  /vorschau?app=winterdex&seite=kein-einsatz[&teil=pdf]  („Heute kein Einsatz nötig“: Karte + Nachweis mit grauer Zeile)
// Seite „Schadenfall-Akte“ und die beiden PDFs mit Beispieldaten (erfundener Betrieb, kein Server, kein Login). Unter der
// Seite steht das PDF (HTML) in einem Rahmen; „Akte erstellen“ öffnet es wie im Betrieb im Druckfenster.
import { useMemo, type CSSProperties } from 'react';
import { APPS } from '../apps/registry';
import { SchadenfallAkteInhalt, type AkteApi } from '../winterdex/pages/SchadenfallAkte';
import { withWatermark } from '../winterdex/pro';
import { KeinEinsatzKarte } from '../winterdex/KeinEinsatzKnopf';
import { lageZeilen } from '../winterdex/keinEinsatz';
import { buildReportHtml } from '../winterdex/report';
import { buildAkteHtml } from '../winterdex/schadenfallAkte';
import { buildPlanHtml } from '../winterdex/winterdienstPlan';
import { akteBeispiel, beispielKeinEinsatz, BEISPIEL_EINSAETZE, BEISPIEL_OBJEKT, BEISPIEL_OBJEKTE, BEISPIEL_ORG, BEISPIEL_ZEITPUNKT, planBeispiel } from './akteBeispiel';

type Zustand = 'voll' | 'leer' | 'gratis' | 'fehlt';

function akteVorschauHtml(zustand: Zustand): string {
  return withWatermark(buildAkteHtml(akteBeispiel(zustand)), zustand !== 'gratis');
}

/** Nachweis 01.–04.12.2026 für WEG Lindenweg 4 mit den Einsätzen und zwei grauen Zeilen „kein Einsatz nötig“ */
function nachweisVorschauHtml(): string {
  return buildReportHtml(BEISPIEL_ORG, BEISPIEL_OBJEKT, BEISPIEL_EINSAETZE, '01.12.2026 – 04.12.2026', null, lageZeilen(beispielKeinEinsatz(), 'p1', 'Europe/Vienna'));
}

function KeinEinsatzVorschau({ params, style }: { params: URLSearchParams; style: CSSProperties }) {
  const html = useMemo(() => nachweisVorschauHtml(), []);
  const rahmen = <iframe title="Nachweis (PDF)" srcDoc={html} style={{ width: '100%', height: '100vh', border: '1px solid #9CA5AD', background: '#fff' }} />;
  if (params.get('teil') === 'pdf') return rahmen;
  const ok = () => new Promise<boolean>((r) => setTimeout(() => r(true), 300));
  return (
    <div className="app-scope" style={style}>
      <main className="app-main" style={{ maxWidth: 980, margin: '0 auto' }}>
        <h2>Übersicht — noch nichts festgehalten</h2>
        <KeinEinsatzKarte zeile={null} meldung={null} laeuft={false} onFesthalten={ok} />
        <h2>Nach dem Klick</h2>
        <KeinEinsatzKarte zeile={null} meldung={{ text: 'Festgehalten um 05:42 Uhr · Prüfcode a3c9e81f04d2 — steht grau im Nachweis.', fehler: false }} laeuft={false} onFesthalten={ok} />
        <h2>Später am Tag (oder ein Kollege)</h2>
        <KeinEinsatzKarte zeile="Heute festgehalten um 05:42 Uhr von Markus Berger." meldung={null} laeuft={false} onFesthalten={ok} />
        <h2>Fehler</h2>
        <KeinEinsatzKarte zeile={null} meldung={{ text: 'Keine Verbindung. Bitte erneut versuchen.', fehler: true }} laeuft={false} onFesthalten={ok} />
        <h2>Objekt-Seite — nur dieses Objekt</h2>
        <KeinEinsatzKarte einObjekt zeile={null} meldung={null} laeuft={false} onFesthalten={ok} />
        <KeinEinsatzKarte einObjekt zeile="Heute für alle Objekte festgehalten um 05:42 Uhr von Anna Muster." meldung={null} laeuft={false} onFesthalten={ok} />
        <h2 style={{ marginTop: 28 }}>Nachweis (Beispiel: WEG Lindenweg 4, 01.–04.12.2026)</h2>
        {rahmen}
      </main>
    </div>
  );
}

export function AkteVorschau({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as CSSProperties;
  if (params.get('seite') === 'kein-einsatz') return <KeinEinsatzVorschau params={params} style={style} />;
  return <AkteSeiteVorschau params={params} style={style} />;
}

function AkteSeiteVorschau({ params, style }: { params: URLSearchParams; style: CSSProperties }) {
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
