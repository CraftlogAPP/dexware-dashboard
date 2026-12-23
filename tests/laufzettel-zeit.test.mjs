// Laufzettel-Zeiterfassung im Dashboard: reine Logik (src/pinndex/zeit/logic.ts) und Druck/Excel (zeitDruck.ts, zeitExport.ts)
// ohne Server. Worum es geht: Stimmen Arbeitstag, Summen, Hinweise, Soll/Saldo, Zustand „Wer ist wann wo“, Stundenzettel und
// Fußnoten so, wie Chef, Mitarbeiter und Prüfer sie lesen?
//   Aufruf:  node tests/laufzettel-zeit.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
const Z = await import(pathToFileURL(path.join(here, '../src/pinndex/zeit/logic.ts')).href);
const D = await import(pathToFileURL(path.join(here, '../src/pinndex/zeit/zeitDruck.ts')).href);
const X = await import(pathToFileURL(path.join(here, '../src/pinndex/zeit/zeitExport.ts')).href);
const L = await import(pathToFileURL(path.join(here, '../src/pinndex/logic.ts')).href);

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = '') => {
  cond ? pass++ : fail++;
  console.log((cond ? '  ✔ ' : '  ✘ ') + name + (extra && !cond ? '  → ' + extra : ''));
};

// Fester „Jetzt“: Mittwoch, 25.11.2026 15:00 Ortszeit (Tests laufen in jeder Zeitzone gleich, weil alles lokal gebaut wird)
const T = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const NOW = T(2026, 11, 25, 15, 0);
let n = 0;
const B = (art, von, bis, extra = {}) => ({
  id: `b${++n}`,
  org_id: 'o',
  user_id: 'u1',
  user_name: 'Tom',
  art,
  job_id: art === 'auftrag' ? 'j1' : null,
  kunde: art === 'auftrag' ? 'Familie Maier' : null,
  beginn: new Date(von).toISOString(),
  ende: bis === null ? null : new Date(bis).toISOString(),
  nachgetragen: false,
  notiz: null,
  korrigiert_von: null,
  korrigiert_name: null,
  korrigiert_am: null,
  korrektur_grund: null,
  nachgereicht_am: null,
  gestrichen_am: null,
  gestrichen_von: null,
  gestrichen_name: null,
  gestrichen_grund: null,
  created_at: new Date(von).toISOString(),
  updated_at: new Date(von).toISOString(),
  ...extra,
});
const ORG_DE = { land: 'DE', soll_woche_min: 2400, soll_tage: [1, 2, 3, 4, 5] };
const ORG_AT = { land: 'AT', soll_woche_min: null, soll_tage: [1, 2, 3, 4, 5] };

console.log('[1] Arbeitstag, Summen');
const montag = [
  B('fahrt', T(2026, 11, 23, 7, 0), T(2026, 11, 23, 7, 30)),
  B('auftrag', T(2026, 11, 23, 7, 30), T(2026, 11, 23, 12, 0)),
  B('pause', T(2026, 11, 23, 12, 0), T(2026, 11, 23, 12, 30)),
  B('auftrag', T(2026, 11, 23, 12, 30), T(2026, 11, 23, 15, 30), { kunde: 'Huber GmbH', job_id: 'j2' }),
  B('fahrt', T(2026, 11, 23, 15, 30), T(2026, 11, 23, 16, 0)),
];
let tage = Z.tageDerPerson(montag, new Date(2026, 10, 23), new Date(2026, 10, 24), ORG_DE, NOW);
let t = tage[0];
ok('ein Tag, Beginn 07:00, Ende 16:00', tage.length === 1 && Z.uhr(t.beginn) === '07:00' && Z.uhr(t.ende) === '16:00', JSON.stringify([t.beginn, t.ende]));
ok('Arbeitszeit 8:30 (ohne Pause), beim Kunden 7:30, Fahrt 1:00, Pause 0:30',
  t.summen.arbeit === 510 && t.summen.kunde === 450 && t.summen.fahrt === 60 && t.summen.pause === 30, JSON.stringify(t.summen));
ok('Kunden in Reihenfolge', JSON.stringify(t.kunden) === '["Familie Maier","Huber GmbH"]');
ok('keine Hinweise bei 8:30 h mit 30 Min. Pause (DE)', t.hinweise.length === 0, t.hinweise.join(' | '));
ok('Soll Montag 8:00 (40 h, Mo–Fr)', t.soll === 480);

console.log('\n[2] Nachtschicht bleibt ein Tag, Lücke über 6 Std. = neuer Tag');
const nacht = [B('sonst', T(2026, 11, 20, 22, 0), T(2026, 11, 21, 2, 0)), B('sonst', T(2026, 11, 21, 2, 30), T(2026, 11, 21, 6, 0))];
tage = Z.tageDerPerson(nacht, new Date(2026, 10, 20), new Date(2026, 10, 22), ORG_AT, NOW);
ok('22–6 Uhr zählt zum Freitag (Tag des Beginns), Samstag leer', tage[0].summen.arbeit === 450 && tage[1].summen.arbeit === 0, JSON.stringify(tage.map((x) => x.summen.arbeit)));
const geteilt = [B('sonst', T(2026, 11, 24, 6, 0), T(2026, 11, 24, 9, 0)), B('sonst', T(2026, 11, 24, 16, 0), T(2026, 11, 24, 19, 0))];
ok('Lücke 7 Std. = zwei Arbeitstage, aber derselbe Kalendertag (6 h)', Z.ketten(geteilt, NOW).length === 2 && Z.tageDerPerson(geteilt, new Date(2026, 10, 24), new Date(2026, 10, 25), ORG_AT, NOW)[0].summen.arbeit === 360);

console.log('\n[3] Hinweise');
const lang = [B('auftrag', T(2026, 11, 19, 6, 0), T(2026, 11, 19, 17, 0))];
t = Z.tageDerPerson(lang, new Date(2026, 10, 19), new Date(2026, 10, 20), ORG_DE, NOW)[0];
ok('DE 11 h ohne Pause: Pause-Hinweis (45 Min., § 4 ArbZG) und Höchstgrenze 10 h (§ 3 ArbZG)',
  t.hinweise.some((h) => /45 Minuten Pause.*§ 4 ArbZG/.test(h)) && t.hinweise.some((h) => /Höchstgrenze von 10 Stunden \(§ 3 ArbZG\)/.test(h)), t.hinweise.join(' | '));
t = Z.tageDerPerson(lang, new Date(2026, 10, 19), new Date(2026, 10, 20), ORG_AT, NOW)[0];
ok('AT 11 h: 30 Min. Pause (§ 11 AZG), keine Höchstgrenze (12 h)', t.hinweise.some((h) => /30 Minuten Pause.*§ 11 AZG/.test(h)) && !t.hinweise.some((h) => /Höchstgrenze/.test(h)), t.hinweise.join(' | '));
t = Z.tageDerPerson(lang, new Date(2026, 10, 19), new Date(2026, 10, 20), { land: 'CH' }, NOW)[0];
ok('CH 11 h: 60 Min. Pause (Art. 15 ArG), keine Tagesgrenze', t.hinweise.some((h) => /60 Minuten Pause.*Art\. 15 ArG/.test(h)) && !t.hinweise.some((h) => /Höchstgrenze/.test(h)));
const ruhe = [B('sonst', T(2026, 11, 17, 12, 0), T(2026, 11, 17, 23, 0)), B('sonst', T(2026, 11, 18, 6, 0), T(2026, 11, 18, 10, 0))];
tage = Z.tageDerPerson(ruhe, new Date(2026, 10, 17), new Date(2026, 10, 19), ORG_AT, NOW);
ok('Ruhezeit 7 h statt 11 h (§ 12 AZG) am zweiten Tag', tage[1].hinweise.some((h) => /Nur 7:00 h Ruhezeit.*§ 12 AZG/.test(h)), tage[1].hinweise.join(' | '));
// Unbekanntes Land (23.12.2026): nie österreichisches Recht als Rückfall
ok('Land: ohne Angabe wie bisher AT, DE/AT/CH unverändert, sonst XX', [null, undefined, '', 'AT', 'DE', 'CH', 'FR', 'XX'].map(Z.lawLandOf).join() === 'AT,AT,AT,AT,DE,CH,XX,XX');
ok('FR: 11 h ohne Pause und kurze Ruhezeit → kein Gesetzes-Hinweis', Z.tageDerPerson(lang, new Date(2026, 10, 19), new Date(2026, 10, 20), { land: 'FR' }, NOW)[0].hinweise.length === 0 && Z.tageDerPerson(ruhe, new Date(2026, 10, 17), new Date(2026, 10, 19), { land: 'FR' }, NOW).every((x) => x.hinweise.length === 0));
ok('FR: keine Feiertage, keine Pflicht-Pause, neutraler Titel', Z.feiertage(2026, 'XX').size === 0 && Z.pauseNoetig(13 * 60, 'XX') === 0 && Z.lawBuch('XX') === 'Arbeitszeitaufzeichnung' && Z.lawName('XX') === '');
const offenAlt = [B('fahrt', T(2026, 11, 24, 7, 0), T(2026, 11, 24, 8, 0)), B('auftrag', T(2026, 11, 24, 8, 0), null)];
tage = Z.tageDerPerson(offenAlt, new Date(2026, 10, 24), new Date(2026, 10, 25), ORG_AT, NOW);
ok('offen seit gestern (über 16 Std.): „Ende fehlt“, zählt nicht', tage[0].endeFehlt && tage[0].summen.arbeit === 60 && /Ende fehlt/.test(tage[0].hinweise[0] ?? ''), JSON.stringify(tage[0].summen));
const nachtOffen = [B('sonst', T(2026, 11, 24, 22, 0), null)];
ok('offen seit gestern 22 Uhr, jetzt 09:00 → kein „Ende fehlt“ (Nachtschicht)', !Z.endeFehlt(nachtOffen[0], T(2026, 11, 25, 9, 0)));
ok('… jetzt 15:00 → „Ende fehlt“', Z.endeFehlt(nachtOffen[0], NOW));
const heuteOffen = [B('fahrt', T(2026, 11, 25, 7, 0), T(2026, 11, 25, 7, 30)), B('auftrag', T(2026, 11, 25, 7, 30), null)];
t = Z.tageDerPerson(heuteOffen, new Date(2026, 10, 25), new Date(2026, 10, 26), ORG_DE, NOW)[0];
ok('heute offen: zählt bis jetzt (8:00), kein Pausen-Hinweis solange der Tag läuft', t.offen && t.summen.arbeit === 480 && !t.hinweise.length, JSON.stringify([t.summen, t.hinweise]));
const ueber = [B('fahrt', T(2026, 11, 16, 7, 0), T(2026, 11, 16, 9, 0)), B('auftrag', T(2026, 11, 16, 8, 0), T(2026, 11, 16, 10, 0))];
t = Z.tageDerPerson(ueber, new Date(2026, 10, 16), new Date(2026, 10, 17), ORG_AT, NOW)[0];
ok('Überschneidung erkannt', t.ueberschneidung && t.hinweise.some((h) => /überschneiden/.test(h)));

console.log('\n[4] Gestrichen, Kennzeichen, Fußnoten');
const mitStrich = [
  B('auftrag', T(2026, 11, 23, 8, 0), T(2026, 11, 23, 12, 0), { korrigiert_am: '2026-11-24T08:00:00Z', korrigiert_name: 'Petra', korrektur_grund: 'länger beim Kunden' }),
  B('fahrt', T(2026, 11, 23, 12, 0), T(2026, 11, 23, 13, 0), { gestrichen_am: '2026-11-24T09:00:00Z', gestrichen_name: 'Sabine', gestrichen_grund: 'doppelt erfasst' }),
  B('fahrt', T(2026, 11, 23, 13, 0), T(2026, 11, 23, 13, 30), { nachgereicht_am: '2026-12-03T10:00:00Z' }),
];
t = Z.tageDerPerson(mitStrich, new Date(2026, 10, 23), new Date(2026, 10, 24), ORG_AT, NOW)[0];
ok('gestrichener Block zählt nicht, steht aber dabei', t.summen.arbeit === 270 && t.gestrichen.length === 1 && t.korrigiert && t.nachgereicht);
const verlauf = [{ id: 1, zeit_id: mitStrich[0].id, org_id: 'o', actor_id: 'p', actor_name: 'Petra', actor_rolle: 'dispatcher', at: '2026-11-24T08:00:00Z', art: 'korrektur',
  vorher: { art: 'auftrag', beginn: mitStrich[0].beginn, ende: new Date(T(2026, 11, 23, 11, 30)).toISOString() }, nachher: { art: 'auftrag', beginn: mitStrich[0].beginn, ende: mitStrich[0].ende }, grund: 'länger beim Kunden' }];
const fn = Z.fussnoten(mitStrich, verlauf);
ok('Fußnote Korrektur aus dem Verlauf: wer, wann, alt → neu, Grund',
  /korrigiert am 24\.11\.2026 von Petra \(Büro\): Ende 11:30 → 12:00 — „länger beim Kunden“/.test(fn.liste[0]?.text ?? ''), fn.liste[0]?.text);
ok('Fußnote gestrichen ohne Verlauf aus den Kennzeichen', fn.liste.some((f) => /gestrichen am 24\.11\.2026 von Sabine — „doppelt erfasst“/.test(f.text)));
ok('Fußnote nachgereicht', fn.liste.some((f) => /nachgereicht am 03\.12\.2026/.test(f.text)));
ok('Kennzeichen kurz', Z.kennzeichen(mitStrich[0]).join() === '✎ korrigiert von Petra');

console.log('\n[5] Soll/Saldo, Feiertage');
const woche = [];
for (const d of [23, 24]) woche.push(B('sonst', T(2026, 11, d, 8, 0), T(2026, 11, d, 17, 0)), B('pause', T(2026, 11, d, 12, 0), T(2026, 11, d, 12, 30)));
tage = Z.tageDerPerson(woche, new Date(2026, 10, 23), new Date(2026, 10, 30), ORG_DE, NOW);
let s = Z.zeitraumSumme(tage, ORG_DE, NOW);
ok('Soll bis heute: Mo + Di voll, Mi (heute) ohne Arbeit = 0 → 16 h', s.soll === 960, String(s.soll));
ok('Arbeitszeit: Pause liegt innerhalb des sonst-Blocks (Überschneidung) — beide zählen getrennt', s.arbeit === 1080 && s.pause === 60, JSON.stringify(s));
ok('Saldo = Arbeit − Soll', s.saldo === 120);
ok('ohne Normalarbeitszeit kein Soll/Saldo', Z.zeitraumSumme(tage, ORG_AT, NOW).soll === null);
ok('Feiertage DE 2026: 3.10. und 25.12.', Z.feiertage(2026, 'DE').get('2026-10-03') === 'Tag der Deutschen Einheit' && Z.feiertage(2026, 'DE').has('2026-12-25'));
ok('Feiertag AT 8.12. ohne Soll', Z.tagesSoll(Z.sollOf({ soll_woche_min: 2400, soll_tage: [1, 2, 3, 4, 5] }), new Date(2026, 11, 8), Z.feiertage(2026, 'AT')) === 0);
ok('38,5 h → 2310 Min., 81 h abgelehnt', Z.wochenStunden('38,5') === 2310 && Z.wochenStunden('81') === null && Z.wochenStunden('38:30') === 2310);
ok('Soll-Text', Z.sollText(Z.sollOf(ORG_DE)) === '40 h/Woche · Mo–Fr');

console.log('\n[6] Zustand jetzt (Übersicht) — nie „unterwegs“');
const heute = [B('fahrt', T(2026, 11, 25, 7, 0), T(2026, 11, 25, 7, 30)), B('auftrag', T(2026, 11, 25, 7, 30), null)];
let j = Z.jetztVon(heute, NOW);
ok('beim Kunden seit 07:30', j.art === 'kunde' && Z.jetztText(j) === 'bei Familie Maier seit 07:30' && j.heute === 480, Z.jetztText(j));
j = Z.jetztVon([B('fahrt', T(2026, 11, 25, 14, 10), null)], NOW);
ok('zwischen Aufträgen', Z.jetztText(j) === 'zwischen Aufträgen seit 14:10');
j = Z.jetztVon([B('sonst', T(2026, 11, 25, 8, 0), T(2026, 11, 25, 12, 0)), B('pause', T(2026, 11, 25, 12, 0), null)], NOW);
ok('Pause', Z.jetztText(j) === 'Pause seit 12:00');
j = Z.jetztVon([B('sonst', T(2026, 11, 25, 6, 0), T(2026, 11, 25, 10, 20))], NOW);
ok('Feierabend 10:20', Z.jetztText(j) === 'Feierabend 10:20');
j = Z.jetztVon([B('sonst', T(2026, 11, 24, 6, 0), T(2026, 11, 24, 10, 20))], NOW);
ok('gestern gearbeitet, heute nichts: „noch nicht begonnen“', Z.jetztText(j) === 'noch nicht begonnen');
j = Z.jetztVon(offenAlt, NOW);
ok('offener Block von gestern: nicht „arbeitet“, sondern Ende fehlt', j.art !== 'kunde' && j.endeFehlt, JSON.stringify(j));

console.log('\n[7] Tagesband');
const seg = Z.bandSegmente(heute, T(2026, 11, 25), T(2026, 11, 26), NOW);
ok('Abschnitte: Fahrt + laufender Kunde bis jetzt', seg.length === 2 && seg[1].offen && seg[1].bis === NOW && seg[1].text === 'Familie Maier');
const achse = Z.bandAchse([{ von: T(2026, 11, 25, 5, 10), bis: T(2026, 11, 25, 19, 40) }], new Date(2026, 10, 25));
ok('Achse mindestens 6–18, erweitert auf 5–20', achse.von === 5 && achse.bis === 20, JSON.stringify(achse));

console.log('\n[8] Stundenzettel');
const zettel = [
  B('fahrt', T(2026, 11, 26, 7, 0), T(2026, 11, 26, 7, 20)),
  B('auftrag', T(2026, 11, 26, 7, 20), T(2026, 11, 26, 12, 0)),
  B('auftrag', T(2026, 11, 26, 13, 0), T(2026, 11, 26, 17, 50), { user_id: 'u2', user_name: 'Ali' }),
  B('auftrag', T(2026, 11, 26, 9, 0), T(2026, 11, 26, 10, 0), { job_id: 'jX', kunde: 'Andere' }),
];
let zz = Z.stundenzettel(zettel, { jobId: 'j1' }, true, 'u1', NOW);
ok('je Auftrag: Anfahrt + 2 Kundenzeilen, Helfer markiert, fremder Auftrag nicht', zz.length === 3 && zz[0].anfahrt && zz[0].min === 20 && zz[2].helfer && zz[2].person === 'Ali', JSON.stringify(zz.map((x) => [x.person, x.min, x.anfahrt, x.helfer])));
zz = Z.stundenzettel(zettel, { kunde: 'Familie Maier' }, false, null, NOW);
ok('je Kunde ohne Anfahrt', zz.length === 2 && zz.every((x) => !x.anfahrt));

console.log('\n[9] Druck (PDF) und Excel');
const html = D.arbeitszeitbuchHtml({
  orgName: 'Muster <GmbH>',
  monat: new Date(2026, 10, 1),
  land: 'DE',
  soll: Z.sollOf(ORG_DE),
  personen: [{ name: 'Tom "Berger"', tage: Z.tageDerPerson(mitStrich, new Date(2026, 10, 1), new Date(2026, 11, 1), ORG_DE, NOW), blocks: mitStrich, verlauf }],
  now: NOW,
});
ok('Arbeitszeitbuch: jeder Kalendertag (30 Zeilen) + Unterschriften', (html.match(/<tr class="(tag|frei)/g) ?? []).length === 30 && /Unterschrift Mitarbeiter\/in/.test(html) && /Unterschrift Arbeitgeber\/in/.test(html));
ok('Arbeitszeitbuch: Werte maskiert (kein rohes < oder ")', /Muster &lt;GmbH&gt;/.test(html) && /Tom &quot;Berger&quot;/.test(html) && !/<GmbH>/.test(html));
ok('Arbeitszeitbuch: Fußnoten + Fußtext', /Ende 11:30 → 12:00/.test(html) && /Fahrten zwischen Kunden zählen zur Arbeitszeit/.test(html) && /nachgereicht am 03\.12\.2026/.test(html));
const offenFR = [B('auftrag', T(2026, 11, 24, 8, 0), null)];
const htmlFR = D.arbeitszeitbuchHtml({ orgName: 'Muster', monat: new Date(2026, 10, 1), land: 'XX', soll: null, personen: [{ name: 'Tom', tage: Z.tageDerPerson(offenFR, new Date(2026, 10, 1), new Date(2026, 11, 1), { land: 'FR' }, NOW), blocks: offenFR, verlauf: [] }], now: NOW });
ok('Arbeitszeitbuch FR: Hinweis „Ende fehlt“ bleibt, kein Paragraf, keine leere Klammer', /Hinweise Arbeitszeit — ohne Gewähr/.test(htmlFR) && /Ende fehlt/.test(htmlFR) && !/§|Art\.|AZG|ArbZG|\(\)|undefined/.test(htmlFR));
// Land nicht gewählt (23.12.2026): am Bildschirm nach der Zeitzone, Druck und Excel auf jedem Gerät gleich und neutral
ok('Land der Zeitzone: Wien, Berlin, Zürich, sonst keine Angabe', ['Europe/Vienna', 'Europe/Berlin', 'Europe/Zurich', 'Europe/Rome'].map((z) => Z.zeitzonenLand(z)).join() === 'AT,DE,CH,');
ok('gewähltes Land gewinnt, ohne Angabe zählt die Zeitzone', Z.mitLand({ land: 'AT' }, 'Europe/Berlin').land === 'AT' && Z.mitLand({ land: null }, 'Europe/Berlin').land === 'DE' && Z.lawLandOf(Z.mitLand({ land: null }, 'Europe/Rome').land) === 'AT');
const ohne = Z.buchOrg({ ...ORG_AT, land: null, soll_woche_min: 2400 });
ok('Arbeitszeitbuch ohne Land: neutral und ohne Soll; mit Land unverändert', ohne.land === 'XX' && ohne.soll_woche_min === null && Z.buchOrg(ORG_DE) === ORG_DE);
const ohneTage = Z.tageDerPerson(mitStrich, new Date(2026, 10, 1), new Date(2026, 11, 1), ohne, NOW);
const htmlOhne = D.arbeitszeitbuchHtml({ orgName: 'Muster', monat: new Date(2026, 10, 1), land: Z.lawLandOf(ohne.land), soll: Z.sollOf(ohne), ohneLand: true, personen: [{ name: 'Tom', tage: ohneTage, blocks: mitStrich, verlauf }], now: NOW });
ok('Druck ohne Land: kein Paragraf, keine Feiertage, kein Soll, Grund im Fuß', !/§|AZG|ArbZG|Allerheiligen|class="n">Soll</.test(htmlOhne) && /Für den Betrieb ist kein Land gewählt/.test(htmlOhne) && !/kein Land gewählt/.test(html));
const infoOhne = JSON.stringify(X.zeitSheets({ orgName: 'Muster', zeitraum: 'November 2026', land: 'XX', ohneLand: true, personen: [{ name: 'Tom', tage: ohneTage, blocks: mitStrich }], now: NOW }));
ok('Excel ohne Land: neutrale Grundlage mit Grund', /Arbeitszeitaufzeichnung\. Für den Betrieb ist kein Land gewählt/.test(infoOhne) && !/26 AZG|ArbZG/.test(infoOhne));
const zhtml = D.stundenzettelHtml({ orgName: 'Muster', titel: 'Familie Maier', unter: 'Hauptstraße 5', zeilen: Z.stundenzettel(zettel, { jobId: 'j1' }, true, 'u1', NOW), notiz: 'Leitung <neu>', now: NOW });
ok('Stundenzettel: Summe 2 Stellen (0,33 + 4,67 + 4,83 = 9,83), Unterschrift Kunde, maskiert', /9,83/.test(zhtml) && /Unterschrift Kunde/.test(zhtml) && /Leitung &lt;neu&gt;/.test(zhtml), zhtml.match(/Summe[^<]*<[^>]*>[^<]*/)?.[0]);
const sheets = X.zeitSheets({ orgName: 'Muster', zeitraum: 'November 2026', land: 'DE', personen: [{ name: 'Tom', tage: Z.tageDerPerson(mitStrich, new Date(2026, 10, 1), new Date(2026, 11, 1), ORG_DE, NOW), blocks: mitStrich }], now: NOW });
const names = sheets.map((x) => x.name);
ok('Excel: Blätter Tage, Blöcke, Gestrichen, Info', JSON.stringify(names) === '["Tage","Blöcke","Gestrichen","Info"]', JSON.stringify(names));
const tageRows = sheets[0].rows;
ok('Excel Tage: nur Tage mit Zeiten, Stunden 2 Stellen', tageRows.length === 1 && tageRows[0].includes(4.5), JSON.stringify(tageRows[0]));
ok('Excel Blöcke: gestrichene NICHT im Blatt Blöcke', sheets[1].rows.length === 2 && sheets[2].rows.length === 1);

console.log('\n[Entscheide Team-Lead 01.12.] A1 umhängen, A3 Probleme');
ok('A1: laufend an andere Person → gesperrt', L.umhaengenGesperrt({ status: 'running', assignee_id: 'a' }, 'b'));
ok('A1: laufend → „nicht zugewiesen“ gesperrt', L.umhaengenGesperrt({ status: 'running', assignee_id: 'a' }, null));
ok('A1: pausiert → frei; Zuweisung unverändert → frei', !L.umhaengenGesperrt({ status: 'paused', assignee_id: 'a' }, 'b') && !L.umhaengenGesperrt({ status: 'running', assignee_id: 'a' }, undefined) && !L.umhaengenGesperrt({ status: 'running', assignee_id: 'a' }, 'a'));
{
  const n = Date.now();
  const v = (d) => new Date(n - d * 86_400_000).toISOString();
  const p = L.problemeDerWoche([
    { id: '1', status: 'done', outcome: 'problem', finished_at: v(2) },
    { id: '2', status: 'done', outcome: 'problem', finished_at: v(9) },
    { id: '3', status: 'done', outcome: 'ok', finished_at: v(1) },
    { id: '4', status: 'done', outcome: 'problem', finished_at: v(0.5) },
    { id: '5', status: 'canceled', outcome: 'problem', finished_at: v(1) },
  ], n);
  ok('A3: nur Probleme der letzten 7 Tage, neueste zuerst', p.map((x) => x.id).join(',') === '4,1', JSON.stringify(p.map((x) => x.id)));
}

// Klicktest 01.12.: Verlauf nur sichtbare Änderungen, kurze Blöcke, Soll des laufenden Tags
{
  const iso = (ms) => new Date(ms).toISOString();
  const b0 = T(2026, 12, 1, 17, 7) + 23_000;
  const txt = Z.aenderungText({ art: 'korrigiert', vorher: { art: 'fahrt', beginn: iso(T(2026, 12, 1, 16, 17)), ende: iso(b0) }, nachher: { art: 'fahrt', beginn: iso(T(2026, 12, 1, 16)), ende: iso(T(2026, 12, 1, 17, 7)) } });
  ok('Verlauf: 17:07:23 → 17:07:00 ist keine sichtbare Änderung', txt === 'Beginn 16:17 → 16:00', txt);
  const kurz = { beginn: iso(T(2026, 12, 1, 19, 39)), ende: iso(T(2026, 12, 1, 19, 39) + 20_000), nachgetragen: false, korrigiert_am: null, nachgereicht_am: null, gestrichen_am: null };
  ok('Liste: unter 30 Sek. ohne Kennzeichen ausgeblendet, 40 Sek. (gerundet 0:01) sichtbar', Z.kurzUndUnmarkiert(kurz) === true && !Z.kurzUndUnmarkiert({ ...kurz, ende: iso(T(2026, 12, 1, 19, 39) + 40_000) }));
  ok('Liste: kurz, aber korrigiert/nachgetragen/offen → sichtbar', !Z.kurzUndUnmarkiert({ ...kurz, korrigiert_am: kurz.ende }) && !Z.kurzUndUnmarkiert({ ...kurz, nachgetragen: true }) && !Z.kurzUndUnmarkiert({ ...kurz, ende: null }));
  const tag = { key: '2026-12-01', soll: 480, blocks: [{}], offen: true, summen: { arbeit: 129 } };
  ok('Soll: laufender Tag zählt höchstens das Gearbeitete, nach Feierabend voll, Vortag voll', Z.sollGezaehlt(tag, '2026-12-01') === 129 && Z.sollGezaehlt({ ...tag, offen: false }, '2026-12-01') === 480 && Z.sollGezaehlt(tag, '2026-12-02') === 480);
}

console.log(`\n${fail ? '✘' : '✔'} Laufzettel-Zeit: ${pass} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
