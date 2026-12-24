// ObjektDex — Übersicht: Wo geht der Abfuhrkalender zu Ende? Dieselbe Grenze wie auf „Heute“ in der App (terminEnde: letzte Abfuhr
// in 30 Tagen oder weniger, oder schon vorbei). Objekte mit demselben Plan stehen zusammen: Für sie reicht eine neue Datei.
import { abfuhrTage, gleicherName, terminEnde, WARNUNG_TAGE } from './abfuhrkalender.ts';
import { alsTonnenleistung, istTonne, listeVon } from './festeTermine.ts';
import { alter, jetzige, type KalenderLink, LINK_KAPUTT_TAGE, linkJahr, TAG_MS } from './kalenderLink.ts';
import { addDays, type Day } from './turnus.ts';
import type { OdProperty, OdService } from './types.ts';

export interface KalenderEnde {
  /** Tonnen, für die es keine Abfuhr mehr gibt */
  vorbei: string[];
  /** Nächste letzte Abfuhr und die Tonnen, die an diesem Tag zum letzten Mal dran sind */
  bald: { tag: Day; namen: string[] } | null;
  /** Objekte mit diesem Plan, nach Name */
  objekte: Pick<OdProperty, 'id' | 'name'>[];
}

interface Tonne {
  name: string;
  tage: Day[];
  letzte: Day;
  /** Tage bis zur letzten Abfuhr, negativ = vorbei */
  n: number;
}
interface Plan {
  /** Namen aller Tonnen mit festen Terminen, auch der noch lange laufenden */
  namen: string[];
  /** davon die, die zu Ende gehen */
  tonnen: Tonne[];
  objekte: Pick<OdProperty, 'id' | 'name'>[];
}

/** So viele gemeinsame Abfuhren braucht es, damit zwei Tonnen als derselbe Plan gelten */
const GENUG = 3;
/** Gleiche Abfuhrtage im gemeinsamen Zeitraum? Vorn darf einer mehr haben: Wer später übernommen hat, hat keine alten Tage. */
function gleicheTage(a: Tonne, b: Tonne): boolean {
  if (a.letzte !== b.letzte) return false;
  const ab = a.tage[0] > b.tage[0] ? a.tage[0] : b.tage[0];
  const [x, y] = [a.tage, b.tage].map((t) => t.filter((d) => d >= ab));
  return x.length >= GENUG && x.length === y.length && x.every((d, i) => d === y[i]);
}
/** Dieselben Tonnen an denselben Tagen: Dann passt ein neuer Kalender für beide, ohne dass eine Tonne dazukommt, die es dort nicht gibt */
const gleicherPlan = (a: Omit<Plan, 'objekte'>, b: Omit<Plan, 'objekte'>): boolean =>
  a.namen.length === b.namen.length &&
  a.namen.every((n) => b.namen.some((m) => gleicherName(n, m))) &&
  a.tonnen.length === b.tonnen.length &&
  a.tonnen.every((t) => b.tonnen.some((u) => gleicherName(t.name, u.name) && gleicheTage(t, u)));

/** Gilt der Link nur für ein Jahr, das bald vorbei ist? Ein Link mit „2026“ liefert nie Termine für 2027. */
function jahrVorbei(url: string, heute: Day): boolean {
  const jahr = Number(heute.slice(0, 4));
  // linkJahr kennt nur ein Jahr und das nächste: auch zwei Jahre früher anfangen
  const imLink = Math.max(...[jahr - 2, jahr].map((j) => linkJahr(url, `${j}-01-01`) ?? 0));
  return imLink > 0 && imLink < Number(addDays(heute, WARNUNG_TAGE).slice(0, 4));
}
/** Leistungen, die ihre neuen Termine von selbst bekommen: Die App liest sie jede Woche aus einem Link des Entsorgers. */
export function vomLinkVersorgt(links: readonly KalenderLink[], services: readonly OdService[], heute: Day, jetzt: number): Set<string> {
  const alle = services.map((s) => ({ ...alsTonnenleistung(s), replacedBy: s.replaced_by }));
  return new Set(
    links
      .filter((l) => alter(l.gelesenAm, jetzt) <= LINK_KAPUTT_TAGE * TAG_MS && !jahrVorbei(l.url, heute))
      .flatMap((l) => l.gruppen.filter((g) => !g.fehlt).flatMap((g) => g.services))
      .flatMap((id) => jetzige(id, alle)?.id ?? []),
  );
}

/**
 * Pläne, für die der neue Abfuhrkalender fehlt. Was am frühesten endet, steht oben; bei Gleichstand der Plan mit mehr Objekten.
 * @param versorgt  Leistungen, die ihre Termine über einen Kalender-Link bekommen: Für sie fehlt nichts, solange noch eine Abfuhr kommt
 */
export function kalenderEnden(services: readonly OdService[], properties: Iterable<Pick<OdProperty, 'id' | 'name' | 'active'>>, heute: Day, versorgt: ReadonlySet<string> = new Set()): KalenderEnde[] {
  const plaene: Plan[] = [];
  for (const p of properties) {
    if (!p.active) continue;
    const hier = services.filter((s) => s.property_id === p.id && s.active && s.cadence === 'dates' && istTonne(s));
    const tonnen = hier.flatMap((s): Tonne[] => {
      const l = listeVon(s);
      const n = terminEnde({ ...l, cadence: s.cadence, active: s.active }, heute);
      const tage = abfuhrTage(l);
      // Schon vorbei: Dann fehlen Termine, auch wenn der Link läuft (der Entsorger stellt das neue Jahr oft erst spät online)
      return n === null || (n >= 0 && versorgt.has(s.id)) ? [] : [{ name: s.name.trim(), tage, letzte: tage[tage.length - 1], n }];
    });
    if (!tonnen.length) continue;
    const namen = hier.map((s) => s.name);
    const da = plaene.find((x) => gleicherPlan(x, { namen, tonnen }));
    if (da) da.objekte.push({ id: p.id, name: p.name });
    else plaene.push({ namen, tonnen, objekte: [{ id: p.id, name: p.name }] });
  }
  const erste = (x: Plan) => Math.min(...x.tonnen.map((t) => t.n));
  return plaene
    .sort((a, b) => erste(a) - erste(b) || b.objekte.length - a.objekte.length || a.objekte[0].name.localeCompare(b.objekte[0].name))
    .map(({ tonnen, objekte }) => {
      const namen = (t: Tonne[]) => [...new Set(t.map((x) => x.name))];
      const offen = tonnen.filter((t) => t.n >= 0).sort((a, b) => a.n - b.n);
      return {
        vorbei: namen(tonnen.filter((t) => t.n < 0)),
        bald: offen.length ? { tag: offen[0].letzte, namen: namen(offen.filter((t) => t.n === offen[0].n)) } : null,
        objekte: [...objekte].sort((a, b) => a.name.localeCompare(b.name)),
      };
    });
}
