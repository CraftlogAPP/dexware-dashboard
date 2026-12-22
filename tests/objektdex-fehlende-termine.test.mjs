// ObjektDex Soll/Ist: die genannten Tage („Nicht erledigt: 17.12.“, src/objektdex/heute.ts fehlendeTermine) stimmen
//   [1] Zufalls-Leistungen (alle Turnus-Arten, nachgeholte und stornierte Einsätze, fremde Objekte): jeder genannte Tag ist ein Termin,
//       der nach der „überfällig“-Regel der App (turnus.ts serviceToday) bis zum nächsten Termin offen blieb — und keiner fehlt
//   [2] passen Soll oder Ist nicht zu den Zahlen des Servers → keine Tage, nur die Zahlen
//   [3] Beispiele von Hand
//   node tests/objektdex-fehlende-termine.test.mjs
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
let zustand = 20261222;
const zufall = (n) => ((zustand = (Math.imul(zustand, 1103515245) + 12345) >>> 0) >>> 8) % n;
const leistung = (x) => ({ id: 's', property_id: 'p', name: 'L', active: true, cadence: 'daily', weekdays: [], month_day: null, month_interval: 1, start_on: '2026-01-01', end_on: null, ...x });
const einsatz = (tag, x = {}) => ({ id: tag, property_id: 'p', service_ids: ['s'], started_at: `${tag}T09:00:00Z`, canceled: false, ...x });
const rechne = (s, ops, von, bis) => T.sollIst(H.alsTurnus(s), ops.filter((o) => o.property_id === 'p').map((o) => ({ startedAt: o.started_at, serviceIds: o.service_ids, canceled: o.canceled })), von, bis);

console.log('[1] Zufalls-Leistungen');
let genannt = 0, still = 0;
for (let i = 0; i < 4000; i++) {
  const cadence = ['daily', 'weekly', 'biweekly', 'monthly'][zufall(4)];
  const s = leistung({
    cadence,
    weekdays: [1, 2, 3, 4, 5, 6, 7].filter(() => zufall(4) === 0).concat(1 + zufall(7)).filter((d, k, a) => a.indexOf(d) === k),
    month_day: 1 + zufall(31),
    start_on: T.addDays('2026-01-01', zufall(330)),
    end_on: zufall(8) ? null : T.addDays('2026-11-01', zufall(60)),
  });
  const von = ['2026-11-01', '2026-12-01', '2026-02-01'][zufall(3)];
  const bis = zufall(2) ? T.lastOfMonth(von) : T.addDays(von, zufall(27));
  const dichte = 1 + zufall(12);
  const ops = [];
  for (let d = von; d <= bis; d = T.addDays(d, 1)) {
    if (T.isDue(H.alsTurnus(s), d) ? zufall(12) < dichte : zufall(12) === 0) ops.push(einsatz(d));
    if (zufall(20) === 0) ops.push(einsatz(d, { canceled: true }));
    if (zufall(20) === 0) ops.push(einsatz(d, { property_id: 'q' }));
  }
  const zahl = rechne(s, ops, von, bis);
  const tage = H.fehlendeTermine({ service_id: 's', ...zahl }, s, ops, von, bis);
  // Gegenrechnung mit der „überfällig“-Regel der App: Stand am Tag des nächsten Termins, bevor dort etwas erledigt wurde
  const alle = ops.filter((o) => o.property_id === 'p').map((o) => ({ startedAt: o.started_at, serviceIds: o.service_ids, canceled: o.canceled }));
  const soll = [];
  for (let d = von; d <= bis; d = T.addDays(d, 1)) {
    if (!T.isDue(H.alsTurnus(s), d)) continue;
    const naechster = T.nextDue(H.alsTurnus(s), T.addDays(d, 1));
    const ende = naechster && naechster <= bis ? naechster : T.addDays(bis, 1);
    if (T.serviceToday(H.alsTurnus(s), alle.filter((o) => T.dayOf(o.startedAt) < ende), ende).overdue) soll.push(d);
  }
  if (tage) {
    genannt++;
    t(`${i} ${cadence} ${von}–${bis}`, tage, soll);
  } else {
    still++;
    t(`${i} still nur ohne Lücke oder wenn die Zahl der Tage nicht zur Fehlzahl passt`, zahl.soll == null || zahl.ist >= zahl.soll || soll.length !== zahl.soll - zahl.ist, true);
  }
}
t('beide Fälle kommen oft vor', genannt > 800 && still > 800, true);

console.log('[2] Zahlen des Servers passen nicht');
{
  const s = leistung({ cadence: 'weekly', weekdays: [4] });
  const ops = [einsatz('2026-12-03'), einsatz('2026-12-10')];
  const f = (x, l = s) => H.fehlendeTermine({ service_id: 's', soll: 3, ist: 2, ...x }, l, ops, '2026-12-01', '2026-12-22');
  t('passt', f({}), ['2026-12-17']);
  t('Soll anders', f({ soll: 4 }), null);
  t('Ist anders', f({ ist: 1 }), null);
  t('nichts fehlt', f({ soll: 2 }), null);
  t('nach Bedarf', f({ soll: null }), null);
  t('Leistung unbekannt', H.fehlendeTermine({ service_id: 's', soll: 3, ist: 2 }, undefined, ops, '2026-12-01', '2026-12-22'), null);
}

console.log('[3] Von Hand');
{
  const f = (s, ops, von, bis) => H.fehlendeTermine({ service_id: 's', ...rechne(s, ops, von, bis) }, s, ops, von, bis);
  const donnerstag = leistung({ cadence: 'weekly', weekdays: [4] });
  t('Donnerstag am Freitag nachgeholt zählt', f(donnerstag, [einsatz('2026-12-04'), einsatz('2026-12-17')], '2026-12-01', '2026-12-22'), ['2026-12-10']);
  t('zweimal in einer Woche, eine Woche leer → Zahl erfüllt, keine Tage', f(donnerstag, [einsatz('2026-12-03'), einsatz('2026-12-04'), einsatz('2026-12-17')], '2026-12-01', '2026-12-22'), null);
  t('täglich, heute noch offen', f(leistung({}), [einsatz('2026-12-20'), einsatz('2026-12-21')], '2026-12-20', '2026-12-22'), ['2026-12-22']);
  t('alle 3 Monate: vor dem Termin im selben Monat erledigt', f(leistung({ cadence: 'monthly', month_day: 15, month_interval: 3, start_on: '2026-03-15' }), [einsatz('2026-12-10')], '2026-12-01', '2026-12-22'), null);
  t('alle 3 Monate: nicht erledigt', f(leistung({ cadence: 'monthly', month_day: 15, month_interval: 3, start_on: '2026-03-15' }), [], '2026-12-01', '2026-12-22'), ['2026-12-15']);
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'}: ${ok} ok, ${fail} Fehler (${genannt}× Tage genannt)`);
process.exit(fail ? 1 : 0);
