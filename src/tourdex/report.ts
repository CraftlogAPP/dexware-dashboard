// TourDex-Fahrtenbuch — HTML-Aufbau nach dem Muster der anderen Berichte,
// Ausgabe über openReportWindow (src/lib/print.ts) im Browser-Druckdialog.

import { fmtDate, fmtDateTime, fmtNum, fmtTime } from '../lib/format';
import {
  CATEGORY_LABELS,
  VEHICLE_TYPE_LABELS,
  type TripCategory,
  type TripSummary,
  type Vehicle,
} from './types';
import { einheit, landNeutral, strecke } from './land';
import { $t, $gebiet, $sprache } from '../i18n/index.ts';
import '../i18n/de/td.ts';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function tripRow(t: TripSummary, odo: { startKm: number; endKm: number; corrected: boolean } | undefined): string {
  const status = t.confirmed ? $t('td.report.bestaetigt') : $t('td.report.unbestaetigt');
  const source = t.manual ? $t('td.report.manuell') : 'GPS';
  // * = nachträglich bearbeitet (Änderungsnachweis unten), Pausen verbundener Fahrten unter der Uhrzeit — wie das App-PDF
  const pausen = (t.pauses ?? [])
    .map((p) => `<div class="note">${$t('td.report.pause', { fmtTime: fmtTime(p.from), fmtTime2: fmtTime(p.to) })}</div>`)
    .join('');
  return `<tr class="${t.confirmed ? '' : 'unconfirmed'}">
    <td>${fmtDate(t.start_time)}${t.edits?.length ? ' *' : ''}<div class="note">${fmtTime(t.start_time)} – ${fmtTime(t.end_time)}</div>${pausen}</td>
    <td class="wrap">${esc(t.start_address ?? '—')}</td>
    <td class="wrap">${esc(t.end_address ?? '—')}</td>
    <td class="wrap">${esc(t.purpose ?? '—')}</td>
    <td>${t.category ? esc(CATEGORY_LABELS[t.category] ?? t.category) : '—'}</td>
    <td class="num">${odo ? Math.round(strecke(odo.startKm)).toLocaleString($gebiet('de-DE')) : '—'}</td>
    <td class="num">${odo ? Math.round(strecke(odo.endKm)).toLocaleString($gebiet('de-DE')) + (odo.corrected ? ' *' : '') : '—'}</td>
    <td class="num">${fmtNum(strecke(t.distance_km))}</td>
    <td>${status}<div class="note">${source}</div></td>
  </tr>`;
}

/** Feldnamen im Änderungsnachweis — wortgleich mit dem App-PDF (de.json export.*) */
const FELD: Record<string, string> = {
  get startTime() { return $t('td.report.startzeit'); },
  get endTime() { return $t('td.report.endzeit'); },
  get start() { return $t('td.report.start'); },
  get end() { return $t('td.report.ziel'); },
  get distanceKm() { return $t('td.report.strecke'); },
  get category() { return $t('td.report.art'); },
  get purpose() { return $t('td.report.zweck'); },
  get vehicleId() { return $t('td.report.fahrzeug'); },
  get odometerEndKm() { return $t('td.report.kmStandEnde', { einheit: einheit() }); },
  get mergedTrip() { return $t('td.report.verbundenMitFolgefahrt'); },
};

/** Wert eines Protokoll-Eintrags lesbar: Zeiten als Datum/Uhrzeit, Art als Wort, Fahrzeug mit Namen, Strecke und Zählerstand mit Einheit, verbundene Fahrt als Zeitraum + Strecke. */
function feldWert(field: string, v: string | undefined, fahrzeuge: readonly Pick<Vehicle, 'id' | 'name'>[]): string {
  if (!v) return '—';
  // Gespeichert ist die Kennung des Fahrzeugs — gedruckt wird sein Name (24.12.2026)
  if (field === 'vehicleId') return fahrzeuge.find((f) => f.id === v)?.name ?? $t('td.report.fahrzeugNichtMehrVorhanden');
  if ((field === 'distanceKm' || field === 'odometerEndKm') && Number.isFinite(Number(v))) return `${fmtNum(strecke(Number(v)))} ${einheit()}`;
  if (field === 'category') return CATEGORY_LABELS[v as TripCategory] ?? v;
  if ((field === 'startTime' || field === 'endTime') && !Number.isNaN(new Date(v).getTime())) return fmtDateTime(v);
  if (field === 'mergedTrip') {
    const [a, b, km] = v.split('|');
    if (a && b && Number.isFinite(Number(km))) return $t('td.report.km', { fmtDate: fmtDate(a), fmtTime: fmtTime(a), fmtTime2: fmtTime(b), fmtNum: fmtNum(strecke(Number(km))), einheit: einheit() });
  }
  return v;
}

/** Französisch setzt vor den Doppelpunkt ein (geschütztes) Leerzeichen */
const doppelpunkt = () => ($sprache() === 'fr' ? '\u00a0: ' : ': ');

/** Änderungsnachweis wie im App-PDF: jede nachträgliche Änderung mit Zeitstempel (geschlossene Form). */
export function aenderungsnachweisHtml(trips: TripSummary[], fahrzeuge: readonly Pick<Vehicle, 'id' | 'name'>[] = []): string {
  const bearbeitet = trips.filter((t) => t.edits?.length);
  if (bearbeitet.length === 0) return '';
  const eintraege = bearbeitet
    .map(
      (t) => `<li><b>${fmtDate(t.start_time)}</b>${t.purpose ? ` — ${esc(t.purpose)}` : ''}<ul>${(t.edits ?? [])
        .map(
          (e) =>
            `<li>${fmtDateTime(e.at)} — ${e.changes
              .map((c) =>
                c.field === 'mergedTrip'
                  ? `${esc(FELD.mergedTrip)}${doppelpunkt()}${esc(feldWert(c.field, c.from, fahrzeuge))}`
                  : `${esc(FELD[c.field] ?? c.field)}${doppelpunkt()}${esc(feldWert(c.field, c.from, fahrzeuge))} → ${esc(feldWert(c.field, c.to, fahrzeuge))}`,
              )
              .join('; ')}</li>`,
        )
        .join('')}</ul></li>`,
    )
    .join('');
  return `<h2>${$t('td.report.aenderungsnachweisNachtraeglichB')}</h2><div class="note">${$t('td.report.nachtraeglicheAenderungenWerdenA')}</div><ul>${eintraege}</ul>`;
}

export interface OdometerEntry {
  startKm: number;
  endKm: number;
  /** Tachostand in der App eingetragen (setzt den Stand neu) */
  corrected: boolean;
}

/**
 * Kilometerstand je Fahrt wie in der App (utils/odometer.ts): Anfangsstand + gefahrene km,
 * ein eingetragener Tachostand setzt den Stand neu. Ohne Anfangsstand beim Fahrzeug: leer.
 * `priorTrips` = Fahrten des Fahrzeugs vor dem Zeitraum, `trips` = gültige Fahrten im Zeitraum, beide älteste zuerst.
 * Gemeinsam für Fahrtenbuch-PDF und Excel-Liste.
 */
export function odometerById(
  vehicle: Pick<Vehicle, 'initialOdometerKm'>,
  priorTrips: TripSummary[],
  trips: TripSummary[],
): Map<string, OdometerEntry> {
  const odo = new Map<string, OdometerEntry>();
  if (vehicle.initialOdometerKm != null) {
    let cursor = vehicle.initialOdometerKm;
    for (const t of [...priorTrips.filter((p) => !p.canceled), ...trips]) {
      const corrected = t.odometer_end_km != null;
      const endKm = corrected ? (t.odometer_end_km as number) : cursor + (t.distance_km ?? 0);
      odo.set(t.id, { startKm: cursor, endKm, corrected });
      cursor = endKm;
    }
  }
  return odo;
}

export function buildFahrtenbuchHtml(
  accountEmail: string,
  vehicle: Vehicle,
  allTrips: TripSummary[],
  periodLabel: string,
  /** Fahrten des Fahrzeugs vor dem Zeitraum — der Kilometerstand läuft fortlaufend weiter. */
  priorTrips: TripSummary[] = [],
  /** alle Fahrzeuge des Kontos — Namen im Änderungsnachweis, wenn eine Fahrt umgehängt wurde */
  fahrzeuge: readonly Pick<Vehicle, 'id' | 'name'>[] = [vehicle],
): string {
  // Stornierte Fahrten zählen nicht, bleiben aber separat aufgeführt (geschlossene Form).
  const trips = allTrips.filter((t) => !t.canceled);
  const canceledTrips = allTrips.filter((t) => t.canceled);
  const odo = odometerById(vehicle, priorTrips, trips);
  const rows = trips.map((t) => tripRow(t, odo.get(t.id))).join('');
  const canceledRows = canceledTrips
    .map(
      (t) =>
        `<li><b>${fmtDate(t.start_time)} ${fmtTime(t.start_time)}</b> ${$t('td.report.kmStorniert', { esc: esc(t.start_address ?? '—'), esc2: esc(
          t.end_address ?? '—',
        ), fmtNum: fmtNum(strecke(t.distance_km)), einheit: einheit(), w: t.canceled_at ? fmtDate(t.canceled_at) : '', esc3: esc(t.cancel_reason ?? '—') })}</li>`,
    )
    .join('');

  const kmByCategory: Record<TripCategory, number> = {
    business: 0,
    private: 0,
    commute: 0,
  };
  for (const t of trips) {
    if (t.category && t.category in kmByCategory) {
      kmByCategory[t.category] += t.distance_km ?? 0;
    }
  }
  const totalKm = trips.reduce((sum, t) => sum + (t.distance_km ?? 0), 0);
  const businessShare = totalKm > 0 ? (kmByCategory.business / totalKm) * 100 : 0;
  const unconfirmed = trips.filter((t) => !t.confirmed).length;

  const vehicleLabel = [
    vehicle.name,
    [vehicle.make, vehicle.model].filter(Boolean).join(' '),
    vehicle.licensePlate,
  ]
    .filter(Boolean)
    .join(' · ');

  return `<!doctype html>
<html lang="${$sprache()}">
<head>
<meta charset="utf-8">
<title>${$t('td.report.fahrtenbuch', { esc: esc(vehicle.name) })}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #1d4ed8; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #eff6ff; border-left: 3px solid #2563eb; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9DA5AF; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #e8eff8; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .wrap { overflow-wrap: anywhere; }
  tr.unconfirmed td { background: #fffbeb; }
  .note { font-size: 10.5px; color: #51606f; margin-top: 2px; }
  .summary { margin-top: 14px; display: flex; gap: 24px; flex-wrap: wrap; }
  .summary div { border: 1.5px solid #9DA5AF; border-radius: 6px; padding: 8px 14px; }
  .summary b { display: block; font-size: 14px; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9DA5AF; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  @media print { body { margin: 12mm; } }
</style>
</head>
<body>
  <h1>${$t('td.report.fahrtenbuch2')}</h1>
  <div class="meta">${$t('td.report.fahrzeug2')} <b>${esc(vehicleLabel)}</b> (${esc(
    VEHICLE_TYPE_LABELS[vehicle.type] ?? vehicle.type,
  )})</div>
  <div class="meta">${$t('td.report.konto', { esc4: esc(accountEmail) })}</div>
  <div class="meta">${$t('td.report.zeitraumFahrten', { esc5: esc(periodLabel), length: trips.length, w: unconfirmed > 0 ? $t('td.report.davonUnbestaetigtGelbMarkiert', { unconfirmed }) : '' })}</div>
  ${$sprache() === 'de' ? `<div class="legal">${$t('td.report.elektronischGefuehrtesFahrtenbuc')}</div>` : ''}

  <table>
    <thead>
      <tr>
        <th>${$t('td.report.datumZeit')}</th>
        <th>${$t('td.report.start')}</th>
        <th>${$t('td.report.ziel')}</th>
        <th>${$t('td.report.anlassZweck')}</th>
        <th>${$t('td.report.kategorie')}</th>
        <th class="num">${$t('td.report.kmStandBeginn', { einheit: einheit() })}</th>
        <th class="num">${$t('td.report.kmStandEnde', { einheit: einheit() })}</th>
        <th class="num">${einheit()}</th>
        <th>${$t('td.report.status')}</th>
      </tr>
    </thead>
    <tbody>${rows || `<tr><td colspan="9">${$t('td.report.keineFahrtenImZeitraum')}</td></tr>`}</tbody>
  </table>
  <div class="note">${odo.size > 0
      ? $t('td.report.kmStandFortlaufendAus')
      : $t('td.report.keinAnfangsKilometerstandBeim')}</div>
  ${canceledRows ? `<h2>${$t('td.report.stornierteFahrten')}</h2><div class="note">${$t('td.report.zaehlenNichtInDen')}</div><ul>${canceledRows}</ul>` : ''}
  ${aenderungsnachweisHtml(allTrips, fahrzeuge)}

  <h2>${$t('td.report.zusammenfassung')}</h2>
  <div class="summary">
    <div><b>${$t('td.report.kmGesamtImZeitraum', { fmtNum: fmtNum(strecke(totalKm)), einheit: einheit(), tag1: '</b>' })}</div>
    <div><b>${$t('td.report.kmGeschaeftlich', { fmtNum2: fmtNum(strecke(kmByCategory.business)), einheit: einheit(), tag1: '</b>', fmtNum3: fmtNum(businessShare) })}</div>
    <div><b>${$t('td.report.kmArbeitsweg', { fmtNum4: fmtNum(strecke(kmByCategory.commute)), einheit: einheit(), tag1: '</b>' })}</div>
    <div><b>${$t('td.report.kmPrivat', { fmtNum5: fmtNum(strecke(kmByCategory.private)), einheit: einheit(), tag1: '</b>' })}</div>
  </div>

  <div class="note" style="margin-top:22px">${landNeutral() ? $t('td.report.schlussNeutral') : $t('td.report.schlussFinanzamt')}</div>
  <div class="footer" style="margin-top:8px">
    <span>${$t('td.report.erstelltMitTourdexTourdex', { tag1: '</span>', tag2: '<span>', fmtDateTime: fmtDateTime(new Date().toISOString()) })}</span>
  </div>
</body>
</html>`;
}
