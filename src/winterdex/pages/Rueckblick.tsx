// Monatsrückblick (Alex 02.12.2026): „Dein November mit WinterDex“ als Bild — Monat wählbar (bis 12 Monate zurück),
// Inhaber/Verwalter laden es als PNG herunter (Werbung ohne Anzeigen: dezentes Zeichen + winterdex.dexware.app).
// Mitarbeiter sehen „Euer November“ (Zahlen des Betriebs) ohne Herunterladen. Im Bild nur Betriebszahlen.
// Rechnung + Bild: ../monatsRueckblick.ts (gleich wie App), Laden: ../rueckblickDaten.ts. Adresse: …/winterdex/rueckblick?monat=2026-11
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Download, ShieldCheck } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { nachweisZone } from '../nachweisZeit';
import {
  monatGleich,
  monatPlus,
  monatSchluessel,
  monatsName,
  monatVon,
  rueckblickFaellig,
  rueckblickSatz,
  rueckblickSvg,
  type RbMonat,
  type Rueckblick as RbDaten,
} from '../monatsRueckblick';
import { ladeRueckblick, monatAusAdresse, rueckblickHerunterladen } from '../rueckblickDaten';

/** Das Bild (für Seite und Vorschau): SVG als Bild-Adresse — Texte sind im SVG maskiert, kein HTML wird eingesetzt */
export function RueckblickBild({ r, wir }: { r: RbDaten; wir?: boolean }) {
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rueckblickSvg(r, { wir }))}`;
  return <img className="wd-rb-bild" src={src} width={1080} height={1350} alt={rueckblickSatz(r, wir)} />;
}

export function RueckblickAnsicht({ r, chef, beimLaden }: { r: RbDaten; chef: boolean; beimLaden?: () => Promise<void> }) {
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  if (r.einsaetze === 0)
    return (
      <div className="card empty">
        Im {monatsName(r.monat)} wurde nichts dokumentiert. Sobald Einsätze oder Strecken-Fahrten da sind, entsteht hier dein Rückblick
        als Bild.
      </div>
    );
  return (
    <div className="wd-rb">
      <RueckblickBild r={r} wir={!chef} />
      <div className="wd-rb-seite">
        {chef ? (
          <button
            type="button"
            className="btn"
            disabled={laedt}
            onClick={async () => {
              setLaedt(true);
              setFehler(null);
              try {
                await (beimLaden ? beimLaden() : rueckblickHerunterladen(r));
              } catch (e) {
                setFehler(e instanceof Error ? e.message : 'Bild konnte nicht erstellt werden.');
              } finally {
                setLaedt(false);
              }
            }}
          >
            <Download className="i" aria-hidden /> {laedt ? 'Bild wird erstellt …' : 'Als Bild herunterladen (PNG)'}
          </button>
        ) : (
          <p className="muted">Zahlen eures Betriebs – herunterladen kann der Inhaber.</p>
        )}
        {fehler && <p className="error-box">{fehler}</p>}
        <p className="wd-rb-hinweis muted small">
          <ShieldCheck className="i" aria-hidden /> Im Bild stehen nur Zahlen deines Betriebs – keine Namen, Adressen oder Standorte.
        </p>
        {chef && <p className="muted small">Zum Teilen in Messenger, LinkedIn oder im Newsletter – Format 4:5 (1080 × 1350).</p>}
      </div>
    </div>
  );
}

export function Rueckblick() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [sp, setSp] = useSearchParams();
  const tz = nachweisZone(orgCtx?.org.land);
  const jetztMonat = monatVon(Date.now(), tz);
  const mo = monatAusAdresse(sp.get('monat'), jetztMonat) ?? rueckblickFaellig(Date.now(), tz) ?? jetztMonat;
  const orgId = orgCtx?.org.id ?? '';
  const state = useAsync(() => ladeRueckblick(client, orgId, mo), [client, orgId, monatSchluessel(mo)]);
  const chef = orgCtx?.role === 'owner' || orgCtx?.role === 'admin';
  const frueher = monatPlus(mo, -1);
  const spaeter = monatPlus(mo, 1);
  const darfZurueck = !!monatAusAdresse(monatSchluessel(frueher), jetztMonat);
  const darfVor = !monatGleich(mo, jetztMonat);
  const geh = (x: RbMonat) => setSp({ monat: monatSchluessel(x) }, { replace: true });
  return (
    <>
      <h1>Monatsrückblick</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Einsätze, Objekte und Strecken eines Monats auf einen Blick – als Bild zum Teilen.
      </p>
      <div className="wd-rb-monate">
        <button type="button" className="btn ghost small" disabled={!darfZurueck} onClick={() => geh(frueher)} aria-label={`Vorheriger Monat: ${monatsName(frueher)}`}>
          <ChevronLeft className="i" aria-hidden />
        </button>
        <h2>
          {monatsName(mo)} {mo.j}
        </h2>
        <button type="button" className="btn ghost small" disabled={!darfVor} onClick={() => geh(spaeter)} aria-label={`Nächster Monat: ${monatsName(spaeter)}`}>
          <ChevronRight className="i" aria-hidden />
        </button>
      </div>
      <LoadGuard state={state}>{(r) => <RueckblickAnsicht r={r} chef={chef} />}</LoadGuard>
    </>
  );
}
