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
import { betriebsZone } from '../nachweisZeit';
import {
  monatGleich,
  monatPlus,
  monatSchluessel,
  monatsName,
  monatVon,
  rueckblickFaellig,
  rueckblickSatz,
  type RbMonat,
  type Rueckblick as RbDaten,
} from '../monatsRueckblick';
import { ladeRueckblick, monatAusAdresse, rbImBericht, rueckblickHerunterladen, rueckblickSvgFuer } from '../rueckblickDaten';
import type { BerichtsBetrieb } from '../../i18n/bericht.ts';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

/** Das Bild (für Seite und Vorschau): SVG als Bild-Adresse — Texte sind im SVG maskiert, kein HTML wird eingesetzt. Mit Betrieb in
 * dessen Berichtssprache (das Bild ist zum Teilen da), sonst in der Sprache der Oberfläche */
export function RueckblickBild({ r, wir, org }: { r: RbDaten; wir?: boolean; org?: BerichtsBetrieb | null }) {
  const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rueckblickSvgFuer(org, r, { wir }))}`;
  return <img className="wd-rb-bild" src={src} width={1080} height={1350} alt={rbImBericht(org, () => rueckblickSatz(r, wir))} />;
}

export function RueckblickAnsicht({ r, chef, beimLaden, org }: { r: RbDaten; chef: boolean; beimLaden?: () => Promise<void>; org?: BerichtsBetrieb | null }) {
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  if (r.einsaetze === 0)
    return (
      <div className="card empty">
        {$tj('wd.pages.Rueckblick.imWurdeNichtsDokumentiert', { monatsName: monatsName(r.monat) })}
      </div>
    );
  return (
    <div className="wd-rb">
      <RueckblickBild r={r} wir={!chef} org={org} />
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
                await (beimLaden ? beimLaden() : rueckblickHerunterladen(r, { org }));
              } catch (e) {
                setFehler(e instanceof Error ? e.message : $t('wd.pages.Rueckblick.bildKonnteNichtErstellt'));
              } finally {
                setLaedt(false);
              }
            }}
          >
            <Download className="i" aria-hidden /> {laedt ? $t('wd.pages.Rueckblick.bildWirdErstellt') : $t('wd.pages.Rueckblick.alsBildHerunterladenPng')}
          </button>
        ) : (
          <p className="muted">{$t('wd.pages.Rueckblick.zahlenEuresBetriebsHerunterladen')}</p>
        )}
        {fehler && <p className="error-box">{fehler}</p>}
        <p className="wd-rb-hinweis muted small">
          <ShieldCheck className="i" aria-hidden />{$t('wd.pages.Rueckblick.imBildStehenNur')}
        </p>
        {chef && <p className="muted small">{$t('wd.pages.Rueckblick.zumTeilenInMessenger')}</p>}
      </div>
    </div>
  );
}

export function Rueckblick() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [sp, setSp] = useSearchParams();
  const tz = betriebsZone(orgCtx?.org);
  const jetztMonat = monatVon(Date.now(), tz);
  const mo = monatAusAdresse(sp.get('monat'), jetztMonat) ?? rueckblickFaellig(Date.now(), tz) ?? jetztMonat;
  const orgId = orgCtx?.org.id ?? '';
  const state = useAsync(() => ladeRueckblick(client, orgId, mo, Date.now(), tz), [client, orgId, monatSchluessel(mo), tz]);
  const chef = orgCtx?.role === 'owner' || orgCtx?.role === 'admin';
  const frueher = monatPlus(mo, -1);
  const spaeter = monatPlus(mo, 1);
  const darfZurueck = !!monatAusAdresse(monatSchluessel(frueher), jetztMonat);
  const darfVor = !monatGleich(mo, jetztMonat);
  const geh = (x: RbMonat) => setSp({ monat: monatSchluessel(x) }, { replace: true });
  return (
    <>
      <h1>{$t('wd.pages.Rueckblick.monatsrueckblick')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.Rueckblick.einsaetzeObjekteUndFahrten')}
      </p>
      <div className="wd-rb-monate">
        <button type="button" className="btn ghost small" disabled={!darfZurueck} onClick={() => geh(frueher)} aria-label={$t('wd.pages.Rueckblick.vorherigerMonat', { monatsName: monatsName(frueher) })}>
          <ChevronLeft className="i" aria-hidden />
        </button>
        <h2>
          {monatsName(mo)} {mo.j}
        </h2>
        <button type="button" className="btn ghost small" disabled={!darfVor} onClick={() => geh(spaeter)} aria-label={$t('wd.pages.Rueckblick.naechsterMonat', { monatsName: monatsName(spaeter) })}>
          <ChevronRight className="i" aria-hidden />
        </button>
      </div>
      <LoadGuard state={state}>{(r) => <RueckblickAnsicht r={r} chef={chef} org={orgCtx?.org ?? null} />}</LoadGuard>
    </>
  );
}
