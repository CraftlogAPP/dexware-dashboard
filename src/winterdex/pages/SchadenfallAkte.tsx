// Seite „Schadenfall-Akte“: Objekt, Datum, Uhrzeit wählen → ein PDF mit allem rund um diesen Zeitpunkt (schadenfallAkte.ts).
// Nur Inhaber und Verwalter (der Server prüft das ebenso). Keine Einstellungen — drei Felder, ein Knopf.
import { useMemo, useState } from 'react';
import { FileDown } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { isOwnerOrAdmin, type Org } from '../../lib/orgApi';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { fetchProperties } from '../api';
import { erstelleAkteHtml } from '../akteDaten';
import { ortsTeile } from '../heuteNachtDaten';
import { nachweisZone } from '../nachweisZeit';
import { akteZeitpunkt, zeitpunktFehler } from '../schadenfallAkte';
import type { Property } from '../types';

export interface AkteApi {
  objekte(): Promise<Property[]>;
  /** HTML der Akte (das Fenster öffnet die Seite selbst) */
  html(objekt: Property, zeitpunkt: number): Promise<string>;
}

export function SchadenfallAkte() {
  const { client } = useAppAuth();
  const { data } = useOrg();
  const org = data?.org;
  // fest je Betrieb (sonst lädt die Objektliste bei jedem Zeichnen neu)
  const api = useMemo<AkteApi | null>(
    () => (org ? { objekte: () => fetchProperties(client), html: (o, z) => erstelleAkteHtml(client, org, o, z) } : null),
    [client, org],
  );
  if (!data || !api) return null;
  if (!isOwnerOrAdmin(data.role))
    return (
      <>
        <h1>Schadenfall-Akte</h1>
        <p className="muted">Nur Inhaber und Verwalter können eine Schadenfall-Akte erstellen.</p>
      </>
    );
  return <SchadenfallAkteInhalt org={data.org} api={api} />;
}

const zwei = (n: number) => String(n).padStart(2, '0');

export function SchadenfallAkteInhalt({ org, api, jetzt = Date.now() }: { org: Pick<Org, 'land'>; api: AkteApi; jetzt?: number }) {
  const tz = nachweisZone(org.land);
  const propsState = useAsync<Property[]>(() => api.objekte(), [api]);
  const [propertyId, setPropertyId] = useState('');
  const heute = ortsTeile(jetzt, tz);
  const [datum, setDatum] = useState(`${heute.j}-${zwei(heute.mo)}-${zwei(heute.t)}`);
  const [zeit, setZeit] = useState(`${zwei(heute.h)}:${zwei(heute.mi - (heute.mi % 5))}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onErstellen() {
    const objekt = propsState.data?.find((p) => p.id === propertyId);
    if (!objekt) return;
    const z = akteZeitpunkt(datum, zeit, tz);
    const f = zeitpunktFehler(z, Date.now());
    if (f || z === null) return setError(f ?? 'Bitte Datum und Uhrzeit angeben.');
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up
      const opened = await openReportWindowAfter(() => api.html(objekt, z));
      if (!opened) setError('Der Browser hat das Berichtsfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Schadenfall-Akte</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Wurde ein Sturz oder Schaden gemeldet? Objekt und Zeitpunkt wählen — das PDF zeigt alles, was WinterDex für die
        24 Stunden davor und danach gespeichert hat: Einsätze mit GPS-Stempel und Fotos, Fahrten, Wetter an der Zelle,
        amtliche Warnungen und gesendete Mitteilungen. Ohne Bewertung. {pdfSaveHint()}
      </p>
      <LoadGuard state={propsState}>
        {(properties) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              Objekt
              <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">— Objekt wählen —</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.active ? '' : ' (nicht aktiv)'}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                Datum
                <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                Uhrzeit
                <input type="time" value={zeit} onChange={(e) => setZeit(e.target.value)} />
              </label>
            </div>
            {error && <div className="error-box">{error}</div>}
            <button className="btn" disabled={busy || !propertyId} onClick={() => void onErstellen()}>
              {busy ? 'Lade Daten & Fotos …' : <><FileDown className="i" aria-hidden /> Akte erstellen (PDF)</>}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              Uhrzeit in Ortszeit des Betriebs ({tz}). Stundenwerte des Wetters bewahrt der Server 35 Tage auf, Tageswerte und
              Warnungen vier Winter, Mitteilungen 13 Monate.
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
