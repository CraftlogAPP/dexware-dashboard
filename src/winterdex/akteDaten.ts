// Laden für Schadenfall-Akte und Winterdienst-Plan (PDF). Die Bausteine (HTML) sind rein: schadenfallAkte.ts,
// winterdienstPlan.ts. Hier nur die Abfragen — jede Teil-Abfrage, die scheitert, macht ihren Teil „nicht enthalten“ bzw.
// „nicht hinterlegt“; das PDF entsteht immer (Ausnahme: Einsätze/Objekte nicht ladbar → Fehlermeldung auf der Seite).
import { imBericht } from '../i18n/bericht.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Org } from '../lib/orgApi';
import { fetchOperationsBetween, fetchProperties } from './api';
import { teamMitglieder } from './einsatzDaten';
import { ladeGlaetteZeit } from './glaetteZeit';
import { rpcFehlt } from './heuteNachtDaten';
import { ladeKeinEinsatz, lageZeilenAus } from './keinEinsatz';
import { nachweisZone } from './nachweisZeit';
import { fetchOrgPro, withWatermark } from './pro';
import { fetchRoutes, fetchRuns, fetchRunTracks } from './routes';
import { akteLesen, buildAkteHtml, FENSTER_MS, fahrtNaehe, fahrtZumObjekt, type AkteFahrt, type AkteServerStand } from './schadenfallAkte';
import { streumittelAusVon } from './streumittel';
import type { Property } from './types';
import { ladeWeckStufe } from './weckEmpfindlichkeit';
import { ladeWetterMitFrist, wetterMap } from './wetterBeleg';
import { ladeGeraete } from './wetterGuide';
import { buildPlanHtml } from './winterdienstPlan';

/** Server-Funktion schadenfall_akte (Wetter-Archiv der Zelle + gesendete Mitteilungen). Wirft nie. */
export async function ladeAkteServer(sb: SupabaseClient, propertyId: string, zeitpunkt: number): Promise<AkteServerStand> {
  try {
    const { data, error } = await sb.rpc('schadenfall_akte', { p_property: propertyId, p_zeitpunkt: new Date(zeitpunkt).toISOString() });
    if (error) return rpcFehlt(error) ? { art: 'fehlt' } : { art: 'fehler' };
    const f = data && typeof data === 'object' ? (data as { fehler?: unknown }).fehler : undefined;
    if (typeof f === 'string') return { art: 'abgelehnt', fehler: f };
    const d = akteLesen(data);
    return d ? { art: 'ok', d } : { art: 'fehler' };
  } catch {
    return { art: 'fehler' };
  }
}

/** Fahrten im Zeitraum mit Bezug zum Objekt (Strecke enthält es oder Spur bis 100 m heran). null = nicht ladbar. */
export async function ladeAkteFahrten(sb: SupabaseClient, objekt: Property, von: number, bis: number): Promise<AkteFahrt[] | null> {
  try {
    const [strecken, laeufe] = await Promise.all([
      fetchRoutes(sb),
      // etwas früher anfangen: eine lange Fahrt kann vor dem Zeitraum beginnen und hineinreichen
      fetchRuns(sb, { from: new Date(von - 12 * 3_600_000), to: new Date(bis), all: true }),
    ]);
    const imZeitraum = laeufe.filter((r) => Date.parse(r.started_at) < bis && Date.parse(r.ended_at) > von);
    const spuren = await fetchRunTracks(sb, imZeitraum.map((r) => r.id));
    const geplant = new Set(strecken.filter((s) => s.property_ids.includes(objekt.id)).map((s) => s.id));
    return imZeitraum
      .map((r) => ({
        id: r.id,
        route_name: r.route_name,
        started_at: r.started_at,
        ended_at: r.ended_at,
        action: r.action,
        grit_material: r.grit_material,
        grit_amount: r.grit_amount,
        performer_name: r.performer_name,
        canceled: r.canceled,
        coverage_pct: r.coverage_pct,
        entry_hash: r.entry_hash,
        geplant: !!r.route_id && geplant.has(r.route_id),
        naehe: fahrtNaehe(spuren.get(r.id)?.track, r.started_at, objekt.lat, objekt.lng),
      }))
      .filter(fahrtZumObjekt)
      .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  } catch {
    return null;
  }
}

/** Die ganze Akte als HTML (mit Wasserzeichen ohne Pro). Wirft, wenn die Einsätze nicht ladbar sind. */
export async function erstelleAkteHtml(sb: SupabaseClient, org: Org, objekt: Property, zeitpunkt: number): Promise<string> {
  const von = zeitpunkt - FENSTER_MS;
  const bis = zeitpunkt + FENSTER_MS;
  const [ops, fahrten, server, pro, lage] = await Promise.all([
    fetchOperationsBetween(sb, objekt.id, new Date(von).toISOString(), new Date(bis + 1).toISOString(), true),
    ladeAkteFahrten(sb, objekt, von, bis),
    ladeAkteServer(sb, objekt.id, zeitpunkt),
    fetchOrgPro(sb),
    // „Heute kein Einsatz nötig“ der Leitung (graue Zeilen) — wirft nie
    ladeKeinEinsatz(sb, org.id, von, bis),
  ]);
  // Wetter-Beleg je Einsatz wie im Nachweis (nur Pro — der Server entscheidet je Einsatz); höchstens 15 s
  const wetterJe = wetterMap(await ladeWetterMitFrist(sb, 'operation', ops.map((o) => o.id)));
  return imBericht(org, () => {
    // graue Zeilen (Text) in der Berichtssprache
    const lagen = lageZeilenAus(lage, objekt.id, nachweisZone(org.land));
    return withWatermark(buildAkteHtml({ org, objekt, zeitpunkt, ops, fahrten, wetterJe, server, lagen, erstellt: Date.now() }), pro);
  });
}

/** Der Winterdienst-Plan als HTML (mit Wasserzeichen ohne Pro). Wirft, wenn die Objekte nicht ladbar sind. */
export async function erstellePlanHtml(sb: SupabaseClient, org: Org): Promise<string> {
  const leise = <T,>(p: Promise<T>): Promise<T | null> => p.catch(() => null);
  const [objekte, strecken, team, geraete, glaetteZeit, weckStufe, streu, pro] = await Promise.all([
    fetchProperties(sb),
    leise(fetchRoutes(sb)),
    leise(teamMitglieder(sb, org.id)),
    ladeGeraete(sb, org.id),
    ladeGlaetteZeit(sb, org.id),
    ladeWeckStufe(sb, org.id),
    leise(Promise.resolve(sb.from('org').select('streumittel_aus').eq('id', org.id).maybeSingle()).then(({ data, error }) => (error ? null : streumittelAusVon(data)))),
    fetchOrgPro(sb),
  ]);
  return imBericht(org, () =>
    withWatermark(
      buildPlanHtml({ org, objekte, strecken, team: team?.ok ? team.wert : null, geraete, glaetteZeit, weckStufe, streumittelAus: streu ?? null, stand: Date.now() }),
      pro,
    ),
  );
}
