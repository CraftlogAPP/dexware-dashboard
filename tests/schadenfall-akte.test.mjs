// Prüft Schadenfall-Akte und Winterdienst-Plan (src/winterdex/schadenfallAkte.ts, winterdienstPlan.ts, akteDaten.ts):
//   • Server-Antwort lesen (Vertrag v1 von schadenfall_akte), kaputte Zeilen fallen weg, Absagen → null
//   • Zeitpunkt aus Datum + Uhrzeit in der Ortszeit des Betriebs (Winter/Sommer, ungültige Tage), Grenzen
//   • Niederschlagsart je Stunde (GeoSphere-Code, Wettercode Station/Modell), Fahrt-Nähe zum Objekt
//   • „Was die Daten zeigen“: Tatsachen mit Uhrzeit, Tag OHNE Einsatz ehrlich, Quelle JE WARNUNG
//   • PDF: Uhrzeiten immer Wien (auch auf einem Rechner in New York), Prüfcodes, Fotos, Free ohne Wetter und ohne Werbung,
//     Server ohne Funktion, alte Zeitpunkte (35 Tage), Ausland ohne Warnungen, HTML-Sonderzeichen entschärft
//   • Plan: Stand, Tour-Reihenfolge, „nicht hinterlegt“ statt erfundener Werte, alles leer ohne Absturz
//   • Wortwahl: nie gerichtsfest/rechtssicher/garantiert/rechtzeitig — in allen PDFs und Quelltexten
//   • Quelltext-Wächter: Menü nur Inhaber/Verwalter, Knopf am Objekte-Kopf, RPC-Vertrag = SQL-Nachtrag, Vorschau
//
//   Aufruf:  node tests/schadenfall-akte.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
process.env.TZ = 'America/New_York'; // Gerät in anderer Zeitzone: die Akte muss trotzdem Wiener Ortszeit zeigen
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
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
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

const A = await web('src/winterdex/schadenfallAkte.ts');
const P = await web('src/winterdex/winterdienstPlan.ts');
const R = await web('src/winterdex/report.ts');
const B = await web('src/dev/akteBeispiel.ts');
const { LEGAL_BASIS } = await web('src/winterdex/types.ts');
const { withWatermark } = await web('src/winterdex/pro.ts');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const teil = (t) => console.log(`\n${t}`);
const nurText = (html) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
const VERBOTEN = /gerichtsfest|rechtssicher|garantiert|rechtzeitig|pflicht erf[üu]llt|versp[äa]tet|zu sp[äa]t|beweist|schuld/i;
const TZ = 'Europe/Vienna';

// ------------------------------------------------------------------------------------------------------------------
teil('[1] Server-Antwort lesen');
{
  const roh = {
    v: 1, zeitpunkt: '2026-12-03T06:40:00Z', pro: true,
    mitteilungen: [{ id: 1, kart: 'K2', titel: 'T', text: 'x', zeit: '2026-12-03T01:45:00Z', kritisch: true }, { id: 2, kart: 'K5' }],
    wetter: {
      zelle: 'z4864_1054', ort: 'warn_ort', land: 'AT', gemeinde: 'Musterhausen', ort_name: null,
      stunden: [{ ts: 1764745200, t: -2.5, td: -3.4, rh: 91, mm: 0, sf: 0, pt: 0, ww: null, q: 'a' }, { ts: 'kaputt', q: 'a' }, { ts: 1764741600, t: -2.1, q: 'n' }],
      episoden: [{ art: 'schnee', beginn: '2026-12-02T19:15:00Z', ende: null, ende_bestaetigt: false, menge_mm: 2.8 }, { art: 'x' }],
      tage: [{ tag: '2026-12-03', tmin: -2.6, abdeckung_pct: 100 }],
      amtlich: [{ quelle: 'geosphere', typ: 4, stufe: 1, beginn: '2026-12-02T23:00:00Z', ende: '2026-12-03T10:00:00Z', text: null, erstmals_at: '2026-12-02T14:12:00Z' }, { typ: 4 }],
    },
  };
  const d = A.akteLesen(roh);
  check('1a gültige Antwort gelesen, Mitteilung ohne Zeit fällt weg', d && d.pro === true && d.mitteilungen.length === 1 && d.mitteilungen[0].kritisch === true, d);
  check('1b Stunden: kaputte Zeile weg, aufsteigend sortiert', gleich(d.wetter.stunden.map((s) => s.ts), [1764741600, 1764745200]), d.wetter.stunden);
  check('1c Episode ohne Beginn weg, offenes Ende bleibt null', d.wetter.episoden.length === 1 && d.wetter.episoden[0].ende === null);
  check('1d Warnung ohne Quelle/Zeiten weg, Quelle bleibt', d.wetter.amtlich.length === 1 && d.wetter.amtlich[0].quelle === 'geosphere');
  check('1e Absage (fehler) und Unsinn → null', A.akteLesen({ v: 1, fehler: 'keine_rechte' }) === null && A.akteLesen(null) === null && A.akteLesen({ v: 2 }) === null);
  const ohne = A.akteLesen({ v: 1, pro: false, mitteilungen: [], wetter: null });
  check('1f ohne Pro: wetter null', ohne && ohne.pro === false && ohne.wetter === null);
  const os = A.akteLesen({ v: 1, pro: true, mitteilungen: [], wetter: { zelle: null, grund: 'ohne_standort' } });
  check('1g ohne Standort: zelle null, Listen leer', os.wetter.zelle === null && os.wetter.stunden.length === 0);
}

// ------------------------------------------------------------------------------------------------------------------
teil('[2] Zeitpunkt in Ortszeit des Betriebs');
{
  check('2a Winter: 03.12.2026 07:40 Wien = 06:40 UTC', A.akteZeitpunkt('2026-12-03', '07:40', TZ) === Date.parse('2026-12-03T06:40:00Z'));
  check('2b Sommer: 01.07.2026 07:40 Wien = 05:40 UTC', A.akteZeitpunkt('2026-07-01', '07:40', TZ) === Date.parse('2026-07-01T05:40:00Z'));
  check('2c Zürich wie Wien, Berlin wie Wien', A.akteZeitpunkt('2026-12-03', '07:40', 'Europe/Zurich') === Date.parse('2026-12-03T06:40:00Z') && A.akteZeitpunkt('2026-12-03', '07:40', 'Europe/Berlin') === Date.parse('2026-12-03T06:40:00Z'));
  check('2d ungültig (31.02., 25:00, leer) → null', A.akteZeitpunkt('2026-02-31', '07:40', TZ) === null && A.akteZeitpunkt('2026-12-03', '25:00', TZ) === null && A.akteZeitpunkt('', '', TZ) === null);
  const jetzt = Date.parse('2026-12-11T08:00:00Z');
  check('2e Zukunft > 1 Std. abgelehnt, + 30 Min. erlaubt', !!A.zeitpunktFehler(jetzt + 2 * 3600e3, jetzt) && A.zeitpunktFehler(jetzt + 30 * 60e3, jetzt) === null);
  check('2f älter als 6 Jahre abgelehnt, fehlend erklärt', /sechs Jahre/.test(A.zeitpunktFehler(jetzt - 7 * 365 * 86400e3, jetzt) ?? '') && /Datum und Uhrzeit/.test(A.zeitpunktFehler(null, jetzt) ?? ''));
  check('2g Dauer-Texte', A.dauerText(108 * 60e3) === '1 Std. 48 Min.' && A.dauerText(35 * 60e3) === '35 Min.' && A.dauerText(3 * 3600e3) === '3 Std.');
  check('2h Zeit-Text Wien (Gerät in New York)', A.zeitText(Date.parse('2026-12-03T06:40:00Z'), TZ) === 'Do 03.12.2026, 07:40 Uhr', A.zeitText(Date.parse('2026-12-03T06:40:00Z'), TZ));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[3] Art je Stunde, Fahrt-Nähe');
{
  check('3a GeoSphere-Code: 12 gefrierender Niesel, 5 Schnee', A.stundenArt({ mm: 0.1, pt: 12, ww: null, q: 'a' }).wort === 'gefrierender Niesel' && A.stundenArt({ mm: 0.5, pt: 5, ww: null, q: 'a' }).gruppe === 'schnee');
  check('3b 0 mm = trocken (auch mit Code), ohne Wert —', A.stundenArt({ mm: 0, pt: 5, ww: null, q: 'n' }).wort === 'trocken' && A.stundenArt({ mm: null, pt: null, ww: null, q: 'n' }).wort === '—');
  check('3c Station (p): Wettercode 10 = gefrierend, Modell: 66 = gefrierend, 71 = Schnee',
    A.stundenArt({ mm: 0.2, pt: null, ww: 10, q: 'p' }).gruppe === 'gefrierend' && A.stundenArt({ mm: 0.2, pt: null, ww: 66, q: 'm' }).gruppe === 'gefrierend' && A.stundenArt({ mm: 0.2, pt: null, ww: 71, q: 'm' }).gruppe === 'schnee');
  check('3d Station-Code 10 ist bei Modell KEIN gefrierender Niederschlag (eigene Tabelle)', A.stundenArt({ mm: 0.2, pt: null, ww: 10, q: 'm' }).wort === 'Niederschlag');
  const track = [[[47.0710, 15.4400, 0, 5], [47.07005, 15.44003, 420, 6], [47.0690, 15.4400, 600, 5]]];
  const n = A.fahrtNaehe(track, '2026-12-03T04:30:00Z', 47.07, 15.44);
  check('3e nächster Punkt der Spur mit Uhrzeit', n && n.m <= 7 && n.at === '2026-12-03T04:37:00.000Z', n);
  check('3f ohne Objekt-Standort/ohne Spur → null', A.fahrtNaehe(track, '2026-12-03T04:30:00Z', null, null) === null && A.fahrtNaehe([], '2026-12-03T04:30:00Z', 47.07, 15.44) === null);
  check('3g Fahrt zählt: Strecke enthält Objekt ODER ≤ 100 m', A.fahrtZumObjekt({ geplant: true, naehe: null }) && A.fahrtZumObjekt({ geplant: false, naehe: { m: 90 } }) && !A.fahrtZumObjekt({ geplant: false, naehe: { m: 140 } }));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[4] Was die Daten zeigen');
{
  const k = A.akteKern(B.akteBeispiel('voll'));
  const alles = [k.satz, ...k.punkte].join('\n');
  check('4a Satz: letzter Einsatz davor 05:52 mit Abstand 1 Std. 48 Min.', /Letzter dokumentierter Einsatz vor dem Zeitpunkt: Do 03\.12\., 05:52 Uhr \(Gestreut, Splitt \(15 kg\), M\. Berger\) – 1 Std\. 48 Min\. vorher\./.test(k.satz), k.satz);
  check('4b Zählung davor/danach', /Einsätze im Zeitraum: 3 \(davor 2, danach 1\)/.test(alles), alles);
  check('4c erster danach 09:20', /Erster dokumentierter Einsatz nach dem Zeitpunkt: Do 03\.12\., 09:20 Uhr/.test(alles));
  check('4d Fahrt am Objekt vorbei 05:49, ca. 8 m', /zuletzt vor dem Zeitpunkt am Objekt vorbei: Do 03\.12\., 05:49 Uhr \(Tour Nord, nächster Punkt ca\. 8 m\)/.test(alles), alles);
  check('4e Räumzeit des Wochentags, nur hinterlegt', /Hinterlegte Räumzeit für Do: 06:00–22:00 Uhr\./.test(alles));
  check('4f Stunde des Zeitpunkts 07:00–08:00 mit Herkunft', /Stunde des Zeitpunkts \(07:00–08:00 Uhr\): tiefste Temperatur -2,5 °C.*\(berechnet, GS-Analyse\)/.test(alles), alles);
  check('4g tiefste Temperatur davor mit Uhrzeit', /Tiefste Temperatur in den 24 Stunden davor: -2,6 °C \(Do 03\.12\., 06:00 Uhr\)/.test(alles), alles);
  check('4h letzter Niederschlag davor: gefrierender Niesel 05:00–06:00', /letzte Stunde mit Niederschlag Do 03\.12\., 05:00–06:00 Uhr \(gefrierender Niesel\)/.test(alles), alles);
  check('4i Warnung zum Zeitpunkt mit QUELLE', /Zum Zeitpunkt gültige amtliche Warnung: Glatteis, Stufe Gelb \(Quelle: GeoSphere Austria\)/.test(alles), alles);
  check('4j Mitteilungen: 3, zuletzt 06:20, „Glätte gemessen“', /Mitteilungen an den Betrieb im Zeitraum: 3; zuletzt vor dem Zeitpunkt Do 03\.12\., 06:20 Uhr „Achtung Glatteis“; „Glätte gemessen“ gemeldet um Do 03\.12\., 06:20 Uhr/.test(alles), alles);
  const leer = A.akteKern(B.akteBeispiel('leer'));
  check('4k Tag OHNE Einsatz: ehrlich „kein Einsatz dokumentiert“', leer.satz === 'Im Zeitraum ± 24 Stunden um den Zeitpunkt ist an diesem Objekt kein Einsatz dokumentiert.', leer.satz);
  const e = B.akteBeispiel('voll');
  const nurDanach = A.akteKern({ ...e, ops: e.ops.filter((o) => Date.parse(o.started_at) > e.zeitpunkt) });
  check('4l nur Einsätze danach: „davor kein Einsatz“', /In den 24 Stunden vor dem Zeitpunkt ist an diesem Objekt kein Einsatz dokumentiert/.test(nurDanach.satz));
  const storno = A.akteKern({ ...e, ops: e.ops.map((o, i) => (i === 1 ? { ...o, canceled: true } : o)) });
  check('4m storniert zählt nicht als Einsatz, wird genannt', /16:05 Uhr/.test(storno.satz) && /zusätzlich 1 stornierter Eintrag/.test(storno.punkte.join(' ')), storno);
  const ohneRz = A.akteKern({ ...e, objekt: { ...e.objekt, duty_times: {} } });
  check('4n Räumzeit fehlt → nicht hinterlegt', ohneRz.punkte.some((p) => p === 'Räumzeit für Do: nicht hinterlegt.'));
  const dwd = B.akteBeispiel('voll');
  dwd.server.d.wetter.amtlich = [{ ...dwd.server.d.wetter.amtlich[0], quelle: 'dwd', stufe: 2 }];
  const kd = A.akteKern(dwd).punkte.join(' ');
  check('4o Warnung vom DWD: Quelle „Deutscher Wetterdienst“, Stufe als Zahl (nicht GeoSphere-Farbe)', /Glatteis, Stufe 2 \(Quelle: Deutscher Wetterdienst\)/.test(kd), kd);
}

// ------------------------------------------------------------------------------------------------------------------
teil('[5] PDF Schadenfall-Akte');
const voll = A.buildAkteHtml(B.akteBeispiel('voll'));
const vollText = nurText(voll);
{
  check('5a Kopf: Titel, Zeitpunkt, Zeitraum, Zone, Rechtsrahmen', /<h1>Schadenfall-Akte<\/h1>/.test(voll) && /Zeitpunkt: Do 03\.12\.2026, 07:40 Uhr/.test(vollText) && /Mi 02\.12\.2026, 07:40 Uhr bis Fr 04\.12\.2026, 07:40 Uhr/.test(vollText) && /Ortszeit Österreich \(Europe\/Vienna/.test(vollText) && voll.includes(LEGAL_BASIS.AT), vollText.slice(0, 400));
  check('5b gleiche Optik wie Nachweis (Farbe Titel, Rahmen, Kopfzeilen)', voll.includes('h1 { font-size: 20px; margin: 0 0 2px; color: #075985; }') && voll.includes('th, td { border: 1.5px solid #9CA5AD;') && voll.includes('.legal {'));
  check('5c Einsätze vor/nach dem Zeitpunkt getrennt, Uhrzeiten Wien', /Vor dem Zeitpunkt[\s\S]*05:52 Uhr[\s\S]*Nach dem Zeitpunkt[\s\S]*09:20 Uhr/.test(vollText), '');
  check('5d je Einsatz Prüfcode, GPS-Abstand, Person, Streumittel', /Prüfcode b27c2e9a41b5/.test(vollText) && /4 m vom Objekt/.test(vollText) && /M\. Berger/.test(vollText) && /Splitt \(15 kg\)/.test(vollText));
  check('5e Fotos als kleine Bilder (eingebettet, 120 px)', (voll.match(/<img src="data:image\/png;base64/g) ?? []).length === 4 && voll.includes('.photos img { width: 120px;'));
  check('5f Fahrt-Tabelle mit nächstem Punkt und Prüfcode', /Fahrten mit Bezug zum Objekt/.test(vollText) && /ca\. 8 m um 05:49 Uhr/.test(vollText) && /Prüfcode f1e2d3c4b5a6/.test(vollText));
  {
    const abdeckung = (pct) => {
      const x = B.akteBeispiel('voll');
      return / ca\. 8 m um 05:49 Uhr (\S+) %/.exec(nurText(A.buildAkteHtml({ ...x, fahrten: x.fahrten.map((f) => ({ ...f, coverage_pct: pct })) })))?.[1];
    };
    check('5f2 Strecke abgedeckt mit einer Nachkommastelle, 100 nur bei wirklich 100', abdeckung(99.6) === '99,6' && abdeckung(99.97) === '99,9' && abdeckung(100) === '100' && abdeckung(96) === '96', [99.6, 99.97, 100, 96].map(abdeckung));
  }
  check('5g Wetter: Zelle, Herkunft erklärt, Stunde des Zeitpunkts markiert', /Wetterzelle z4864_1054 \(Musterhausen\)/.test(vollText) && /GS-Analyse = GeoSphere Austria, Kurzfrist-Analyse/.test(vollText) && /<tr class="ak-z"><td>Do 07:00<\/td>/.test(voll));
  check('5h stündlich 49 Zeilen in zwei Tabellen (24 davor, 25 ab dem Zeitpunkt)', (voll.match(/<tr(?: class="ak-z")?><td>(Mi|Do|Fr) \d\d:00<\/td><td class="r">/g) ?? []).length === 49);
  check('5i Glätte-Stufe nicht erfunden: ehrlicher Hinweis', /Eine stündliche Glätte-Einschätzung speichert WinterDex nicht/.test(vollText));
  check('5j amtliche Warnung mit Quelle je Warnung + „zum Zeitpunkt gültig“', /<td><b>GeoSphere Austria<\/b><\/td><td>Glatteis, Stufe Gelb<div class="small"><b>zum Zeitpunkt gültig<\/b>/.test(voll));
  check('5k Mitteilungen mit Wortlaut und Abstand', /Glätte gemessen: Station ca\. 4 km entfernt/.test(vollText) && /1 Std\. 20 Min\. vorher/.test(vollText));
  check('5l Quellen-Vermerk (CC BY 4.0) + nicht beteiligt', /data\.hub\.geosphere\.at/.test(voll) && /die genannten Stellen sind daran nicht beteiligt/.test(vollText));
  check('5m Zeitleiste: Zeitpunkt-Linie, Warn-Band mit Quelle, Einsätze', /Zeitpunkt 07:40/.test(voll) && /<title>Glatteis, Stufe Gelb · GeoSphere Austria<\/title>/.test(voll) && (voll.match(/<rect [^>]*fill="#16A34A"><title>/g) ?? []).length === 3 && /<circle [^>]*fill="#16A34A"><title>05:49: ca\. 8 m vom Objekt/.test(voll));
  check('5n Kasten endet ohne Bewertung', /Zusammenstellung der in WinterDex gespeicherten Daten, ohne Bewertung\. Maßgeblich ist der Einzelfall\./.test(vollText));
  check('5o Fuß wie Nachweis', /Erstellt mit WinterDex — winterdex\.dexware\.app/.test(vollText) && /Erstellt am 11\.12\.2026, 09:15 Uhr/.test(vollText));

  const leer = nurText(A.buildAkteHtml(B.akteBeispiel('leer')));
  // davor steht die Einschätzung der Leitung (02.12. 08:10, graue Zeile) → dort die Tabelle „Keine Einsätze im Zeitraum.“, danach leer
  check('5p Tag ohne Einsatz: „Kein Einsatz dokumentiert.“ bzw. „Keine Einsätze im Zeitraum.“ + graue Zeile, Wetter + Mitteilungen trotzdem',
    (leer.match(/Kein Einsatz dokumentiert\./g) ?? []).length === 1 && /Keine Einsätze im Zeitraum\./.test(leer) && /Kein Einsatz nötig – Einschätzung der Leitung \(Markus Berger, Verwalter\) für dieses Objekt, kein Besuch vor Ort\./.test(leer)
      && /Wetterzelle/.test(leer) && /Glätte gemessen/.test(leer) && !/Fahrten mit Bezug/.test(leer));
  const ganzLeer = nurText(A.buildAkteHtml({ ...B.akteBeispiel('leer'), lagen: [] }));
  check('5p2 ganz ohne Eintrag: zweimal „Kein Einsatz dokumentiert.“', (ganzLeer.match(/Kein Einsatz dokumentiert\./g) ?? []).length === 2 && !/Kein Einsatz nötig/.test(ganzLeer));

  const gratisHtml = withWatermark(A.buildAkteHtml(B.akteBeispiel('gratis')), false);
  const gratis = nurText(gratisHtml);
  check('5q Free: Wetter nicht enthalten (sachlich), Wasserzeichen, KEINE Pro-Werbung', /Wetterverlauf der Zelle und amtliche Warnungen: in dieser Akte nicht enthalten\./.test(gratis) && /Erstellt mit WinterDex Free/.test(gratis) && !/\bPro\b|upgrade|freischalten|kaufen/i.test(gratis.replace('WinterDex Free', '')), gratis.match(/.{40}\bPro\b.{40}/)?.[0] ?? '');
  const fehlt = nurText(A.buildAkteHtml(B.akteBeispiel('fehlt')));
  check('5r Server ohne Funktion: ehrlicher Satz, keine Mitteilungs-Tabelle, Einsätze bleiben', /Abruf vom Server nicht möglich/.test(fehlt) && !/WinterDex-Mitteilungen an den Betrieb/.test(fehlt) && /05:52 Uhr/.test(fehlt));

  const alt = B.akteBeispiel('voll');
  alt.erstellt = alt.zeitpunkt + 60 * 86400e3;
  alt.server.d.wetter.stunden = [];
  const altText = nurText(A.buildAkteHtml(alt));
  check('5s Zeitpunkt älter als 35 Tage: Stundenwerte ehrlich „nicht mehr vorhanden“, Tageswerte bleiben', /werden 35 Tage aufbewahrt – für diesen Zeitpunkt nicht mehr vorhanden/.test(altText) && /Tageswerte der Zelle/.test(altText) && /Temperatur: keine Stundenwerte in dieser Akte/.test(altText));

  const de = B.akteBeispiel('voll');
  Object.assign(de.server.d.wetter, { land: 'XX', amtlich: [], gemeinde: null });
  const deText = nurText(A.buildAkteHtml({ ...de, org: { ...de.org, land: 'DE' } }));
  check('5t Deutschland: ehrlich, dass keine amtlichen Warnungen gespeichert werden; Zeit Berlin', /speichert WinterDex keine amtlichen Warnungen/.test(deText) && /Ortszeit Deutschland \(Europe\/Berlin/.test(deText) && !/Zum Zeitpunkt war keine amtliche Warnung/.test(deText));

  const os = B.akteBeispiel('voll');
  os.server = { art: 'ok', d: { pro: true, mitteilungen: [], wetter: { zelle: null, ort: null, land: null, gemeinde: null, ortName: null, stunden: [], episoden: [], tage: [], amtlich: [] } } };
  check('5u Objekt ohne Standort: ehrlicher Satz', /kein Standort hinterlegt/.test(nurText(A.buildAkteHtml(os))));

  // DWD-Verlauf (Server ab 16.12.2026): Deutschland ab dem DWD-Start nur DWD — ICON-D2 „d“, Radar „r“, Station „p“, MOSMIX „m“
  const dwd = B.akteBeispiel('voll');
  const qDe = ['d', 'r', 'p', 'm'];
  Object.assign(dwd.server.d.wetter, { land: 'XX', zone: 'DE_S', amtlich: [], gemeinde: null, episoden: [], tage: [], dwdAb: new Date(dwd.zeitpunkt - 3 * 86400e3).toISOString(),
    stunden: dwd.server.d.wetter.stunden.map((s, i) => ({ ...s, q: qDe[i % 4], pt: null, ww: i % 4 === 0 ? 71 : null })) });
  const dwdHtml = A.buildAkteHtml({ ...dwd, org: { ...dwd.org, land: 'DE' } });
  const dwdText = nurText(dwdHtml);
  check('5w Deutschland (DWD-Verlauf): Herkunft „DWD-ICON-D2 = Deutscher Wetterdienst, Wettermodell ICON-D2“, Radar, Station, MOSMIX; Quelle nur DWD',
    /DWD-ICON-D2 = Deutscher Wetterdienst, Wettermodell ICON-D2 \(berechnet, ca\. 2-km-Raster\)/.test(dwdText) && /DWD-Radar = Deutscher Wetterdienst, Radar-Niederschlag RADOLAN/.test(dwdText)
      && /<td>DWD-ICON-D2<\/td><\/tr>/.test(dwdHtml), dwdText.match(/Herkunft je Stunde[^.]*\./)?.[0]);
  // Wetter-Teil (Zelle bis Warnungen): keine GeoSphere-Stunde, keine Tageswerte/Episoden; Quellen-Vermerk nur DWD.
  // (Die Einsatz-Momentwerte und der „Kein Einsatz“-Schnappschuss des Beispiels gehören nicht zum Wetter-Teil.)
  const wA = dwdHtml.indexOf('Wetterzelle');
  const stdTeil = dwdHtml.slice(wA, dwdHtml.indexOf('Amtliche Warnungen', wA));
  const qEnde = dwdHtml.indexOf('daran nicht beteiligt', wA);
  const quellAbsatz = dwdHtml.slice(dwdHtml.lastIndexOf('<p class="small">', qEnde), qEnde);
  check('5w2 Wetter-Teil Deutschland (ganz nach dem DWD-Start): Stunden ohne GeoSphere, keine Tageswerte; Hinweis „alle vom DWD, vier Winter“; Quellen-Vermerk nur DWD',
    stdTeil.length > 100 && !/GeoSphere|GS-Modell|GS-Analyse|Tageswerte der Zelle|Niederschlags-Episoden/.test(stdTeil) && /opendata\.dwd\.de/.test(quellAbsatz) && !/geosphere/i.test(quellAbsatz)
      && /Alle Wetterwerte dieser Akte stammen vom Deutschen Wetterdienst .* vier Winter auf/.test(nurText(stdTeil)), quellAbsatz);
  check('5x ICON-D2-Stunde mit Wettercode 71 → Schnee (Modell-Tabelle wie MOSMIX)', A.stundenArt({ mm: 0.3, pt: null, ww: 71, q: 'd' }).gruppe === 'schnee' && A.HERKUNFT.d.gemessen === false && A.HERKUNFT.d.anbieter === 'dwd');
  // nach 60 Tagen: ab dem DWD-Start liegen die Stunden vier Winter vor → nie „35 Tage … nicht mehr vorhanden“
  const dwdSpaet = structuredClone(dwd);
  dwdSpaet.erstellt = dwdSpaet.zeitpunkt + 60 * 86400e3;
  const dwdSpaetText = nurText(A.buildAkteHtml({ ...dwdSpaet, org: { ...dwdSpaet.org, land: 'DE' } }));
  dwdSpaet.server.d.wetter.stunden = [];
  const dwdLeerText = nurText(A.buildAkteHtml({ ...dwdSpaet, org: { ...dwdSpaet.org, land: 'DE' } }));
  check('5y Deutschland nach dem DWD-Start, Akte 60 Tage später: Stunden da, kein „35 Tage … nicht mehr vorhanden“; ohne Stunden nur „nicht vorhanden“',
    /DWD-ICON-D2/.test(dwdSpaetText) && !/nicht mehr vorhanden/.test(dwdSpaetText) && /Stundenwerte: für diesen Zeitraum nicht vorhanden\./.test(dwdLeerText) && !/35 Tage aufbewahrt/.test(dwdLeerText),
    dwdLeerText.match(/Stundenwerte: [^.]*\./)?.[0]);
  // Zeitpunkt VOR dem DWD-Start (Novembertag, 60 Tage alt): GeoSphere-Episoden und -Tageswerte wie bisher, ehrlich gekennzeichnet
  const vorStart = B.akteBeispiel('voll');
  Object.assign(vorStart.server.d.wetter, { land: 'XX', zone: 'DE_S', amtlich: [], gemeinde: null, stunden: [], dwdAb: new Date(vorStart.zeitpunkt + 14 * 86400e3).toISOString() });
  vorStart.erstellt = vorStart.zeitpunkt + 60 * 86400e3;
  const vorHtml = A.buildAkteHtml({ ...vorStart, org: { ...vorStart.org, land: 'DE' } });
  const vorText = nurText(vorHtml);
  const vA = vorHtml.indexOf('Wetterzelle');
  const vQ = vorHtml.indexOf('daran nicht beteiligt', vA);
  const vorQuellen = vorHtml.slice(vorHtml.lastIndexOf('<p class="small">', vQ), vQ);
  check('5y2 Deutschland VOR dem DWD-Start: Quellenwechsel genannt (Datum), GeoSphere-Tageswerte/-Episoden gekennzeichnet, Quellen-Vermerk GeoSphere; Stunden-Satz wie bisher',
    /Quellenwechsel: Für diesen Ort stammen die Wetterwerte ab .*\d\d:\d\d Uhr vom Deutschen Wetterdienst/.test(vorText) && /Für die Zeit davor zeigt die Akte die bis dahin gespeicherten Werte mit ihrer jeweiligen Quelle \(u\. a\. GeoSphere Austria/.test(vorText)
      && /Tageswerte der Zelle \(GeoSphere Austria, bis zum Quellenwechsel\)/.test(vorText) && /Quelle: GeoSphere Austria/.test(vorText)
      && /data\.hub\.geosphere\.at/.test(vorQuellen) && /35 Tage aufbewahrt – für diesen Zeitpunkt nicht mehr vorhanden\. Tageswerte, Episoden und Warnungen bleiben vier Winter gespeichert/.test(vorText), vorQuellen);
  // DWD-Radar-Phase: Viertelstunde mit „ca.“, Quelle DWD Radar; „nur stundengenau“
  const ph = structuredClone(dwd);
  ph.server.d.wetter.episoden = [
    { art: 'schnee', beginn: '2026-12-03T03:10:00Z', ende: '2026-12-03T05:40:00Z', ende_bestaetigt: true, menge_mm: 3, schnee_cm_lo: 0.9, schnee_cm_hi: 2.6, quelle: 'dwd-radolan' },
    { art: 'regen', beginn: '2026-12-03T09:00:00Z', ende: '2026-12-03T10:00:00Z', ende_bestaetigt: false, menge_mm: 0.2, schnee_cm_lo: 0, schnee_cm_hi: 0, quelle: 'dwd-radolan', grob: true },
  ];
  const phHtml = A.buildAkteHtml({ ...ph, org: { ...ph.org, land: 'DE' } });
  const phText = nurText(phHtml);
  check('5y3 DWD-Radar-Phase: Uhrzeit auf 15 Min. gerundet mit „ca.“ (03:10 UTC → ca. 04:15), Quelle „Deutscher Wetterdienst, Radar RADOLAN“, grob → „nur stundengenau“',
    /Schnee ?: ca\. [^–]*04:15 – ca\. [^·]*06:45 Uhr · 3 mm · ca\. 0,9–2,6 cm Schnee \(geschätzt\) · Quelle: Deutscher Wetterdienst, Radar RADOLAN/.test(phText)
      && /Radar RADOLAN \(nur stundengenau\)/.test(phText) && /Niederschlags-Episoden/.test(phText), phText.match(/Niederschlags-Episoden.{0,400}/)?.[0]);
  const lesen = A.akteLesen({ v: 1, pro: true, mitteilungen: [], wetter: { zelle: 'z4814_1158', ort: 'objekt', land: 'XX', zone: 'DE_S', dwd_ab: '2026-12-17T09:00:00+00:00', stunden: [],
    episoden: [{ art: 'schnee', beginn: '2026-12-18T04:00:00+00:00', ende: null, ende_bestaetigt: false, menge_mm: 1, schnee_cm_lo: 0, schnee_cm_hi: 1, quelle: 'dwd-radolan', grob: true }], tage: [], amtlich: [] } });
  const ohneZone = A.akteLesen({ v: 1, pro: true, mitteilungen: [], wetter: { zelle: 'z4864_1054', ort: 'objekt', land: 'AT', stunden: [],
    episoden: [{ art: 'schnee', beginn: '2026-12-18T04:00:00+00:00', ende: null, ende_bestaetigt: false, menge_mm: 1, schnee_cm_lo: 0, schnee_cm_hi: 1, quelle: 'geosphere-nowcast' }], tage: [], amtlich: [] } });
  check('5z Zone, DWD-Start und „grob“ werden gelesen (nur wenn geliefert — ältere Antworten unverändert)',
    lesen.wetter.zone === 'DE_S' && lesen.wetter.dwdAb === '2026-12-17T09:00:00+00:00' && lesen.wetter.episoden[0].grob === true
      && !('zone' in ohneZone.wetter) && !('dwdAb' in ohneZone.wetter) && !('grob' in ohneZone.wetter.episoden[0]));

  const boese = B.akteBeispiel('voll');
  boese.objekt = { ...boese.objekt, name: '<script>alert(1)</script>' };
  boese.server.d.mitteilungen = [{ id: 1, kart: 'K9', titel: '<b>x</b>', text: '<img src=x onerror=alert(1)>', zeit: new Date(boese.zeitpunkt - 3600e3).toISOString(), kritisch: false }];
  const bh = A.buildAkteHtml(boese);
  check('5v HTML-Sonderzeichen entschärft (Objektname, Mitteilung)', !bh.includes('<script>alert') && !bh.includes('<img src=x') && bh.includes('&lt;script&gt;'));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[6] PDF Winterdienst-Plan');
{
  const html = P.buildPlanHtml(B.planBeispiel());
  const t = nurText(html);
  check('6a Kopf + Stand-Datum (Wien)', /<h1>Winterdienst-Plan<\/h1>/.test(html) && /Stand: 11\.12\.2026, 09:15 Uhr/.test(t) && html.includes(LEGAL_BASIS.AT));
  const reihe = ['Gemeindeamt Hauptplatz', 'WEG Lindenweg 4', 'Billa-Parkplatz Wiener Straße', 'Kindergarten Am Bach'].map((n) => t.indexOf(`${n} `));
  check('6b Tour-Reihenfolge 1–4', reihe.every((x, i) => x > 0 && (i === 0 || x > reihe[i - 1])) && /Reihenfolge: hinterlegte Reihenfolge der Objekt-Tour/.test(t), reihe);
  check('6c nicht aktive Objekte nur als Liste darunter', /Nicht aktiv \(1\): Lagerhalle Süd/.test(t) && !/<b>Lagerhalle/.test(html));
  check('6d Räumzeiten je Tag, fehlender Sonntag = nicht hinterlegt', /Sa: 05:30–18:00 Uhr So\/Feiertag: nicht hinterlegt/.test(t), t.match(/Billa.{0,200}/)?.[0]);
  check('6e Zuständige mit Namen; leer = nicht hinterlegt', /M\. Berger, S\. Huber/.test(t) && /Handelsfiliale nicht hinterlegt Mo–Fr/.test(t), t.match(/Handelsfiliale.{0,80}/)?.[0]);
  check('6f Kartenpunkt fehlt = nicht hinterlegt', /Kindergarten Am Bach.*?nicht hinterlegt.*?nicht hinterlegt.*?nicht hinterlegt S\. Huber nicht hinterlegt/.test(t), t.match(/Kindergarten Am Bach.{0,200}/)?.[0]);
  check('6g Strecken mit Objekten in Reihenfolge, Länge', /Tour Nord 1\. Gemeindeamt Hauptplatz 2\. WEG Lindenweg 4 3\. Billa-Parkplatz Wiener Straße 4,2 km aus Objekten/.test(t) && /Gehsteig Bahnhofstraße nicht hinterlegt 0,9 km aufgezeichnete Strecke/.test(t), t.match(/Strecken.{0,300}/)?.[0]);
  check('6h Team mit Handy-Stand und „Nachts wecken“', /S\. Huber Verwalter aktiv ja/.test(t) && /M\. Berger Mitarbeiter bekommt keine nicht hinterlegt/.test(t));
  check('6i Frühwarnung 02:45, Wecken bei, Handys, Streumittel ohne ausgeblendete', /täglich um 02:45 Uhr/.test(t) && /Wecken bei Automatisch \(empfohlen\)/.test(t) && /2 von 3 aktiv/.test(t) && /Splitt, Salz, Granulat, Sonstiges/.test(t) && !/Sole/.test(t));
  check('6j Bereitschaft nicht erfunden', /Bereitschaft \/ Vertretung nicht hinterlegt/.test(t));
  const leer = nurText(P.buildPlanHtml({ ...B.planBeispiel(), objekte: [], strecken: null, team: null, geraete: null, glaetteZeit: null, weckStufe: null, streumittelAus: null }));
  check('6k alles leer: kein Absturz, überall „nicht hinterlegt“', /Kein aktives Objekt hinterlegt/.test(leer) && /Strecken: nicht hinterlegt/.test(leer) && /Team: nicht hinterlegt/.test(leer) && (leer.match(/nicht hinterlegt/g) ?? []).length >= 8, leer);
  const ohneTour = nurText(P.buildPlanHtml({ ...B.planBeispiel(), objekte: B.planBeispiel().objekte.map((p) => ({ ...p, tour_pos: null })) }));
  check('6l ohne Tour: alphabetisch und so benannt', /alphabetisch \(Reihenfolge der Objekt-Tour nicht hinterlegt\)/.test(ohneTour) && ohneTour.indexOf('Billa') < ohneTour.indexOf('Gemeindeamt'));
  const fremd = nurText(P.buildPlanHtml({ ...B.planBeispiel(), objekte: [{ ...B.BEISPIEL_OBJEKT, zustaendig: ['weg'] }] }));
  check('6m Zuständige ohne Mitgliedschaft: „ehemaliges Mitglied“, nie eine Kennung', /ehemaliges Mitglied/.test(fremd) && !/\bweg\b/.test(fremd));
  check('6n Plan querformatig A4', html.includes('@page { size: A4 landscape;'));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[6r] Rechtlicher Rahmen je Land des Betriebs (Akte, Plan, Nachweis)');
{
  // allgemeiner Hinweis, keine Rechtsauskunft — AT: § 93 StVO / § 1319a ABGB; DE: § 823 BGB + Satzung der Gemeinde; CH: Art. 58 OR + kantonal/kommunal
  const pdfs = (land) => {
    const org = { ...B.BEISPIEL_ORG, land };
    return [
      A.buildAkteHtml({ ...B.akteBeispiel('voll'), org }),
      P.buildPlanHtml({ ...B.planBeispiel(), org }),
      R.buildReportHtml(org, B.BEISPIEL_OBJEKT, B.BEISPIEL_EINSAETZE, '01.12.2026 – 04.12.2026', null, null),
    ];
  };
  const kasten = (html) => html.match(/<div class="legal">([^<]*)<\/div>/)?.[1] ?? '';
  const AT_WORTE = /§ 93 StVO|ABGB|Anrainer|Ortsgebiet/;   // „Gehsteig“ ist auch in DE/CH ein Objektname
  for (const land of ['AT', 'DE', 'CH']) {
    const k = pdfs(land).map(kasten);
    check(`6r-${land} alle drei PDFs zeigen den Kasten des Betriebslandes`, k.every((x) => x !== '' && x === k[0]) && k[0] === LEGAL_BASIS[land], k);
  }
  const de = LEGAL_BASIS.DE;
  const ch = LEGAL_BASIS.CH;
  check('6r-DE Verkehrssicherungspflicht (§ 823 BGB) + Satzung der Gemeinde, nichts aus Österreich',
    /Verkehrssicherungspflicht \(§ 823 BGB\)/.test(de) && /Satzung der Gemeinde/.test(de) && !AT_WORTE.test(de) && pdfs('DE').every((h) => !AT_WORTE.test(h)));
  check('6r-CH Werkeigentümerhaftung (Art. 58 OR) + kantonale und kommunale Vorschriften, nichts aus Österreich',
    /Werkeigentümerhaftung \(Art\. 58 OR\)/.test(ch) && /kantonale und kommunale Vorschriften/.test(ch) && !AT_WORTE.test(ch) && pdfs('CH').every((h) => !AT_WORTE.test(h)));
  check('6r-AT § 93 StVO + § 1319a ABGB', /§ 93 StVO/.test(LEGAL_BASIS.AT) && /§ 1319a ABGB/.test(LEGAL_BASIS.AT));
  check('6r alle: „allgemeiner Hinweis, keine Rechtsauskunft“ + „Maßgeblich ist der Einzelfall“, kein Garantie-Wort',
    ['AT', 'DE', 'CH'].every((l) => /^Rechtlicher Rahmen \(allgemeiner Hinweis, keine Rechtsauskunft\): /.test(LEGAL_BASIS[l]) && /Maßgeblich ist der Einzelfall\.$/.test(LEGAL_BASIS[l]) && !VERBOTEN.test(LEGAL_BASIS[l])));
  // seit 16.12.2026 über rechtsBasis (types.ts): DE/AT/CH → LEGAL_BASIS[land] wie bisher, andere Länder Text der App
  check('6r Kasten kommt aus rechtsBasis → LEGAL_BASIS[land] (kein fester Text in Akte/Plan/Nachweis)',
    ['src/winterdex/schadenfallAkte.ts', 'src/winterdex/winterdienstPlan.ts', 'src/winterdex/report.ts'].every((f) => /<div class="legal">\$\{esc\(rechtsBasis\((e\.)?org\.land, [^\n]*\)\)\}<\/div>/.test(lies(f)) && !/StVO|ABGB|§ 823|Art\. 58/.test(lies(f))) &&
      lies('src/winterdex/types.ts').includes("if (text === null && (gebiet === 'DE' || gebiet === 'AT' || gebiet === 'CH')) return LEGAL_BASIS[gebiet];"));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[7] Wortwahl (alle PDFs und Quelltexte)');
{
  const pdfs = { voll, leer: A.buildAkteHtml(B.akteBeispiel('leer')), gratis: A.buildAkteHtml(B.akteBeispiel('gratis')), fehlt: A.buildAkteHtml(B.akteBeispiel('fehlt')), plan: P.buildPlanHtml(B.planBeispiel()) };
  for (const [n, h] of Object.entries(pdfs)) {
    const m = nurText(h).match(VERBOTEN);
    check(`7 PDF ${n}: keine Absolut- oder Bewertungswörter`, !m, m?.[0]);
  }
  for (const f of ['src/winterdex/schadenfallAkte.ts', 'src/winterdex/winterdienstPlan.ts', 'src/winterdex/pages/SchadenfallAkte.tsx', 'src/winterdex/akteDaten.ts']) {
    const code = lies(f).split('\n').filter((z) => !/^\s*\/\//.test(z)).join('\n'); // Kommentare dürfen die Regel nennen
    const m = code.match(VERBOTEN);
    check(`7 ${f}: keine Absolut- oder Bewertungswörter`, !m, m?.[0]);
  }
}

// ------------------------------------------------------------------------------------------------------------------
teil('[8] Quelltext-Wächter');
{
  const area = lies('src/winterdex/WinterdexArea.tsx');
  check('8a Route schadenfall-akte', /<Route path="schadenfall-akte" element={<SchadenfallAkte \/>} \/>/.test(area));
  check('8b Menüpunkt nur für Inhaber/Verwalter', /\{\(data\?\.role === 'owner' \|\| data\?\.role === 'admin'\) && \(\s*<NavLink to={`\$\{base\}\/schadenfall-akte`}><FileSearch className="i" aria-hidden \/> Schadenfall-Akte<\/NavLink>/.test(area));
  const seite = lies('src/winterdex/pages/SchadenfallAkte.tsx');
  check('8c Seite prüft die Rolle selbst', /if \(!isOwnerOrAdmin\(data\.role\)\)/.test(seite));
  check('8d Fenster im Klick geöffnet (Pop-up-Sperre)', /openReportWindowAfter\(\(\) => api\.html\(objekt, z\)\)/.test(seite));
  const props = lies('src/winterdex/pages/Properties.tsx');
  check('8e Knopf „Winterdienst-Plan (PDF)“ nur Inhaber/Verwalter', /\{isOwnerOrAdmin\(org\?\.role\) && \([\s\S]{0,400}Winterdienst-Plan \(PDF\)/.test(props));
  const daten = lies('src/winterdex/akteDaten.ts');
  // SQL-Nachtrag aus einer WinterDex-Arbeitskopie neben dem Dashboard (falls vorhanden)
  const sql = ['WinterDex', 'WinterDex-wt-akte']
    .map((d) => path.join(here, '..', '..', d, 'supabase', 'NACHTRAG-SCHADENFALL-AKTE-2026-12-11.sql'))
    .filter(existsSync)
    .map((f) => readFileSync(f, 'utf8'))[0] ?? null;
  check('8f RPC-Aufruf passt zum SQL-Vertrag (schadenfall_akte, p_property, p_zeitpunkt)', /sb\.rpc\('schadenfall_akte', \{ p_property: propertyId, p_zeitpunkt: /.test(daten) && (sql === null || /function public\.schadenfall_akte\(p_property uuid, p_zeitpunkt timestamptz\)/.test(sql)), sql === null ? 'SQL-Datei nicht neben dem Dashboard (nur Aufruf geprüft)' : '');
  check('8g Akte + Plan mit Wasserzeichen ohne Pro', (daten.match(/withWatermark\(/g) ?? []).length === 2);
  check('8h Fahrten/Server-Teil scheitern nie das ganze PDF', /catch \(e\) \{\s*return e instanceof RoutesMissingError \? \{ liste: \[\], ohneSpur: 0 \} : 'fehler';\s*\}/.test(daten) && /catch \{\s*return \{ art: 'fehler' \};\s*\}/.test(daten));
  const vor = lies('src/dev/Vorschau.tsx');
  check('8i Vorschau-Seiten schadenfall-akte + winterdienst-plan (+ kein-einsatz)', /\['schadenfall-akte', 'winterdienst-plan', 'kein-einsatz'\]\.includes\(params\.get\('seite'\)/.test(vor));
  check('8j keine neuen Einstellungen (Seite: nur Objekt, Datum, Uhrzeit)', (seite.match(/<(select|input)\b/g) ?? []).length === 3);
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'} — ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
