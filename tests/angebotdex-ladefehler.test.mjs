// AngebotDex (25.12.2026): Ein Ladefehler heißt nicht „nichts offen“, „keine Termine“ oder „0 h“.
//   [1] Antworten der Kunden, Merker, Termine, Sollzeiten, Erinnerungen: Tabelle fehlt = leer, Störung = Fehler
//   [2] Nachfassen: ohne Merker oder Kundenantworten keine Liste
//   [3] Seiten: kein stiller Ersatzwert mehr; Zeiten nie unter dem falschen Monat; Ausstellen erst mit dem Angebot
//   Aufruf:  node tests/angebotdex-ladefehler.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const NETZ = { message: 'TypeError: Failed to fetch' };
const UEBERLASTET = { code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.' };
const FEHLT = { code: 'PGRST205', message: "Could not find the table 'public.x' in the schema cache" };
/** Beantwortet jede Abfrage, egal wie sie zusammengesetzt ist, mit derselben Antwort. */
const server = (antwort) => {
  const kette = new Proxy({}, { get: (_, name) => (name === 'then' ? (ja, nein) => Promise.resolve(antwort).then(ja, nein) : () => kette) });
  return { from: () => kette, rpc: () => kette };
};
const ergebnis = async (f) => {
  try {
    return { wert: await f() };
  } catch (e) {
    return { fehler: e };
  }
};
const still = async (f) => {
  const alt = console.error;
  console.error = () => {};
  try {
    return await f();
  } finally {
    console.error = alt;
  }
};

console.log('[1] Abfragen');
const { supabaseGeld } = await lade('src/installateurdex/geld/api.ts');
const { supabasePlanung, NichtEingerichtet } = await lade('src/installateurdex/planung/data.ts');
const { supabaseData } = await lade('src/installateurdex/data.ts');
const tag = new Date(2026, 11, 1);
const wege = [
  ['Antworten der Kunden', (a) => supabaseGeld(server(a)).quoteLinks(), null],
  ['Merker zum Nachfassen', (a) => supabaseGeld(server(a)).followUpMarks(), null],
  ['Sollzeiten', (a) => supabasePlanung(server(a)).timeTargets(), null],
  ['Verschickte Erinnerungen', (a) => supabaseData(server(a)).reminders(10), []],
];
for (const [name, f, leer] of wege) {
  check(`${name}: Tabelle fehlt noch → wie bisher ohne`, JSON.stringify((await still(() => ergebnis(() => f({ data: null, error: FEHLT })))).wert) === JSON.stringify(leer));
  for (const [art, error] of [['keine Verbindung', NETZ], ['Server überlastet', UEBERLASTET]]) {
    const r = await still(() => ergebnis(() => f({ data: null, error })));
    check(`${name}: ${art} → Fehler`, r.fehler instanceof Error && /konnte/.test(r.fehler.message), r.wert ?? r.fehler?.message);
  }
}
{
  const unterschrift = (a) => ergebnis(() => supabaseGeld(server(a)).quoteSignature('q1'));
  check('Unterschrift: keine da → nichts, Störung → Fehler', (await unterschrift({ data: null, error: null })).wert === null && /^Unterschrift konnte nicht/.test((await unterschrift({ data: null, error: NETZ })).fehler?.message ?? ''));
  const termine = (error) => still(() => ergebnis(() => supabasePlanung(server({ data: null, error })).appointments(tag, tag)));
  const zeiten = (error) => still(() => ergebnis(() => supabasePlanung(server({ data: null, error })).timeEntries(tag, tag)));
  for (const [name, f] of [['Termine', termine], ['Zeiten', zeiten]]) {
    check(`${name}: „noch nicht eingerichtet“ und Störung lassen sich unterscheiden`, (await f(FEHLT)).fehler instanceof NichtEingerichtet && !((await f(NETZ)).fehler instanceof NichtEingerichtet) && !((await f(UEBERLASTET)).fehler instanceof NichtEingerichtet) && (await f(NETZ)).fehler instanceof Error);
  }
}

console.log('[2] Nachfassen');
const { loadNachfassDaten } = await lade('src/installateurdex/geld/nachfassDaten.ts');
const { followUps } = await lade('src/installateurdex/geld/nachfassLogik.ts');
const { localDay } = await lade('src/installateurdex/geld/util.ts');
{
  const vor20 = localDay(new Date(Date.now() - 20 * 86_400_000));
  const angebot = { id: 'q1', kind: 'quote', status: 'issued', number: 'AN-1', issuedAt: vor20, createdAt: `${vor20}T08:00:00Z`, netCents: 1000, vatCents: 200, grossCents: 1200, data: { recipient: { name: 'Muster', private: true }, lines: [] } };
  const nein = () => Promise.reject(new Error('konnte nicht geladen werden'));
  const geld = (x) => ({ invoices: async () => [angebot], followUpMarks: async () => ({}), quoteLinks: async () => ({}), ...x });
  const faellig = async (g) => {
    const d = await loadNachfassDaten(g);
    return followUps(d.all, d.marks ?? {}, localDay(), 7).due.length;
  };
  check('seit 20 Tagen offen: fällig', (await faellig(geld({}))) === 1);
  check('online angenommen: nicht fällig', (await faellig(geld({ quoteLinks: async () => ({ q1: { views: 1, decision: 'accepted', decidedDay: localDay() } }) }))) === 0);
  check('Kundenantworten nicht geladen: Fehler statt „jetzt nachfassen“', !!(await ergebnis(() => faellig(geld({ quoteLinks: nein })))).fehler);
  check('Merker nicht geladen: Fehler statt „jetzt nachfassen“', !!(await ergebnis(() => faellig(geld({ followUpMarks: nein })))).fehler);
  check('Tabelle der Merker fehlt: Liste ohne Merker wie bisher', (await loadNachfassDaten(geld({ followUpMarks: async () => null, quoteLinks: async () => null }))).marks === null);
}

console.log('[3] Seiten');
{
  const S = (f) => quelle(`src/installateurdex/${f}`);
  const start = S('pages/Start.tsx');
  const online = S('geld/AngebotOnline.tsx');
  const zeiten = S('planung/Zeiten.tsx');
  const cockpit = S('auswertung/Cockpit.tsx');
  const beleg = S('geld/Beleg.tsx');
  for (const [name, t] of [['Start', start], ['Angebot online', online], ['Zeiten', zeiten], ['Nachfass-Daten', S('geld/nachfassDaten.ts')]]) {
    check(`${name}: kein Ersatzwert nach einem Ladefehler`, !/\.catch\(\(\) => (null|\[\])/.test(t));
  }
  check('Plantafel: Anfragen fehlen nicht still im Termin-Dialog', S('planung/Plantafel.tsx').includes('      ext.planung.openRequests(),\n'));
  check('Start: „✓ Heute ist nichts offen“ nur, wenn auch die Angebote geladen sind', start.includes("{nachfass.error && !nachfass.data ? 'Sonst ist heute nichts offen:' : '✓ Heute ist nichts offen —'}") && start.includes('Ob Angebote zum Nachfassen fällig sind, konnte nicht geladen werden.'));
  check('Angebot online: Störung steht da, auch ohne bekannten Stand', online.includes('Ob der Kunde schon online geantwortet hat, ist gerade nicht bekannt.') && online.includes('setFehler(errText(e));'));
  const filter = /const all = \(entries\.data \?\? \[\]\)\.filter\((\(e\) => .+)\);\n/.exec(zeiten)?.[1];
  const imMonat = filter ? new Function('month', 'monthEnd', `return ${filter}`)(new Date(2026, 11, 1), new Date(2027, 0, 1)) : null;
  const am = (...t) => ({ started_at: new Date(...t).toISOString() });
  check('Zeiten: nur Einträge des gewählten Monats, auf die Minute genau', !!imMonat && imMonat(am(2026, 11, 1, 0, 0)) && imMonat(am(2026, 11, 31, 23, 59)) && !imMonat(am(2026, 10, 30, 23, 59)) && !imMonat(am(2027, 0, 1, 0, 0)));
  check('Zeiten: Datei und Ausdruck erst, wenn der Monat geladen ist', zeiten.includes('disabled={entries.loading || !!entries.error || shown.length === 0}') && /if \(entries\.error\) throw new Error\(entries\.error\);\n\s+if \(entries\.loading\) throw/.test(zeiten));
  check('Auslastung: Was ausfällt, steht beim Namen und als „—“', cockpit.includes("Gerade nicht geladen: {d.stoerung.join(', ')}.") && cockpit.includes("(ohneIst ? '—' : hours(l.ist))") && cockpit.includes("(stoerung.includes('Plantafel') ? '—' : hours(l.planned))"));
  check('Rechnungen: Nach einem Ladefehler zählt der Zeitraum davor nicht mit', S('geld/Rechnungen.tsx').includes("ranged.error ? null : ranged.data"));
  check('Ausstellen: ohne das Angebot kein Beleg', /angebotZu\(org\.id, draft\)\.catch\(\(\) => undefined\);[\s\S]{0,220}if \(a === undefined\) \{[\s\S]{0,420}return;\n\s+\}\n\s+setAngebot\(a\);/.test(beleg));
}

ende();
