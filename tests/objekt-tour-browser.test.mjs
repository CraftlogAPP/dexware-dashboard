// Objekt-Tour im Außendienst (19.12.2026, Kundenanruf: im iPhone-Browser keine Objekt-Tour).
//   [1] Reihenfolge-Kopie tour/routenPlan.ts = App mobile/src/lib/routenPlan.ts (bis auf die Typ-Zeile) — Fingerabdruck,
//       und mit WINTERDEX_LIB=…/mobile/src/lib zusätzlich gegen die App-Datei
//   [2] Rechnung objektTour.ts: Planen, Erledigt (heute / seit Rundenstart), Überspringen, Lage, Speicher, Navigation
//   [3] Einbau: Route, Start auf der Objektliste, Hinweis unter Fahrten, „Weiter mit der Objekt-Tour“ nach dem Speichern,
//       alle Texte im Wörterbuch (14 Sprachen)
//   node tests/objekt-tour-browser.test.mjs
import './i18n-quelle.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'Europe/Vienna';
const here = path.dirname(fileURLToPath(import.meta.url));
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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  cond ? ok++ : fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
};

console.log('\n[1] Reihenfolge = App');
{
  const TYP_APP = "import type { Property } from '../types';";
  const kopie = lies('src/winterdex/aussendienst/tour/routenPlan.ts');
  const zeile = kopie.split('\n').find((l) => l.startsWith('type Property = '));
  check('Kopie hat statt des App-Imports nur die Typ-Zeile', !!zeile && !kopie.includes(TYP_APP));
  const alsApp = kopie.replace(zeile, TYP_APP);
  const sha = createHash('sha256').update(alsApp).digest('hex');
  // Fingerabdruck = App master d41d9a9 mobile/src/lib/routenPlan.ts (LF)
  check('Fingerabdruck wie App d41d9a9', sha === 'bfbed0b69709ec5361633370613fb2b49f00ad75cdb473d5a50d50caf18c7c66', sha);
  const lib = process.env.WINTERDEX_LIB;
  if (lib) {
    const f = path.join(lib, 'routenPlan.ts');
    check('WINTERDEX_LIB: routenPlan.ts gleich der App', existsSync(f) && readFileSync(f, 'utf8').replace(/\r\n/g, '\n') === alsApp);
  }
}

console.log('\n[2] Rechnung');
const T = await web('src/winterdex/aussendienst/objektTourRechnung.ts');
{
  const jetzt = new Date('2026-12-19T09:00:00+01:00');
  const O = (id, name, lat, lng, tour_pos = null, active = true) => ({ id, name, lat, lng, tour_pos, active });
  const objekte = [O('a', 'Anna', 48.0, 16.0, 3), O('b', 'Bert', 48.1, 16.0, 1), O('c', 'Cäsar', 48.05, 16.0, 2), O('d', 'Dora', null, null), O('p', 'Pause', 48.0, 16.0, null, false)];
  check('gespeicherte Reihenfolge erkannt', T.hatGespeicherteReihenfolge(objekte) && !T.hatGespeicherteReihenfolge([O('x', 'X', 1, 1)]));
  check('gespeichert: tour_pos, leere zuletzt, pausierte nicht', JSON.stringify(T.tourPlanen(objekte, new Set(), 'gespeichert', null)) === '["b","c","a","d"]');
  check('auto ab Standort: nächstes zuerst, ohne Kartenpunkt hinten', JSON.stringify(T.tourPlanen(objekte, new Set(), 'auto', { lat: 47.99, lng: 16 })) === '["a","c","b","d"]');
  check('heute Erledigtes kommt nicht in die Tour', JSON.stringify(T.tourPlanen(objekte, new Set(['c']), 'gespeichert', null)) === '["b","a","d"]');

  const ein = [
    { property_id: 'a', started_at: '2026-12-19T06:00:00+01:00' },
    { property_id: 'b', started_at: '2026-12-18T22:00:00+01:00' }, // gestern
    { property_id: 'c', started_at: '2026-12-19T08:30:00+01:00', canceled: true },
    { property_id: 'd', started_at: '2026-12-19T08:45:00+01:00' },
  ];
  const heute = T.erledigtSeit(ein, null, jetzt);
  check('erledigt heute: a + d (nicht gestern, nicht storniert)', [...heute.keys()].sort().join() === 'a,d');
  const runde = T.erledigtSeit(ein, '2026-12-19T07:00:00+01:00', jetzt);
  check('neue Runde: erst ab Rundenstart', [...runde.keys()].join() === 'd');

  let t = T.tourNeu(['b', 'c', 'a', 'd'], 'gespeichert', null, jetzt);
  let l = T.tourLage(t, objekte, new Map());
  check('Lage am Start: Ziel 1 = b, 4 gesamt', l.offen[0] === 'b' && l.gesamt === 4 && l.erledigt.length === 0);
  t = T.tourUeberspringen(t, 'b');
  l = T.tourLage(t, objekte, new Map());
  check('überspringen: b ans Ende', JSON.stringify(l.offen) === '["c","a","d","b"]');
  l = T.tourLage(t, objekte, new Map([['c', 'x'], ['a', 'y']]));
  check('dokumentiert (auch von Kollegen) fällt raus', JSON.stringify(l.offen) === '["d","b"]' && l.erledigt.length === 2);
  const ohneD = objekte.map((p) => (p.id === 'd' ? { ...p, active: false } : p));
  l = T.tourLage(t, ohneD, new Map());
  check('pausiert/gelöscht während der Tour: zählt nicht mehr', !l.offen.includes('d') && l.gesamt === 3 && l.weg.join() === 'd');

  // Netz bricht mitten in der Tour ab: Der Browser kennt dann nur, was auf dem Gerät wartet
  {
    let n = T.tourNeu(['b', 'c', 'a', 'd'], 'gespeichert', null, jetzt);
    n = T.tourMerken(n, T.tourErledigt(n, new Map([['b', '2026-12-19T08:10:00+01:00'], ['fremd', 'x']]), false));
    check('mit Netz: Erledigtes dieser Tour wird gemerkt, Fremdes nicht', JSON.stringify(n.erledigt) === '{"b":"2026-12-19T08:10:00+01:00"}', n.erledigt);
    check('… und nur geschrieben, wenn sich etwas ändert', T.tourMerken(n, new Map([['b', '2026-12-19T08:10:00+01:00']])) === null);
    const ohne = T.tourErledigt(n, new Map([['c', '2026-12-19T08:40:00+01:00']]), true);
    check('ohne Netz: b bleibt erledigt, c wartet auf diesem Gerät → Ziel ist a, nicht wieder b', T.tourLage(n, objekte, ohne).offen[0] === 'a', T.tourLage(n, objekte, ohne).offen);
    n = T.tourMerken(n, ohne);
    check('… das Wartende ist inzwischen gesendet, das Netz wieder weg: c bleibt erledigt', T.tourLage(n, objekte, T.tourErledigt(n, new Map(), true)).offen[0] === 'a');
    const wieder = T.tourErledigt(n, new Map([['c', '2026-12-19T08:40:00+01:00']]), false);
    check('mit Netz entscheidet der Server allein: b ist nach Neuschnee wieder offen', T.tourLage(n, objekte, wieder).offen[0] === 'b' && T.tourMerken(n, wieder).erledigt.b === undefined);
    const runde = T.tourNeu(['b', 'c'], 'gespeichert', jetzt.toISOString(), jetzt);
    check('neue Runde ohne Netz: nichts aus der ersten Runde gilt als erledigt', T.tourLage(runde, objekte, T.tourErledigt(runde, new Map(), true)).offen.join() === 'b,c');
    const m2 = new Map();
    const S2 = { getItem: (k) => m2.get(k) ?? null, setItem: (k, v) => m2.set(k, v), removeItem: (k) => m2.delete(k) };
    T.tourDokumentiert('u1', 'b', 'x', jetzt, S2);
    check('ohne laufende Tour merkt der Einsatz nichts', m2.size === 0);
    T.tourSpeichern('u1', runde, S2);
    T.tourDokumentiert('u1', 'b', jetzt.toISOString(), jetzt, S2);
    check('gleich nach dem Einsatz gemerkt, noch bevor die Tour neu lädt', T.tourLage(runde, objekte, T.tourErledigt(T.tourLesen('u1', jetzt, S2), new Map(), true)).offen.join() === 'c');
    const ee = lies('src/winterdex/pages/EinsatzErfassen.tsx');
    check('die Erfassung meldet nur, was der Server hat', /if \(res\.result === 'synced'\) tourDokumentiert\(userId, propertyId, row\.started_at\);/.test(ee));
  }

  const mem = new Map();
  const S = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: (k) => mem.delete(k) };
  T.tourSpeichern('u1', t, S);
  check('Speicher: gleiche Tour zurück, je Nutzer', JSON.stringify(T.tourLesen('u1', jetzt, S)) === JSON.stringify(t) && T.tourLesen('u2', jetzt, S) === null);
  check('tourAktiv heute', T.tourAktiv('u1', jetzt, S));
  check('Tour von gestern ist vorbei (und wird gelöscht)', T.tourLesen('u1', new Date('2026-12-20T07:00:00+01:00'), S) === null && mem.size === 0);
  S.setItem('wd-objekt-tour.u1', '{kaputt');
  check('kaputter Speicher → keine Tour, kein Absturz', T.tourLesen('u1', jetzt, S) === null);

  check('Navi iPhone → Apple Karten mit Koordinaten', T.naviUrl({ lat: 48.1, lng: 16.2 }, true) === 'https://maps.apple.com/?daddr=48.1%2C16.2&dirflg=d');
  check('Navi sonst → Google Maps, ohne Punkt über die Adresse', T.naviUrl({ lat: null, lng: null, address: 'Hauptstr. 1, Wien' }, false) === 'https://www.google.com/maps/dir/?api=1&destination=Hauptstr.%201%2C%20Wien&travelmode=driving');
  const m = T.luftlinieM({ lat: 48, lng: 16 }, { lat: 48.01, lng: 16 });
  check('Luftlinie ~1,1 km', m > 1100 && m < 1125, m);
}

console.log('\n[3] Einbau');
{
  const ad = lies('src/winterdex/aussendienst/Aussendienst.tsx');
  check('Route objekt-tour im Außendienst', ad.includes('<Route path="objekt-tour" element={<ObjektTour />} />'));
  const ez = lies('src/winterdex/pages/Einsatz.tsx');
  check('Objektliste: Start-/Fortsetzen-Knopf zur Objekt-Tour', ez.includes('/objekt-tour`}') && ez.includes('▶ Objekt-Tour starten') && ez.includes('▶ Objekt-Tour fortsetzen'));
  const st = lies('src/winterdex/aussendienst/Strecken.tsx');
  check('Fahrten: Hinweis führt direkt zur Objekt-Tour', /<Link to=\{`\$\{base\}\/objekt-tour`\} className="fa-hinweis">/.test(st));
  const er = lies('src/winterdex/pages/EinsatzErfassen.tsx');
  check('nach dem Speichern: „Weiter mit der Objekt-Tour“ bei laufender Tour', er.includes('tourAktiv(userId) ?') && er.includes('▶ Weiter mit der Objekt-Tour'));
  const seite = lies('src/winterdex/aussendienst/ObjektTour.tsx');
  const keys = [...seite.matchAll(/\$t\('([^']+)'/g), ...['wd.pages.Einsatz.objektTourStarten', 'wd.pages.Einsatz.objektTourFortsetzen', 'wd.pages.Einsatz.objektTourText', 'wd.pages.EinsatzErfassen.weiterZurObjektTour'].map((k) => [0, k])].map((m) => m[1]);
  const de = lies('src/i18n/de/wd-aussendienst.ts') + lies('src/i18n/de/wd-pages.ts');
  const fehlt = keys.filter((k) => !de.includes(`'${k}'`));
  check(`alle ${new Set(keys).size} Texte auf Deutsch da`, fehlt.length === 0, fehlt);
  const sprachen = readdirSync(path.join(here, '../src/i18n'), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== 'de' && existsSync(path.join(here, '../src/i18n', d.name, 'wd-pages.json'))).map((d) => d.name);
  const luecken = [];
  for (const s of sprachen) {
    const j = { ...JSON.parse(lies(`src/i18n/${s}/wd-aussendienst.json`)), ...JSON.parse(lies(`src/i18n/${s}/wd-pages.json`)) };
    for (const k of new Set(keys)) if (!j[k]) luecken.push(`${s}:${k}`);
  }
  check(`alle Texte in ${sprachen.length} weiteren Sprachen`, sprachen.length === 13 && luecken.length === 0, luecken.slice(0, 6));
  const verboten = /rechtssicher|gerichtsfest|lückenlos|garantiert/i;
  check('keine verbotenen Wörter', !verboten.test(seite) && !verboten.test(de));
}

console.log('\n[4] Objektliste mit Team-Stand (wie die App)');
{
  const LL = await web('src/winterdex/aussendienst/objektListeLage.ts');
  const jetzt = new Date('2026-12-19T09:00:00+01:00');
  const P = (id, zustaendig = null, active = true) => ({ id, name: id, address: '', active, zustaendig });
  const obj = [P('a', ['u1']), P('b', ['u2']), P('c'), P('d', ['u1']), P('x', null, false)];
  const stand = {
    mitglieder: 3, fm: true, ea: [], neuschnee: true,
    o: [
      { id: 'a', offen: false, wieder: false, l: { s: '2026-12-19T07:42:00+01:00', n: 'Max Huber', ich: false }, d: [], ruhig: false },
      { id: 'b', offen: true, wieder: true, l: null, d: [{ n: 'Eva Berger', seit: '2026-12-19T08:50:00+01:00' }], ruhig: false },
      { id: 'c', offen: true, wieder: false, l: null, d: [], ruhig: true },
      { id: 'd', offen: true, wieder: false, l: null, d: [], ruhig: false },
    ],
  };
  const l = LL.listenLage(obj, stand, [], [], 'u2', false, jetzt);
  check('Server: a erledigt von M. Huber um 07:42', l.info.get('a').status === 'erledigt' && l.info.get('a').von === 'M. Huber' && l.doneAt.has('a'));
  check('Server: b wieder fällig, E. Berger dort', l.info.get('b').status === 'wieder' && l.info.get('b').dort.join() === 'E. Berger');
  check('Server: c kein Einsatz angeordnet → eigene Liste, nicht gezählt', l.ruhigListe.map((p) => p.id).join() === 'c' && !l.anzeigen.some((p) => p.id === 'c'));
  check('pausierte nie in der Liste', !l.anzeigen.some((p) => p.id === 'x') && l.alleAnzahl === 3);
  const m = LL.listenLage(obj, stand, [], [], 'u1', true, jetzt);
  check('Meine: nur zuständige (a, d), Zähler', m.meineDa && m.nurMeineAktiv && m.anzeigen.map((p) => p.id).join() === 'a,d' && m.meineAnzahl === 2);
  const n = LL.listenLage(obj, stand, [], [], 'u9', true, jetzt);
  check('ohne eigene Zuständigkeit: keine Ansicht „Meine“, alle', !n.meineDa && n.anzeigen.length === 3);
  const w = LL.listenLage(obj, stand, [], [{ property_id: 'd', started_at: '2026-12-19T08:59:00+01:00' }], 'u1', false, jetzt);
  check('noch wartender eigener Einsatz zählt als erledigt (von dir)', w.info.get('d').status === 'erledigt' && w.info.get('d').ich && w.doneAt.has('d'));
  const ohne = LL.listenLage(obj, null, [{ property_id: 'a', started_at: '2026-12-19T06:00:00+01:00' }, { property_id: 'b', started_at: '2026-12-18T23:00:00+01:00' }, { property_id: 'd', started_at: '2026-12-19T06:00:00+01:00', canceled: true }], [], 'u1', false, jetzt);
  check('ohne Server-Stand: Einsätze seit Mitternacht (nicht gestern, nicht storniert)', ohne.quelle === 'einsaetze' && [...ohne.doneAt.keys()].join() === 'a' && ohne.ruhigListe.length === 0);
  // Der Stand ließ sich seither nicht neu laden: neuere Einsätze zählen dazu, sonst bliebe die Objekt-Tour stehen
  const stA = (o) => ({ mitglieder: 3, fm: false, ea: [], neuschnee: true, o });
  const st5 = stA([
    { id: 'a', offen: true, wieder: true, l: { s: '2026-12-19T05:00:00+01:00', n: 'Max Huber', ich: false }, d: [], ruhig: false },
    { id: 'b', offen: true, wieder: false, l: null, d: [], ruhig: false },
    { id: 'd', offen: false, wieder: false, l: { s: '2026-12-19T05:30:00+01:00', n: 'Max Huber', ich: false }, d: [], ruhig: false },
  ]);
  const seither = [{ property_id: 'a', started_at: '2026-12-19T05:00:00+01:00' }, { property_id: 'b', started_at: '2026-12-19T08:50:00+01:00' }, { property_id: 'd', started_at: '2026-12-19T05:30:00+01:00' }];
  const alt = LL.listenLage(obj, st5, seither, [], 'u9', false, jetzt, true);
  check('alter Stand: der schon bekannte Einsatz macht „wieder fällig“ nicht erledigt', alt.info.get('a').status === 'wieder' && !alt.doneAt.has('a'));
  check('alter Stand: neuerer Einsatz zählt als erledigt', alt.info.get('b').status === 'erledigt' && alt.doneAt.get('b') === '2026-12-19T08:50:00+01:00' && alt.info.get('d').von === 'M. Huber');
  // Karte im Außendienst: dieselbe Rechnung wie Liste und Tour (bis 24.12.2026 zählten dort nur die Einsätze von heute)
  const ka = lies('src/winterdex/aussendienst/Karte.tsx');
  check('Karte nimmt den Team-Stand wie die Objektliste', ka.includes('useListenStand(orgId)') && ka.includes('listenLage(roh.properties') && !/doneAt/.test(ka));
  check('Karte: ohne Stand weder „offen“ noch „erledigt“, beim alten Stand mit Hinweis', ka.includes("data.unbekannt ? 'unbekannt'") && ka.includes('standHinweis(liste') && ka.includes('open === 0 && !hinweis'));
  check('Karte ohne Stand: „Offen –“ statt „Offen 0“; Tour mit altem Stand ohne Häkchen', ka.includes("<b>{data.unbekannt ? '–' : n}</b>") && lies('src/winterdex/aussendienst/ObjektTour.tsx').includes('{!hinweis && <Check '));
  check('Liste und Tour behaupten nichts, solange der Stand lädt', /ohneStand = liste\.laedt \|\| liste\.unbekannt/.test(lies('src/winterdex/pages/Einsatz.tsx')) && /ohneStand = liste\.laedt \|\| liste\.unbekannt/.test(lies('src/winterdex/aussendienst/ObjektTour.tsx')));
  check('frischer Stand: der Server entscheidet allein', LL.listenLage(obj, st5, seither, [], 'u9', false, jetzt).info.get('b').status === 'offen');
  check('Sortierrang: offen/wieder vor erledigt', LL.listenRang(l.info.get('b')) < LL.listenRang(l.info.get('a')));
  const ein = lies('src/winterdex/pages/Einsatz.tsx');
  check('Objektliste nutzt den Team-Stand, Meine/Alle, Einsatz-Steuerung', ein.includes('useListenStand(orgId)') && ein.includes('<ListenKopf') && ein.includes('<RuhigListe') && ein.includes('<ListenZusatz'));
  const tour = lies('src/winterdex/aussendienst/ObjektTour.tsx');
  check('Objekt-Tour nutzt den Team-Stand, ohne „kein Einsatz“, Meine Objekt-Tour', tour.includes('useListenStand(orgId)') && tour.includes("status !== 'ruhig'") && tour.includes('ObjektTour.meine'));
}

console.log('\n[5] Zustand vor Ort + „Mehr“ wie die App');
{
  const erf = lies('src/winterdex/pages/EinsatzErfassen.tsx');
  const fel = lies('src/winterdex/aussendienst/Felder.tsx');
  const amt = lies('src/winterdex/einsatz/amount.ts');
  const be = lies('src/winterdex/einsatz/backend.ts');
  check('Zustand vor Ort beim Objekt-Einsatz und bei der Fahrt', erf.includes('<ZustandWahl') && fel.includes('<ZustandWahl'));
  check('nur gesendet, wenn gewählt', amt.includes('...(v.zustand ? { zustand: v.zustand } : {})'));
  check('Datenbank ohne Spalte: ohne Zustand speichern (Einsatz + Fahrt)', (be.match(/'zustand' in full && missingColumn\(error\)/g) ?? []).length === 2);
  const zw = lies('src/winterdex/aussendienst/ZustandWahl.tsx');
  check('fünf Zustände wie die App, nochmal tippen = keine Angabe', zw.includes('ZUSTAENDE.map') && zw.includes('value === z ? null : z'));
  const ad = lies('src/winterdex/aussendienst/Aussendienst.tsx');
  const mz = lies('src/winterdex/aussendienst/MehrZusatz.tsx');
  check('Mehr: Mitteilungen, Rückblick, Kunden-Links (Seiten im Außendienst)', ['mitteilungen', 'rueckblick', 'kunden-links'].every((p) => ad.includes(`<Route path="${p}"`) && mz.includes(`\${base}/${p}`)) && lies('src/winterdex/aussendienst/Mehr.tsx').includes('<MehrZusatz'));
}

console.log('\n[6] Wieder fällig nach Räumen/Streuen (Einstellung)');
{
  const wi = lies('src/winterdex/WiederholIntervall.tsx');
  const es = lies('src/winterdex/EinsatzSteuerung.tsx');
  check('Schalter in der Einsatz-Steuerung (Dashboard + Außendienst)', es.includes('<WiederholIntervall client={client} orgId={orgId} onNeu={onStandNeu} />'));
  check('Stufen 1–24 Std., aus = 0, über set_wiederhol_std', wi.includes('[1, 2, 3, 4, 6, 8, 12, 24]') && wi.includes("'set_wiederhol_std'") && wi.includes('<option value={0}>'));
  check('ohne Nachtrag (Spalte fehlt): kein Schalter', wi.includes("st.data === 'fehlt') return null"));
  for (const l of ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da']) {
    const j = JSON.parse(lies(`src/i18n/${l}/wd.json`));
    if (!['titel', 'aus', 'nachStd', 'erklaerung', 'gespeichert'].every((k) => j['wd.WiederholIntervall.' + k]) || !j['wd.WiederholIntervall.erklaerung'].includes('{{kontrolle}}') || !j['wd.WiederholIntervall.nachStd'].includes('{{n}}')) check(`Texte ${l}`, false);
  }
  check('Texte in 13 Sprachen mit {{n}} und {{kontrolle}}', true);
}

console.log('\n[7] „Einsatz anordnen“ in der Übersicht (auch allein im Betrieb)');
{
  const es = lies('src/winterdex/EinsatzSteuerung.tsx');
  const ke = lies('src/winterdex/KeinEinsatzKnopf.tsx');
  const sp = lies('src/winterdex/AnordnenSprung.tsx');
  check('Steuerung für Inhaber/Verwalter immer (nicht erst ab 2 Personen)', es.includes('const zeigeChef = chef && freigabe.data !== null && !!mitglieder;'));
  check('Formular hat die Sprung-Kennung', es.includes('id={ANORDNEN_ID}'));
  check('Knopf neben „Heute kein Einsatz nötig“ (nur Übersicht)', ke.includes('{einObjekt ? objektAnordnen : <AnordnenSprung />}'));
  check('Knopf öffnet das Formular und scrollt hin, nur wenn es da ist', sp.includes('d.open = true') && sp.includes('scrollIntoView') && sp.includes('if (!da) return null'));
}

console.log('\n[8] Wetter-Hinweis bei „Heute kein Einsatz nötig“ (nur Hinweis, keine Freigabe)');
{
  const wl = lies('src/winterdex/WetterLageHinweis.tsx');
  const ke = lies('src/winterdex/KeinEinsatzKnopf.tsx');
  check('nur Stufe „Glätte unwahrscheinlich“ (hn-a0), nur frischer Stand, nur mit Wetter-Guide', wl.includes("lage.klasse === 'hn-a0'") && wl.includes('!l.d.karte_live') && wl.includes('faehigFuer(land).wetterGuide'));
  check('nur in der Übersicht-Karte (Leitung), nicht je Objekt', ke.includes('zusatz={objektId ? null : <WetterLageHinweis'));
  check('gibt nichts frei (kein Schreiben, kein RPC)', !/\.rpc\(|\.insert\(|\.update\(/.test(wl));
  for (const l of ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da']) {
    if (!JSON.parse(lies(`src/i18n/${l}/wd.json`))['wd.WetterLageHinweis.text']) check(`Text ${l}`, false);
  }
  check('Text in 13 Sprachen', true);
}

console.log('\n[9] Anordnen vorbereitet: Objektseite (nur dieses Objekt) + Glätte-Vorschlag (alle, Uhrzeit)');
{
  const es = lies('src/winterdex/EinsatzSteuerung.tsx');
  const ke = lies('src/winterdex/KeinEinsatzKnopf.tsx');
  const sp = lies('src/winterdex/AnordnenSprung.tsx');
  const gv = lies('src/winterdex/GlaetteVorschlag.tsx');
  check('Formular übernimmt die Vorwahl (Objekt/alle + Uhrzeit, auch beim Öffnen)', es.includes('useAnordnenVorwahl({') && es.includes('setZeitIdx(vorwahl.index(z));'));
  check('Objektseite: Knopf springt zur Übersicht/Objektliste mit ?anordnen=', ke.includes('objektAnordnen={objektId ? <AnordnenObjekt objektId={objektId} /> : null}') && sp.includes("lastIndexOf('/objekte/')") && sp.includes('?anordnen='));
  check('?anordnen= wird nach dem Übernehmen aus der Adresse entfernt', sp.includes("n.delete('anordnen')") && sp.includes('{ replace: true }'));
  check('Vorschlag nur ab „wahrscheinlich“, frischer Stand, Wetter-Guide, ohne laufende Anordnung', gv.includes("lage.klasse !== 'hn-a2' && lage.klasse !== 'hn-a3'") && gv.includes('!l.d.karte_live') && gv.includes('faehigFuer(land).wetterGuide') && gv.includes('if (laeuft) return null'));
  check('Vorschlag schickt nichts ab (nur Formular vorbereiten)', !/einsatzAnordnen|\.rpc\(/.test(gv) && gv.includes('anordnenVorbereiten({ ab: beginn })'));
  check('Steuerung zeigt den Vorschlag über dem Formular', es.includes('<GlaetteVorschlag client={client} orgId={orgId} tz={tz} laeuft={anweisungen.length > 0} />'));
  for (const l of ['en', 'fr', 'it', 'nl', 'pl', 'cs', 'hu', 'ro', 'bg', 'fi', 'sv', 'nb', 'da']) {
    const j = JSON.parse(lies(`src/i18n/${l}/wd.json`));
    if (!['ab', 'text', 'knopfAb', 'knopfJetzt'].every((k) => j['wd.GlaetteVorschlag.' + k]) || !j['wd.GlaetteVorschlag.ab'].includes('{{wort}}')) check(`Texte ${l}`, false);
  }
  check('Texte in 13 Sprachen', true);
}

console.log(`\n${fail ? 'FEHLER' : 'alles grün'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
