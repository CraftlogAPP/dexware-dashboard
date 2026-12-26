import { imBericht } from '../../i18n/bericht.ts';
import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { useOrg } from '../../components/OrgContext';
import { fetchOperationsForReport, fetchProperties } from '../api';
import { LoadGuard, useAsync } from '../../components/ui';
import { useAusAdresse } from '../../lib/ausAdresse';
import { addMonthsLocalISO, fmtDate, parseLocalDate, todayLocalISO, toInputDate } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { buildReportHtml } from '../report';
import { ladeKeinEinsatz, lageZeilenAus } from '../keinEinsatz';
import { betriebsZone } from '../nachweisZeit';
import { fetchOrgPro, withWatermark } from '../pro';
import { ladeWetterMitFrist, wetterFuerBericht } from '../wetterBeleg';
import type { Property } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

/** Schnellwahl fürs Handy: dieser Monat, Vormonat, ganze Saison (ab 1. Oktober). Kalendertage, lokale Zeit. */
function quickRange(kind: 'monat' | 'vormonat' | 'saison'): { from: string; to: string } {
  const today = todayLocalISO();
  const [y, m] = today.split('-').map(Number);
  const first = `${y}-${String(m).padStart(2, '0')}-01`;
  if (kind === 'monat') return { from: first, to: today };
  if (kind === 'vormonat') {
    const prevFirst = addMonthsLocalISO(first, -1);
    const [py, pm] = prevFirst.split('-').map(Number);
    return { from: prevFirst, to: toInputDate(new Date(py, pm, 0)) }; // Tag 0 des Folgemonats = Monatsletzter
  }
  // Winter-Saison: ab 1.10. — von Januar bis September gehört der 1.10. des Vorjahres dazu
  return { from: `${m >= 10 ? y : y - 1}-10-01`, to: today };
}

export function Report() {
  const { client } = useAppAuth();
  const { data: orgCtx } = useOrg();
  const [params] = useSearchParams();

  const propsState = useAsync<Property[]>(() => fetchProperties(client), [client]);

  const [propertyId, setPropertyId] = useAusAdresse(params.get('objekt') ?? '');
  // Standard: ein Monat zurück bis heute — mit gekapptem Monatsende (31.03. → 28./29.02., nicht 03.03.)
  const [from, setFrom] = useState(() => addMonthsLocalISO(todayLocalISO(), -1));
  const [to, setTo] = useState(() => todayLocalISO());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate() {
    if (!orgCtx || !propertyId || !from || !to) return;
    const property = propsState.data?.find((p) => p.id === propertyId);
    if (!property) return;
    if (from > to) return setError($t('wd.pages.Report.vonLiegtNachBis'));
    setBusy(true);
    setError(null);
    try {
      const fromDate = parseLocalDate(from);
      const toDate = parseLocalDate(to);
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up
      const opened = await openReportWindowAfter(async () => {
        // Zeitraum wie die Einsätze (fetchOperationsForReport: bis Tagesende)
        const bisEnde = new Date(toDate);
        bisEnde.setHours(23, 59, 59, 999);
        const [ops, pro, lage] = await Promise.all([
          fetchOperationsForReport(client, propertyId, fromDate, toDate),
          fetchOrgPro(client),
          // „Heute kein Einsatz nötig“ der Leitung (graue Zeilen) — wirft nie; ohne Server-Teil 2 nichts
          ladeKeinEinsatz(client, orgCtx.org.id, fromDate.getTime(), bisEnde.getTime()),
        ]);
        // Wetterverlauf je Einsatz (nur Pro — der Server entscheidet je Einsatz); höchstens 15 s, das PDF entsteht immer
        const wetter = wetterFuerBericht(await ladeWetterMitFrist(client, 'operation', ops.map((o) => o.id), orgCtx.org.id));
        return imBericht(orgCtx.org, () => {
          const periodLabel = `${fmtDate(fromDate.toISOString())} – ${fmtDate(toDate.toISOString())}`;
          const lagen = lageZeilenAus(lage, property.id, betriebsZone(orgCtx.org));
          return withWatermark(buildReportHtml(orgCtx.org, property, ops, periodLabel, wetter, lagen), pro);
        });
      });
      if (!opened) {
        setError(
          $t('wd.pages.Report.derBrowserHatDas'),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const setRange = (kind: 'monat' | 'vormonat' | 'saison') => {
    const r = quickRange(kind);
    setFrom(r.from);
    setTo(r.to);
    setError(null);
  };

  return (
    <>
      <h1>{$t('wd.pages.Report.nachweisPdf')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('wd.pages.Report.kontrollbuchJeObjektUnd', { pdfSaveHint: pdfSaveHint() })}
      </p>

      <LoadGuard state={propsState}>
        {(properties) => (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              {$t('wd.pages.Report.objekt')}
              <select value={propertyId} onChange={(e) => setPropertyId(e.target.value)}>
                <option value="">{$t('wd.pages.Report.objektWaehlen')}</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }} role="group" aria-label={$t('wd.pages.Report.zeitraumSchnellWaehlen')}>
              <button type="button" className="btn ghost small" onClick={() => setRange('monat')}>
                {$t('wd.pages.Report.dieserMonat')}
              </button>
              <button type="button" className="btn ghost small" onClick={() => setRange('vormonat')}>
                {$t('wd.pages.Report.vormonat')}
              </button>
              <button type="button" className="btn ghost small" onClick={() => setRange('saison')}>
                {$t('wd.pages.Report.ganzeSaison')}
              </button>
            </div>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                {$t('wd.pages.Report.von')}
                <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {$t('wd.pages.Report.bis')}
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
            {error && <div className="error-box">{error}</div>}
            <button
              className="btn"
              disabled={busy || !propertyId}
              onClick={() => void onGenerate()}
            >
              {busy ? $t('wd.pages.Report.ladeEinsaetzeFotos') : <><FileDown className="i" aria-hidden />{$t('wd.pages.Report.berichtErstellen')}</>}
            </button>
            <p className="muted small" style={{ marginTop: 10 }}>
              {$t('wd.pages.Report.beiVielenBeweisfotosKann')}
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
