// Winterdienst-Plan als PDF (Dezember 2026): ein Blatt für Auftraggeber, Versicherung oder die eigene Mappe — WAS in WinterDex
// hinterlegt ist, Stand heute: Objekte mit Adresse, Räumzeiten, Reihenfolge (Tour), Zuständige, Strecken, Team mit
// Handy-Benachrichtigung und „Nachts wecken“, Glätte-Frühwarnung, „Wecken bei“, Streumittel. Nichts wird ergänzt oder
// geschätzt: Fehlt eine Angabe, steht „nicht hinterlegt“ da. Stand-Datum oben und im Fuß.
// Betriebe außerhalb DE/AT/CH (wetterFaehig.ts faehigLand, wie die App): ohne Glätte-Frühwarnung, „Wecken bei“ und die Spalte
// „Nachts wecken“ — diese Wetter-Funktionen gibt es dort nicht (Paywall dicht); Deutsch für DE/AT/CH wie bisher.
// Reine Funktionen (kein Laden) — getestet in tests/schadenfall-akte.test.mjs.
import { imBericht } from '../i18n/bericht.ts';
import { fmtDateTime, fmtNum } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { betriebsZone } from './nachweisZeit';
import { rechtsBasis, type Property } from './types';
import { hhmm } from './glaetteZeit';
import { STREUMITTEL } from './streumittel';
import { WECK_NAME, WECK_TITEL, type WeckStufe } from './weckEmpfindlichkeit';
import { GERAET_WORT, type GuideGeraete } from './wetterGuide';
import { faehigLand } from './wetterFaehig';
import type { Mitglied } from './einsatzDaten';
import type { Route } from './routes';
import { $t, $gebiet, $sprache, $modulText } from '../i18n/index.ts';
import { usDistanz, usMasse } from '../lib/masse.ts';
import '../i18n/de/wd.ts';

const $NICHT = () => $t('wd.winterdienstPlan.nichtHinterlegt');
export let NICHT = $NICHT();
$modulText(() => (NICHT = $NICHT()));

export interface PlanEingabe {
  org: Pick<Org, 'name' | 'land' | 'address'>;
  /** alle Objekte (aktive und nicht aktive), wie fetchProperties sie liefert */
  objekte: Property[];
  /** null = Strecken nicht ladbar/nicht eingerichtet */
  strecken: Route[] | null;
  /** null = Team nicht ladbar */
  team: Mitglied[] | null;
  /** Handy-Benachrichtigung je Person (wetter_guide_geraete); null = nicht ladbar */
  geraete: GuideGeraete | null;
  /** Uhrzeit der Glätte-Frühwarnung in Minuten nach Mitternacht; null = nicht ladbar */
  glaetteZeit: number | null;
  weckStufe: WeckStufe | null;
  /** ausgeblendete Streumittel; null = nicht ladbar */
  streumittelAus: string[] | null;
  /** etwas ließ sich nicht laden: „nicht hinterlegt“ kann dann falsch sein, das steht oben im Plan */
  nichtGeladen?: boolean;
  /** Stand (ms) */
  stand: number;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
const wert = (v: string | null | undefined): string => (typeof v === 'string' && v.trim() ? esc(v.trim()) : `<span class="pl-nicht">${NICHT}</span>`);
const zeitfenster = (v: string | null | undefined): string | null => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s*-\s*/, '–') : null);

/** Räumzeiten eines Objekts: drei Zeilen (Mo–Fr, Sa, So) oder einmal „nicht hinterlegt“ */
export function raeumzeitenHtml(d: Property['duty_times'] | null | undefined): string {
  const z = [
    ['Mo–Fr', zeitfenster(d?.mo_fr)],
    [$t('wd.winterdienstPlan.sa'), zeitfenster(d?.sa)],
    ['So/Feiertag', zeitfenster(d?.so)],
  ] as const;
  if (z.every(([, v]) => !v)) return `<span class="pl-nicht">${NICHT}</span>`;
  return z.map(([k, v]) => `<div>${k}: ${v ? $t('wd.winterdienstPlan.uhr', { esc: esc(v) }) : `<span class="pl-nicht">${NICHT}</span>`}</div>`).join('');
}

/** Zuständige als Namen; Spalte fehlt (undefined) oder leer → nicht hinterlegt; unbekannte Kennung → „ehemaliges Mitglied“ */
export function zustaendigText(z: string[] | null | undefined, team: Mitglied[] | null): string {
  if (!Array.isArray(z) || !z.length) return `<span class="pl-nicht">${NICHT}</span>`;
  const namen = new Map((team ?? []).map((m) => [m.u, m.name]));
  return z.map((u) => esc(namen.get(u) ?? (team ? $t('wd.winterdienstPlan.ehemaligesMitglied') : $t('wd.winterdienstPlan.mitglied')))).join(', ');
}

/** Reihenfolge: hat mindestens ein aktives Objekt eine Tour-Position, gilt die Tour; sonst alphabetisch. */
export function planReihenfolge(objekte: Property[]): { aktiv: Property[]; inaktiv: Property[]; tour: boolean } {
  const aktiv = objekte.filter((p) => p.active);
  const tour = aktiv.some((p) => typeof p.tour_pos === 'number');
  const name = (a: Property, b: Property) => a.name.localeCompare(b.name, $gebiet('de'));
  aktiv.sort(tour ? (a, b) => (a.tour_pos ?? Number.MAX_SAFE_INTEGER) - (b.tour_pos ?? Number.MAX_SAFE_INTEGER) || name(a, b) : name);
  return { aktiv, inaktiv: objekte.filter((p) => !p.active).sort(name), tour };
}

const ROLLE: Record<string, string> = { get owner() { return $t('wd.winterdienstPlan.inhaber'); }, get admin() { return $t('wd.winterdienstPlan.verwalter'); }, get worker() { return $t('wd.winterdienstPlan.mitarbeiter'); } };

export function buildPlanHtml(...a: Parameters<typeof planHtmlBauen>): string {
  return imBericht(a[0].org, () => planHtmlBauen(...a));
}
function planHtmlBauen(e: PlanEingabe): string {
  const tz = betriebsZone(e.org);
  const stand = fmtDateTime(new Date(e.stand).toISOString(), tz);
  const { aktiv, inaktiv, tour } = planReihenfolge(e.objekte);
  const namen = new Map(e.objekte.map((p) => [p.id, p.name]));

  const objektZeilen = aktiv
    .map(
      (p, i) => `<tr>
        <td class="pl-nr">${i + 1}</td>
        <td><b>${esc(p.name)}</b><div>${wert(p.address)}</div></td>
        <td>${wert(p.customer_name)}</td>
        <td>${wert(p.areas)}</td>
        <td>${raeumzeitenHtml(p.duty_times)}</td>
        <td>${zustaendigText(p.zustaendig, e.team)}</td>
        <td>${p.lat !== null && p.lng !== null ? 'ja' : `<span class="pl-nicht">${NICHT}</span>`}</td>
      </tr>`,
    )
    .join('');

  const strecken = (e.strecken ?? []).filter((r) => r.active);
  const streckenTeil =
    e.strecken === null
      ? `<p class="pl-nicht">${$t('wd.winterdienstPlan.strecken', { NICHT })}</p>`
      : strecken.length
        ? `<table><thead><tr><th>${$t('wd.winterdienstPlan.strecke')}</th><th>${$t('wd.winterdienstPlan.objekteInReihenfolge')}</th><th>${$t('wd.winterdienstPlan.laenge')}</th><th>${$t('wd.winterdienstPlan.angelegtAls')}</th></tr></thead><tbody>${strecken
            .map(
              (r) =>
                `<tr><td><b>${esc(r.name)}</b></td><td>${r.property_ids.length ? r.property_ids.map((id, i) => `${i + 1}. ${esc(namen.get(id) ?? $t('wd.winterdienstPlan.entferntesObjekt'))}`).join('<br>') : `<span class="pl-nicht">${NICHT}</span>`}</td><td>${typeof r.length_m === 'number' ? (usMasse() ? esc(usDistanz(r.length_m)) : `${esc(fmtNum(r.length_m / 1000))} km`) : '—'}</td><td>${r.source === 'recorded' ? $t('wd.winterdienstPlan.aufgezeichneteStrecke') : $t('wd.winterdienstPlan.ausObjekten')}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : `<p><span class="pl-nicht">${$t('wd.winterdienstPlan.keineStreckeHinterlegt')}</span></p>`;

  // Team: Handy-Stand je Person aus wetter_guide_geraete (Name + Rolle), sonst nur die Mitgliederliste
  const wetter = faehigLand(e.org.land).glaetteWeckung;
  const nachtsZelle = (v: string) => (wetter ? `<td>${v}</td>` : '');
  const g = e.geraete;
  const teamZeilen = g?.mitglieder.length
    ? g.mitglieder
        .map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(ROLLE[m.rolle] ?? m.rolle)}</td><td>${esc(GERAET_WORT[m.status] ?? m.status)}</td>${nachtsZelle(m.nachts === null ? `<span class="pl-nicht">${NICHT}</span>` : m.nachts ? 'ja' : 'nein')}</tr>`)
        .join('')
    : (e.team ?? [])
        .map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(ROLLE[m.rolle] ?? m.rolle)}</td><td><span class="pl-nicht">${NICHT}</span></td>${nachtsZelle(`<span class="pl-nicht">${NICHT}</span>`)}</tr>`)
        .join('');

  const aus = new Set(e.streumittelAus ?? []);
  const streu = e.streumittelAus === null ? null : STREUMITTEL.filter((m) => !aus.has(m));

  return `<!doctype html>
<html lang="${$sprache()}">
<head>
<meta charset="utf-8">
<title>${$t('wd.winterdienstPlan.winterdienstPlanStand', { esc: esc(e.org.name), esc2: esc(stand) })}</title>
<style>thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  body { font-family: -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; color: #16202b; margin: 32px; font-size: 12px; }
  h1 { font-size: 20px; margin: 0 0 2px; color: #075985; }
  h2 { font-size: 14px; margin: 22px 0 8px; }
  .meta { color: #51606f; margin-bottom: 4px; }
  .legal { margin: 10px 0 18px; padding: 8px 12px; background: #f0f7fc; border-left: 3px solid #0284c7; font-size: 11px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1.5px solid #9CA5AD; padding: 6px 8px; text-align: left; vertical-align: top; }
  th { background: #eaf2f8; font-size: 10.5px; text-transform: uppercase; letter-spacing: .4px; }
  .small { font-size: 10.5px; }
  .pl-stand { font-size: 13px; margin: 6px 0 4px; }
  .pl-nicht { color: #8a5a00; font-style: italic; }
  .pl-nr { width: 22px; text-align: right; font-weight: 700; }
  .pl-einst td:first-child { width: 38%; font-weight: 700; }
  .footer { margin-top: 26px; padding-top: 10px; border-top: 1.5px solid #9CA5AD; color: #51606f; font-size: 10.5px; display: flex; justify-content: space-between; }
  @page { size: A4 landscape; margin: 12mm; }
  @media print { body { margin: 0; } }
</style>
</head>
<body>
  <h1>${$t('wd.winterdienstPlan.winterdienstPlan')}</h1>
  <div class="meta"><b>${esc(e.org.name)}</b>${e.org.address ? ` · ${esc(e.org.address)}` : ''}</div>
  <div class="pl-stand">${$t('wd.winterdienstPlan.stand')} <b>${esc(stand)}</b></div>
  <div class="meta">${$t('wd.winterdienstPlan.zeigtWasInWinterdex', { NICHT })}</div>${e.nichtGeladen ? `<p style="color:#B91C1C;font-weight:700">${esc($t('wd.winterdienstPlan.nichtAllesGeladen', { NICHT }))}</p>` : ''}
  <div class="legal">${esc(rechtsBasis(e.org.land, null))}</div>

  <h2>${$t('wd.winterdienstPlan.objekte', { length: aktiv.length })}</h2>
  <p class="small">${$t('wd.winterdienstPlan.raeumzeitenWieBeimObjekt', { w2: tour ? $t('wd.winterdienstPlan.reihenfolgeHinterlegteReihenfolg') : $t('wd.winterdienstPlan.reihenfolgeAlphabetischReihenfol', { NICHT }) })}</p>
  <table>
    <thead><tr><th>#</th><th>${$t('wd.winterdienstPlan.objektAdresse')}</th><th>${$t('wd.winterdienstPlan.auftraggeber')}</th><th>${$t('wd.winterdienstPlan.flaechen')}</th><th>${$t('wd.winterdienstPlan.raeumzeiten')}</th><th>${$t('wd.winterdienstPlan.zustaendig')}</th><th>${$t('wd.winterdienstPlan.kartenpunkt')}</th></tr></thead>
    <tbody>${objektZeilen || `<tr><td colspan="7"><span class="pl-nicht">${$t('wd.winterdienstPlan.keinAktivesObjektHinterlegt')}</span></td></tr>`}</tbody>
  </table>
  ${inaktiv.length ? `<p class="small">${$t('wd.winterdienstPlan.nichtAktiv', { length: inaktiv.length, join: inaktiv.map((p) => esc(p.name)).join(', ') })}</p>` : ''}

  <h2>${$t('wd.winterdienstPlan.strecken2')}</h2>
  ${streckenTeil}

  <h2>${$t('wd.winterdienstPlan.teamUndBenachrichtigung')}</h2>
  ${teamZeilen
      ? `<table><thead><tr><th>${$t('wd.winterdienstPlan.name')}</th><th>${$t('wd.winterdienstPlan.rolle')}</th><th>${$t('wd.winterdienstPlan.handyBenachrichtigung')}</th>${wetter ? `<th>${$t('wd.winterdienstPlan.nachtsWecken')}</th>` : ''}</tr></thead><tbody>${teamZeilen}</tbody></table>`
      : `<p><span class="pl-nicht">${$t('wd.winterdienstPlan.team', { NICHT })}</span></p>`}
  <table class="pl-einst" style="margin-top:10px">
    <tbody>
      ${wetter ? `<tr><td>${$t('wd.winterdienstPlan.glaetteFruehwarnungHandy')}</td><td>${e.glaetteZeit === null ? `<span class="pl-nicht">${NICHT}</span>` : $t('wd.winterdienstPlan.taeglichUmUhr', { esc: esc(hhmm(e.glaetteZeit)) })}</td></tr>
      <tr><td>${esc(WECK_TITEL)}</td><td>${e.weckStufe ? esc(WECK_NAME[e.weckStufe]) : `<span class="pl-nicht">${NICHT}</span>`}</td></tr>
      ` : ''}<tr><td>${$t('wd.winterdienstPlan.handysMitBenachrichtigung')}</td><td>${g ? $t('wd.winterdienstPlan.vonAktiv', { aktiv: g.aktiv, gesamt: g.gesamt }) : `<span class="pl-nicht">${NICHT}</span>`}</td></tr>
      <tr><td>${$t('wd.winterdienstPlan.bereitschaftVertretung')}</td><td><span class="pl-nicht">${NICHT}</span></td></tr>
      <tr><td>${$t('wd.winterdienstPlan.streumittelInDerApp')}</td><td>${streu ? esc(streu.join(', ')) : `<span class="pl-nicht">${NICHT}</span>`}</td></tr>
    </tbody>
  </table>

  <div class="footer">
    <span>${$t('wd.winterdienstPlan.erstelltMitWinterdexWinterdex', { tag1: '</span>', tag2: '<span>', esc7: esc(stand) })}</span>
  </div>
</body>
</html>`;
}
