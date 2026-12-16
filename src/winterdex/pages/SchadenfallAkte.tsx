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
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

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
        <h1>{$t('wd.pages.SchadenfallAkte.schadenfallAkte')}</h1>
        <p className="muted">{$t('wd.pages.SchadenfallAkte.nurInhaberUndVerwalter')}</p>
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
    if (f || z === null) return setError(f ?? $t('wd.pages.SchadenfallAkte.bitteDatumUndUhrzeit'));
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up
      const opened = await openReportWindowAfter(() => api.html(objekt, z));
      if (!opened) setError($t('wd.pages.SchadenfallAkte.derBrowserHatDas'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>{$t('wd.pages.SchadenfallAkte.schadenfallAkte')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('wd.pages.SchadenfallAkte.wurdeEinSturzOder', { pdfSaveHint: pdfSaveHint() })}
      </p>
      <LoadGuard state={propsState}>
        {(properties) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              {$t('wd.pages.SchadenfallAkte.objekt')}
              <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">{$t('wd.pages.SchadenfallAkte.objektWaehlen')}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.active ? '' : $t('wd.pages.SchadenfallAkte.nichtAktiv')}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                {$t('wd.pages.SchadenfallAkte.datum')}
                <input type="date" value={datum} onChange={(e) => setDatum(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {$t('wd.pages.SchadenfallAkte.uhrzeit')}
                <input type="time" value={zeit} onChange={(e) => setZeit(e.target.value)} />
              </label>
            </div>
            {error && <div className="error-box">{error}</div>}
            <button className="btn" disabled={busy || !propertyId} onClick={() => void onErstellen()}>
              {busy ? $t('wd.pages.SchadenfallAkte.ladeDatenFotos') : <><FileDown className="i" aria-hidden />{$t('wd.pages.SchadenfallAkte.akteErstellenPdf')}</>}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              {$tj('wd.pages.SchadenfallAkte.uhrzeitInOrtszeitDes', { tz })}
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
