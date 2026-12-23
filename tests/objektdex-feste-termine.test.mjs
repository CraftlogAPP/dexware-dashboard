// ObjektDex feste Termine (Abfuhrkalender): Lesen, Speichern, Einlesen und Anzeige im Dashboard (23.12.2026)
//   [1] Zeile der Datenbank ↔ Leistung; ohne die neuen Spalten bleibt alles wie bisher
//   [2] Speichern: Termine gehen nur mit, wenn sie geändert wurden; Wechsel auf „Nach Bedarf“ löscht sie ausdrücklich
//   [3] Formular: Abfuhrtage ↔ Rausstelltage, Vergangenes und heute Erledigtes bleiben fest
//   [4] „Heute“ mit Zufalls-Plänen = Rechnung der App (turnus.ts) — offen bis zum Abfuhrtag, erst danach überfällig
//   [5] Soll/Ist nennt die fehlenden Tage, Vorrat (noch n, letzter am)
//   [6] Kalenderdatei einlesen: neue Leistungen, vorhandene bekommen die Tage, nichts doppelt
//   [7] Texte in allen Sprachen, Sammel-Anlage bietet feste Termine nicht an
//   Die Rechnung selbst (App = Dashboard = Datenbank) prüft ObjektDex/supabase/tests/feste-termine.test.mjs.
//   node tests/objektdex-feste-termine.test.mjs
import { readFileSync } from 'node:fs';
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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const lade = (p) => import(pathToFileURL(path.join(S, p)).href);
const I = await lade('i18n/index.ts');
const T = await lade('objektdex/turnus.ts');
const H = await lade('objektdex/heute.ts');
const F = await lade('objektdex/festeTermine.ts');
const K = await lade('objektdex/abfuhrkalender.ts');
const P = await lade('objektdex/abfuhrPlan.ts');
const { supabaseData } = await lade('objektdex/data.ts');
let ok = 0;
let fail = 0;
const t = (name, ist, soll) => {
  if (JSON.stringify(ist) === JSON.stringify(soll)) ok++;
  else if (++fail <= 15) console.log(`FEHLER  ${name}\n   ist:  ${JSON.stringify(ist)}\n   soll: ${JSON.stringify(soll)}`);
};
let saat = 20261223;
const zufall = (n) => ((saat = (Math.imul(saat, 1103515245) + 12345) >>> 0) >>> 8) % n;

const zeile = (o) => ({ id: 's', org_id: 'o', property_id: 'p', name: 'Altpapier', template_key: null, cadence: 'on_demand', weekdays: [], month_day: null, month_interval: 1, start_on: '2026-01-01', end_on: null, active: true, replaced_by: null, sort: 0, notes: null, created_at: '', ...o });

console.log('[1] Lesen');
{
  const alt = zeile({});
  t('ohne Spalten: unverändert', F.leistungLesen(alt), alt);
  t('ohne Spalten: nicht möglich', F.hatTerminSpalten(alt), false);
  t('Spalten leer: nach Bedarf', F.leistungLesen(zeile({ due_dates: null, due_until: null })).cadence, 'on_demand');
  t('Spalten leer: möglich', F.hatTerminSpalten(zeile({ due_dates: null, due_until: null })), true);
  const s = F.leistungLesen(zeile({ due_dates: ['2027-01-05', '2027-01-15'], due_until: ['2027-01-05', '2027-01-18'] }));
  t('mit Terminen: feste Termine', s.cadence, 'dates');
  t('leere Liste ist auch ein Plan', F.leistungLesen(zeile({ due_dates: [], due_until: [] })).cadence, 'dates');
  t('Rechnung bekommt die Tage', [T.isDue(H.alsTurnus(s), '2027-01-05'), T.isDue(H.alsTurnus(s), '2027-01-06'), T.abfuhrTagZu(H.alsTurnus(s), '2027-01-05'), T.abfuhrTagZu(H.alsTurnus(s), '2027-01-15')], [true, false, '2027-01-05', '2027-01-18']);
  t('Wochentage als Zahl', F.leistungLesen(zeile({ cadence: 'weekly', weekdays: ['1', '4'] })).weekdays, [1, 4]);
  t('wöchentlich bleibt wöchentlich', F.leistungLesen(zeile({ cadence: 'weekly', weekdays: [1], due_dates: null, due_until: null })).cadence, 'weekly');
}

console.log('[2] Speichern');
/** Supabase-Ersatz: merkt sich, was geschickt wird */
function ersatz(zeilen, { spalten = true } = {}) {
  const gesendet = [];
  const q = (antwort) => {
    const o = { select: () => o, eq: () => o, order: () => o, range: (a) => Promise.resolve({ data: a ? [] : zeilen, error: null }), limit: () => Promise.resolve(spalten ? { data: [], error: null } : { data: null, error: { code: '42703', message: 'column service.due_dates does not exist' } }), then: (f, g) => Promise.resolve(antwort).then(f, g) };
    return o;
  };
  return {
    gesendet,
    from: () => ({
      select: () => q({ data: zeilen, error: null }),
      update: (r) => (gesendet.push(['update', r]), q({ data: [{ id: 's' }], error: null })),
      insert: (r) => (gesendet.push(['insert', r]), q({ data: [{ id: 's' }], error: null })),
    }),
  };
}
const eingabe = (o) => ({ id: 's', property_id: 'p', name: 'Altpapier', cadence: 'dates', weekdays: [1], month_day: null, month_interval: undefined, start_on: '2026-01-01', notes: null, ...o });
const geschickt = async (o) => {
  const sb = ersatz([]);
  await supabaseData(sb, 'o').saveService(eingabe(o));
  return sb.gesendet[0][1];
};
{
  t('nur Name geändert: Termine nicht mitgeschickt', await geschickt({}), { name: 'Altpapier', cadence: 'on_demand', weekdays: [], month_day: null, start_on: '2026-01-01', notes: null });
  t('Termine geändert', await geschickt({ due_dates: ['2027-01-05'], due_until: ['2027-01-06'] }), { name: 'Altpapier', cadence: 'on_demand', weekdays: [], month_day: null, due_dates: ['2027-01-05'], due_until: ['2027-01-06'], start_on: '2026-01-01', notes: null });
  t('ohne Vorlauf: Abfuhr am selben Tag, immer gleich lang', (await geschickt({ due_dates: ['2027-01-05'] })).due_until, ['2027-01-05']);
  const weg = await geschickt({ cadence: 'on_demand', due_dates: null, due_until: null });
  t('auf „Nach Bedarf“: beide ausdrücklich null', [weg.cadence, weg.due_dates, weg.due_until], ['on_demand', null, null]);
  for (const [c, soll] of [
    ['weekly', { cadence: 'weekly', weekdays: [1], month_day: null }],
    ['daily', { cadence: 'daily', weekdays: [], month_day: null }],
    ['on_demand', { cadence: 'on_demand', weekdays: [], month_day: null }],
  ])
    t(`${c}: wie bisher, ohne neue Spalten`, await geschickt({ cadence: c }), { name: 'Altpapier', ...soll, start_on: '2026-01-01', notes: null });
  t('monatlich: wie bisher', await geschickt({ cadence: 'monthly', month_day: 15, month_interval: 3 }), { name: 'Altpapier', cadence: 'monthly', weekdays: [], month_day: 15, month_interval: 3, start_on: '2026-01-01', notes: null });
  t('monatlich ohne Tag: der 1.', (await geschickt({ cadence: 'monthly' })).month_day, 1);

  const mit = supabaseData(ersatz([zeile({ due_dates: ['2027-01-05'], due_until: ['2027-01-05'] })]), 'o');
  t('Liste liest feste Termine', (await mit.listServices()).map((s) => s.cadence), ['dates']);
  t('Spalten an der Liste erkannt', await mit.festeTermineMoeglich(), true);
  const ohne = supabaseData(ersatz([zeile({})]), 'o');
  t('alte Datenbank: Liste unverändert', await ohne.listServices(), [zeile({})]);
  t('alte Datenbank: nicht angeboten', await ohne.festeTermineMoeglich(), false);
  t('noch keine Leistung, neue Datenbank', await supabaseData(ersatz([]), 'o').festeTermineMoeglich(), true);
  t('noch keine Leistung, alte Datenbank', await supabaseData(ersatz([], { spalten: false }), 'o').festeTermineMoeglich(), false);
}

console.log('[3] Formular');
{
  const heute = '2026-12-23'; // Mittwoch
  const alt = F.listeVon({ due_dates: ['2026-12-08', '2026-12-22', '2027-01-08'], due_until: ['2026-12-09', '2026-12-23', '2027-01-11'] });
  t('im Kalender stehen die Abfuhrtage', K.abfuhrTage(alt), ['2026-12-09', '2026-12-23', '2027-01-11']);
  t('Abfuhr heute, rausgestellt gestern: steht fest', [...F.festeTage(alt, heute)], ['2026-12-09', '2026-12-23']);
  t('heute nichts erledigt: heute ist frei', F.festeTage(F.listeVon(null), heute).size, 0);
  t('heute erledigt: heute steht fest', [...F.festeTage(F.listeVon(null), heute, true)], [heute]);
  const leer = F.listeVon(null);
  t('Antippen: rausstellen nach der gewählten Regel', F.tageSetzen(leer, ['2027-01-11', '2027-01-13'], 'arbeitstag', heute), { dueDates: ['2027-01-08', '2027-01-12'], dueUntil: ['2027-01-11', '2027-01-13'] });
  t('noch einmal antippen: weg', F.tageSetzen(alt, ['2026-12-09', '2026-12-23'], 'arbeitstag', heute), { dueDates: ['2026-12-08', '2026-12-22'], dueUntil: ['2026-12-09', '2026-12-23'] });
  t('Vergangenes lässt sich nicht abwählen', F.tageSetzen(alt, [], 'arbeitstag', heute), { dueDates: ['2026-12-08', '2026-12-22'], dueUntil: ['2026-12-09', '2026-12-23'] });
  // in der App wegen Heilig Drei König von Mittwoch auf Dienstag verschoben: bleibt, wenn im Dashboard ein anderer Tag dazukommt
  const verschoben = { dueDates: ['2027-01-05'], dueUntil: ['2027-01-07'] };
  t('verschobener Rausstelltag bleibt', F.tageSetzen(verschoben, ['2027-01-07', '2027-01-21'], 'vortag', heute), { dueDates: ['2027-01-05', '2027-01-20'], dueUntil: ['2027-01-07', '2027-01-21'] });
  t('einen Tag später', K.rausVerschieben(verschoben, '2027-01-05', 1, heute), { dueDates: ['2027-01-06'], dueUntil: ['2027-01-07'] });
  t('nicht nach der Abfuhr, nicht mehr als 7 Tage davor, nicht vor heute', [K.rausVerschieben({ dueDates: ['2027-01-07'], dueUntil: ['2027-01-07'] }, '2027-01-07', 1, heute), K.rausVerschieben({ dueDates: ['2026-12-31'], dueUntil: ['2027-01-07'] }, '2026-12-31', -1, heute), K.rausVerschieben({ dueDates: [heute], dueUntil: ['2026-12-24'] }, heute, -1, heute)], [null, null, null]);
  t('Regel erkannt: letzter Arbeitstag davor', F.wannVon(alt, heute), 'arbeitstag');
  t('ohne Termine keine Regel', F.wannVon(F.listeVon(null), heute), null);
  t('unverändert gespeichert bleibt alles gleich', F.terminSpalten(alt, K.abfuhrTage(alt), 'arbeitstag', heute), { due_dates: alt.dueDates, due_until: alt.dueUntil });
  t('Abfuhr von heute wird nicht noch einmal fällig', F.terminSpalten(alt, [...K.abfuhrTage(alt), '2027-01-25'], 'arbeitstag', heute), { due_dates: ['2026-12-08', '2026-12-22', '2027-01-08', '2027-01-22'], due_until: ['2026-12-09', '2026-12-23', '2027-01-11', '2027-01-25'] });
  t('Montag: am Tag davor ist Sonntag, am Arbeitstag davor Freitag', ['tag', 'vortag', 'arbeitstag'].map((w) => F.terminSpalten(F.listeVon(null), ['2027-01-11'], w, heute).due_dates[0]), ['2027-01-11', '2027-01-10', '2027-01-08']);
  t('Abfuhr heute, am Tag davor ist vorbei: heute', F.terminSpalten(F.listeVon(null), [heute], 'vortag', heute), { due_dates: [heute], due_until: [heute] });
  const morgen = F.listeVon({ due_dates: [heute], due_until: ['2026-12-24'] });
  t('heute schon rausgestellt: andere Regel macht es nicht morgen noch einmal fällig', F.terminSpalten(morgen, ['2026-12-24'], 'tag', heute, true), { due_dates: [heute], due_until: ['2026-12-24'] });
  t('heute noch nicht erledigt: andere Regel gilt sofort', F.terminSpalten(morgen, ['2026-12-24'], 'tag', heute), { due_dates: ['2026-12-24'], due_until: ['2026-12-24'] });
  for (let r = 0; r < 600; r++) {
    const wann = K.RAUSSTELLEN[zufall(3)];
    const erledigt = !zufall(3);
    const vorher = F.terminSpalten(F.listeVon(null), [...new Set(Array.from({ length: 12 }, () => T.addDays(heute, zufall(60) - 30)))].sort(), wann, T.addDays(heute, -40));
    const l = F.listeVon(vorher);
    const fest = F.festeTage(l, heute, erledigt);
    let tage = K.abfuhrTage(l);
    for (let i = 0; i < 12; i++) {
      const d = T.addDays(heute, zufall(90));
      if (!fest.has(d)) tage = tage.includes(d) ? tage.filter((x) => x !== d) : [...tage, d].sort();
    }
    const db = F.terminSpalten(l, tage, wann, heute, erledigt);
    t(`Runde ${r}: gleich lang, aufsteigend, einmalig, höchstens 7 Tage Vorlauf`, [db.due_until.length, db.due_dates, db.due_until.every((u, i) => u >= db.due_dates[i] && T.daysBetween(db.due_dates[i], u) <= 7)], [db.due_dates.length, [...new Set(db.due_dates)].sort(), true]);
    const ab = erledigt ? T.addDays(heute, 1) : heute;
    const vergangen = (x) => x.due_dates.map((d, i) => [d, x.due_until[i]]).filter(([d]) => d < ab);
    t(`Runde ${r}: Vergangenes bleibt`, vergangen(db), vergangen(vorher));
    t(`Runde ${r}: keine Abfuhr zweimal`, new Set(db.due_until).size, db.due_until.length);
    // zwei Abfuhren mit demselben Rausstelltag (Sa und So, oder heute und morgen) sind eine Arbeit — sonst kommt jeder Tag zurück
    const raus = tage.filter((d) => !fest.has(d)).map((d) => (K.rausstellTag(d, wann) < ab ? ab : K.rausstellTag(d, wann)));
    if (new Set(raus).size === raus.length) {
      t(`Runde ${r}: gewählte Abfuhrtage kommen genau zurück`, K.abfuhrTage(F.listeVon(db)), tage);
      t(`Runde ${r}: einzeln angetippt = auf einmal gerechnet`, F.alsSpalten(F.tageSetzen(l, tage, wann, heute, erledigt)), db);
    }
  }
}

console.log('[4] Heute');
{
  let spaeter = 0;
  for (let r = 0; r < 1200; r++) {
    const heute = T.addDays('2026-12-10', zufall(60));
    const services = Array.from({ length: 1 + zufall(3) }, (_, k) => {
      const tage = [...new Set(Array.from({ length: 3 + zufall(14) }, () => T.addDays(heute, zufall(50) - 40)))].sort();
      return F.leistungLesen(zeile({ id: `s${k}`, due_dates: tage, due_until: tage.map((d) => T.addDays(d, zufall(3) ? zufall(4) : 0)), start_on: T.addDays(heute, -zufall(60)) }));
    });
    const ops = [];
    for (let i = 0; i < 60; i++)
      for (const s of services)
        if (zufall(100) < (T.isDue(H.alsTurnus(s), T.addDays(heute, -i)) ? 65 : 8)) ops.push({ id: `e${i}${s.id}`, property_id: 'p', started_at: `${T.addDays(heute, -i)}T08:00:00Z`, service_ids: [s.id], services: [], canceled: !zufall(12), performer_name: 'Tom Berger' });
    const alle = ops.map((o) => ({ startedAt: o.started_at, serviceIds: o.service_ids, canceled: o.canceled }));
    const row = { property_id: 'p', name: 'Haus', ...T.propertyToday(services.map(H.alsTurnus), alle, heute) };
    const ab = T.addDays(heute, -7);
    const letzte = new Map(services.map((s) => [s.id, ops.filter((o) => !o.canceled && o.service_ids.includes(s.id)).map((o) => o.started_at).sort().at(-1) ?? null]));
    const h = H.heuteObjekt(row, services, ops.filter((o) => T.dayOf(o.started_at) >= ab), heute, ab, letzte);
    const soll = {};
    for (const s of services) {
      const x = T.serviceToday(H.alsTurnus(s), alle, heute);
      if (x.overdue) soll[s.id] = `überfällig ${x.lastDue}`;
      else if (x.dueToday && !x.terminErledigt) {
        const von = T.nochOffenVon(H.alsTurnus(s), T.doneDays(s.id, alle), heute);
        if (von) spaeter++;
        const abfuhr = T.abfuhrTagZu(H.alsTurnus(s), von ?? heute);
        soll[s.id] = `offen ${von || abfuhr > heute ? abfuhr : '-'}`;
      } else if (x.dueToday || x.doneToday) soll[s.id] = 'erledigt';
    }
    const ist = Object.fromEntries((h.aufgaben ?? [{ id: 'KEINE LISTE' }]).map((a) => [a.id, a.art === 'overdue' ? `überfällig ${a.seit}` : a.art === 'open' ? `offen ${a.abfuhr ?? '-'}` : 'erledigt']));
    const sortiere = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
    t(`Runde ${r}: Liste = Rechnung der App`, sortiere(ist), sortiere(soll));
  }
  t('„noch offen von früher“ kam oft genug vor', spaeter > 30, true);
  // Abfuhr Montag, rausstellen Freitag, nicht gemacht: Sa, So, Mo offen, ab Di überfällig
  const plan = F.leistungLesen(zeile({ due_dates: ['2027-01-08'], due_until: ['2027-01-11'] }));
  const lage = ['2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12'].map((d) => {
    const row = { property_id: 'p', name: 'Haus', ...T.propertyToday([H.alsTurnus(plan)], [], d) };
    const a = H.heuteObjekt(row, [plan], [], d, T.addDays(d, -30)).aufgaben?.[0];
    return a ? `${a.art} ${a.abfuhr ?? a.seit}` : '-';
  });
  t('Freitag bis Montag offen, Dienstag überfällig', lage, ['-', 'open 2027-01-11', 'open 2027-01-11', 'open 2027-01-11', 'open 2027-01-11', 'overdue 2027-01-08']);
  const wochen = H.heuteObjekt({ property_id: 'p', name: 'Haus', due: 1, done: 0, overdue: 0, status: 'open' }, [zeile({ cadence: 'daily', start_on: '2026-12-23' })], [], '2026-12-23', '2026-12-16');
  t('andere Rhythmen: Aufgabe ohne Abfuhr', 'abfuhr' in wochen.aufgaben[0], false);
}

console.log('[5] Soll/Ist und Vorrat');
{
  const s = F.leistungLesen(zeile({ due_dates: ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22', '2027-01-05'], due_until: ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-23', '2027-01-06'] }));
  const op = (tag) => ({ id: tag, property_id: 'p', started_at: `${tag}T08:00:00Z`, service_ids: ['s'], services: [], canceled: false });
  const ops = [op('2026-12-01'), op('2026-12-16')];
  const zahl = T.sollIst(H.alsTurnus(s), ops.map((o) => ({ startedAt: o.started_at, serviceIds: o.service_ids, canceled: false })), '2026-12-01', '2026-12-23');
  t('Soll/Ist zählt die Termine', zahl, { soll: 4, ist: 2 });
  t('fehlende Tage', H.fehlendeTermine({ service_id: 's', ...zahl }, s, ops, '2026-12-01', '2026-12-23'), ['2026-12-08', '2026-12-22']);
  t('Vorrat: noch 1, letzter = Abfuhrtag', F.terminVorrat(H.alsTurnus(s), '2026-12-23'), { n: 1, letzter: '2027-01-06' });
  t('Vorrat zählt heute mit', F.terminVorrat(H.alsTurnus(s), '2026-12-22').n, 2);
  t('Plan zu Ende', F.terminVorrat(H.alsTurnus(s), '2027-01-06'), { n: 0, letzter: null });
  t('Termine vor „Gilt ab“ zählen nicht', F.terminVorrat({ ...H.alsTurnus(s), startOn: '2027-01-01' }, '2026-12-01').n, 1);
}

console.log('[6] Kalenderdatei einlesen');
{
  const heute = '2026-12-23';
  const ics = (termine) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...termine.flatMap(([tag, titel], i) => ['BEGIN:VEVENT', `UID:${i}@test`, `DTSTART;VALUE=DATE:${tag.replaceAll('-', '')}`, `SUMMARY:${titel}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
  const alle14 = (ab, titel, n) => Array.from({ length: n }, (_, i) => [T.addDays(ab, 14 * i), titel]);
  const datei = ics([...alle14('2026-11-30', 'Restmüll', 12), ...alle14('2027-01-04', 'Biotonne', 10), ['2027-03-10', 'Schadstoffmobil']]);
  const e = K.leseKalender(new TextEncoder().encode(datei), heute);
  t('gelesen: Abfälle und Vorschlag', e.gruppen.map((g) => [g.name, g.tage.length, g.vorschlag]), [['Restmüll', 10, true], ['Biotonne', 10, true], ['Schadstoffmobil', 1, false]]);
  const zeilen = e.gruppen.map((g) => ({ schluessel: g.name, art: g.art, tage: g.tage, von: g.von, bis: g.bis, an: g.vorschlag, name: g.name }));
  const plan = (o = {}) => P.abfuhrAuftraege({ zeilen, wann: 'arbeitstag', amVorabend: false, services: [], propertyId: 'p', heute, neueId: (k) => `id-${k}`, heuteGetan: new Set(), ...o });

  const neu = plan();
  t('neu: nur Angekreuztes', neu.map((a) => [a.art, a.zeile.id, a.zeile.name, a.zeile.cadence, a.zeile.template_key, a.zeile.sort]), [['neu', 'id-Restmüll', 'Restmüll', 'on_demand', 'bins', 0], ['neu', 'id-Biotonne', 'Biotonne', 'on_demand', 'bins', 1]]);
  t('Montag abgeholt, Freitag rausstellen', [neu[0].zeile.due_dates[0], neu[0].zeile.due_until[0]], ['2026-12-25', '2026-12-28']);
  t('Zeile wird als feste Termine gelesen', F.leistungLesen(zeile(neu[0].zeile)).cadence, 'dates');
  t('Datei nennt den Abend davor: ein Tag später', plan({ amVorabend: true, wann: 'vortag' })[0].zeile.due_dates[0], '2026-12-28');
  t('nichts angekreuzt: nichts zu tun', plan({ zeilen: zeilen.map((z) => ({ ...z, an: false })) }), []);

  // Leistung gibt es schon: gleiche Leistung, neue Tage; Termine außerhalb der Datei bleiben
  const da = F.leistungLesen(zeile({ id: 'alt', name: 'RESTMÜLL ', sort: 4, notes: 'Hof', due_dates: ['2026-12-11', '2027-01-05', '2028-02-01'], due_until: ['2026-12-14', '2027-01-06', '2028-02-02'] }));
  const er = plan({ services: [da] });
  t('gleicher Name: ersetzen statt doppelt', er.map((a) => a.art), ['ersetzen', 'neu']);
  t('Name, Notiz und Kennung bleiben', [er[0].eingabe.id, er[0].eingabe.name, er[0].eingabe.notes, er[0].eingabe.cadence], ['alt', 'RESTMÜLL ', 'Hof', 'dates']);
  t('Vergangenes und was nach der Datei kommt, bleibt; der alte Termin in ihrem Zeitraum geht', ['2026-12-11', '2027-01-05', '2028-02-01'].map((d) => er[0].eingabe.due_dates.includes(d)), [true, false, true]);
  t('neue Leistung reiht sich hinten ein', er[1].zeile.sort, 5);
  t('zweimal dieselbe Datei: beim zweiten Mal ändert sich nichts', (() => {
    const s1 = F.leistungLesen(zeile({ id: 'a', ...neu[0].zeile, property_id: 'p' }));
    const x = plan({ services: [s1] })[0].eingabe;
    return [x.due_dates, x.due_until];
  })(), [neu[0].zeile.due_dates, neu[0].zeile.due_until]);
  t('beendete Leistung oder anderes Objekt zählt nicht', plan({ services: [{ ...da, active: false }, { ...da, property_id: 'q' }] }).map((a) => a.art), ['neu', 'neu']);
  t('zwei Zeilen gleich benannt: eine Leistung mit allen Tagen', plan({ zeilen: zeilen.map((z) => ({ ...z, name: 'Tonnen' })) }).map((a) => a.zeile.due_until.length), [new Set([...zeilen[0].tage, ...zeilen[1].tage]).size]);

  // alte Leistung „Mülltonnen“ mit Wochentag
  const woche = zeile({ id: 'w', name: 'Mülltonnen raus/rein', template_key: 'bins', cadence: 'weekly', weekdays: [2] });
  const alte = (l) => P.alteTonnenLeistungen('p', l, zeilen).map((x) => x.id);
  t('alte Tonnen-Leistung wird gefunden', alte([woche]), ['w']);
  t('auch eine eigene mit gleichem Namen wie ein angekreuzter Abfall', alte([{ ...woche, id: 'e', template_key: null, name: ' restmüll' }, { ...woche, id: 'n', template_key: null, name: 'Schadstoffmobil' }]), ['e']);
  t('nicht, wenn beendet, anderes Objekt oder schon feste Termine', alte([{ ...woche, active: false }, { ...woche, property_id: 'q' }, { ...woche, cadence: 'dates' }]), []);
  t('gleicher Name ohne feste Termine: neue Leistung, die alte wird gefragt', plan({ services: [{ ...woche, name: 'Restmüll' }] }).map((a) => a.art), ['neu', 'neu']);
  t('ab wann wieder rauszustellen ist', [P.ersterRausstellTag(zeilen, 'arbeitstag', false, heute), P.ersterRausstellTag(zeilen, 'tag', true, heute), P.ersterRausstellTag([], 'tag', false, heute)], ['2026-12-25', '2026-12-29', null]);
  t('keine Kalenderdatei', K.leseKalender('<html>Seite</html>', heute).termine, 0);
  t('nur Vergangenes', K.leseKalender(ics(alle14('2025-01-07', 'Restmüll', 5)), heute).gruppen, []);
}

console.log('[7] Texte');
{
  const DE = Object.assign({}, ...['od', 'od-pages'].map((d) => Object.fromEntries([...readFileSync(path.join(S, 'i18n/de', `${d}.ts`), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => [m[1], 1]))));
  const SCHLUESSEL = Object.keys(DE).filter((k) => /^od\.pages\.(TerminKalender|AbfuhrEinlesen)\.|^od\.turnus\.(festeTermine|nochTermine|keineTermineMehr|abfuhrHeute|rausAbfuhr)$/.test(k));
  t('Texte gefunden', SCHLUESSEL.length, 57);
  t('de: Rhythmus', T.cadenceText(H.alsTurnus(F.leistungLesen(zeile({ due_dates: [], due_until: [] })))), 'Feste Termine');
  for (const s of I.SPRACHEN.filter((x) => x !== 'de')) {
    const tab = Object.assign({}, ...['od', 'od-pages'].map((d) => JSON.parse(readFileSync(path.join(S, 'i18n', s, `${d}.json`), 'utf8'))));
    for (const k of SCHLUESSEL) t(`${s}: ${k}`, typeof tab[k] === 'string' && tab[k].length > 2, true);
  }
  const quelle = readFileSync(path.join(S, 'objektdex/pages/Leistungen.tsx'), 'utf8');
  const seite = readFileSync(path.join(S, 'objektdex/pages/PropertyDetail.tsx'), 'utf8');
  t('anderer Rhythmus löscht künftige Termine nie ohne Rückfrage', /if \(weg && !window\.confirm\([^\n]+\) return;\s*setBusy\(true\);/.test(seite), true);
  t('Sammel-Anlage ohne feste Termine', /filter\(\(c\): c is CadenceZeile => c !== 'dates'\)/.test(quelle), true);
}

console.log(`${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
