// Winterdienst-Plan als PDF (Dezember 2026): ein Blatt für Auftraggeber, Versicherung oder die eigene Mappe — WAS in WinterDex
// hinterlegt ist, Stand heute: Objekte mit Adresse, Räumzeiten, Reihenfolge (Tour), Zuständige, Strecken, Team mit
// Handy-Benachrichtigung und „Nachts wecken“, Glätte-Frühwarnung, „Wecken bei“, Streumittel. Nichts wird ergänzt oder
// geschätzt: Fehlt eine Angabe, steht „nicht hinterlegt“ da. Stand-Datum oben und im Fuß.
// Reine Funktionen (kein Laden) — getestet in tests/schadenfall-akte.test.mjs.
import { fmtDateTime, fmtNum } from '../lib/format';
import type { Org } from '../lib/orgApi';
import { nachweisZone } from './nachweisZeit';
import { LEGAL_BASIS, type Property } from './types';
import { hhmm } from './glaetteZeit';
import { STREUMITTEL } from './streumittel';
import { WECK_NAME, WECK_TITEL, type WeckStufe } from './weckEmpfindlichkeit';
import { GERAET_WORT, type GuideGeraete } from './wetterGuide';
import type { Mitglied } from './einsatzDaten';
import type { Route } from './routes';
import { $t, $gebiet } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const NICHT = $t('wd.winterdienstPlan.nichtHinterlegt');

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

const ROLLE: Record<string, string> = { owner: $t('wd.winterdienstPlan.inhaber'), admin: $t('wd.winterdienstPlan.verwalter'), worker: $t('wd.winterdienstPlan.mitarbeiter') };

export function buildPlanHtml(e: PlanEingabe): string {
  const tz = nachweisZone(e.org.land);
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
      ? `<p class="pl-nicht">Strecken: ${NICHT}</p>`
      : strecken.length
        ? $t('wd.winterdienstPlan.tableTheadTrTh', { join: strecken
            .map(
              (r) =>
                `<tr><td><b>${esc(r.name)}</b></td><td>${r.property_ids.length ? r.property_ids.map((id, i) => `${i + 1}. ${esc(namen.get(id) ?? $t('wd.winterdienstPlan.entferntesObjekt'))}`).join('<br>') : `<span class="pl-nicht">${NICHT}</span>`}</td><td>${typeof r.length_m === 'number' ? `${esc(fmtNum(r.length_m / 1000))} km` : '—'}</td><td>${r.source === 'recorded' ? $t('wd.winterdienstPlan.aufgezeichneteStrecke') : $t('wd.winterdienstPlan.ausObjekten')}</td></tr>`,
            )
            .join('') })
        : $t('wd.winterdienstPlan.pSpanClassPl');

  // Team: Handy-Stand je Person aus wetter_guide_geraete (Name + Rolle), sonst nur die Mitgliederliste
  const g = e.geraete;
  const teamZeilen = g?.mitglieder.length
    ? g.mitglieder
        .map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(ROLLE[m.rolle] ?? m.rolle)}</td><td>${esc(GERAET_WORT[m.status] ?? m.status)}</td><td>${m.nachts === null ? `<span class="pl-nicht">${NICHT}</span>` : m.nachts ? 'ja' : 'nein'}</td></tr>`)
        .join('')
    : (e.team ?? [])
        .map((m) => `<tr><td>${esc(m.name)}</td><td>${esc(ROLLE[m.rolle] ?? m.rolle)}</td><td><span class="pl-nicht">${NICHT}</span></td><td><span class="pl-nicht">${NICHT}</span></td></tr>`)
        .join('');

  const aus = new Set(e.streumittelAus ?? []);
  const streu = e.streumittelAus === null ? null : STREUMITTEL.filter((m) => !aus.has(m));

  return $t('wd.winterdienstPlan.doctypeHtmlHtmlLang', { esc: esc(e.org.name), esc2: esc(stand), esc3: esc(e.org.name), w: e.org.address ? ` · ${esc(e.org.address)}` : '', esc4: esc(stand), NICHT, esc5: esc(LEGAL_BASIS[e.org.land]), length: aktiv.length, w2: tour ? $t('wd.winterdienstPlan.reihenfolgeHinterlegteReihenfolg') : $t('wd.winterdienstPlan.reihenfolgeAlphabetischReihenfol', { NICHT }), w3: objektZeilen || $t('wd.winterdienstPlan.trTdColspan7'), w4: inaktiv.length ? $t('wd.winterdienstPlan.pClassSmallNicht', { length: inaktiv.length, join: inaktiv.map((p) => esc(p.name)).join(', ') }) : '', streckenTeil, w5: teamZeilen
      ? `<table><thead><tr><th>Name</th><th>Rolle</th><th>Handy-Benachrichtigung</th><th>Nachts wecken</th></tr></thead><tbody>${teamZeilen}</tbody></table>`
      : `<p><span class="pl-nicht">Team: ${NICHT}</span></p>`, w6: e.glaetteZeit === null ? `<span class="pl-nicht">${NICHT}</span>` : $t('wd.winterdienstPlan.taeglichUmUhr', { esc: esc(hhmm(e.glaetteZeit)) }), esc6: esc(WECK_TITEL), w7: e.weckStufe ? esc(WECK_NAME[e.weckStufe]) : `<span class="pl-nicht">${NICHT}</span>`, w8: g ? $t('wd.winterdienstPlan.vonAktiv', { aktiv: g.aktiv, gesamt: g.gesamt }) : `<span class="pl-nicht">${NICHT}</span>`, NICHT2: NICHT, w9: streu ? esc(streu.join(', ')) : `<span class="pl-nicht">${NICHT}</span>`, esc7: esc(stand) });
}
