// ObjektDex „Heute“: die Aufgabenliste je Objekt (src/objektdex/heute.ts) sagt genau das, was die Zahlen der Datenbank meinen
//   [1] Zufalls-Betriebe (alle Turnus-Arten, Einsätze über 14 Monate, Stornos): Liste = Rechnung mit ALLEN Einsätzen (turnus.ts),
//       obwohl nur 7 Tage geladen sind; reicht das nicht, wird nachgeladen statt geraten
//   [2] passen die Zahlen des Servers nicht → keine Liste (die Seite zeigt die Zahlen)
//   [3] Reihenfolge, „seit“, Einsatz zu erledigten Leistungen
//   node tests/objektdex-heute.test.mjs
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const S = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const lade = (p) => import(pathToFileURL(path.join(S, p)).href);
const T = await lade('objektdex/turnus.ts');
const H = await lade('objektdex/heute.ts');
let ok = 0;
let fail = 0;
const t = (name, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else if (++fail <= 12) console.log(`FEHLER  ${name}\n   ist:  ${JSON.stringify(ist)}\n   soll: ${JSON.stringify(soll)}`);
};
let saat = 20261222;
const zufall = (n) => ((saat = (saat * 1103515245 + 12345) & 0x7fffffff) >> 8) % n;

let n = 0;
const leistung = (o) => ({ id: `s${++n}`, org_id: 'o', property_id: 'p', name: `L${n}`, template_key: null, cadence: 'daily', weekdays: [], month_day: null, month_interval: null, start_on: '2026-01-01', end_on: null, active: true, sort: n, notes: null, created_at: '', ...o });
const einsatz = (tag, ids, o = {}) => ({ id: `e${++n}`, property_id: 'p', started_at: `${tag}T08:0${n % 10}:00Z`, service_ids: ids, services: [], canceled: false, performer_name: 'Tom Berger', ...o });
const alsOp = (o) => ({ startedAt: o.started_at, serviceIds: o.service_ids, canceled: o.canceled });
const serverZeile = (services, ops, heute) => ({ property_id: 'p', name: 'Haus', ...T.propertyToday(services.map(H.alsTurnus), ops.map(alsOp), heute) });
const letzteErledigung = (services, ops, heute) =>
  new Map(services.map((s) => [s.id, ops.filter((o) => !o.canceled && o.service_ids.includes(s.id) && T.dayOf(o.started_at) <= heute).map((o) => o.started_at).sort().at(-1) ?? null]));

// [1]
let nachgeladen = 0;
let direkt = 0;
for (let r = 0; r < 1500; r++) {
  const heute = T.addDays('2026-11-20', zufall(120));
  const services = Array.from({ length: 1 + zufall(4) }, () => {
    const c = ['daily', 'weekly', 'biweekly', 'monthly', 'monthly', 'on_demand'][zufall(6)];
    return leistung({
      cadence: c,
      weekdays: c === 'weekly' || c === 'biweekly' ? [...new Set([1 + zufall(7), 1 + zufall(7)])] : [],
      month_day: c === 'monthly' ? 1 + zufall(31) : null,
      month_interval: c === 'monthly' ? [null, 1, 2, 3, 6, 12][zufall(6)] : null,
      start_on: T.addDays('2025-10-01', zufall(430)),
      active: zufall(12) > 0,
    });
  });
  const dichte = [2, 6, 20, 60][zufall(4)];
  const ops = [];
  for (let i = 0; i < 420; i++)
    if (!zufall(dichte)) ops.push(einsatz(T.addDays(heute, -i), services.filter(() => zufall(2)).map((s) => s.id), { canceled: !zufall(9) }));
  const zeile = serverZeile(services, ops, heute);
  const ab = T.addDays(heute, -7);
  const geladen = ops.filter((o) => T.dayOf(o.started_at) >= ab);
  let h = H.heuteObjekt(zeile, services, geladen, heute, ab);
  if (h.nachladen) {
    nachgeladen++;
    t(`Runde ${r}: ohne Nachladen keine Liste`, h.aufgaben, null);
    h = H.heuteObjekt(zeile, services, geladen, heute, ab, letzteErledigung(services, ops, heute));
  } else direkt++;
  const alle = ops.map(alsOp);
  const soll = {};
  for (const s of services) {
    if (!s.active) continue;
    const x = T.serviceToday(H.alsTurnus(s), alle, heute);
    if (x.overdue) soll[s.id] = `overdue ${x.lastDue}`;
    else if (x.dueToday && !x.terminErledigt) soll[s.id] = 'open';
    else if (x.dueToday || x.doneToday) soll[s.id] = 'done';
  }
  const ist = Object.fromEntries((h.aufgaben ?? [{ id: 'KEINE LISTE' }]).map((a) => [a.id, a.art === 'overdue' ? `overdue ${a.seit}` : a.art]));
  const sort = (o) => Object.entries(o).sort();
  t(`Runde ${r} (${heute})`, sort(ist), sort(soll));
}
t('beide Wege vorgekommen, Nachladen ist die Ausnahme', nachgeladen > 20 && nachgeladen < direkt / 4, true);

// [2]
const taeglich = leistung({});
const zahlen = (o) => ({ property_id: 'p', name: 'Haus', due: 1, done: 0, overdue: 0, status: 'open', ...o });
const gestern = [einsatz('2026-12-21', [taeglich.id])];
const rechne = (z, ops = gestern, l = [taeglich]) => H.heuteObjekt(z, l, ops, '2026-12-22', '2026-12-15');
t('Zahlen passen → Liste', rechne(zahlen()).aufgaben?.map((a) => a.art), ['open']);
t('Server sagt überfällig, eigene Rechnung nicht → keine Liste', rechne(zahlen({ overdue: 1 })).aufgaben, null);
t('Server kennt eine Leistung mehr → keine Liste', rechne(zahlen({ due: 2 })).aufgaben, null);
t('Einsatz eines anderen Objekts zählt nicht', rechne(zahlen(), [...gestern, { ...einsatz('2026-12-22', [taeglich.id]), property_id: 'q' }]).aufgaben?.[0].art, 'open');

// [3]
const dienstag = leistung({ cadence: 'weekly', weekdays: [2] });
const freitag = leistung({ cadence: 'weekly', weekdays: [5] });
const donnerstag = leistung({ cadence: 'weekly', weekdays: [4] });
const heuteEins = einsatz('2026-12-22', [taeglich.id]);
const h = rechne({ due: 2, done: 1, overdue: 2, status: 'overdue', property_id: 'p' }, [heuteEins, ...gestern, einsatz('2026-12-15', [dienstag.id])], [taeglich, dienstag, freitag, donnerstag]);
t('überfällig (ältester zuerst), offen, erledigt', h.aufgaben?.map((a) => [a.id, a.art, a.seit]), [
  [donnerstag.id, 'overdue', '2026-12-17'],
  [freitag.id, 'overdue', '2026-12-18'],
  [dienstag.id, 'open', null],
  [taeglich.id, 'done', null],
]);
t('erledigt nennt den Einsatz', h.aufgaben?.at(-1).einsatz?.id, heuteEins.id);
t('ältester Termin', H.aeltesterTermin(h.aufgaben), '2026-12-17');
t('ältester Termin ohne Liste steht hinten', H.aeltesterTermin(null) > '2099', true);

console.log(`objektdex-heute: ${ok} ok, ${fail} Fehler (${direkt}× direkt, ${nachgeladen}× nachgeladen)`);
process.exit(fail ? 1 : 0);
