import { useState } from 'react';
import { Crown, FileDown } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAppAuth } from '../../auth/AppAuthContext';
import { LoadGuard, useAsync } from '../../components/ui';
import { ExcelButton } from '../../components/ExcelButton';
import { fmtDate, parseLocalDate, toInputDate } from '../../lib/format';
import { openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { downloadXlsx, ExportNotice } from '../../lib/xlsx';
import { fetchTripsBefore, fetchTripsForExport, fetchTripsForReport, fetchVehicles } from '../api';
import { checkPeriod, exportZone, needsHistory, periodLabel, tripSheets } from '../exportLists';
import { einheit, land, landOptionen, landWaehlbar, landWaehlen, type Land } from '../land';
import { buildFahrtenbuchHtml } from '../report';
import { tourdexPdfAllowed } from '../pro';
import type { Vehicle } from '../types';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/td-pages.ts';

export function Report() {
  const { client, session, app } = useAppAuth();
  const { pathname } = useLocation();
  // Wie in der App: Fahrtenbuch-PDF nur mit Pro (Abo, Suite oder Kauf in der Dexware-App). Unklar → nicht sperren.
  const proState = useAsync<boolean>(
    () => (session ? tourdexPdfAllowed(app, session) : Promise.resolve(true)),
    [app, session],
  );
  const pdfErlaubt = proState.data;

  const vehiclesState = useAsync<Vehicle[]>(() => fetchVehicles(client), [client]);

  const [vehicleId, setVehicleId] = useState('');
  const [from, setFrom] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return toInputDate(d);
  });
  const [to, setTo] = useState(() => toInputDate(new Date()));
  const [meinLand, setMeinLand] = useState<Land>(land);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onGenerate() {
    if (!vehicleId || !from || !to) return;
    const vehicle = vehiclesState.data?.find((v) => v.id === vehicleId);
    if (!vehicle) return;
    setBusy(true);
    setError(null);
    try {
      // Fenster sofort öffnen (im Klick), Daten danach laden — sonst blockt der Browser das Pop-up (iPhone, viele Fotos)
      const opened = await openReportWindowAfter(async () => {
        const fromDate = parseLocalDate(from);
        // Bis-Datum inklusiv: Fahrten bis Mitternacht des Folgetags
        const toExclusive = parseLocalDate(to);
        toExclusive.setDate(toExclusive.getDate() + 1);
        const [trips, priorTrips] = await Promise.all([
          fetchTripsForReport(client, vehicleId, fromDate, toExclusive),
          fetchTripsBefore(client, vehicleId, fromDate),
        ]);
        const periodLabel = `${fmtDate(fromDate.toISOString())} – ${fmtDate(
          parseLocalDate(to).toISOString(),
        )}`;
        const html = buildFahrtenbuchHtml(
          session?.user.email ?? '—',
          vehicle,
          trips,
          periodLabel,
          priorTrips,
          vehiclesState.data ?? [vehicle],
        );
        return html;
      });
      if (!opened) {
        setError(
          $t('td.pages.Report.derBrowserHatDas'),
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  /**
   * Excel-Liste für Reisekosten/Steuerberatung: gewähltes Fahrzeug oder (ohne Auswahl) alle, vollständig geladen.
   * Gehört zu Pro wie das PDF — die Karte ist ohne Pro ohnehin ausgeblendet, hier nur zur Sicherheit.
   */
  async function exportExcel() {
    const period = checkPeriod(from, to);
    if (pdfErlaubt === false) {
      throw new ExportNotice(
        $t('td.pages.Report.dieExcelListeGehoert'),
        { href: pathname.replace(/\/bericht\/?$/, '/abo'), label: $t('td.pages.Report.zumAbo') },
      );
    }
    const vehicles = vehiclesState.data ?? (await fetchVehicles(client));
    const fromDate = parseLocalDate(period.from);
    // Bis-Datum inklusiv: Fahrten bis Mitternacht des Folgetags (wie das PDF)
    const toExclusive = parseLocalDate(period.to);
    toExclusive.setDate(toExclusive.getDate() + 1);
    const trips = await fetchTripsForExport(client, {
      vehicleId: vehicleId || undefined,
      // Fahrten vor dem Zeitraum nur laden, wenn ein Fahrzeug einen Anfangs-km-Stand hat (fortlaufender km-Stand)
      from: needsHistory(vehicles, vehicleId || null) ? null : fromDate,
      toExclusive,
    });
    const sheets = tripSheets({
      accountEmail: session?.user.email ?? '—',
      vehicles,
      trips,
      period,
      range: { fromIso: fromDate.toISOString(), toIso: toExclusive.toISOString() },
      vehicleId: vehicleId || null,
    });
    const one = vehicleId ? vehicles.find((v) => v.id === vehicleId)?.name : undefined;
    await downloadXlsx($t('td.pages.Report.tourdexFahrtenBis', { w: one ? `${one}_` : '', from: period.from, to: period.to }), sheets, {
      title: $t('td.pages.Report.tourdexFahrtenliste', { periodLabel: periodLabel(period) }),
      creator: 'Dexware TourDex',
      timeZone: exportZone(),
    });
  }

  return (
    <>
      <h1>{$t('td.pages.Report.fahrtenbuchPdf')}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        {$tj('td.pages.Report.fahrtenbuchJeFahrzeugUnd', { pdfSaveHint: pdfSaveHint() })}
      </p>

      <LoadGuard state={vehiclesState}>
        {(vehicles) => pdfErlaubt === false ? (
          <div className="card" style={{ maxWidth: 560 }}>
            <p style={{ marginTop: 0 }}>
              <Crown className="i" aria-hidden /> <strong>{$t('td.pages.Report.dasFahrtenbuchPdfGehoert')}</strong>{$t('td.pages.Report.genauWieInDer')}
            </p>
            <p className="muted">
              {$t('td.pages.Report.proSchliesstDuHier')}
            </p>
            <Link className="btn" to={pathname.replace(/\/bericht\/?$/, '/abo')}>{$t('td.pages.Report.zumAbo')}</Link>
          </div>
        ) : (
          <div className="card" style={{ maxWidth: 560 }}>
            <label className="field">
              {$t('td.pages.Report.fahrzeug')}
              <select value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                <option value="">{$t('td.pages.Report.fahrzeugWaehlen')}</option>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.licensePlate ? ` (${v.licensePlate})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>
                {$t('td.pages.Report.von')}
                <input
                  type="date"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {$t('td.pages.Report.bis')}
                <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
              </label>
            </div>
            {/* nicht in deutscher Oberfläche in DE/AT/CH/LI (land.ts) */}
            {landWaehlbar() && (
              <label className="field">
                {$t('td.pages.Report.land')}
                <select
                  value={meinLand}
                  onChange={(e) => {
                    landWaehlen(e.target.value as Land);
                    setMeinLand(e.target.value as Land);
                  }}
                >
                  {landOptionen().map((l) => (
                    <option key={l.value} value={l.value}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <span className="muted small">{$t('td.pages.Report.landSteuert')}</span>
              </label>
            )}
            {error && <div className="error-box">{error}</div>}
            <div className="row" style={{ gap: 8 }}>
              <button
                className="btn"
                disabled={busy || !vehicleId || pdfErlaubt === null}
                onClick={() => void onGenerate()}
              >
                {busy ? $t('td.pages.Report.ladeFahrten') : <><FileDown className="i" aria-hidden />{$t('td.pages.Report.fahrtenbuchErstellen')}</>}
              </button>
              <ExcelButton
                onExport={exportExcel}
                disabled={pdfErlaubt === null}
                title={$t('td.pages.Report.fahrtenImZeitraumAls', { einheit: einheit() })}
              />
            </div>
            <p className="muted small" style={{ marginTop: 10 }}>
              {$t('td.pages.Report.unbestaetigteFahrtenSindIm')}
            </p>
          </div>
        )}
      </LoadGuard>
    </>
  );
}
