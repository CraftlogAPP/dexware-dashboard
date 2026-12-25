import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { ohneQuelle } from '../../pruefen/landTexte';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { fmtDate, parseLocalDate, toInputDate } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import {
  fetchDefectsForReport,
  fetchWeiterOffen,
  fetchItems,
  fetchInspectionsForReport,
  fetchSites,
} from '../api';
import { buildReportHtml } from '../report';
import type { Site } from '../types';
import { fetchOrgPro } from '../../lib/proStand';

export function Report() {
  const { app, client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [params] = useSearchParams();

  const sitesState = useAsync<Site[]>(() => fetchSites(client), [client]);

  const [siteId, setSiteId] = useAusAdresse(params.get('standort') ?? '');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 12);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate() {
    if (!orgCtx || !siteId || !from || !to) return;
    const site = sitesState.data?.find((s) => s.id === siteId);
    if (!site) return;
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const fromDate = parseLocalDate(from);
        const toDate = parseLocalDate(to);
        const [inspections, defects, items, pro, offen] = await Promise.all([
          fetchInspectionsForReport(client, siteId, fromDate, toDate),
          fetchDefectsForReport(client, siteId, fromDate, toDate),
          fetchItems(client, siteId),
          // Gratis-Betrieb → Wasserzeichen wie im App-PDF (Pro unklar → letzter sicherer Stand, sonst ohne)
          fetchOrgPro(client, app.id),
          // Älteres, das noch offen ist: eigener Abschnitt, und „alle behoben“ nur, wenn es nichts gibt
          fetchWeiterOffen(client, siteId, fromDate, toDate),
        ]);
        const periodLabel = `${fmtDate(fromDate.toISOString())} – ${fmtDate(toDate.toISOString())}`;
        const html = buildReportHtml(
          orgCtx.org,
          site,
          inspections,
          defects,
          items,
          periodLabel,
          pro,
          offen,
        );
        return html;
      });
      if (!opened) {
        setError(
          'Der Browser hat das Berichtsfenster blockiert. Bitte Pop-ups für diese Seite erlauben und erneut versuchen.',
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Prüfbuch-PDF</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Prüfbuch für Anschlag-, Lastaufnahme- und Zurrmittel je Standort und Zeitraum — mit{' '}
        {ohneQuelle(orgCtx?.org.land, 'Rechtsgrundlage (BetrSichV / DGUV Regel 109-017, AT: AM-VO § 8)')}, Checklisten-Ergebnissen,
        Ablegereife-Messwerten, Bestand und ausgesonderten Teilen, Mängel-Liste im
        Ampelverfahren, GPS-Stempeln und Foto-Anhang. {pdfSaveHint()}
      </p>

      <LoadGuard state={sitesState}>
        {(sites) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              Standort
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)}>
                <option value="">— Standort wählen —</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                Von
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                Bis
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
            {error && <div className="error-box">{error}</div>}
            <button
              className="btn"
              disabled={busy || !siteId}
              onClick={() => void onGenerate()}
            >
              {busy ? 'Lade Prüfungen & Fotos …' : <><FileDown className="i" aria-hidden /> Prüfbuch erstellen</>}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              Bei vielen Beweisfotos kann das Laden einen Moment dauern — die Fotos
              werden vollständig in den Bericht eingebettet.
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
