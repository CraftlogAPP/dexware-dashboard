import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { fmtDate, parseLocalDate, toInputDate } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { ohneQuelle } from '../../pruefen/landTexte';
import {
  fetchDefectsForReport,
  fetchWeiterOffen,
  fetchEquipment,
  fetchInspectionsForReport,
  fetchPlaygrounds,
} from '../api';
import { buildReportHtml } from '../report';
import type { Playground } from '../types';
import { fetchOrgPro } from '../../lib/proStand';

export function Report() {
  const { app, client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [params] = useSearchParams();

  const pgsState = useAsync<Playground[]>(() => fetchPlaygrounds(client), [client]);

  const [playgroundId, setPlaygroundId] = useAusAdresse(params.get('spielplatz') ?? '');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate() {
    if (!orgCtx || !playgroundId || !from || !to) return;
    const playground = pgsState.data?.find((p) => p.id === playgroundId);
    if (!playground) return;
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const fromDate = parseLocalDate(from);
        const toDate = parseLocalDate(to);
        const [inspections, defects, equipment, pro, offen] = await Promise.all([
          fetchInspectionsForReport(client, playgroundId, fromDate, toDate),
          fetchDefectsForReport(client, playgroundId, fromDate, toDate),
          fetchEquipment(client, playgroundId),
          // Gratis-Betrieb → Wasserzeichen wie im App-PDF (Pro unklar → letzter sicherer Stand, sonst ohne)
          fetchOrgPro(client, app.id),
          // Älteres, das noch offen ist: eigener Abschnitt, und „alle behoben“ nur, wenn es nichts gibt
          fetchWeiterOffen(client, playgroundId, fromDate, toDate),
        ]);
        const periodLabel = `${fmtDate(fromDate.toISOString())} – ${fmtDate(toDate.toISOString())}`;
        const html = buildReportHtml(
          orgCtx.org,
          playground,
          inspections,
          defects,
          equipment,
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
      <h1>Kontrollbuch-PDF</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Spielplatz-Kontrollbuch je Spielplatz und Zeitraum —{' '}
        {ohneQuelle(orgCtx?.org.land, 'mit Rechtsgrundlage (DIN EN 1176-7)')}, Checklisten-Ergebnissen, Geräte-Inventar, Mängel-Liste,
        GPS-Stempeln und Foto-Anhang. {pdfSaveHint()}
      </p>

      <LoadGuard state={pgsState}>
        {(playgrounds) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              Spielplatz
              <select
                value={playgroundId}
                onChange={(e) => setPlaygroundId(e.target.value)}
              >
                <option value="">— Spielplatz wählen —</option>
                {playgrounds.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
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
              disabled={busy || !playgroundId}
              onClick={() => void onGenerate()}
            >
              {busy ? 'Lade Kontrollen & Fotos …' : <><FileDown className="i" aria-hidden /> Kontrollbuch erstellen</>}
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
