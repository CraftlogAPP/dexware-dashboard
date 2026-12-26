// Laden für Schadenfall-Akte und Winterdienst-Plan (PDF). Die Bausteine (HTML) sind rein: schadenfallAkte.ts,
// winterdienstPlan.ts. Hier nur die Abfragen — scheitert eine Teil-Abfrage, nennt das PDF die Lücke; es entsteht immer
// (Ausnahme: Einsätze/Objekte nicht ladbar → Fehlermeldung auf der Seite).
import { imBericht } from '../i18n/bericht.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Org } from '../lib/orgApi';
import { fetchOperationsBetween, fetchProperties } from './api';
import { teamMitglieder } from './einsatzDaten';
import { ladeGlaetteZeit } from './glaetteZeit';
import { rpcFehlt } from './heuteNachtDaten';
import { ladeKeinEinsatz, lageZeilenAus } from './keinEinsatz';
import { betriebsZone } from './nachweisZeit';
import { fetchOrgPro, withWatermark } from './pro';
import { fetchRoutes, fetchRuns, fetchRunTracks, RoutesMissingError } from './routes';
import { akteLesen, buildAkteHtml, FENSTER_MS, fahrtNaehe, fahrtZumObjekt, type AkteFahrten, type AkteServerStand } from './schadenfallAkte';
import { streumittelAusVon } from './streumittel';
import type { Property } from './types';
import { ladeWeckStufe } from './weckEmpfindlichkeit';
import { ladeWetterMitFrist, wetterFuerBericht } from './wetterBeleg';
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

/**
 * Fahrten im Zeitraum mit Bezug zum Objekt (Strecke enthält es oder Spur bis 100 m heran). Wirft nie. „fehler“ = nicht
 * ladbar — die Akte nennt das, sie zeigt dann nicht einfach keine Fahrten. Strecken nicht eingerichtet → keine Fahrten.
 * Lässt sich eine Spur auch beim zweiten Versuch nicht laden, ist offen, ob die Fahrt am Objekt vorbeiführte: solche
 * Fahrten werden gezählt (ohneSpur) und in der Akte genannt.
 */
export async function ladeAkteFahrten(sb: SupabaseClient, objekt: Property, von: number, bis: number): Promise<AkteFahrten | 'fehler'> {
  try {
    const [strecken, laeufe] = await Promise.all([
      fetchRoutes(sb),
      // etwas früher anfangen: eine lange Fahrt kann vor dem Zeitraum beginnen und hineinreichen
      fetchRuns(sb, { from: new Date(von - 12 * 3_600_000), to: new Date(bis), all: true }),
    ]);
    const imZeitraum = laeufe.filter((r) => Date.parse(r.started_at) < bis && Date.parse(r.ended_at) > von);
    const spuren = await fetchRunTracks(sb, imZeitraum.map((r) => r.id));
    const offen = imZeitraum.filter((r) => !spuren.has(r.id));
    if (offen.length) for (const [id, s] of await fetchRunTracks(sb, offen.map((r) => r.id))) spuren.set(id, s);
    const geplant = new Set(strecken.filter((s) => s.property_ids.includes(objekt.id)).map((s) => s.id));
    const mitBezug = (r: { route_id: string | null }) => !!r.route_id && geplant.has(r.route_id);
    // ohne Standort des Objekts gibt es zu keiner Spur einen Abstand — dann fehlt durch die Spur auch keine Fahrt
    const ohneSpur = objekt.lat === null || objekt.lng === null ? 0 : imZeitraum.filter((r) => !spuren.has(r.id) && !mitBezug(r)).length;
    const liste = imZeitraum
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
        geplant: mitBezug(r),
        spurFehlt: !spuren.has(r.id),
        naehe: fahrtNaehe(spuren.get(r.id)?.track, r.started_at, objekt.lat, objekt.lng),
      }))
      .filter(fahrtZumObjekt)
      .sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
    return { liste, ohneSpur };
  } catch (e) {
    return e instanceof RoutesMissingError ? { liste: [], ohneSpur: 0 } : 'fehler';
  }
}

/** Die ganze Akte als HTML (mit Wasserzeichen ohne Pro). Wirft, wenn die Einsätze nicht ladbar sind. */
export async function erstelleAkteHtml(sb: SupabaseClient, org: Org, objekt: Property, zeitpunkt: number): Promise<string> {
  const von = zeitpunkt - FENSTER_MS;
  const bis = zeitpunkt + FENSTER_MS;
  const [ops, geladen, server, pro, lage] = await Promise.all([
    fetchOperationsBetween(sb, objekt.id, new Date(von).toISOString(), new Date(bis + 1).toISOString(), true),
    ladeAkteFahrten(sb, objekt, von, bis),
    ladeAkteServer(sb, objekt.id, zeitpunkt),
    fetchOrgPro(sb),
    // „Heute kein Einsatz nötig“ der Leitung (graue Zeilen) — wirft nie
    ladeKeinEinsatz(sb, org.id, von, bis),
  ]);
  // Wetter-Beleg je Einsatz wie im Nachweis (nur Pro — der Server entscheidet je Einsatz); höchstens 15 s
  const wetterJe = wetterFuerBericht(await ladeWetterMitFrist(sb, 'operation', ops.map((o) => o.id), org.id));
  const fahrten = geladen === 'fehler' ? 'fehler' : geladen.liste;
  const fahrtenOhneSpur = geladen === 'fehler' ? 0 : geladen.ohneSpur;
  return imBericht(org, () => {
    // graue Zeilen (Text) in der Berichtssprache
    const lagen = lageZeilenAus(lage, objekt.id, betriebsZone(org));
    return withWatermark(buildAkteHtml({ org, objekt, zeitpunkt, ops, fahrten, fahrtenOhneSpur, wetterJe, server, lagen, erstellt: Date.now() }), pro);
  });
}

/** Der Winterdienst-Plan als HTML (mit Wasserzeichen ohne Pro). Wirft, wenn die Objekte nicht ladbar sind. */
export async function erstellePlanHtml(sb: SupabaseClient, org: Org): Promise<string> {
  // was nicht lädt, steht im Plan als „nicht hinterlegt“ — darüber sagt ein Satz, dass etwas fehlen kann
  let fehlt = false;
  const leise = <T,>(p: Promise<T>): Promise<T | null> =>
    p.catch((e) => {
      if (!(e instanceof RoutesMissingError)) fehlt = true;
      return null;
    });
  const [objekte, strecken, team, geraete, glaetteZeit, weckStufe, streu, pro] = await Promise.all([
    fetchProperties(sb),
    leise(fetchRoutes(sb)),
    leise(teamMitglieder(sb, org.id)),
    ladeGeraete(sb, org.id),
    ladeGlaetteZeit(sb, org.id),
    ladeWeckStufe(sb, org.id),
    leise(Promise.resolve(sb.from('org').select('streumittel_aus').eq('id', org.id).maybeSingle()).then(({ data, error }) => {
      if (error) throw error;
      return streumittelAusVon(data);
    })),
    fetchOrgPro(sb),
  ]);
  const nichtGeladen = fehlt || !team?.ok || geraete === null || glaetteZeit === null || weckStufe === null;
  return imBericht(org, () =>
    withWatermark(
      buildPlanHtml({ org, objekte, strecken, team: team?.ok ? team.wert : null, geraete, glaetteZeit, weckStufe, streumittelAus: streu ?? null, nichtGeladen, stand: Date.now() }),
      pro,
    ),
  );
}
