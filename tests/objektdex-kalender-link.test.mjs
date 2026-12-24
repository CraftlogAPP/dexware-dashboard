// ObjektDex Kalender-Link (App ab 1.1.12) und Feiertage im Dashboard (24.12.2026): Wer hier ein anderes Bundesland wählt, stellt auch
// die Links um. Sonst nähme die App für neue Termine aus dem Link weiter die alten Feiertage.
//   [1] Umgestellt wird je Leistung, nur wo sich die Wahl geändert hat
//   [2] Geschrieben wird nur `groups`, und nur, wenn die App den Link inzwischen nicht angefasst hat; sonst neu lesen
//   [3] Fehlt die Tabelle, hakt das Netz oder kommt keine Antwort: Die Wahl ist trotzdem gespeichert
//   [4] „Wann rausstellen?“: genauso, je Leistung. Einer Tonne ohne Montagsabfuhr sieht man die Wahl nicht an, darum steht sie am Link
//   [5] Formular: zeigt bei solchen Tonnen die Wahl vom Link und gibt eine neue auch dann weiter, wenn sich kein Termin ändert
//   node tests/objektdex-kalender-link.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';
// Mit der App vergleichen: OBJEKTDEX_LINK_REPO=<Arbeitskopie> (tests/objektdex-kalender-ende.test.mjs [5])

globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { supabaseData } = await lade('src/objektdex/data.ts');
const W = await lade('src/objektdex/feiertagWahl.ts');
const K = await lade('src/objektdex/kalenderLink.ts');
const P = await lade('src/objektdex/abfuhrPlan.ts');
const gleich = (name, ist, soll) => check(name, JSON.stringify(ist) === JSON.stringify(soll), `ist ${JSON.stringify(ist)}, soll ${JSON.stringify(soll)}`);
const [P1, P2] = ['11111111-0000-4000-8000-000000000001', '22222222-0000-4000-8000-000000000002'];
const [BY, BE, HH] = ['DE-BY-MH', 'DE-BE', 'DE-HH'];

/** Konto, Leistungen und Links wie auf dem Server. `stoerung(aktion, nr)` läuft vor jeder Antwort zu waste_link */
const zeile = (id, property_id, o = {}) => ({ id, property_id, active: true, replaced_by: null, cadence: 'dates', ...o });
function server({ feiertage, links, stoerung = () => null, leistungen = [zeile('s1', P1), zeile('s2', P2), zeile('s3', P1)] }) {
  const meta = { feiertage };
  const protokoll = [];
  let nr = 0;
  const abfrage = (tabelle) => {
    const f = [];
    let neu = null;
    let von = 0;
    const q = {
      select: (sp) => (protokoll.push([tabelle, neu ? 'zurueck' : 'lesen', sp]), q),
      update: (x) => ((neu = x), protokoll.push([tabelle, 'schreiben', Object.keys(x)]), q),
      eq: (c, v) => (f.push([c, v]), q),
      order: () => q,
      limit: () => q,
      range: (a) => ((von = a), q),
      then(res, rej) {
        if (tabelle === 'service') return res({ data: von ? [] : leistungen, error: null });
        const s = stoerung(neu ? 'schreiben' : 'lesen', ++nr);
        if (s === 'haengt') return;
        if (s === 'absturz') return rej(new Error('Failed to fetch'));
        if (s) return res({ data: null, error: s });
        const da = links.filter((l) => f.every(([c, v]) => l[c] === v));
        if (neu) for (const l of da) Object.assign(l, structuredClone(neu));
        res({ data: structuredClone(da), error: null });
      },
    };
    return q;
  };
  const sb = { from: abfrage, auth: { getUser: async () => ({ data: { user: { user_metadata: meta } }, error: null }), updateUser: async (x) => (Object.assign(meta, x.data), { data: {}, error: null }) } };
  return { d: supabaseData(sb, 'o'), meta, links, protokoll };
}
const link = (o = {}) => ({ id: 'l1', url: 'https://entsorger.example/weg-7.ics', checked_at: '2026-12-20T08:00:00Z', read_at: '2026-12-20T08:00:00Z', groups: [{ name: 'Restmüll', art: 'rest', services: ['s1', 's2'], tage: ['2027-01-07'], raus: 'arbeitstag', gebiete: { [BY]: ['s1', 's2'] } }], ...o });
const bayern = W.mitVorgabe(W.LEERE_WAHL, BY);
const gebiete = (srv, i = 0) => srv.links[i].groups.map((g) => g.gebiete ?? null);

console.log('[1] Wer wird umgestellt?');
{
  const a = server({ feiertage: bayern, links: [link()] });
  gleich('neue Vorgabe: Wahl kommt zurück', await a.d.feiertageAendern((w) => W.mitVorgabe(w, BE)), W.mitVorgabe(bayern, BE));
  gleich('… und gilt für alle Leistungen des Links', gebiete(a), [{ [BE]: ['s1', 's2'] }]);
  gleich('alles andere im Link bleibt', { ...a.links[0], groups: [{ ...a.links[0].groups[0], gebiete: 0 }] }, { ...link(), groups: [{ ...link().groups[0], gebiete: 0 }] });

  const b = server({ feiertage: bayern, links: [link()] });
  await b.d.feiertageAendern((w) => W.mitObjekten(w, [P2], HH));
  gleich('nur ein Objekt anders: nur dessen Leistung', gebiete(b), [{ [BY]: ['s1'], [HH]: ['s2'] }]);

  const c = server({ feiertage: bayern, links: [link({ groups: [{ ...link().groups[0], gebiete: { [HH]: ['s1'], [BY]: ['s2'] } }] })] });
  await c.d.feiertageAendern((w) => W.mitObjekten(w, [P2], BE));
  gleich('was ein anderer Verwalter eingestellt hat, bleibt', gebiete(c), [{ [HH]: ['s1'], [BE]: ['s2'] }]);

  const d = server({ feiertage: bayern, links: [link()] });
  await d.d.feiertageAendern((w) => W.mitVorgabe(w, ''));
  gleich('zurück auf „nur 25. Dezember und Neujahr“: ohne Gebiet', gebiete(d), [null]);

  const e = server({ feiertage: W.LEERE_WAHL, links: [link({ groups: [{ ...link().groups[0], gebiete: undefined }, { name: 'Papier', art: 'papier', services: ['s3'], tage: [] }] }), link({ id: 'l2', groups: [{ ...link().groups[0], services: ['s2'], gebiete: undefined }] })] });
  await e.d.feiertageAendern((w) => W.mitVorgabe(w, BY));
  gleich('erste Wahl, mehrere Tonnen und Links', [gebiete(e), gebiete(e, 1)], [[{ [BY]: ['s1', 's2'] }, { [BY]: ['s3'] }], [{ [BY]: ['s2'] }]]);

  const f = server({ feiertage: bayern, links: [link()] });
  await f.d.feiertageAendern((w) => W.mitVorgabe(w, BY));
  gleich('dieselbe Wahl noch einmal: nichts geschrieben', f.protokoll.filter((x) => x[1] === 'schreiben'), []);
  const g = server({ feiertage: bayern, links: [] });
  await g.d.feiertageAendern((w) => W.mitVorgabe(w, BE));
  gleich('ohne Links: eine Abfrage, sonst nichts', g.protokoll.length, 1);
}

console.log('[2] Nur `groups`, und nie über die App hinweg');
{
  const a = server({ feiertage: bayern, links: [link(), link({ id: 'l2' })] });
  await a.d.feiertageAendern((w) => W.mitVorgabe(w, BE));
  gleich('geschrieben wird nur groups', a.protokoll.filter((x) => x[1] === 'schreiben').map((x) => x[2]), [['groups'], ['groups']]);
  check('der Link selbst wird dafür nicht einmal gelesen', a.protokoll.every((x) => !String(x[2]).includes('url')));

  // Zwischen Lesen und Schreiben prüft die App den Link und ergänzt einen Termin
  const b = server({
    feiertage: bayern,
    links: [link()],
    stoerung: (aktion, nr) => {
      if (aktion === 'schreiben' && nr === 2) Object.assign(b.links[0], { checked_at: '2026-12-24T07:00:00Z', groups: [{ ...link().groups[0], tage: ['2027-01-07', '2027-01-21'] }] });
      return null;
    },
  });
  await b.d.feiertageAendern((w) => W.mitVorgabe(w, BE));
  gleich('App war schneller: ihr Termin bleibt, das Gebiet kommt im zweiten Anlauf dazu', [b.links[0].groups[0].tage, gebiete(b)], [['2027-01-07', '2027-01-21'], [{ [BE]: ['s1', 's2'] }]]);

  let n = 0;
  const c = server({ feiertage: bayern, links: [link()], stoerung: (x) => (x === 'schreiben' && Object.assign(c.links[0], { checked_at: `2026-12-24T07:00:0${++n}Z` }), null) });
  gleich('immer wieder besetzt: nach drei Anläufen Schluss, die Wahl steht', [(await c.d.feiertageAendern((w) => W.mitVorgabe(w, BE))).g, n], [BE, 3]);
}

console.log('[3] Die Wahl ist auf jeden Fall gespeichert');
{
  for (const [name, stoerung] of [
    ['Tabelle fehlt', () => ({ code: 'PGRST205', message: 'x' })],
    ['keine Berechtigung', () => ({ code: '42501', message: 'x' })],
    ['Netz weg beim Lesen', () => 'absturz'],
    ['Netz weg beim Schreiben', (x) => (x === 'schreiben' ? 'absturz' : null)],
    ['Schreiben abgelehnt', (x) => (x === 'schreiben' ? { code: '23514', message: 'https://entsorger.example/geheim' } : null)],
  ]) {
    const a = server({ feiertage: bayern, links: [link()], stoerung });
    gleich(name, [await a.d.feiertageAendern((w) => W.mitVorgabe(w, BE)).then((w) => w.g, (e) => `Fehler: ${e.message}`), a.meta.feiertage.g], [BE, BE]);
  }
  const echt = globalThis.setTimeout;
  globalThis.setTimeout = (f, ms) => echt(f, ms / 100);
  const a = server({ feiertage: bayern, links: [link()], stoerung: () => 'haengt' });
  gleich('keine Antwort: es geht nach kurzer Zeit weiter', (await a.d.feiertageAendern((w) => W.mitVorgabe(w, BE))).g, BE);
  globalThis.setTimeout = echt;
  const seiten = ['AbfuhrEinlesen', 'PropertyDetail'].map((s) => quelle(`src/objektdex/pages/${s}.tsx`)).join('\n');
  gleich('alle Stellen, an denen Feiertage gewählt werden, gehen über feiertageAendern', [(seiten.match(/data\.feiertageAendern\(/g) ?? []).length, /updateUser/.test(seiten)], [3, false]);
}

console.log('[4] „Wann rausstellen?“ je Leistung');
{
  const ohneGebiet = (o = {}) => link({ groups: [{ name: 'Restmüll', art: 'rest', services: ['s1', 's2'], tage: ['2027-01-07'], raus: 'arbeitstag', ...o }] });
  const wahl = (srv) => srv.links[0].groups.map((g) => [g.raus ?? null, g.wann ?? null]);
  const a = server({ feiertage: bayern, links: [link()] });
  await a.d.rausstellenNachziehen(['s2'], 'vortag');
  gleich('nur die umgestellte Leistung, die Wahl der Gruppe bleibt', wahl(a), [['arbeitstag', { vortag: ['s2'] }]]);
  gleich('Gebiete und alles andere bleiben', [gebiete(a), a.links[0].checked_at, a.links[0].groups[0].tage], [[{ [BY]: ['s1', 's2'] }], '2026-12-20T08:00:00Z', ['2027-01-07']]);
  gleich('geschrieben wird nur groups', a.protokoll.filter((x) => x[1] === 'schreiben').map((x) => x[2]), [['groups']]);
  await a.d.rausstellenNachziehen(['s2'], 'arbeitstag');
  gleich('wieder zurück: Das Feld fällt weg', [wahl(a), 'wann' in a.links[0].groups[0]], [[['arbeitstag', null]], false]);
  const n = a.protokoll.length;
  await a.d.rausstellenNachziehen(['s2'], 'arbeitstag');
  gleich('dieselbe Wahl noch einmal: nichts geschrieben', a.protokoll.slice(n).filter((x) => x[1] === 'schreiben'), []);
  await a.d.rausstellenNachziehen([], 'tag');
  gleich('ohne Leistung: keine Abfrage', a.protokoll.slice(n).filter((x) => x[0] === 'waste_link').length, 1);

  const pause = server({ feiertage: bayern, links: [ohneGebiet()], leistungen: [zeile('s1', P1, { active: false, replaced_by: 's9' }), zeile('s9', P1), zeile('s2', P2)] });
  await pause.d.rausstellenNachziehen(['s9'], 'tag');
  gleich('nach einer Pause steht am Link die frühere Leistung: Sie wird gefunden', wahl(pause), [['arbeitstag', { tag: ['s1'] }]]);
  const alt = server({ feiertage: bayern, links: [ohneGebiet({ raus: undefined })] });
  await alt.d.rausstellenNachziehen(['s1'], 'vortag');
  gleich('Link ohne vermerkte Wahl', wahl(alt), [[null, { vortag: ['s1'] }]]);
  const fremd = server({ feiertage: bayern, links: [ohneGebiet()] });
  await fremd.d.rausstellenNachziehen(['s3'], 'tag');
  gleich('Leistung ohne Link: nichts geschrieben', fremd.protokoll.filter((x) => x[1] === 'schreiben'), []);
  for (const [name, stoerung] of [['Tabelle fehlt', () => ({ code: 'PGRST205', message: 'x' })], ['Netz weg', () => 'absturz']]) {
    const b = server({ feiertage: bayern, links: [ohneGebiet()], stoerung });
    gleich(`${name}: kein Fehler nach außen`, await b.d.rausstellenNachziehen(['s1'], 'tag').then(() => 'gut', (e) => e.message), 'gut');
  }

  const app = [{ id: 's1', active: false, replacedBy: 's9', cadence: 'dates' }, { id: 's9', active: true, cadence: 'dates' }, { id: 's2', active: true, cadence: 'dates' }];
  const l = [{ gruppen: [{ services: ['s1', 's2'], raus: 'arbeitstag', wann: { vortag: ['s1'] } }] }];
  gleich('Wahl am Link lesen: eigene, die der Gruppe, kein Link', ['s9', 's2', 's3'].map((id) => K.linkWahl(l, app, id)), [{ raus: 'vortag' }, { raus: 'arbeitstag' }, null]);
  gleich('… ohne Vermerk', K.linkWahl([{ gruppen: [{ services: ['s2'] }] }], app, 's2'), { raus: null });
}

console.log('[5] Formulare');
{
  const PD = quelle('src/objektdex/pages/PropertyDetail.tsx');
  const AE = quelle('src/objektdex/pages/AbfuhrEinlesen.tsx');
  check('Leistung ändern: nach dem Speichern, sobald dort gewählt wurde', /await data\.saveService\([\s\S]*if \(cadence === 'dates' && service && wannNeu !== null\) await data\.rausstellenNachziehen\(\[service\.id\], wannNeu\);\s*onSaved\(\);/.test(PD));
  check('Vorauswahl bei einem Link: ohne die anderen Tonnen des Betriebs', PD.includes("wannNeu ?? (amLink ? artVon(rausstellenVon(alteListe, today, [], amLink.raus, gebietAlt)) : tonneBeimOeffnen ? "));
  check('Kalenderdatei übernommen: immer, für alle geänderten Leistungen', /if \(r\.fertig\.length\) rausstellenMerken\(wann\);\s*\/\/[^\n]*\s*await data\.rausstellenNachziehen\(r\.geaendert, wann\);/.test(AE));

  const s = (id, property_id) => ({ id, property_id, name: 'Restmüll', template_key: 'bins', active: true, cadence: 'dates', due_dates: ['2027-01-05'], due_until: ['2027-01-07'], weekdays: [], month_day: null, start_on: '2026-01-01', notes: null });
  let speichern = 0;
  const r = await P.planSpeichern({
    objektIds: [P1, P2],
    zeilen: [{ schluessel: 'a', name: 'Restmüll', art: 'rest', tage: ['2027-01-21'], von: '2027-01-21', bis: '2027-01-21', an: true }],
    wann: 'vortag', services: [s('s1', P1), s('s2', P2)], heute: '2026-12-24', heuteGetan: new Set(), beenden: new Set(), neueId: () => 'neu', antworten: new Map(),
    data: { createServices: async () => {}, setServiceActive: async () => {}, saveService: async () => { if (++speichern === 2) throw new Error('Netz weg'); } },
  });
  gleich('Kalenderdatei: gemeldet wird nur, was wirklich gespeichert ist', [r.geaendert, r.fertig, r.offen], [['s1'], [P1], [P2]]);
}
ende();
