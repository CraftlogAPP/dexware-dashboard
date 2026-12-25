// ObjektDex feste Termine (Abfuhrkalender): Lesen, Speichern, Einlesen und Anzeige im Dashboard (23.12.2026)
//   [1] Zeile der Datenbank ↔ Leistung; ohne die neuen Spalten bleibt alles wie bisher
//   [2] Speichern: Termine gehen nur mit, wenn sie geändert wurden; Wechsel auf „Nach Bedarf“ löscht sie ausdrücklich
//   [3] Formular: Abfuhrtage ↔ Rausstelltage, Vergangenes und heute Erledigtes bleiben fest
//   [4] „Heute“ mit Zufalls-Plänen = Rechnung der App (turnus.ts) — offen bis zum Abfuhrtag, erst danach überfällig
//   [5] Soll/Ist nennt die fehlenden Tage, Vorrat (noch n, letzter am)
//   [6] Kalenderdatei einlesen: neue Leistungen, vorhandene bekommen die Tage, nichts doppelt
//   [7] ein Plan für mehrere Objekte: je Objekt dieselbe Regel, Abbruch mittendrin, zweiter Versuch legt nichts doppelt an
//   [8] „Wann rausstellen?“: richtig vorgewählt (auch ohne Montagsabfuhr), Warnung, wenn vorhandene Termine rücken
//   [9] Texte in allen Sprachen, Sammel-Anlage bietet feste Termine nicht an
//   [10] Der 25.12. und der 01.01. sind keine Arbeitstage; früher Gespeichertes wird erkannt und nicht still geändert (wie App 1.1.11)
//   [11] Gewählte Feiertage (Bundesland, Österreich): je Objekt die eigenen, Gespeichertes ändert sich nur nach einem Ja, die Wahl steht im Konto
//        Mit OBJEKTDEX_REPO=<Ordner der App> zusätzlich: die gemeinsamen Dateien sind gleich.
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
const W = await lade('objektdex/feiertagWahl.ts');
const O = await lade('objektdex/objektSuche.ts');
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
  t('derselbe Plan noch einmal: verschobener Rausstelltag bleibt', F.terminSpalten(verschoben, ['2027-01-07', '2027-01-21'], 'vortag', heute, false, { von: '2027-01-01', bis: '2027-12-31' }), { due_dates: ['2027-01-05', '2027-01-20'], due_until: ['2027-01-07', '2027-01-21'] });
  t('„Wann rausstellen?“ umgestellt: alles Offene neu, auch das Verschobene', [F.wannUmstellen(verschoben, 'tag', heute), F.wannUmstellen(verschoben, 'arbeitstag', heute).dueDates], [{ dueDates: ['2027-01-07'], dueUntil: ['2027-01-07'] }, ['2027-01-06']]);
  t('umgestellt: Vergangenes und heute Erledigtes bleibt', [F.wannUmstellen(alt, 'tag', heute), F.wannUmstellen(F.listeVon({ due_dates: [heute], due_until: ['2026-12-24'] }), 'tag', heute, true)], [{ dueDates: ['2026-12-08', '2026-12-22', '2027-01-11'], dueUntil: ['2026-12-09', '2026-12-23', '2027-01-11'] }, { dueDates: [heute], dueUntil: ['2026-12-24'] }]);
  t('Regel erkannt: letzter Arbeitstag davor', K.rausstellenVon(alt, heute), 'arbeitstag');
  t('ohne Termine: am Tag davor', K.rausstellenVon(F.listeVon(null), heute), 'vortag');
  t('unverändert gespeichert bleibt alles gleich', F.terminSpalten(alt, K.abfuhrTage(alt), 'arbeitstag', heute), { due_dates: alt.dueDates, due_until: alt.dueUntil });
  t('Abfuhr von heute wird nicht noch einmal fällig', F.terminSpalten(alt, [...K.abfuhrTage(alt), '2027-01-25'], 'arbeitstag', heute), { due_dates: ['2026-12-08', '2026-12-22', '2027-01-08', '2027-01-22'], due_until: ['2026-12-09', '2026-12-23', '2027-01-11', '2027-01-25'] });
  t('Montag: am Tag davor ist Sonntag, am Arbeitstag davor Freitag', ['tag', 'vortag', 'arbeitstag'].map((w) => F.terminSpalten(F.listeVon(null), ['2027-01-11'], w, heute).due_dates[0]), ['2027-01-11', '2027-01-10', '2027-01-08']);
  t('Abfuhr heute, am Tag davor ist vorbei: heute', F.terminSpalten(F.listeVon(null), [heute], 'vortag', heute), { due_dates: [heute], due_until: [heute] });
  const morgen = F.listeVon({ due_dates: [heute], due_until: ['2026-12-24'] });
  t('heute schon rausgestellt: andere Regel macht es nicht morgen noch einmal fällig', F.terminSpalten(morgen, ['2026-12-24'], 'tag', heute, true), { due_dates: [heute], due_until: ['2026-12-24'] });
  t('heute noch nicht erledigt: andere Regel gilt sofort', F.alsSpalten(F.wannUmstellen(morgen, 'tag', heute)), { due_dates: ['2026-12-24'], due_until: ['2026-12-24'] });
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
  const plan = (o = {}) => P.abfuhrAuftraege({ zeilen, wann: 'arbeitstag', services: [], propertyId: 'p', heute, neueId: (k) => `id-${k}`, antworten: {}, heuteGetan: new Set(), ...o });

  const neu = plan();
  t('neu: nur Angekreuztes', neu.map((a) => [a.art, a.zeile.id, a.zeile.name, a.zeile.cadence, a.zeile.template_key, a.zeile.sort]), [['neu', 'id-Restmüll', 'Restmüll', 'on_demand', 'bins', 0], ['neu', 'id-Biotonne', 'Biotonne', 'on_demand', 'bins', 1]]);
  t('Montag abgeholt, am letzten Arbeitstag davor rausstellen (der Freitag ist der Weihnachtstag)', [neu[0].zeile.due_dates[0], neu[0].zeile.due_until[0]], ['2026-12-24', '2026-12-28']);
  t('Zeile wird als feste Termine gelesen', F.leistungLesen(zeile(neu[0].zeile)).cadence, 'dates');
  t('Datei nennt den Abend davor: ein Tag später', plan({ zeilen: P.tageVerschieben(zeilen, 1, heute), wann: 'vortag' })[0].zeile.due_dates[0], '2026-12-28');
  t('anders beantwortet: wieder wie in der Datei', P.tageVerschieben(P.tageVerschieben(zeilen, 1, heute), -1, heute), zeilen);
  const hand = { schluessel: 'h', art: 'glas', name: 'Glas', tage: ['2027-02-01'], ...P.NUR_DAZU, an: true };
  t('von Hand ausgewählte Tage verschiebt die Antwort nicht', P.tageVerschieben([hand], 1, heute), [hand]);
  t('von Hand ausgewählte Tage kommen nur dazu', plan({ zeilen: [hand], services: [F.leistungLesen(zeile({ name: 'Glas', due_dates: ['2027-01-04', '2027-03-01'], due_until: ['2027-01-04', '2027-03-01'] }))], wann: 'tag' })[0].eingabe.due_dates, ['2027-01-04', '2027-02-01', '2027-03-01']);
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
  t('ab wann wieder rauszustellen ist', [P.ersterRausstellTag(zeilen, 'arbeitstag', heute), P.ersterRausstellTag(P.tageVerschieben(zeilen, 1, heute), 'tag', heute), P.ersterRausstellTag([], 'tag', heute)], ['2026-12-24', '2026-12-29', null]);
  t('keine Kalenderdatei', K.leseKalender('<html>Seite</html>', heute).termine, 0);
  t('nur eine Nachricht des Entsorgers', K.leseKalender(ics([['2027-01-04', 'Achtung: Bitte laden Sie den Kalender neu herunter']]), heute).nurHinweis, 'Achtung: Bitte laden Sie den Kalender neu herunter');
  t('nur Vergangenes', K.leseKalender(ics(alle14('2025-01-07', 'Restmüll', 5)), heute).gruppen, []);
}

console.log('[7] ein Plan für mehrere Objekte');
{
  const heute = '2026-12-23';
  const z = (name, tage) => ({ schluessel: name, art: 'rest', name, tage, von: tage[0], bis: tage.at(-1), an: true });
  const zeilen = [z('Restmüll', ['2027-01-05', '2027-01-19', '2027-02-02']), z('Papier', ['2027-01-12', '2027-02-09'])];
  /** Ersatz für die Datenbank: 35 Objekte, jedes zweite mit alter Wochen-Leistung, eines schon mit Restmüll-Terminen */
  const objektIds = Array.from({ length: 35 }, (_, i) => `o${i}`);
  const neueDb = () => {
    const tab = new Map();
    for (const [i, o] of objektIds.entries()) if (i % 2 === 0) tab.set(`w${i}`, zeile({ id: `w${i}`, property_id: o, name: 'Mülltonnen raus/rein', template_key: 'bins', cadence: 'weekly', weekdays: [i % 4 ? 2 : 5] }));
    tab.set('r3', zeile({ id: 'r3', property_id: 'o3', name: 'Restmüll', template_key: 'bins', due_dates: ['2026-12-21', '2027-01-08'], due_until: ['2026-12-22', '2027-01-09'] }));
    const db = {
      tab,
      schritte: 0,
      stoerung: () => null,
      async schritt(was, id, tun) {
        db.schritte++;
        const s = db.stoerung(was, id, db.schritte);
        if (s === 'vorher') throw new Error('keine Verbindung');
        tun();
        if (s === 'nachher') throw new Error('Antwort verloren');
      },
      createServices: (rows) =>
        db.schritt('neu', rows[0].property_id, () => {
          for (const r of rows) if (tab.has(r.id)) throw new Error('gibt es schon');
          for (const r of rows) tab.set(r.id, zeile({ ...r }));
        }),
      saveService: (e) => db.schritt('aendern', e.property_id, () => tab.set(e.id, { ...tab.get(e.id), ...F.turnusSpalten(e) })),
      setServiceActive: (id, active) => db.schritt('ende', tab.get(id).property_id, () => tab.set(id, { ...tab.get(id), active })),
      lesen: () => [...tab.values()].map(F.leistungLesen),
    };
    return db;
  };
  const ids = new Map();
  let laufend = 0;
  const lauf = (db, welche = objektIds, o = {}) =>
    P.planSpeichern({
      objektIds: welche,
      zeilen,
      wann: 'vortag',
      services: db.lesen(),
      heute,
      heuteGetan: new Set(),
      beenden: new Set(db.lesen().filter((s) => s.cadence === 'weekly' && s.active).map((s) => s.id)),
      antworten: {},
      neueId: (p, k) => ids.get(p + k) ?? (ids.set(p + k, `n${laufend++}`), ids.get(p + k)),
      data: db,
      ...o,
    });
  /** Endstand ohne Kennungen */
  const bild = (db) => objektIds.map((o) => db.lesen().filter((s) => s.property_id === o).map((s) => [s.name, s.active, s.cadence, s.due_dates, s.due_until]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

  const gut = neueDb();
  const stand = [];
  t('alle Objekte fertig', await lauf(gut, objektIds, { fortschritt: (n) => stand.push(n) }), { fertig: objektIds, offen: [], grund: null, geaendert: ['r3'] });
  t('Fortschritt zählt Objekte', [stand.length, stand.at(-1)], [35, 35]);
  const soll = bild(gut);
  t('je Objekt eine Leistung je Tonne', soll.every((l) => l.filter((s) => s[2] === 'dates' && s[1]).length === 2), true);
  t('neue Leistung: Tage und Abfuhr', soll[1][1], ['Restmüll', true, 'dates', ['2027-01-04', '2027-01-18', '2027-02-01'], ['2027-01-05', '2027-01-19', '2027-02-02']]);
  t('vorhandene Leistung behält Kennung und Vergangenes', [gut.tab.get('r3').due_dates, bild(gut)[3].length], [['2026-12-21', '2027-01-04', '2027-01-18', '2027-02-01'], 2]);
  t('alte Leistungen beendet', gut.lesen().filter((s) => s.cadence === 'weekly' && s.active).length, 0);
  t('noch einmal derselbe Plan: ändert nichts', (await lauf(gut), bild(gut)), soll);

  t('ohne Antwort „beenden“ bleibt die alte Leistung', await (async () => {
    const db = neueDb();
    await lauf(db, ['o0'], { beenden: new Set() });
    return db.tab.get('w0').active;
  })(), true);

  // Abbruch an jeder einzelnen Stelle, vor oder nach dem Speichern: Bericht stimmt, zweiter Versuch ergibt genau denselben Endstand
  const schritte = await (async () => {
    const db = neueDb();
    await lauf(db);
    return db.schritte;
  })();
  let bericht = 0;
  let luecke = 0;
  let gleich = 0;
  for (let k = 1; k <= schritte; k++)
    for (const art of ['vorher', 'nachher']) {
      ids.clear();
      const db = neueDb();
      db.stoerung = (_w, _i, n) => (n === k ? art : n > k ? 'vorher' : null);
      const r = await lauf(db);
      const jetzt = bild(db);
      // „fertig“ heißt wirklich fertig, und nichts ist verschwunden
      if (r.fertig.every((o) => JSON.stringify(jetzt[objektIds.indexOf(o)]) === JSON.stringify(soll[objektIds.indexOf(o)])) && r.fertig.length + r.offen.length === 35 && r.offen.length > 0 && r.grund) bericht++;
      if (jetzt.every((l, i) => i % 2 || l.some((s) => s[1]))) luecke++;
      db.stoerung = () => null;
      const r2 = await lauf(db, r.offen);
      if (!r2.offen.length && JSON.stringify(bild(db)) === JSON.stringify(soll)) gleich++;
    }
  t(`Abbruch an allen ${schritte} Stellen: Bericht stimmt`, bericht, 2 * schritte);
  t('nach einem Abbruch hat kein Objekt eine Lücke', luecke, 2 * schritte);
  t('zweiter Versuch: nichts doppelt, nichts vergessen', gleich, 2 * schritte);

  // hakt es nur bei einem Objekt, kommen die anderen trotzdem dran
  ids.clear();
  const eines = neueDb();
  eines.stoerung = (_w, o) => (o === 'o5' ? 'vorher' : null);
  const r = await lauf(eines);
  t('ein Objekt klappt nicht: nur dieses bleibt offen', [r.offen, r.fertig.length, r.grund], [['o5'], 34, 'keine Verbindung']);
  // Verbindung weg: nicht 35-mal vergeblich versuchen
  const weg = neueDb();
  weg.stoerung = () => 'vorher';
  const r3 = await lauf(weg);
  t('Verbindung weg: nach zwei Fehlern Schluss', [weg.schritte, r3.offen.length, r3.fertig.length], [2, 35, 0]);

  // Frage nach alten Leistungen: je Name und Rhythmus einmal
  const g = P.alteGruppen(objektIds, neueDb().lesen(), zeilen);
  t('alte Leistungen: eine Frage je Rhythmus', g.map((x) => [x.name, x.turnus, x.liste.length]), [['Mülltonnen raus/rein', 'Jeden Freitag', 9], ['Mülltonnen raus/rein', 'Jeden Dienstag', 9]]);
  t('nur gewählte Objekte werden gefragt', P.alteGruppen(['o1', 'o2'], neueDb().lesen(), zeilen).map((x) => x.liste.length), [1]);

  // Dieselbe Tonne unter anderem Namen: „Restmüll“ läuft, die neue Datei sagt „Restabfalltonne(14tgl.)“
  const neueNamen = [z('Restabfalltonne(14tgl.)', zeilen[0].tage), { ...z('Papier', zeilen[1].tage), art: 'papier' }];
  const frage = (antwort, services = neueDb().lesen(), ids = objektIds) => P.gleicheAnObjekten(ids, services, neueNamen, antwort);
  const KEY = 'Restabfalltonne(14tgl.)|restmüll';
  t('gefragt wird einmal, mit den Objekten dazu', frage({}).fragen.map(({ key, neu, da, objekte }) => ({ key, neu, da, objekte })), [{ key: KEY, neu: 'Restabfalltonne(14tgl.)', da: 'Restmüll', objekte: ['o3'] }]);
  const mitAntwort = async (a) => {
    ids.clear();
    const db = neueDb();
    await lauf(db, ['o3'], { zeilen: neueNamen, antworten: { [KEY]: a } });
    return db.lesen().filter((s) => s.property_id === 'o3').map((s) => [s.name, s.due_until]);
  };
  t('Ja: vorhandene Leistung bekommt die Termine und behält ihren Namen', await mitAntwort(true), [['Restmüll', ['2026-12-22', ...zeilen[0].tage]], ['Papier', zeilen[1].tage]]);
  t('Nein: beide laufen', await mitAntwort(false), [['Restmüll', ['2026-12-22', '2027-01-09']], ['Restabfalltonne(14tgl.)', zeilen[0].tage], ['Papier', zeilen[1].tage]]);
  t('nach „Ja“ steht sie bei „bekommen die neuen Termine“', frage({ [KEY]: true }).bekommen, ['Restmüll']);
  t('eigener Name mit erkennbarer Art wird auch gefragt', P.gleicheAnObjekten(['o3'], neueDb().lesen(), [{ ...z('Restabfall', ['2027-01-05']), art: 'sonst' }], {}).fragen.length, 1);
  t('unklare Art: keine Frage', P.gleicheAnObjekten(['o3'], neueDb().lesen(), [{ ...z('Tonne hinten', ['2027-01-05']), art: 'sonst' }], {}).fragen, []);
  t('auch eine Leistung ohne Vorlage zählt', P.gleicheAnObjekten(['x'], [F.leistungLesen(zeile({ property_id: 'x', name: 'Restmüll', template_key: null, due_dates: ['2027-01-05'], due_until: ['2027-01-05'] }))], zeilen, {}).bekommen, ['Restmüll']);
  t('kyrillische Namen bleiben verschieden', P.abfuhrAuftraege({ zeilen: [z('Смесени отпадъци', ['2027-01-05']), z('Хартия', ['2027-01-06'])], wann: 'tag', services: [], propertyId: 'p', heute, heuteGetan: new Set(), antworten: {}, neueId: (k) => k }).map((a) => a.zeile.name), ['Смесени отпадъци', 'Хартия']);

  // Ort aus der Adresse
  t('Ort aus der Adresse', ['Lindenstraße 12, 80331 München', 'Hauptplatz 1, A-1010 Wien', '80331 München, Lindenstr. 12', 'Lindenstraße 12 43001 Musterdorf a. Beispielsee', 'ul. Długa 3, 00-001 Warszawa', 'Storgatan 1, 123 45 Stockholm', 'Damrak 1, 1012 AB Amsterdam', 'Via Roma 1, 20121 Milano (MI)', '1200 Main Street, Springfield, IL 62701', '10 Downing Street, London SW1A 2AA', 'Lindenstraße 12', '', null].map(O.ortVon), ['München', 'Wien', 'München', 'Musterdorf a. Beispielsee', 'Warszawa', 'Stockholm', 'Amsterdam', 'Milano (MI)', null, null, null, null, null]);
  const p = (name, address) => ({ name, address });
  t('nach Ort geordnet, ohne Ort am Ende', O.nachOrt([p('C', 'x'), p('B', 'Weg 1, 43001 Musterdorf'), p('Z', 'Weg 2, 43002 Bad Beispielbach'), p('A', 'Weg 3, 43001 MUSTERDORF')]).map((x) => [x.ort, x.objekte.map((o) => o.name)]), [['Bad Beispielbach', ['Z']], ['Musterdorf', ['A', 'B']], [null, ['C']]]);
  t('Suche: Wörter in Name, Adresse, Auftraggeber', [O.trifft({ name: 'WEG Süd', address: 'Weg 1, 43001 Musterdorf', customer_name: 'Müller' }, 'musterdorf muller'), O.trifft({ name: 'WEG Süd', address: '', customer_name: null }, 'nord'), O.trifft({ name: 'A', address: '', customer_name: null }, ' ')], [true, false, true]);
}

console.log('[8] Wann rausstellen? Vorauswahl und Warnung');
{
  const heute = '2026-12-23';
  const alle = (ab, n, w = 28) => Array.from({ length: n }, (_, i) => T.addDays(ab, w * i));
  const z = (name, art, tage) => ({ schluessel: name, art, name, tage, von: tage[0], bis: tage.at(-1), an: true });
  // Restmüll immer am Dienstag, Papier 13-mal am Montag
  const datei = [z('Restmüll', 'rest', alle('2027-01-05', 26, 14)), z('Papier', 'papier', alle('2027-01-11', 13))];
  const gespeichert = (wann, pid = 'p', zeilen = datei, extra = {}) =>
    P.abfuhrAuftraege({ zeilen, wann, services: [], propertyId: pid, heute, neueId: (k) => `${pid}-${k}`, antworten: {}, heuteGetan: new Set() }).map((a) => F.leistungLesen(zeile({ ...a.zeile, property_id: pid, ...extra })));
  const vorauswahl = (services, pid, gemerkt = null, tag = heute) => K.rausstellenVon(P.tonnenTermine(services, pid), tag, P.tonnenTermine(services), gemerkt);

  for (const w of K.RAUSSTELLEN) t(`zweites Einlesen: ${w} bleibt vorgewählt`, vorauswahl(gespeichert(w), 'p'), w);
  t('neues Objekt: so wie im übrigen Betrieb', [vorauswahl(gespeichert('arbeitstag'), 'q'), vorauswahl(gespeichert('tag'), undefined)], ['arbeitstag', 'tag']);
  const nurDienstag = [datei[0]];
  t('Objekt ohne Montagsabfuhr: der übrige Betrieb entscheidet', vorauswahl([...gespeichert('arbeitstag', 'q', nurDienstag), ...gespeichert('arbeitstag')], 'q'), 'arbeitstag');
  t('das eigene Objekt zählt mehr als der Betrieb', vorauswahl([...gespeichert('vortag', 'q'), ...gespeichert('arbeitstag'), ...gespeichert('arbeitstag', 'r')], 'q'), 'vortag');
  t('nirgends eine Montagsabfuhr: zuletzt gewählt, sonst am Tag davor', ['arbeitstag', 'vortag', null].map((g) => vorauswahl(gespeichert('arbeitstag', 'q', nurDienstag), 'q', g)), ['arbeitstag', 'vortag', 'vortag']);
  t('zuletzt gewählt zählt nicht gegen die Termine', [vorauswahl(gespeichert('arbeitstag'), 'p', 'tag'), vorauswahl(gespeichert('tag', 'q', nurDienstag), 'q', 'vortag'), vorauswahl(gespeichert('vortag', 'q', nurDienstag), 'q', 'tag')], ['arbeitstag', 'tag', 'vortag']);
  t('noch gar keine Tonne', [vorauswahl([], 'p'), vorauswahl([], undefined, 'arbeitstag')], ['vortag', 'arbeitstag']);
  t('im Jänner danach: der abgelaufene Plan zeigt es noch', vorauswahl(gespeichert('arbeitstag'), 'p', null, '2028-01-10'), 'arbeitstag');
  t('Beendetes und Leistungen ohne Tonne zählen nicht', [vorauswahl(gespeichert('arbeitstag').map((s) => ({ ...s, active: false })), 'p'), vorauswahl(gespeichert('tag', 'p', datei.map((x) => ({ ...x, name: `Reinigung ${x.name === 'Papier' ? 1 : 2}` })), { template_key: null }), 'p')], ['vortag', 'vortag']);
  t('ohne Browserspeicher kein Absturz', [F.gemerktesRausstellen(), F.rausstellenMerken('tag')], [null, undefined]);
  {
    const m = new Map();
    globalThis.localStorage = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
    F.rausstellenMerken('arbeitstag');
    const gelesen = F.gemerktesRausstellen();
    m.set([...m.keys()][0], 'unsinn');
    t('gemerkt und gelesen, Unbekanntes zählt nicht', [gelesen, F.gemerktesRausstellen()], ['arbeitstag', null]);
    delete globalThis.localStorage;
  }

  const warnung = (services, wann, o = {}) => P.andereTage({ objektIds: ['p'], services, zeilen: datei, wann, heute, heuteGetan: new Set(), antworten: {}, ...o });
  const bleibt = (services, objektIds, gemerkt = null) => P.bleibtBei({ objektIds, services, zeilen: datei, wann: 'vortag', heute, heuteGetan: new Set(), antworten: {} }, gemerkt)?.wann ?? null;
  t('dieselbe Einstellung: keine Warnung', K.RAUSSTELLEN.map((w) => warnung(gespeichert(w), w)), [[], [], []]);
  t('Arbeitstag → Tag davor: alle 13 Papier-Termine rücken von Freitag auf Sonntag', warnung(gespeichert('arbeitstag'), 'vortag'), [{ name: 'Papier', n: 13, abfuhr: '2027-01-11', bisher: '2027-01-08', jetzt: '2027-01-10' }]);
  t('dazu die Einstellung, bei der alles bleibt', [bleibt(gespeichert('arbeitstag'), ['p']), bleibt(gespeichert('tag'), ['p']), bleibt([...gespeichert('arbeitstag'), ...gespeichert('arbeitstag', 'q', nurDienstag)], ['q', 'p'])], ['arbeitstag', 'tag', 'arbeitstag']);
  t('Objekte verschieden eingestellt: kein Rat, der nicht stimmt', bleibt([...gespeichert('vortag'), ...gespeichert('arbeitstag', 'q')], ['p', 'q']), null);
  t('zwei Objekte: eine Zeile je Tonne', warnung([...gespeichert('arbeitstag'), ...gespeichert('arbeitstag', 'q')], 'vortag', { objektIds: ['p', 'q'] }).map((x) => [x.name, x.n]), [['Papier', 26]]);
  t('auf „am Abfuhrtag“: jede Tonne', warnung(gespeichert('arbeitstag'), 'tag').map((x) => [x.name, x.n]), [['Restmüll', 26], ['Papier', 13]]);
  t('neue Tonne und nicht angekreuzte: keine Warnung', [warnung([], 'vortag'), warnung(gespeichert('arbeitstag'), 'vortag', { zeilen: datei.map((x) => ({ ...x, an: false })) })], [[], []]);
  t('ein von Hand verschobener Tag bleibt: keine Warnung', (() => {
    const s = gespeichert('arbeitstag');
    const l = K.rausVerschieben(F.listeVon(s[1]), '2027-01-08', -1, heute);
    return warnung([s[0], { ...s[1], ...F.alsSpalten(l) }], 'arbeitstag');
  })(), []);
  t('Warnung = was gespeichert wird', (() => {
    const s = gespeichert('arbeitstag');
    const [, papier] = P.abfuhrAuftraege({ zeilen: datei, wann: 'vortag', services: s, propertyId: 'p', heute, neueId: (k) => k, antworten: {}, heuteGetan: new Set() });
    return papier.eingabe.due_dates[0];
  })(), '2027-01-10');

  // keine Tonne: „rausstellen“ und „Abfuhr“ passen nicht
  t('Tonne erkannt an Vorlage oder Name', [['bins', 'x'], [null, 'Restmüll'], [null, 'Treppenhausreinigung'], ['stairs', 'Treppenhaus']].map(([template_key, name]) => F.istTonne({ template_key, name })), [true, true, false, false]);
  t('Zusatz zum Termin', [T.terminZusatz('2027-01-11', '2027-01-08', true), T.terminZusatz('2027-01-11', '2027-01-11', true), T.terminZusatz('2027-01-11', '2027-01-08', false), T.terminZusatz('2027-01-11', '2027-01-11', false)], ['rausstellen, Abfuhr Mo 11.01.', 'Abfuhr heute', 'zu tun, Termin Mo 11.01.', 'Termin heute']);
}

console.log('[9] Texte');
{
  const DE = Object.assign({}, ...['od', 'od-pages'].map((d) => Object.fromEntries([...readFileSync(path.join(S, 'i18n/de', `${d}.ts`), 'utf8').matchAll(/^  '([^']+)':/gm)].map((m) => [m[1], 1]))));
  const SCHLUESSEL = Object.keys(DE).filter((k) => /^od\.pages\.(TerminKalender|AbfuhrEinlesen|Feiertage)\.|^od\.turnus\.(festeTermine|nochTermine|keineTermineMehr|abfuhrHeute|rausAbfuhr|zuTunTermin|terminHeute)$/.test(k));
  t('Texte gefunden', SCHLUESSEL.length, 114);
  t('de: Rhythmus', T.cadenceText(H.alsTurnus(F.leistungLesen(zeile({ due_dates: [], due_until: [] })))), 'Feste Termine');
  for (const s of I.SPRACHEN.filter((x) => x !== 'de')) {
    const tab = Object.assign({}, ...['od', 'od-pages'].map((d) => JSON.parse(readFileSync(path.join(S, 'i18n', s, `${d}.json`), 'utf8'))));
    // Namen der Tonnen zum Antippen müssen als ihre Art erkannt werden, sonst fehlt nächstes Jahr die Frage „dieselbe Tonne?“
    for (const [k, art] of [['Rest', 'rest'], ['Bio', 'bio'], ['Papier', 'papier'], ['Verpackung', 'verpackung'], ['Glas', 'glas']]) t(`${s}: Tonne ${k}`, [tab[`od.pages.AbfuhrEinlesen.tonne${k}`], K.tonnenart(tab[`od.pages.AbfuhrEinlesen.tonne${k}`])].at(-1), art);
    for (const k of SCHLUESSEL) t(`${s}: ${k}`, typeof tab[k] === 'string' && tab[k].length > 2, true);
  }
  const quelle = readFileSync(path.join(S, 'objektdex/pages/Leistungen.tsx'), 'utf8');
  const seite = readFileSync(path.join(S, 'objektdex/pages/PropertyDetail.tsx'), 'utf8');
  t('anderer Rhythmus löscht künftige Termine nie ohne Rückfrage', /if \(weg && !window\.confirm\([^\n]+\) return;\s*setBusy\(true\);/.test(seite), true);
  t('Sammel-Anlage ohne feste Termine', /filter\(\(c\): c is CadenceZeile => c !== 'dates'\)/.test(quelle), true);
}

{
  const heute = '2026-12-24';
  for (const [abfuhr, raus] of [
    ['2027-01-04', '2026-12-31'], // Neujahr ist Freitag
    ['2027-01-02', '2026-12-31'],
    ['2026-12-28', '2026-12-24'], // Weihnachtstag ist Freitag
    ['2026-12-26', '2026-12-24'],
    ['2027-01-05', '2027-01-04'],
    ['2027-12-27', '2027-12-24'],
    ['2028-01-03', '2027-12-31'],
    ['2029-01-02', '2028-12-29'], // Neujahr ist Montag
    ['2029-12-26', '2029-12-24'], // Weihnachtstag ist Dienstag
  ])
    t(`letzter Arbeitstag vor ${abfuhr}`, K.rausstellTag(abfuhr, 'arbeitstag'), raus);
  t('„am Tag davor“ und „am Abfuhrtag“ bleiben wörtlich', ['vortag', 'tag'].map((r) => K.rausstellTag('2027-01-02', r)), ['2027-01-01', '2027-01-02']);

  // so gespeichert, bevor die beiden Tage ausgenommen waren
  const s = { id: 's', property_id: 'p', name: 'Restmüll', template_key: 'bins', cadence: 'dates', active: true, weekdays: [], month_day: null, start_on: '2026-01-01', sort: 0, notes: null, due_dates: ['2026-12-25', '2027-01-01', '2027-01-15'], due_until: ['2026-12-28', '2027-01-04', '2027-01-18'] };
  const alt = F.listeVon(s);
  t('frühere Termine: die Einstellung wird erkannt', [K.rausstellenVon(alt, heute), K.rausstellenVon(P.tonnenTermine([s], 'p'), heute)], ['arbeitstag', 'arbeitstag']);
  const tage = K.abfuhrTage(alt);
  t('Leistung geöffnet und anderen Tag gewählt: der 01.01. bleibt stehen', F.tageSetzen(alt, [...tage, '2027-02-01'], 'arbeitstag', heute).dueDates, ['2026-12-25', '2027-01-01', '2027-01-15', '2027-01-29']);
  const zeile = { schluessel: 'r', art: 'rest', tage: ['2027-01-04', '2027-01-18'], von: '2027-01-04', bis: '2027-12-20', an: true, name: 'Restmüll' };
  const plan = { zeilen: [zeile], wann: 'arbeitstag', services: [s], heute, antworten: {}, heuteGetan: new Set() };
  const neu = P.abfuhrAuftraege({ ...plan, propertyId: 'p', neueId: () => 'n' })[0].eingabe;
  t('neu eingelesen: 04.01. am Donnerstag davor, der 28.12. steht nicht in der Datei und bleibt', [neu.due_dates, neu.due_until], [['2026-12-25', '2026-12-31', '2027-01-15'], ['2026-12-28', '2027-01-04', '2027-01-18']]);
  t('… und die Warnung nennt genau diesen Tag', P.andereTage({ ...plan, objektIds: ['p'] }), [{ name: 'Restmüll', n: 1, abfuhr: '2027-01-04', bisher: '2027-01-01', jetzt: '2026-12-31' }]);
  const hand = { ...s, due_dates: ['2026-12-30', '2027-01-15'], due_until: ['2027-01-04', '2027-01-18'] };
  t('von Hand auf Mittwoch verschoben: bleibt', P.abfuhrAuftraege({ ...plan, services: [hand], propertyId: 'p', neueId: () => 'n' })[0].eingabe.due_dates, ['2026-12-30', '2027-01-15']);
  const texte = readFileSync(path.join(S, 'i18n/de/od-pages.ts'), 'utf8');
  t('der Hinweis nennt beide Tage', (texte.match(/außer am 25\. Dezember und an Neujahr\. Andere Feiertage rechnet die App nicht ein\./g) ?? []).length, 2);
}

console.log('[11] Feiertage');
{
  const heute = '2026-12-24';
  // Nordrhein-Westfalen: Fronleichnam 27.05.2027 und Allerheiligen 01.11.2027 frei, in Hamburg nicht
  const NW = 'DE-NW';
  const HH = 'DE-HH';
  const P1 = '11111111-0000-4000-8000-000000000001';
  const P2 = '22222222-0000-4000-8000-000000000002';
  const tage = ['2027-05-18', '2027-05-28', '2027-06-07', '2027-11-02'];
  const zeilen = [{ schluessel: 'r', art: 'rest', tage, von: '2027-01-01', bis: '2027-12-31', an: true, name: 'Restmüll' }];
  const plan = (o = {}) => ({ zeilen, wann: 'arbeitstag', services: [], heute, antworten: {}, heuteGetan: new Set(), ...o });
  const raus = (pid, o) => P.abfuhrAuftraege({ ...plan(o), propertyId: pid, neueId: (k) => k }).map((a) => (a.art === 'neu' ? a.zeile : a.eingabe).due_dates)[0];
  const ohne = ['2027-05-17', '2027-05-27', '2027-06-04', '2027-11-01'];
  const mitNW = ['2027-05-14', '2027-05-26', '2027-06-04', '2027-10-29'];
  const mitHH = ['2027-05-14', '2027-05-27', '2027-06-04', '2027-11-01'];
  const nw = W.mitVorgabe(W.LEERE_WAHL, NW);
  const beide = W.mitObjekten(nw, [P2], HH);
  t('nichts gewählt: wie bisher', [raus(P1), raus(P1, { feier: W.LEERE_WAHL, gebiet: null })], [ohne, ohne]);
  t('Vorgabe gilt für alle, ein Objekt mit eigener Wahl behält seine', [raus(P1, { feier: beide }), raus(P2, { feier: beide })], [mitNW, mitHH]);
  t('hier für alle gewählten Objekte ausgesucht', [raus(P2, { feier: beide, gebiet: NW }), raus(P1, { feier: beide, gebiet: '' })], [mitNW, ohne]);
  t('Feiertage zählen nur beim letzten Arbeitstag', [raus(P1, { feier: nw, wann: 'vortag' })[1], raus(P1, { feier: nw, wann: 'tag' })[1]], ['2027-05-27', '2027-05-28']);

  const s = (id, pid, due, o = {}) => ({ id, org_id: 'o', property_id: pid, name: 'Restmüll', template_key: 'bins', cadence: 'dates', active: true, weekdays: [], month_day: null, start_on: '2026-01-01', end_on: null, sort: 0, notes: 'Hof', due_dates: due, due_until: tage, created_at: '', ...o });
  const da = [s('a', P1, ohne), s('b', P2, ohne)];
  t('neuer Plan mit anderen Feiertagen: die Warnung nennt, was rückt', P.andereTage({ ...plan({ services: da, feier: nw }), objektIds: [P1] }), [{ name: 'Restmüll', n: 3, abfuhr: '2027-05-18', bisher: '2027-05-17', jetzt: '2027-05-14' }]);
  t('… und welche Feiertage alles lassen, wie es ist', P.bleibtBei({ ...plan({ services: da, feier: nw }), objektIds: [P1] }, null, true), { wann: 'arbeitstag', gebiet: '' });
  t('… ohne Auswahl im Betrieb kein solcher Rat', P.bleibtBei({ ...plan({ services: da, feier: nw }), objektIds: [P1] }, null), null);
  const verschoben = [s('a', P1, ['2027-05-17', '2027-05-25', '2027-06-04', '2027-11-01'])];
  t('von Hand verschoben: bleibt, der Rest rückt', raus(P1, { services: verschoben, feier: nw }), ['2027-05-14', '2027-05-25', '2027-06-04', '2027-10-29']);

  // „Termine anpassen?“
  const tonnen = (l, ids = [P1, P2]) => P.tonnenAn(l, ids);
  t('nie gewählt: keine Frage', W.offeneFragen(tonnen(da), W.LEERE_WAHL, heute, new Set()), []);
  const fragen = W.offeneFragen(tonnen(da), beide, heute, new Set());
  t('Frage je Objekt mit dessen Feiertagen', fragen.map((f) => [f.service.id, f.tage.map((x) => x.jetzt)]), [['a', ['2027-05-14', '2027-05-26', '2027-10-29']], ['b', ['2027-05-14']]]);
  t('gleiche Tonne, gleicher Termin: eine Zeile mit der Zahl der Objekte', W.frageZeilen(fragen).map((x) => [x.abfuhr, x.n]), [['2027-05-18', 2], ['2027-05-28', 1], ['2027-11-02', 1]]);
  t('„So lassen“ gilt nur für genau diese Termine', W.offeneFragen(tonnen(da), beide, heute, new Set(), new Set(fragen[0].tage.map((x) => W.frageKey(fragen[0].service, x)))).map((f) => f.service.id), ['b']);
  t('keine Tonne, beendet oder anderes Objekt: nicht dabei', [tonnen([s('c', P1, ohne, { name: 'Treppenhaus', template_key: null }), s('d', P1, ohne, { active: false })]), tonnen(da, [P2]).map((x) => x.id)], [[], ['b']]);
  const gespeichert = [];
  const speicher = { saveService: async (x) => void gespeichert.push(x) };
  const inzwischen = [s('a', P1, ohne), s('b', P2, ['2027-05-13', '2027-05-27', '2027-06-04', '2027-11-01'])];
  await P.termineAnpassen(inzwischen, fragen, speicher);
  t('Ja: genau die gezeigten Termine, alles andere der Leistung bleibt; inzwischen Geändertes auch', gespeichert, [{ id: 'a', property_id: P1, name: 'Restmüll', cadence: 'dates', weekdays: [], month_day: null, start_on: '2026-01-01', notes: 'Hof', due_dates: mitNW, due_until: tage }]);
  gespeichert.length = 0;
  await P.termineAnpassen([s('a', P1, mitNW)], fragen, speicher);
  t('zweiter Versuch ändert nichts mehr', gespeichert, []);

  // Konto: dasselbe Feld wie die App, immer vom Stand auf dem Server aus
  const konto = (meta, { updateFehler = null, ohneNetz = false } = {}) => {
    const geschrieben = [];
    const sb = { auth: { getUser: async () => (ohneNetz ? { data: { user: null }, error: {} } : { data: { user: { user_metadata: meta } }, error: null }), updateUser: async (x) => (geschrieben.push(x), { data: {}, error: updateFehler }) } };
    return { d: supabaseData(sb, 'o'), geschrieben };
  };
  t('noch nie gewählt', await konto({}).d.feiertageLesen(), W.LEERE_WAHL);
  t('Wahl aus der App', await konto({ feiertage: beide }).d.feiertageLesen(), beide);
  t('Unbekanntes aus einer neueren Fassung zählt nicht', (await konto({ feiertage: { g: 'XX', v: ['YY', NW], o: { ZZ: ['1'] } } }).d.feiertageLesen()), { g: null, v: [NW], o: {} });
  t('nicht erreichbar: unbekannt, nicht leer', await konto({}, { ohneNetz: true }).d.feiertageLesen(), null);
  {
    const k = konto({ feiertage: beide, sprache: 'fr' });
    const neu = await k.d.feiertageAendern((w) => W.mitVorgabe(w, HH));
    t('ändern: die Wahl einzelner Objekte vom Handy bleibt, sonst wird nichts im Konto angefasst', [neu, k.geschrieben], [{ g: HH, v: [NW], o: { [HH]: ['22222222'] } }, [{ data: { feiertage: neu } }]]);
  }
  {
    const k = konto({ feiertage: beide }, { ohneNetz: true });
    t('nicht erreichbar: es wird nichts überschrieben, sondern gemeldet', [await k.d.feiertageAendern((w) => w).then(() => 'still', () => 'gemeldet'), k.geschrieben], ['gemeldet', []]);
    t('Speichern abgelehnt: gemeldet', await konto({}, { updateFehler: { message: 'x' } }).d.feiertageAendern((w) => w).then(() => 'still', (e) => /^Feiertage nicht gespeichert/.test(e.message)), true);
  }

  t('Auswahl nur für DE und AT, oder wenn schon gewählt wurde', [['DE', W.LEERE_WAHL], ['AT', W.LEERE_WAHL], ['CH', W.LEERE_WAHL], ['', W.LEERE_WAHL], ['CH', nw]].map(([l, w]) => W.feiertageMoeglich(l, w)), [true, true, false, false, true]);
  const einlesen = readFileSync(path.join(S, 'objektdex/pages/AbfuhrEinlesen.tsx'), 'utf8');
  const seite = readFileSync(path.join(S, 'objektdex/pages/PropertyDetail.tsx'), 'utf8');
  t('Wahl nicht ladbar: keine Auswahl', [/feiertageDa = !!feiertage && /.test(einlesen), /feiertageDa = !!ausKonto && /.test(seite)], [true, true]);
  t('die Wahl kommt vor den Terminen ins Konto', [einlesen.indexOf('mitObjekten(x, objektIds') < einlesen.indexOf('await planSpeichern('), seite.indexOf('mitObjekten(w, [propertyId]') < seite.indexOf('await data.saveService(')], [true, true]);

  if (process.env.OBJEKTDEX_REPO)
    for (const f of ['abfuhrkalender.ts', 'feiertage.ts', 'feiertagWahl.ts']) {
      const ohneImport = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n').replace(/^import type \{[^\n]*Service[^\n]*$/m, '');
      t(`${f} gleich wie in der App`, ohneImport(path.join(S, 'objektdex', f)) === ohneImport(path.join(process.env.OBJEKTDEX_REPO, 'mobile/src/lib', f)), true);
    }
}

console.log(`${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
