// KfzDex: durchgefallen ist nicht grün (24.12.2026). Vorher zählte nur die letzte BESTANDENE UVV-Prüfung: Ein Fahrzeug, das
// durchfiel, blieb grün mit einer nächsten Frist. Die Fälle sind dieselben wie in der App (scripts/test-uvv-befund.js).
//   Aufruf:  node tests/kfzdex-uvv-befund.test.mjs   (KFZDEX_APP=<Arbeitskopie> vergleicht den Zustand mit der App)
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const D = await lade('src/kfzdex/due.ts');
const EX = await lade('src/kfzdex/exportLists.ts');
const { kfzdexDue } = await lade('src/duechecks/kfzdex.ts');
const API = await lade('src/kfzdex/api.ts');
const { withWaiting } = await lade('src/kfzdex/vorOrt/wartend.ts');

const HEUTE = new Date(2026, 11, 24, 8, 0);
const zeit = (n) => new Date(Date.UTC(2026, 0, 1) + n * 1000).toISOString();
let nr = 0;
const wagen = (id, last_uvv = null) => ({ id, org_id: 'o1', plate: `M-X ${id}`, name: null, type: 'pkw', first_registration: null, last_uvv, created_at: zeit(0), updated_at: zeit(0) });
const pruefung = (vehicle_id, date, result, wann = ++nr, mehr = {}) => ({ id: `p${++nr}`, org_id: 'o1', vehicle_id, date, inspector: 'M', result, defects: null, checklist: {}, created_at: zeit(wann), ...mehr });
const viele = Array.from({ length: 2500 }, () => pruefung('2', '2026-12-01', 'bestanden'));

// Name, Zustand am Fahrzeug, Prüfungen, erwarteter Zustand
const FAELLE = [
  ['nicht bestanden, vor Monaten bestanden', '2026-06-01', [pruefung('1', '2026-06-01', 'bestanden'), pruefung('1', '2026-12-20', 'nicht_bestanden')], 'befund'],
  ['Mängel festgestellt, vor Monaten bestanden', '2026-06-01', [pruefung('1', '2026-12-20', 'maengel')], 'befund'],
  ['allererste Prüfung durchgefallen', null, [pruefung('1', '2026-12-20', 'maengel')], 'befund'],
  ['danach bestanden: wieder grün', '2026-12-22', [pruefung('1', '2026-12-20', 'nicht_bestanden'), pruefung('1', '2026-12-22', 'bestanden')], 'ok'],
  ['selber Tag, erst durchgefallen, dann bestanden', '2026-12-24', [pruefung('1', '2026-12-24', 'bestanden', 200), pruefung('1', '2026-12-24', 'maengel', 100)], 'ok'],
  ['selber Tag, erst bestanden, dann durchgefallen', '2026-12-24', [pruefung('1', '2026-12-24', 'bestanden', 100), pruefung('1', '2026-12-24', 'maengel', 200)], 'befund'],
  ['die Reihenfolge der Liste ist egal', '2026-12-24', [pruefung('1', '2026-12-24', 'maengel', 200), pruefung('1', '2026-12-24', 'bestanden', 100)], 'befund'],
  ['älterer Mangel hinter vielen anderen Prüfungen', '2025-12-30', [...viele, pruefung('1', '2026-01-10', 'maengel', 1)], 'befund'],
  ['später nachgetragene ältere Prüfung ändert nichts', '2026-12-22', [pruefung('1', '2026-12-22', 'bestanden', 100), pruefung('1', '2026-12-01', 'maengel', 200)], 'ok'],
  ['von Hand eingetragene spätere bestandene Prüfung', '2026-12-23', [pruefung('1', '2026-12-20', 'maengel')], 'ok'],
  ['Mangel an einem anderen Fahrzeug', '2026-12-01', [pruefung('2', '2026-12-20', 'maengel')], 'ok'],
  ['ohne eine Prüfung: wie bisher nach Datum', '2025-12-30', [], 'soon'],
  ['nie geprüft bleibt „nie geprüft“', null, [], 'missing'],
];
const stand = (last, pruefungen) => D.uvvDue(D.mitLetzterUvv([wagen('1', last)], pruefungen)[0], HEUTE);
for (const [name, last, p, soll] of FAELLE) {
  const ist = stand(last, p);
  check(`${name} → ${soll}`, ist.status === soll && (soll !== 'befund' || (ist.dueDate === undefined && ist.days === undefined)), ist);
}

// Dieselben Fälle durch den Code der App (ab der Fassung mit dieser Regel)
{
  const app = path.join(appOrdner('KfzDex', 'KFZDEX_APP'), 'src/lib/due.ts');
  const text = existsSync(app) ? readFileSync(app, 'utf8').replace(/\r\n/g, '\n') : '';
  if (!text.includes('export function mitUvvBefund')) console.log('  —     App nicht da oder noch ohne diese Regel: Vergleich übersprungen (KFZDEX_APP setzen)');
  else {
    const ts = createRequire(path.join(WURZEL, 'package.json'))('typescript');
    const leer = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : leer), apply: () => leer });
    const m = { exports: {} };
    new Function('module', 'exports', 'require', ts.transpileModule(text, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText)(m, m.exports, () => leer);
    const A = m.exports;
    const anders = FAELLE.filter(([, last, p]) => {
      const v = A.mitUvvBefund([{ id: '1', plate: 'x', type: 'pkw', lastUvv: last ?? undefined, createdAt: 1, updatedAt: 1 }], p.map((i) => ({ id: i.id, vehicleId: i.vehicle_id, date: i.date, result: i.result, createdAt: Date.parse(i.created_at) })))[0];
      const a = A.uvvDue(v, HEUTE);
      const w = stand(last, p);
      return a.status !== w.status || JSON.stringify(a.befund) !== JSON.stringify(w.befund);
    }).map((f) => f[0]);
    check(`alle ${FAELLE.length} Fälle: gleicher Zustand wie in der App`, anders.length === 0, anders);
  }
}

// Gesamtzahl
const mal = (n, t) => `${n}\u00a0×\u00a0${t}`;
const flotte = D.mitLetzterUvv([wagen('1', '2026-06-01'), wagen('2', '2025-06-01'), wagen('3'), wagen('4', '2026-01-02'), wagen('5', '2026-06-01')], [pruefung('1', '2026-12-20', 'maengel'), pruefung('5', '2026-12-21', 'nicht_bestanden')]);
const h = D.fleetHealth(flotte, [], HEUTE);
check('Kennzahlen: 1 überfällig, 1 bald fällig, 1 nicht bestanden, 1 mit Mängeln, 1 nie geprüft', h.overdue === 1 && h.soon === 1 && h.nichtBestanden === 1 && h.maengel === 1 && h.missing === 1 && h.total === 5, h);
check('Text dazu nennt alle drei', JSON.stringify(D.offeneTeile(h)) === JSON.stringify([mal(1, 'Nicht bestanden'), mal(1, 'Mängel festgestellt'), mal(1, 'nie geprüft')]), D.offeneTeile(h));
check('durchgefallen zählt 0 Punkte', D.fleetHealth([flotte[0]], [], HEUTE).score === 0);
check('nie kontrollierter Fahrer wird genannt', D.offeneTeile(D.fleetHealth([], [{ id: 'f', last_check: null, check_interval_months: 6, active: true }], HEUTE)).join() === mal(1, 'nie geprüft'));
check('alles in Ordnung: nichts offen', D.offeneTeile(D.fleetHealth([wagen('1', '2026-12-01')], [], HEUTE)).length === 0);

// Excel-Liste
{
  const blaetter = EX.fleetSheets({ org: { id: 'o1', name: 'Huber GmbH' }, vehicles: [wagen('1', '2026-06-01'), wagen('2', '2026-12-01'), wagen('3', '2026-06-01')], drivers: [], inspections: [pruefung('1', '2026-12-20', 'maengel'), pruefung('2', '2026-12-01', 'bestanden'), pruefung('3', '2026-12-21', 'nicht_bestanden')], checks: [], now: HEUTE });
  const zelle = (z) => (z && typeof z === 'object' && 'v' in z ? z.v : z);
  const fz = blaetter[0];
  const frist = fz.columns.findIndex((c) => /fällig/i.test(c.header));
  const reihe = (id) => fz.rows.find((r) => r.some((z) => zelle(z) === `M-X ${id}`));
  const status = fz.columns.findIndex((c) => /status/i.test(c.header));
  check('Excel: Status „Mängel festgestellt“ fett, ohne nächste Frist', zelle(reihe('1')[status]) === 'Mängel festgestellt' && reihe('1')[status].bold === true && zelle(reihe('1')[frist]) == null, { kopf: fz.columns.map((c) => c.header), zeile: reihe('1') });
  check('Excel: bestandenes Fahrzeug unverändert', reihe('2')[status].bold === false && zelle(reihe('2')[frist]) != null, reihe('2'));
  const info = Object.fromEntries(blaetter.at(-1).rows.map((r) => [zelle(r[0]), zelle(r[1])]));
  check('Excel: Summen im Blatt Info', info['UVV: Nicht bestanden'] === 1 && info['UVV: Mängel festgestellt'] === 1 && info['UVV überfällig'] === 0, info);
}

// Server-Attrappe mit der echten Grenze: höchstens 1.000 Zeilen je Abfrage
const server = (tabellen) => ({
  from: (t) => {
    const b = { select: () => b, order: () => b, range: async (a, z) => ({ data: tabellen[t].slice(a, Math.min(z + 1, a + 1000)), error: null }) };
    return b;
  },
});
const vor = (tage) => { const d = new Date(); d.setDate(d.getDate() - tage); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
{
  const sb = server({
    vehicle: [wagen('1', vor(200)), wagen('2', vor(20)), wagen('3', vor(400)), wagen('4')],
    uvv_inspection: [...viele.map((p) => ({ ...p, date: vor(20) })), pruefung('1', vor(150), 'nicht_bestanden')],
    driver: [],
  });
  const g = await kfzdexDue(sb);
  check('Gesamtanzeige: durchgefallen steht ganz oben, dann nie geprüft, dann überfällig', g.items.map((i) => i.id).join() === 'veh:1,veh:4,veh:3', g.items);
  check('Gesamtanzeige: Ergebnis mit Datum, Kachel-Zahl zählt mit', /^UVV: Nicht bestanden · \d\d\.\d\d\.\d{4}$/.test(g.items[0]?.sublabel ?? '') && g.count === 3, g);
  const v = await API.fetchVehicles(sb);
  check('Seiten: der ältere Mangel kommt auch hinter 2.500 anderen Prüfungen an', D.uvvDue(v.find((x) => x.id === '1')).status === 'befund' && D.uvvDue(v.find((x) => x.id === '2')).status === 'ok');
}

// „Vor Ort“: erfasst, aber noch nicht übertragen
{
  const wartet = (result, createdAt) => ({ key: 'k' + ++nr, kind: 'uvv', userId: 'u', label: 'x', row: { id: 'n' + nr, org_id: 'o1', vehicle_id: '1', date: '2026-12-24', inspector: 'M', result, defects: null, checklist: {} }, createdAt, sent: false });
  const st = (last, p, w) => D.uvvDue(withWaiting({ vehicles: D.mitLetzterUvv([wagen('1', last)], p), drivers: [] }, w).vehicles[0], HEUTE).status;
  check('ohne Netz durchgefallen: sofort rot, auch wenn die Uhr des Geräts nachgeht', st('2026-12-24', [pruefung('1', '2026-12-24', 'bestanden', 9000)], [wartet('maengel', zeit(1))]) === 'befund');
  check('ohne Netz bestanden: sofort wieder frei', st('2026-06-01', [pruefung('1', '2026-12-24', 'maengel', 9000)], [wartet('bestanden', zeit(1))]) === 'ok');
}

const ueb = quelle('src/kfzdex/pages/Overview.tsx');
check('Übersicht: „Alles im grünen Bereich“ nur ohne offene und nie geprüfte Fahrzeuge und Fahrer', /allesGut = !leer && dueVehicles\.length === 0 && dueDrivers\.length === 0/.test(ueb) && (ueb.match(/filter\(\(\{ due \}\) => due\.status !== 'ok'\)/g) ?? []).length === 2);
ende();
