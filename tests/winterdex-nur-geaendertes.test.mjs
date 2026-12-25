// WinterDex: Speichern schickt nur, was hier geändert wurde (25.12.2026).
// Fund: Objektseite, Tour „Vor Ort“, Tour-Editor und Zuständige laden einmal. Blieb der Tab offen, war der Stand Stunden alt, und
// jedes Speichern schrieb die ganze Zeile zurück: Ein neu aufgenommener Weg samt Straßen war nach dem Umbenennen oder Pausieren
// weg, Räumzeiten und Ansprechperson eines Kollegen wieder alt, ein pausiertes Objekt wieder aktiv.
// In jedem Fall hier: Die Seite ist offen, jemand anderes ändert B, hier wird A gespeichert. Danach müssen beide dastehen.
//   [1] Tour „Vor Ort“: umbenennen, pausieren   [2] Tour-Editor   [3] Zuständige   [4] Objekt bearbeiten   [5] Standort
//   [6] Oberfläche: Die Seiten benutzen diese Wege; der neue Satz steht in 14 Sprachen
//
//   Aufruf:  node tests/winterdex-nur-geaendertes.test.mjs           (Speicher-Nachbau, kein Server)
//            node tests/winterdex-nur-geaendertes.test.mjs --alt     Gegenprobe: speichert wie vor dem 25.12.2026 → muss rot sein
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { check, ende, fakeClient, lade, quelle, WURZEL } from './q-helfer.mjs';

const ALT = process.argv.includes('--alt');
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout, clearTimeout };
console.error = () => {}; // fail() schreibt die Originalmeldung in die Konsole
const T = await lade('src/winterdex/tourAendern.ts');
const G = await lade('src/lib/nurGeaendert.ts');
const B = await lade('src/winterdex/tourEditor/tourBau.ts');
const A = await lade('src/winterdex/api.ts');
const E = await lade('src/winterdex/einsatzDaten.ts');
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wirft = async (f) => {
  try {
    await f();
    return null;
  } catch (e) {
    return e;
  }
};

/** Speicher-Nachbau mit dem Auslöser route_tour_bi: neuer Weg, aber gleiche Straßenliste → der Server leert die Straßen */
function server(tabellen, opts) {
  const sb = fakeClient(structuredClone(tabellen), opts);
  const from = sb.from;
  sb.from = (t) => {
    const vor = structuredClone(sb.tabellen[t] ?? []);
    const b = from(t);
    const dann = b.then;
    b.then = (res, rej) =>
      dann((r) => {
        for (const z of t === 'route' ? sb.tabellen.route : []) {
          const v = vor.find((x) => x.id === z.id);
          if (v && !gleich(v.path, z.path) && gleich(v.abschnitte, z.abschnitte)) z.abschnitte = null;
          z.abschnitte = z.abschnitte?.map(({ name, von, bis }) => ({ name, von, bis })) ?? null;
        }
        res(r);
      }, rej);
    return b;
  };
  return sb;
}
const schreibt = (sb, tabelle) => sb.calls.filter((c) => c.tabelle === tabelle && c.aktion !== 'select');

// Eine Tour mit drei Straßen, dazwischen je eine Anfahrt. Der andere nimmt sie später neu auf: anderer Weg, zwei Straßen.
const p = (i, lng = 15) => [47 + i / 1000, lng];
const weg = Array.from({ length: 9 }, (_, i) => p(i));
const tour = {
  id: 'r1', org_id: 'o1', name: 'Ortskern', notes: null, path: weg, length_m: 890, source: 'recorded', property_ids: [], active: true, created_at: '2026-12-01T00:00:00Z',
  abschnitte: [{ name: 'Hauptstraße', von: 0, bis: 2 }, { name: 'Schulgasse', von: 3, bis: 5 }, { name: 'Kirchweg', von: 6, bis: 8 }],
};
const neuWeg = Array.from({ length: 6 }, (_, i) => p(i, 16));
const neuStrassen = [{ name: 'Bahnhofstraße', von: 0, bis: 2 }, { name: 'Ringstraße', von: 3, bis: 5 }];

// ------------------------------------------------------------------------------------------------------------------ [1]
console.log('[1] Tour „Vor Ort“');
/** wie StreckeDetail.tsx (save) */
const vorOrt = async (sb, offen, neu, versucht = []) => {
  if (ALT) {
    const n = { ...offen, ...neu };
    return void (await sb.from('route').upsert({ id: n.id, org_id: n.org_id, name: n.name.trim(), notes: n.notes?.trim() || null, path: n.path ?? [], source: n.source, property_ids: n.property_ids ?? [], active: n.active }));
  }
  if ('active' in neu) return T.aendereTour(sb, offen.id, neu);
  const zeile = { name: neu.name.trim(), notes: neu.notes.trim() || null };
  return T.aendereTour(sb, offen.id, G.geaendertSeit([offen, ...versucht], zeile));
};
for (const [was, neu, stimmt] of [
  ['umbenennen', { name: 'Ortskern früh', notes: '' }, (r) => r.name === 'Ortskern früh'],
  ['pausieren', { active: false }, (r) => r.active === false],
]) {
  const sb = server({ route: [tour] });
  Object.assign(sb.tabellen.route[0], { path: neuWeg, abschnitte: neuStrassen, notes: 'Streugut im Hof' });
  await vorOrt(sb, tour, neu);
  const r = sb.tabellen.route[0];
  check(`${was}: der neu aufgenommene Weg bleibt`, gleich(r.path, neuWeg), r.path);
  check(`${was}: seine Straßen bleiben`, gleich(r.abschnitte, neuStrassen), r.abschnitte);
  check(`${was}: der Hinweis des anderen bleibt`, r.notes === 'Streugut im Hof', r.notes);
  check(`${was}: die eigene Änderung steht da`, stimmt(r), r);
}
{
  const sb = server({ route: [tour] });
  sb.tabellen.route[0].active = false;
  await vorOrt(sb, tour, { name: 'Ortskern früh', notes: 'mit Splitt' });
  check('inzwischen pausiert: bleibt nach dem Umbenennen pausiert', sb.tabellen.route[0].active === false);
  if (!ALT) {
    check('Anfrage enthält nur Name und Hinweis', gleich(Object.keys(schreibt(sb, 'route')[0].nutzlast), ['name', 'notes']), schreibt(sb, 'route')[0].nutzlast);
    await vorOrt(sb, tour, { name: 'Ortskern', notes: '' });
    check('nichts geändert → keine Anfrage', schreibt(sb, 'route').length === 1);
    await vorOrt(sb, tour, { name: 'Ortskern', notes: '' }, [{ name: 'Ortskern früh', notes: 'mit Splitt' }]);
    check('Antwort war ausgeblieben, Name zurückgestellt → geht trotzdem hinaus', sb.tabellen.route[0].name === 'Ortskern' && sb.tabellen.route[0].notes === null, sb.tabellen.route[0]);
    const zu = server({ route: [tour] }, { darfSchreiben: () => false });
    const f = await wirft(() => T.aendereTour(zu, 'r1', { name: 'x' }));
    check('0 Zeilen (kein Recht) → Fehler statt „gespeichert“', /permission denied/.test(f?.message ?? ''), f);
  }
}

// ------------------------------------------------------------------------------------------------------------------ [2]
console.log('[2] Tour-Editor');
/** wie TourEditor.tsx: Vorlage lesen, im Formular ändern, Linie bauen, speichern */
const daten = (offen, name, aendern = (s) => s) => {
  const vorlage = B.vorlageLesen(offen.path, offen.abschnitte);
  const strassen = aendern(B.strassenAusVorlage(vorlage));
  const b = B.tourBauen(strassen, vorlage, () => null);
  return { name, path: b.path, abschnitte: b.abschnitte.map((a) => ({ ...a, quelle: 'buero' })), strassen: strassen.map((s) => ({ nr: s.nr ?? null, orig: s.orig, name: s.name })) };
};
const editor = async (sb, offen, t, versucht = []) => {
  if (ALT) return void (await sb.from('route').update({ name: t.name, path: t.path, abschnitte: t.abschnitte }).eq('id', offen.id).select('id'));
  return T.speichereTour(sb, offen, t, versucht);
};
const um = (i, name) => (s) => s.map((x, j) => (j === i ? { ...x, name } : x));
const neueStrasse = (s) => [...s, { key: 'n', name: 'Feldweg', punkte: [p(9), p(10), p(11)], orig: null }];
{
  const sb = server({ route: [tour] });
  Object.assign(sb.tabellen.route[0], { path: neuWeg, abschnitte: neuStrassen });
  await editor(sb, tour, daten(tour, 'Ortskern früh'));
  const r = sb.tabellen.route[0];
  check('nur der Name geändert: neu aufgenommener Weg samt Straßen bleibt', gleich(r.path, neuWeg) && gleich(r.abschnitte, neuStrassen), r);
  check('nur der Name geändert: Name ist neu', r.name === 'Ortskern früh');
  if (!ALT) check('nur der Name geändert: Anfrage enthält nur den Namen', gleich(schreibt(sb, 'route')[0].nutzlast, { name: 'Ortskern früh' }));
}
{
  const sb = server({ route: [tour] });
  sb.tabellen.route[0].abschnitte[0].name = 'Hauptplatz';
  await editor(sb, tour, daten(tour, 'Ortskern', um(1, 'Schulstraße')));
  const r = sb.tabellen.route[0];
  check('Straße umbenannt: die Straße, die ein anderer umbenannt hat, behält ihren neuen Namen', gleich(r.abschnitte.map((a) => a.name), ['Hauptplatz', 'Schulstraße', 'Kirchweg']), r.abschnitte);
  check('Straße umbenannt: Weg und Stellen unverändert', gleich(r.path, weg) && gleich(r.abschnitte.map((a) => [a.von, a.bis]), tour.abschnitte.map((a) => [a.von, a.bis])));
  if (!ALT) check('Straße umbenannt: Weg und Straßen gehen zusammen, der Name der Tour nicht', gleich(Object.keys(schreibt(sb, 'route')[0].nutzlast), ['path', 'abschnitte']));
}
{
  const sb = server({ route: [tour] });
  sb.tabellen.route[0].name = 'Zentrum';
  sb.tabellen.route[0].abschnitte[0].name = 'Hauptplatz';
  sb.tabellen.route[0].abschnitte[2].name = 'Kirchplatz';
  await editor(sb, tour, daten(tour, 'Ortskern', (s) => neueStrasse(s).map((x, i) => (i === 2 ? { ...x, punkte: x.punkte.slice().reverse(), orig: null } : x))));
  const r = sb.tabellen.route[0];
  check('Straße gezeichnet: die neue ist da, die Namen des anderen bleiben (auch bei der umgedrehten Straße)', gleich(r.abschnitte?.map((a) => a.name), ['Hauptplatz', 'Schulgasse', 'Kirchplatz', 'Feldweg']), r.abschnitte);
  check('Straße gezeichnet: der neue Tour-Name des anderen bleibt', r.name === 'Zentrum', r.name);
}
for (const [was, t] of [
  ['Straße umbenannt', daten(tour, 'Ortskern früh', um(1, 'Schulstraße'))],
  ['Straße gezeichnet', daten(tour, 'Ortskern früh', neueStrasse)],
  ['Reihenfolge geändert', daten(tour, 'Ortskern früh', (s) => [s[1], s[0], s[2]])],
  ['Straße entfernt', daten(tour, 'Ortskern früh', (s) => s.slice(0, 2))],
]) {
  const sb = server({ route: [tour] });
  Object.assign(sb.tabellen.route[0], { path: neuWeg, abschnitte: neuStrassen });
  const f = await wirft(() => editor(sb, tour, t));
  const r = sb.tabellen.route[0];
  check(`${was}, Weg inzwischen neu aufgenommen: nichts überschrieben`, gleich(r.path, neuWeg) && gleich(r.abschnitte, neuStrassen) && r.name === 'Ortskern', r);
  check(`${was}, Weg inzwischen neu aufgenommen: Die Seite sagt es`, /inzwischen geändert/.test(f?.message ?? '') && f instanceof T.TourInzwischenGeaendert, f?.message);
}
if (!ALT) {
  let sb = server({ route: [tour] });
  let t = daten(tour, 'Ortskern', neueStrasse);
  await editor(sb, tour, t);
  let r = sb.tabellen.route[0];
  check('niemand sonst hat etwas geändert: gezeichnete Straße wird gespeichert', r.abschnitte.length === 4 && gleich(r.path, t.path));
  await editor(sb, tour, daten(tour, 'Ortskern', (s) => um(3, 'Feldgasse')(neueStrasse(s))), [t]);
  check('erste Antwort ausgeblieben: Der andere Weg am Server ist der eigene, noch einmal speichern geht', sb.tabellen.route[0].abschnitte[3].name === 'Feldgasse', sb.tabellen.route[0].abschnitte);
  await editor(sb, tour, daten(tour, 'Ortskern'), [t]);
  r = sb.tabellen.route[0];
  check('erste Antwort ausgeblieben, Zeichnung zurückgenommen: Der alte Weg steht wieder da', gleich(r.path, weg) && gleich(r.abschnitte, tour.abschnitte), r);
  sb = server({ route: [tour] });
  t = daten(tour, 'Ortskern', um(0, 'Hauptplatz'));
  await editor(sb, tour, t);
  await editor(sb, tour, daten(tour, 'Ortskern'), [t]);
  check('erste Antwort ausgeblieben, Straßenname zurückgestellt → geht trotzdem hinaus', sb.tabellen.route[0].abschnitte[0].name === 'Hauptstraße', sb.tabellen.route[0].abschnitte);
  // alte Strecke ohne Straßenliste
  const alt = { ...tour, abschnitte: null };
  sb = server({ route: [alt] });
  await editor(sb, alt, daten(alt, 'Gehweg Nord'));
  check('alte Strecke: neuer Name lässt sie, wie sie ist', sb.tabellen.route[0].name === 'Gehweg Nord' && sb.tabellen.route[0].abschnitte === null && gleich(sb.tabellen.route[0].path, weg));
  await editor(sb, sb.tabellen.route[0], daten(sb.tabellen.route[0], 'Gehweg Nord', um(0, 'Nordgasse')));
  check('alte Strecke: Straße benannt → eine Straße über die ganze Linie', gleich(sb.tabellen.route[0].abschnitte, [{ name: 'Nordgasse', von: 0, bis: 8 }]), sb.tabellen.route[0].abschnitte);
  sb = server({ route: [] });
  check('Tour gibt es nicht mehr → Satz statt „gespeichert“', /nicht gefunden/.test((await wirft(() => editor(sb, tour, daten(tour, 'Ortskern', um(1, 'x')))))?.message ?? ''));
  sb = server({ route: [tour] });
  await editor(sb, tour, daten(tour, 'Ortskern'));
  check('nichts geändert → keine Anfrage', sb.calls.length === 0, sb.calls);
}

// ------------------------------------------------------------------------------------------------------------------ [3]
console.log('[3] Zuständige');
{
  const setzen = (tabellen) => ({ p_property, p_users }) => {
    tabellen().find((o) => o.id === p_property).zustaendig = p_users;
    return { data: { ok: true, zustaendig: p_users }, error: null };
  };
  const haken = async (sb, offen, u) => {
    const an = !(offen.zustaendig ?? []).includes(u);
    if (ALT) return E.zustaendigSetzen(sb, offen.id, an ? [...(offen.zustaendig ?? []), u] : offen.zustaendig.filter((x) => x !== u));
    return E.zustaendigUmschalten(sb, offen.id, u, an);
  };
  const neu = (z) => {
    const sb = fakeClient({ property: [{ id: 'A', zustaendig: z }] }, { rpc: { zustaendig_setzen: (a) => setzen(() => sb.tabellen.property)(a) } });
    return sb;
  };
  let sb = neu(['anna', 'ben']); // inzwischen hat jemand Ben eingetragen, hier stand nur Anna
  await haken(sb, { id: 'A', zustaendig: ['anna'] }, 'carla');
  check('Haken gesetzt: Ben, den ein anderer eingetragen hat, bleibt', gleich(sb.tabellen.property[0].zustaendig, ['anna', 'ben', 'carla']), sb.tabellen.property[0]);
  sb = neu(['anna', 'ben']);
  const r = await haken(sb, { id: 'A', zustaendig: ['anna'] }, 'anna');
  check('Haken entfernt: Ben bleibt, Anna ist weg', gleich(sb.tabellen.property[0].zustaendig, ['ben']), sb.tabellen.property[0]);
  check('die Seite zeigt danach den Stand vom Server', r.ok && gleich(r.wert, ['ben']), r);
  sb = neu(['ben']);
  await haken(sb, { id: 'A', zustaendig: ['anna', 'ben'] }, 'carla');
  check('Anna wurde inzwischen herausgenommen: Sie kommt nicht zurück', gleich(sb.tabellen.property[0].zustaendig, ['ben', 'carla']), sb.tabellen.property[0]);
  if (!ALT) {
    sb = neu(null);
    await haken(sb, { id: 'A', zustaendig: null }, 'anna');
    check('noch niemand eingetragen', gleich(sb.tabellen.property[0].zustaendig, ['anna']));
    let gesendet = 0;
    const kaputt = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: 'Failed to fetch' } }) }) }) }), rpc: async () => (gesendet++, { data: null, error: null }) };
    const f = await E.zustaendigUmschalten(kaputt, 'A', 'anna', true);
    check('Stand nicht lesbar → nichts gesendet, Meldung „keine Verbindung“', !f.ok && f.fehler === 'netz' && gesendet === 0, f);
    // Die Anfrage hängt: nach der Zeitgrenze „keine Verbindung“, und die späte Antwort löst nichts mehr aus
    let spaet;
    const haengt = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => new Promise((r) => (spaet = r)) }) }) }), rpc: kaputt.rpc };
    const h = await E.zustaendigUmschalten(haengt, 'A', 'anna', true, 20);
    spaet({ data: { zustaendig: ['ben'] }, error: null });
    await new Promise((r) => setTimeout(r, 5));
    check('Anfrage hängt → „keine Verbindung“, der nächste Haken ist frei, nichts wird nachgereicht', !h.ok && h.fehler === 'netz' && gesendet === 0, h);
  }
}

// ------------------------------------------------------------------------------------------------------------------ [4]
console.log('[4] Objekt bearbeiten');
const ORT = { address: 'Hauptplatz 1, 8010 Graz', lat: 47.07, lng: 15.44 };
const objekt = {
  id: 'p1', org_id: 'o1', name: 'Wohnanlage', ...ORT, customer_name: 'Hausverwaltung', customer_contact: '0316 1', areas: 'Gehweg',
  duty_times: { sa: '07:00-20:00', so: '08:00-20:00', mo_fr: '06:00-22:00' }, // Reihenfolge wie aus der Datenbank
  notes: null, active: true, created_at: '2026-12-01T00:00:00Z', tour_pos: 3,
};
/** wie dialogs.tsx: alle Felder aus dem Formular */
const formular = (o, neu = {}) => ({
  name: o.name, address: o.address, customer_name: o.customer_name, customer_contact: o.customer_contact, areas: o.areas,
  duty_times: { mo_fr: o.duty_times?.mo_fr ?? '', sa: o.duty_times?.sa ?? '', so: o.duty_times?.so ?? '' }, notes: o.notes, active: o.active, ...neu,
});
const speichern = async (sb, offen, neu, location, versucht) => {
  if (ALT) {
    const zeile = A.propertyRow('o1', formular(offen, neu), offen, location);
    if (location === undefined) delete zeile.lat, delete zeile.lng;
    return void (await sb.from('property').upsert(zeile));
  }
  return A.saveProperty(sb, 'o1', formular(offen, neu), offen, location, undefined, versucht);
};
const objektServer = (anders = {}, opts) => fakeClient({ property: [structuredClone({ ...objekt, ...anders })] }, opts);
{
  const anderes = { customer_contact: '0664 99', notes: 'Schlüssel beim Hauswart', duty_times: { sa: '05:00-20:00', so: '08:00-20:00', mo_fr: '05:00-22:00' }, active: false };
  const sb = objektServer(anderes);
  await speichern(sb, objekt, { name: 'Wohnanlage Nord' });
  const z = sb.tabellen.property[0];
  check('Ansprechperson und Notiz des anderen bleiben', z.customer_contact === anderes.customer_contact && z.notes === anderes.notes, z);
  check('Räumzeiten des anderen bleiben', gleich(z.duty_times, anderes.duty_times), z.duty_times);
  check('inzwischen pausiert: bleibt pausiert', z.active === false);
  check('der eigene Name ist gespeichert', z.name === 'Wohnanlage Nord');
  if (!ALT) check('nur den Namen geändert: Anfrage enthält nur den Namen, keine Räumzeiten', gleich(schreibt(sb, 'property')[0].nutzlast, { name: 'Wohnanlage Nord' }), schreibt(sb, 'property')[0].nutzlast);
}
{
  const sb = objektServer({ duty_times: { sa: '05:00-20:00', so: '08:00-20:00', mo_fr: '06:00-22:00' } });
  await speichern(sb, objekt, { duty_times: { mo_fr: '04:00-22:00', sa: '07:00-20:00', so: '08:00-20:00' } });
  const d = sb.tabellen.property[0].duty_times;
  check('Räumzeiten: Hier Mo–Fr, der andere Samstag, beides steht da', d.mo_fr === '04:00-22:00' && d.sa === '05:00-20:00' && d.so === '08:00-20:00', d);
}
{
  const sb = objektServer({ address: 'Ringstraße 9, 8020 Graz', lat: 47.09, lng: 15.4 });
  await speichern(sb, objekt, { notes: 'Tor offen' });
  const z = sb.tabellen.property[0];
  check('Adresse und Standort des anderen bleiben zusammen', z.address === 'Ringstraße 9, 8020 Graz' && z.lat === 47.09 && z.lng === 15.4 && z.notes === 'Tor offen', z);
}
{
  // Schreibfehler in der Adresse, Standort behalten; der andere hat inzwischen eine ganz andere Adresse eingetragen
  const sb = objektServer({ address: 'Ringstraße 9, 8020 Graz', lat: 47.09, lng: 15.4 });
  await speichern(sb, objekt, { address: 'Hauptplatz 1a, 8010 Graz' });
  const z = sb.tabellen.property[0];
  check('Adresse hier geändert, der andere auch: Adresse und Standort passen zusammen', z.address === 'Hauptplatz 1a, 8010 Graz' && z.lat === ORT.lat && z.lng === ORT.lng, z);
}
{
  // Schreibfehler in der Adresse, Standort behalten; der andere hat inzwischen vor Ort „Hier stehe ich“ getippt
  const sb = objektServer({ lat: 47.0705, lng: 15.4405 });
  await speichern(sb, objekt, { address: 'Hauptplatz 1a, 8010 Graz' });
  const z = sb.tabellen.property[0];
  check('Adresse hier geändert, der andere nur den Standort: sein genauerer Standort bleibt', z.address === 'Hauptplatz 1a, 8010 Graz' && z.lat === 47.0705, z);
}
{
  const sb = objektServer();
  await speichern(sb, objekt, { address: 'Bahnhof 2, 8020 Graz' }, { lat: 47.073, lng: 15.417 });
  let z = sb.tabellen.property[0];
  check('neue Adresse mit neuem Standort: beide gehen hinaus', z.address === 'Bahnhof 2, 8020 Graz' && z.lat === 47.073 && z.lng === 15.417, z);
  await speichern(sb, objekt, { address: 'Irgendwo 3' }, null);
  z = sb.tabellen.property[0];
  check('neue Adresse, Standort nicht gefunden: Der alte Standort ist weg', z.address === 'Irgendwo 3' && z.lat === null && z.lng === null, z);
}
{
  // Hier hat das Objekt noch keinen Standort: Beim Speichern einer Notiz wird er aus der Adresse gesucht
  const ohne = { ...objekt, lat: null, lng: null };
  const sb = objektServer({ address: 'Ringstraße 9, 8020 Graz', lat: 47.09, lng: 15.4 });
  await speichern(sb, ohne, { notes: 'Tor offen' }, { lat: ORT.lat, lng: ORT.lng });
  const z = sb.tabellen.property[0];
  check('Standort aus der alten Adresse gesucht: überschreibt die neue Adresse und ihren Standort nicht', z.address === 'Ringstraße 9, 8020 Graz' && z.lat === 47.09 && z.notes === 'Tor offen', z);
  const sb2 = objektServer({ lat: null, lng: null });
  await speichern(sb2, ohne, { notes: 'Tor offen' }, { lat: ORT.lat, lng: ORT.lng });
  check('Standort fehlt noch: wird nachgetragen', sb2.tabellen.property[0].lat === ORT.lat && sb2.tabellen.property[0].notes === 'Tor offen');
}
if (!ALT) {
  let sb = objektServer();
  await speichern(sb, objekt, {});
  check('nichts geändert → keine Anfrage', sb.calls.length === 0, sb.calls);
  const leer = { ...objekt, duty_times: null };
  sb = objektServer({ duty_times: null });
  await speichern(sb, leer, {});
  check('Räumzeiten fehlen und bleiben leer → keine Anfrage', sb.calls.length === 0, sb.calls);
  sb = objektServer();
  await speichern(sb, objekt, { notes: '', customer_name: null, duty_times: { mo_fr: '', sa: '', so: '' } });
  const z = sb.tabellen.property[0];
  check('bewusst geleerte Felder gehen hinaus', z.customer_name === null && gleich(z.duty_times, { mo_fr: '', sa: '', so: '' }), z);
  // Antwort ausgeblieben, dann zurückgestellt
  sb = objektServer();
  const versucht = [];
  await speichern(sb, objekt, { name: 'Wohnanlage Nord', address: 'Bahnhof 2, 8020 Graz' }, { lat: 47.073, lng: 15.417 }, versucht);
  await speichern(sb, objekt, {}, undefined, versucht);
  const y = sb.tabellen.property[0];
  check('Antwort ausgeblieben, Name und Adresse zurückgestellt → steht wieder da, mit dem Standort dazu', y.name === objekt.name && y.address === ORT.address && y.lat === ORT.lat && y.lng === ORT.lng, y);
  sb = objektServer({}, { darfSchreiben: () => false });
  check('0 Zeilen, Objekt noch da → „fehlt die Berechtigung“', /Dafür fehlt/i.test((await wirft(() => speichern(sb, objekt, { name: 'x' })))?.message ?? ''));
  sb = fakeClient({ property: [] });
  check('Objekt gelöscht → „gibt es nicht mehr“', /gibt es nicht mehr/.test((await wirft(() => speichern(sb, objekt, { name: 'x' })))?.message ?? ''));
  sb = fakeClient({ property: [] });
  await A.saveProperty(sb, 'o1', formular(objekt), undefined, undefined, { id: 'neu1', created_at: '2026-12-25T00:00:00Z' });
  check('Anlegen bleibt ein Upsert mit allen Feldern', sb.calls.length === 1 && sb.calls[0].aktion === 'upsert' && sb.tabellen.property[0].id === 'neu1');
}

// ------------------------------------------------------------------------------------------------------------------ [5]
console.log('[5] Standort setzen');
{
  const sb = objektServer({ name: 'Wohnanlage Süd', notes: 'neu', active: false, address: 'Ringstraße 9, 8020 Graz' });
  if (ALT) await sb.from('property').upsert(A.propertyRow('o1', formular(objekt), objekt, { lat: 47.1, lng: 15.5 }));
  else await A.savePropertyLocation(sb, 'p1', 47.1, 15.5);
  const z = sb.tabellen.property[0];
  check('„Hier stehe ich“: nur der Standort ändert sich', z.lat === 47.1 && z.lng === 15.5 && z.name === 'Wohnanlage Süd' && z.notes === 'neu' && z.active === false && z.address === 'Ringstraße 9, 8020 Graz', z);
  if (!ALT) {
    check('aus der alten Adresse gesucht: wird nicht gesetzt (false)', (await A.savePropertyLocation(sb, 'p1', 1, 2, ORT.address)) === false && sb.tabellen.property[0].lat === 47.1);
    check('aus der Adresse von jetzt gesucht: wird gesetzt', (await A.savePropertyLocation(sb, 'p1', 47.09, 15.4, 'Ringstraße 9, 8020 Graz')) === true && sb.tabellen.property[0].lat === 47.09);
  }
}

// ------------------------------------------------------------------------------------------------------------------ [6]
console.log('[6] Oberfläche und Texte');
{
  const detail = quelle('src/winterdex/aussendienst/StreckeDetail.tsx');
  check('Tour „Vor Ort“: kein saveRoute, Pausieren schickt nur „active“', !/saveRoute/.test(detail) && /aendereRoute\(route\.id, neu\)/.test(detail) && /save\(route, \{ active: !route\.active \}\)/.test(detail));
  const fahren = quelle('src/winterdex/aussendienst/StreckeFahren.tsx');
  check('Linie neu aufnehmen: bestehende Tour bekommt nur die Linie', /if \(existing\) await be\.aendereRoute\(existing\.id, \{ path, source: 'recorded', /.test(fahren));
  const ed = quelle('src/winterdex/pages/TourEditor.tsx');
  check('Tour-Editor: bestehende Tour über speichereTour', /await speichereTour\(client, d\.route, t, vorher\)/.test(ed) && !/\.from\('route'\)\.update/.test(ed) && /e instanceof TourInzwischenGeaendert/.test(ed));
  const es = quelle('src/winterdex/EinsatzSteuerung.tsx');
  check('Zuständige: ein Haken über zustaendigUmschalten, der Reihe nach, gilt nur bis zum Neuladen', /zustaendigUmschalten\(client, o\.id, u, an\)/.test(es) && !/zustaendigSetzen/.test(es) && /reihe\.current = reihe\.current\.then/.test(es) && /stand\.get\(o\) \?\?/.test(es));
  const alle = readdirSync(path.join(WURZEL, 'src/winterdex'), { recursive: true }).map(String).filter((f) => /\.tsx?$/.test(f));
  const upserts = alle.filter((f) => /from\('(route|property)'\)\.upsert\(/.test(readFileSync(path.join(WURZEL, 'src/winterdex', f), 'utf8'))).map((f) => f.replace(/\\/g, '/')).sort();
  check('ganze Zeilen schreibt nur noch das Anlegen', gleich(upserts, ['api.ts', 'einsatz/backend.ts']), upserts);
  const K = 'wd.pages.TourEditor.inzwischenGeaendert';
  const sprachen = readdirSync(path.join(WURZEL, 'src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de').map((d) => d.name);
  const fehlen = sprachen.filter((l) => !JSON.parse(quelle(`src/i18n/${l}/wd-pages.json`))[K]);
  check('neuer Satz in 14 Sprachen', sprachen.length === 13 && !fehlen.length && quelle('src/i18n/de/wd-pages.ts').includes(K), fehlen);
}
ende();
