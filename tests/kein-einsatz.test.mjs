// Prüft „Heute kein Einsatz nötig“ (src/winterdex/keinEinsatz.ts, KeinEinsatzKnopf.tsx, report.ts, schadenfallAkte.ts):
//   • Schnappschuss lesen (kaputte Felder fallen weg), Einträge lesen
//   • Wetter-Sätze je Objekt: Zelle des Objekts, letzter Stundenwert mit Herkunft, Vorhersage 12 Std. mit Quelle und Stand,
//     amtliche Warnungen mit Quelle, Ausland ohne Warnungs-Satz, ohne Standort/ohne Daten ehrlich, Free ohne Wetter
//   • graue Zeile: Serverzeit (Wien, auch auf einem Rechner in New York), Prüfcode, Notiz entschärft, KEIN Besuch behauptet
//   • Einsatz-Tabelle: graue Zeilen nach der Zeit dazwischen, Reihenfolge der Einsätze bleibt, leere Tabelle ehrlich
//   • Nachweis + Akte: Zählung, Hinweis, Ladefehler sichtbar, ohne Server-Teil unverändert
//   • Übersicht: „Heute festgehalten um …“, Tagesbeginn in Ortszeit (auch an der Zeitumstellung)
//   • Festhalten/Laden (Fake-Client): Antworten, Absagen, fehlender Server-Teil, Netzfehler — wirft nie
//   • Wortwahl + Quelltext-Wächter (Knopf nur Leitung, schlicht, RPC-Vertrag = SQL-Nachtrag, Vorschau)
//
//   Aufruf:  node tests/kein-einsatz.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
process.env.TZ = 'America/New_York';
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

const K = await web('src/winterdex/keinEinsatz.ts');
const R = await web('src/winterdex/report.ts');
const A = await web('src/winterdex/schadenfallAkte.ts');
const B = await web('src/dev/akteBeispiel.ts');
const { ortsZeit } = await web('src/winterdex/einsatzDaten.ts');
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
const um = (t, h, mi = 0, mo = 12, j = 2026) => ortsZeit(j, mo, t, h, mi, TZ);
const iso = (ms) => new Date(ms).toISOString();

// Schnappschuss wie vom Server (Vertrag v1)
const zelleAT = (extra = {}) => ({
  z: 'z4864_1054', land: 'AT', gemeinde: 'Musterhausen',
  prognose: { stand: iso(um(3, 4, 50)), q: 'geosphere', t: -1.2, a12: 2, u12: 1, art12: 4, mm12: 0.6 },
  gemessen: { ts: um(3, 4, 0) / 1000, t: -1.5, td: -2.4, rh: 93, mm: 0.1, pt: 0, ww: null, q: 'a' },
  ...extra,
});
const lageRoh = (extra = {}) => ({
  v: 1, pro: true,
  objekte: { p1: 'z4864_1054', p2: 'z4865_1060', p3: null, p4: 'z9999_9999', kaputt: 7 },
  zellen: [zelleAT(), { z: 'z4865_1060', land: 'XX', gemeinde: null, prognose: { stand: null, q: 'open-meteo', t: 1, a12: null, u12: 12, art12: null, mm12: null }, gemessen: null }, { kein: 'z' }],
  warnungen: [
    { quelle: 'geosphere', typ: 4, stufe: 2, beginn: iso(um(3, 5)), ende: iso(um(3, 11)), zellen: ['z4864_1054'] },
    { quelle: 'geosphere', typ: 'x' },
  ],
  ...extra,
});
const eintrag = (extra = {}) => ({
  id: 'k1', at: iso(um(3, 5, 10)), user_id: 'u1', name: 'Markus Berger', rolle: 'admin', notiz: 'Straßen trocken', lage: lageRoh(),
  entry_hash: 'a3c9e81f04d2b7c6e5f4a3b2c1d0e9f8a7b6c5d4e3f2a1b0c9d8e7f6a5b4c3d2', ...extra,
});

// ------------------------------------------------------------------------------------------------------------------
teil('[1] Lesen');
{
  const l = K.lageLesen(lageRoh());
  check('1a Schnappschuss: pro, Objekte (Nicht-Text → null), Zellen ohne Kennung fallen weg', l?.pro === true && gleich(l.objekte, { p1: 'z4864_1054', p2: 'z4865_1060', p3: null, p4: 'z9999_9999', kaputt: null }) && l.zellen.length === 2, l);
  check('1b Vorhersage + letzter Stundenwert gelesen', gleich(l.zellen[0].prognose, { stand: iso(um(3, 4, 50)), q: 'geosphere', t: -1.2, a12: 2, u12: 1, art12: 4, mm12: 0.6 }) && l.zellen[0].gemessen?.q === 'a' && l.zellen[0].gemessen?.t === -1.5);
  check('1c kaputte Warnung fällt weg, gute bleibt mit Zellen', l.warnungen.length === 1 && gleich(l.warnungen[0].zellen, ['z4864_1054']));
  check('1d kein Objekt / Unsinn → null bzw. leer', K.lageLesen(null) === null && K.lageLesen([1]) === null && gleich(K.lageLesen({}), { pro: false, objekte: {}, zellen: [], warnungen: [] }));
  const e = K.keinEinsatzLesen(eintrag());
  check('1e Eintrag gelesen (Rolle, Name, Notiz, Lage)', e?.rolle === 'admin' && e?.name === 'Markus Berger' && e?.notiz === 'Straßen trocken' && e?.lage?.pro === true);
  check('1f Eintrag ohne Zeit/Prüfcode/Kennung → null', K.keinEinsatzLesen({ ...eintrag(), at: 'gestern' }) === null && K.keinEinsatzLesen({ ...eintrag(), entry_hash: '' }) === null && K.keinEinsatzLesen({ ...eintrag(), id: null }) === null);
  const ohne = { ...eintrag() };
  delete ohne.lage;
  check('1g ohne Spalte lage (Übersicht) → lage null; unbekannte Rolle → owner', K.keinEinsatzLesen(ohne)?.lage === null && K.keinEinsatzLesen({ ...eintrag(), rolle: 'worker' })?.rolle === 'owner');
}

// ------------------------------------------------------------------------------------------------------------------
teil('[2] Wetter-Sätze je Objekt');
{
  const l = K.lageLesen(lageRoh());
  const s = K.lageSaetze(l, 'p1', TZ);
  check('2a Zelle mit Gemeinde, letzter Stundenwert mit Herkunft', s[0] === 'Musterhausen: Letzter Stundenwert 04:00 Uhr: -1,5 °C, Niederschlag 0,1 mm (berechnet, GS-Analyse).', s[0]);
  check('2b Vorhersage 12 Std.: Glätte-Stufe, Art, Menge, Lücke, Quelle, Stand',
    s[1] === 'Vorhersage nächste 12 Std.: Glätte wahrscheinlich, gefrierender Regen, Niederschlag 0,6 mm (1 von 12 Std. ohne Wert) – GeoSphere Austria, Stand 04:50 Uhr.', s[1]);
  check('2c amtliche Warnung mit Stufe, Zeit und Quelle', s[2] === 'Amtliche Warnung: Glatteis, Stufe Orange, 03.12. 05:00–03.12. 11:00 Uhr (Quelle: GeoSphere Austria).', s[2]);
  const ruhig = K.lageSaetze(K.lageLesen(lageRoh({ warnungen: [], zellen: [zelleAT({ prognose: { stand: null, q: 'geosphere', t: 3, a12: 0, u12: 0, art12: 0, mm12: 0 } })] })), 'p1', TZ);
  check('2d ruhige Lage: „keine Glätte vorhergesagt, trocken“ + „Keine amtliche Warnung gespeichert“ (Österreich)',
    ruhig[1] === 'Vorhersage nächste 12 Std.: keine Glätte vorhergesagt, trocken, Niederschlag 0 mm – GeoSphere Austria.' && ruhig[2] === 'Keine amtliche Warnung gespeichert (Quelle: GeoSphere Austria).', ruhig);
  const de = K.lageSaetze(l, 'p2', TZ);
  check('2e Ausland (keine Gemeinde): Vorhersage ohne Wert, Open-Meteo, KEIN Satz zu Warnungen', gleich(de, ['Vorhersage nächste 12 Std.: Glätte ohne Wert (12 von 12 Std. ohne Wert) – Open-Meteo.']), de);
  const dwd = K.lageSaetze(K.lageLesen(lageRoh({ warnungen: [], zellen: [zelleAT({ land: 'DE', gemeinde: null, prognose: { stand: null, q: 'dwd', t: -1, a12: 0, u12: 0, art12: 0, mm12: 0 } })] })), 'p1', TZ);
  check('2e2 ICON-D2-Zelle (Deutschland): Quelle „Deutscher Wetterdienst“ statt „Quelle unbekannt“',
    dwd.some((x) => x.includes('– Deutscher Wetterdienst.')) && !dwd.some((x) => x.includes('Quelle unbekannt')), dwd);
  check('2f Objekt ohne Standort: ehrlicher Satz', gleich(K.lageSaetze(l, 'p3', TZ), ['Wetterlage: für dieses Objekt war kein Standort hinterlegt.']));
  check('2g Zelle ohne gespeicherte Daten: ehrlicher Satz', gleich(K.lageSaetze(l, 'p4', TZ), ['Wetterlage: für diesen Ort waren am Server keine Wetterdaten gespeichert.']));
  check('2h Objekt war nicht aktiv (nicht im Schnappschuss): keine Sätze, Eintrag gilt nicht', K.lageSaetze(l, 'p9', TZ).length === 0 && !K.giltFuer(K.keinEinsatzLesen(eintrag()), 'p9') && K.giltFuer(K.keinEinsatzLesen(eintrag()), 'p1'));
  check('2i Free (pro false): keine Wetter-Sätze, kein Wort über Pro', K.lageSaetze(K.lageLesen({ pro: false, objekte: { p1: null } }), 'p1', TZ).length === 0);
  check('2j ohne lesbaren Schnappschuss: Eintrag gilt (Betrieb), ohne Wetter', K.giltFuer(K.keinEinsatzLesen({ ...eintrag(), lage: 'kaputt' }), 'p9'));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[3] Graue Zeile');
{
  const e = K.keinEinsatzLesen(eintrag({ notiz: '<b>Achtung</b> & "x"', name: 'M<script>' }));
  const z = K.lageZeileHtml(e, 'p1', TZ);
  check('3a Klasse lage, Zeit Wien (05:10 trotz New York), Serverzeit, Prüfcode 12 Zeichen', /<tr class="lage">/.test(z) && /03\.12\.2026<br>05:10/.test(z) && /Serverzeit/.test(z) && /Prüfcode a3c9e81f04d2</.test(z), z.slice(0, 260));
  check('3b sechs Spalten zusammengefasst (Tabelle bleibt 7 Spalten)', /<td colspan="6">/.test(z));
  check('3c Text: „Kein Einsatz nötig“ – Einschätzung der Leitung (wer) für alle Objekte, kein Besuch vor Ort', /<b>Kein Einsatz nötig<\/b> – Einschätzung der Leitung \(M&lt;script&gt;, Verwalter\) für alle Objekte, kein Besuch vor Ort\./.test(z), z);
  const nurEins = K.lageZeileHtml(K.keinEinsatzLesen(eintrag({ objekt_id: 'p1' })), 'p1', TZ);
  check('3c2 nur für ein Objekt festgehalten: „für dieses Objekt“', /Einschätzung der Leitung \(Markus Berger, Verwalter\) für dieses Objekt, kein Besuch vor Ort\./.test(nurEins), nurEins);
  check('3d Notiz und Name entschärft', /Notiz: „&lt;b&gt;Achtung&lt;\/b&gt; &amp; &quot;x&quot;“/.test(z) && !/<script>|<b>Achtung/.test(z));
  check('3e Wetter „im selben Moment vom Server gespeichert“', /Im selben Moment vom Server gespeichert: Musterhausen: Letzter Stundenwert/.test(z));
  const inhaber = K.lageZeileHtml(K.keinEinsatzLesen(eintrag({ name: null, rolle: 'owner', notiz: null })), 'p1', TZ);
  check('3f ohne Namen: „Inhaber“; ohne Notiz keine Notiz-Zeile', /Einschätzung der Leitung \(Inhaber\)/.test(inhaber) && !/Notiz:/.test(inhaber));
  const nie = nurText(z);
  check('3g behauptet keinen Besuch (kein „kontrolliert“, „besucht“, „vor Ort geprüft“)', !/kontrolliert|besucht|vor Ort geprüft|gestreut|geräumt/i.test(nie), nie);
  const zl = K.lageZeilen([K.keinEinsatzLesen(eintrag({ id: 'b', at: iso(um(3, 9)) })), K.keinEinsatzLesen(eintrag()), K.keinEinsatzLesen(eintrag({ id: 'c', lage: lageRoh({ objekte: { p2: null } }) }))], 'p1', TZ);
  check('3h lageZeilen: nur für das Objekt, älteste zuerst, mit „wer“', zl.length === 2 && zl[0].ms === um(3, 5, 10) && zl[1].ms === um(3, 9) && zl[0].wer === 'Markus Berger, Verwalter');
  check('3i lageZeilenAus: fehlt → null, fehler → „fehler“, ok → Zeilen', K.lageZeilenAus({ art: 'fehlt' }, 'p1', TZ) === null && K.lageZeilenAus({ art: 'fehler' }, 'p1', TZ) === 'fehler' && K.lageZeilenAus({ art: 'ok', liste: [] }, 'p1', TZ).length === 0);
}

// ------------------------------------------------------------------------------------------------------------------
teil('[4] Einsatz-Tabelle mit grauen Zeilen');
{
  const ops = B.BEISPIEL_EINSAETZE; // 02.12. 16:05, 03.12. 05:52, 03.12. 09:20
  const lagen = K.lageZeilen(B.beispielKeinEinsatz(), 'p1', TZ); // 01.12. 06:20, 02.12. 08:10
  const t = R.einsatzTabelle(ops, false, TZ, null, lagen);
  const reihe = [...t.matchAll(/<tr class="(lage|)">\s*<td>(\d\d\.\d\d)\.2026<br>(\d\d:\d\d)/g)].map((m) => `${m[1] || 'op'} ${m[2]} ${m[3]}`);
  check('4a nach der Zeit einsortiert', gleich(reihe, ['lage 01.12 06:20', 'lage 02.12 08:10', 'op 02.12 16:05', 'op 03.12 05:52', 'op 03.12 09:20']), reihe);
  const umgekehrt = R.einsatzTabelle([...ops].reverse(), false, TZ, null, lagen);
  const r2 = [...umgekehrt.matchAll(/<tr class="(lage|)">\s*<td>(\d\d\.\d\d)\.2026<br>(\d\d:\d\d)/g)].map((m) => `${m[1] || 'op'} ${m[3]}`);
  check('4b Reihenfolge der Einsätze bleibt (graue Zeilen vor dem ersten späteren)', gleich(r2, ['lage 06:20', 'lage 08:10', 'op 09:20', 'op 05:52', 'op 16:05']), r2);
  const nurLage = R.einsatzTabelle([], false, TZ, null, lagen);
  check('4c ohne Einsätze: „Keine Einsätze im Zeitraum.“ + graue Zeilen', /Keine Einsätze im Zeitraum\./.test(nurLage) && (nurLage.match(/class="lage"/g) ?? []).length === 2);
  const leer = R.einsatzTabelle([], false, TZ, null, []);
  check('4d ganz leer: genau eine Zeile „Keine Einsätze im Zeitraum.“', (leer.match(/Keine Einsätze im Zeitraum\./g) ?? []).length === 1 && !/class="lage"/.test(leer));
  check('4e ohne graue Zeilen: Tabelle genau wie vorher (Standard-Parameter)', R.einsatzTabelle(ops, false, TZ, null) === R.einsatzTabelle(ops, false, TZ, null, []));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[5] Nachweis');
{
  const args = [B.BEISPIEL_ORG, B.BEISPIEL_OBJEKT, B.BEISPIEL_EINSAETZE, '01.12.2026 – 04.12.2026', null];
  const mit = R.buildReportHtml(...args, K.lageZeilen(B.beispielKeinEinsatz(), 'p1', TZ));
  const txt = nurText(mit);
  check('5a Kopf zählt die Einschätzungen extra (Einsätze bleiben 3)', /Einsätze: 3 · Einschätzungen der Leitung „kein Einsatz nötig“: 2/.test(txt), txt.match(/Einsätze:.{0,90}/)?.[0]);
  check('5b graue Zeilen + Stil + Hinweis „ohne Besuch vor Ort“', (mit.match(/<tr class="lage">/g) ?? []).length === 2 && mit.includes(R.LAGE_STYLE) && /Einschätzung der Leitung \(Inhaber oder Verwalter\) ohne Besuch vor Ort/.test(txt));
  check('5c Wetter im Nachweis (01.12.: trocken, keine Warnung)', /Musterhausen: Letzter Stundenwert 06:00 Uhr: 3,4 °C, Niederschlag 0 mm \(berechnet, GS-Analyse\)\. Vorhersage nächste 12 Std\.: keine Glätte vorhergesagt, trocken, Niederschlag 0 mm – GeoSphere Austria, Stand 06:05 Uhr\. Keine amtliche Warnung gespeichert/.test(txt), txt.match(/Musterhausen: Letzter.{0,260}/)?.[0]);
  const ohne = R.buildReportHtml(...args, null);
  check('5d ohne Server-Teil (null): genau wie bisher', ohne === R.buildReportHtml(...args) && !/class="lage"|Graue Zeilen|Einschätzungen der Leitung/.test(ohne));
  const fehler = nurText(R.buildReportHtml(...args, 'fehler'));
  check('5e Ladefehler: roter Satz statt stiller Lücke', /Einschätzungen der Leitung \(„kein Einsatz nötig“\) konnten für diesen Bericht nicht geladen werden/.test(fehler));
  const gratis = nurText(withWatermark(R.buildReportHtml(...args, K.lageZeilen(B.beispielKeinEinsatz(false), 'p1', TZ)), false));
  check('5f Free: graue Zeilen ohne Wetter, KEINE Pro-Werbung', /Kein Einsatz nötig – Einschätzung der Leitung/.test(gratis) && !/Letzter Stundenwert/.test(gratis) && !/\bPro\b|upgrade|freischalten|kaufen/i.test(gratis.replace('WinterDex Free', '')));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[6] Schadenfall-Akte');
{
  const voll = A.buildAkteHtml(B.akteBeispiel('voll'));
  const txt = nurText(voll);
  check('6a Kasten: Einschätzung vor dem Zeitpunkt mit Abstand, ohne Besuch', /Einschätzung der Leitung „kein Einsatz nötig“ vor dem Zeitpunkt: Mi 02\.12\., 08:10 Uhr \(Markus Berger, Verwalter\) – 23 Std\. 30 Min\. vorher; kein Besuch vor Ort\./.test(txt), txt.match(/Einschätzung der Leitung „kein.{0,160}/)?.[0]);
  const vorTeil = voll.slice(voll.indexOf('Vor dem Zeitpunkt'), voll.indexOf('Nach dem Zeitpunkt'));
  check('6b graue Zeile im Teil „Vor dem Zeitpunkt“ (nur die im Zeitraum ± 24 Std.)', (vorTeil.match(/class="lage"/g) ?? []).length === 1 && /08:10/.test(vorTeil) && !/06:20/.test(nurText(vorTeil)));
  check('6c Hinweis „Graue Zeilen“ + Stil', /Graue Zeilen — „Kein Einsatz nötig“/.test(txt) && voll.includes(R.LAGE_STYLE));
  const nach = A.akteKern({ ...B.akteBeispiel('leer'), lagen: [{ ms: B.BEISPIEL_ZEITPUNKT + 3_600_000, html: '', wer: 'Inhaber' }] });
  check('6d nur danach: „nach dem Zeitpunkt … danach“', nach.punkte.some((p) => /Einschätzung der Leitung „kein Einsatz nötig“ nach dem Zeitpunkt: Do 03\.12\., 08:40 Uhr \(Inhaber\) – 1 Std\. danach; kein Besuch vor Ort\./.test(p)), nach.punkte);
  const fehler = nurText(A.buildAkteHtml({ ...B.akteBeispiel('voll'), lagen: 'fehler' }));
  check('6e Ladefehler in der Akte sichtbar, Kasten ohne Einschätzung', /konnten für diesen Bericht nicht geladen werden/.test(fehler) && !/Einschätzung der Leitung „kein Einsatz nötig“ vor/.test(fehler));
  const fehlt = A.buildAkteHtml(B.akteBeispiel('fehlt'));
  check('6f Server ohne Teil 2: keine graue Zeile, kein Hinweis', !/class="lage"|Graue Zeilen/.test(fehlt));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[7] Übersicht: heute');
{
  const jetzt = um(11, 9, 30);
  const liste = [
    K.keinEinsatzLesen(eintrag({ id: 'g', at: iso(um(10, 23, 50)), user_id: 'u9', name: 'Gestern' })),
    K.keinEinsatzLesen(eintrag({ id: 'h1', at: iso(um(11, 5, 42)), user_id: 'u1', name: 'Anna Muster', rolle: 'owner' })),
  ];
  check('7a eigener Eintrag: „von dir“', K.heuteZeile(liste, jetzt, TZ, 'u1') === 'Heute festgehalten um 05:42 Uhr von dir.');
  check('7b Kollege: mit Namen', K.heuteZeile(liste, jetzt, TZ, 'u2') === 'Heute festgehalten um 05:42 Uhr von Anna Muster.');
  check('7c ohne Namen: „vom Inhaber“ / „von einem Verwalter“',
    K.heuteZeile([K.keinEinsatzLesen(eintrag({ at: iso(um(11, 6)), name: null, rolle: 'owner' }))], jetzt, TZ, null) === 'Heute festgehalten um 06:00 Uhr vom Inhaber.'
      && K.heuteZeile([K.keinEinsatzLesen(eintrag({ at: iso(um(11, 6)), name: null, rolle: 'admin' }))], jetzt, TZ, null) === 'Heute festgehalten um 06:00 Uhr von einem Verwalter.');
  check('7d gestern zählt nicht (Mitternacht Ortszeit)', K.heuteZeile([liste[0]], jetzt, TZ, null) === null);
  const nurP1 = K.keinEinsatzLesen(eintrag({ id: 'o1', at: iso(um(11, 6, 5)), user_id: 'u1', objekt_id: 'p1' }));
  check('7d2 Übersicht zählt nur Einträge für alle Objekte (nicht den für ein Objekt)', K.heuteZeile([liste[1], nurP1], jetzt, TZ, 'u1') === 'Heute festgehalten um 05:42 Uhr von dir.'
    && K.heuteZeile([nurP1], jetzt, TZ, 'u1') === null);
  check('7d3 Objekt-Seite: eigener Eintrag des Objekts bzw. „für alle Objekte“, fremdes Objekt zählt nicht',
    K.heuteZeile([liste[1], nurP1], jetzt, TZ, 'u1', 'p1') === 'Heute festgehalten um 06:05 Uhr von dir.'
      && K.heuteZeile([liste[1]], jetzt, TZ, 'u2', 'p1') === 'Heute für alle Objekte festgehalten um 05:42 Uhr von Anna Muster.'
      && K.heuteZeile([nurP1], jetzt, TZ, 'u1', 'p2') === null);
  check('7d4 gilt für: Eintrag für ein Objekt nur bei diesem Objekt (auch ohne Schnappschuss)',
    K.giltFuer(nurP1, 'p1') && !K.giltFuer(nurP1, 'p2') && !K.giltFuer({ ...nurP1, lage: null }, 'p2') && K.giltFuer({ ...nurP1, lage: null }, 'p1')
      && K.keinEinsatzLesen(eintrag()).objekt_id === null);
  check('7e Tagesbeginn Wien, auch am Tag der Zeitumstellung', K.tagesBeginn(jetzt, TZ) === um(11, 0, 0) && K.tagesBeginn(um(29, 12, 0, 3), TZ) === Date.parse('2026-03-28T23:00:00Z') && K.tagesBeginn(um(25, 12, 0, 10), TZ) === Date.parse('2026-10-24T22:00:00Z'));
  check('7f Text nach dem Klick (neu / Doppelklick)', K.festgehaltenText(iso(um(11, 5, 42)), 'a3c9e81f04d2b7c6', false, TZ) === 'Festgehalten um 05:42 Uhr · Prüfcode a3c9e81f04d2 — steht grau im Nachweis.'
    && /^Schon festgehalten um 05:42 Uhr/.test(K.festgehaltenText(iso(um(11, 5, 42)), 'a3c9e81f04d2', true, TZ)));
}

// ------------------------------------------------------------------------------------------------------------------
teil('[8] Festhalten und Laden (Fake-Client, wirft nie)');
{
  const rpcSb = (antwort) => {
    const aufrufe = [];
    return {
      aufrufe,
      rpc: async (name, args) => {
        aufrufe.push({ name, args });
        if (antwort instanceof Error) throw antwort;
        return antwort;
      },
    };
  };
  const gut = rpcSb({ data: { v: 1, ok: true, doppelt: false, id: 'x', at: '2026-12-11T04:42:00Z', entry_hash: 'f'.repeat(64) }, error: null });
  const r = await K.keinEinsatzFesthalten(gut, 'o1', '  ');
  check('8a Erfolg; leere Notiz → null, Name null (Server nimmt den Namen aus dem Nachweis)', r.ok && r.doppelt === false && r.entry_hash === 'f'.repeat(64)
    && gleich(gut.aufrufe, [{ name: 'kein_einsatz_festhalten', args: { p_org: 'o1', p_notiz: null, p_name: null, p_objekt: null } }]), [r, gut.aufrufe]);
  const einObj = rpcSb({ data: { v: 1, ok: true, doppelt: false, id: 'x', at: '2026-12-11T04:42:00Z', entry_hash: 'f'.repeat(64) }, error: null });
  await K.keinEinsatzFesthalten(einObj, 'o1', '', 'p1');
  check('8a2 Objekt-Seite: p_objekt = Objekt', einObj.aufrufe[0]?.args.p_objekt === 'p1', einObj.aufrufe);
  const notiz = rpcSb({ data: { v: 1, ok: true, doppelt: true, id: 'x', at: '2026-12-11T04:42:00Z', entry_hash: 'f'.repeat(64) }, error: null });
  const r2 = await K.keinEinsatzFesthalten(notiz, 'o1', '  Straßen trocken ');
  check('8b Notiz getrimmt, Doppelklick gemeldet', r2.ok && r2.doppelt === true && notiz.aufrufe[0].args.p_notiz === 'Straßen trocken');
  const abs = await Promise.all([
    K.keinEinsatzFesthalten(rpcSb({ data: { v: 1, fehler: 'keine_rechte' }, error: null }), 'o1', ''),
    K.keinEinsatzFesthalten(rpcSb({ data: { v: 1, fehler: 'zu_viele' }, error: null }), 'o1', ''),
    K.keinEinsatzFesthalten(rpcSb({ data: { v: 1, fehler: 'kein_objekt' }, error: null }), 'o1', '', 'p9'),
    K.keinEinsatzFesthalten(rpcSb({ data: { v: 1, fehler: 'nicht_angemeldet' }, error: null }), 'o1', ''),
    K.keinEinsatzFesthalten(rpcSb({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }), 'o1', ''),
    K.keinEinsatzFesthalten(rpcSb(new TypeError('Failed to fetch')), 'o1', ''),
    K.keinEinsatzFesthalten(rpcSb({ data: { v: 1, ok: true }, error: null }), 'o1', ''),
  ]);
  check('8c Absagen: keine_rechte, zu_viele, kein_objekt, unbekannt → server, fehlt, netz, unvollständig → server',
    gleich(abs.map((x) => x.fehler), ['keine_rechte', 'zu_viele', 'kein_objekt', 'server', 'fehlt', 'netz', 'server']), abs);
  check('8d Fehlertexte kurz und ohne Technik', abs.every((x) => !/PGRST|rpc|null|undefined/i.test(K.festhaltenFehlerText(x.fehler))) && /Inhaber und Verwalter/.test(K.festhaltenFehlerText('keine_rechte')));

  const tabSb = (antwort) => {
    const log = {};
    const kette = {
      select: (s) => ((log.select = s), kette),
      eq: (k, v) => ((log.eq = [k, v]), kette),
      gte: (k, v) => ((log.gte = [k, v]), kette),
      lte: (k, v) => ((log.lte = [k, v]), kette),
      order: (k, o) => ((log.order = [k, o]), kette),
      limit: async (n) => {
        log.limit = n;
        if (antwort instanceof Error) throw antwort;
        return antwort;
      },
    };
    return { log, from: (t) => ((log.tabelle = t), kette) };
  };
  const t1 = tabSb({ data: [eintrag(), { kaputt: true }], error: null });
  const s1 = await K.ladeKeinEinsatz(t1, 'o1', um(1, 0), um(4, 0));
  check('8e Laden: Tabelle kein_einsatz, Betrieb, Zeitraum, älteste zuerst, kaputte Zeile fällt weg',
    s1.art === 'ok' && s1.liste.length === 1 && t1.log.tabelle === 'kein_einsatz' && gleich(t1.log.eq, ['org_id', 'o1']) && t1.log.gte[1] === iso(um(1, 0)) && t1.log.lte[1] === iso(um(4, 0))
      && gleich(t1.log.order, ['at', { ascending: true }]) && /, lage$/.test(t1.log.select), [s1, t1.log]);
  const t2 = tabSb({ data: [], error: null });
  await K.ladeKeinEinsatz(t2, 'o1', 0, 1, false);
  check('8f Übersicht lädt ohne Schnappschuss (mitLage false)', !/lage/.test(t2.log.select) && /entry_hash/.test(t2.log.select), t2.log.select);
  const st = await Promise.all([
    K.ladeKeinEinsatz(tabSb({ data: null, error: { code: 'PGRST205', message: 'Could not find the table' } }), 'o1', 0, 1),
    K.ladeKeinEinsatz(tabSb({ data: null, error: { code: '42P01', message: 'relation does not exist' } }), 'o1', 0, 1),
    K.ladeKeinEinsatz(tabSb({ data: null, error: { code: '500', message: 'boom' } }), 'o1', 0, 1),
    K.ladeKeinEinsatz(tabSb(new Error('Failed to fetch')), 'o1', 0, 1),
  ]);
  check('8g Tabelle fehlt → fehlt (Knopf aus, Bericht wie bisher); sonst fehler', gleich(st.map((x) => x.art), ['fehlt', 'fehlt', 'fehler', 'fehler']), st);
}

// ------------------------------------------------------------------------------------------------------------------
teil('[9] Wortwahl');
{
  const pdfs = {
    nachweis: R.buildReportHtml(B.BEISPIEL_ORG, B.BEISPIEL_OBJEKT, B.BEISPIEL_EINSAETZE, 'x', null, K.lageZeilen(B.beispielKeinEinsatz(), 'p1', TZ)),
    akteVoll: A.buildAkteHtml(B.akteBeispiel('voll')),
    akteLeer: A.buildAkteHtml(B.akteBeispiel('leer')),
    akteGratis: A.buildAkteHtml(B.akteBeispiel('gratis')),
  };
  for (const [n, h] of Object.entries(pdfs)) {
    const m = nurText(h).match(VERBOTEN);
    check(`9 PDF ${n}: keine Absolut- oder Bewertungswörter`, !m, m?.[0]);
  }
  for (const f of ['src/winterdex/keinEinsatz.ts', 'src/winterdex/KeinEinsatzKnopf.tsx', 'src/winterdex/report.ts']) {
    const code = lies(f).split('\n').filter((z) => !/^\s*\/\//.test(z)).join('\n');
    const m = code.match(VERBOTEN);
    check(`9 ${f}: keine Absolut- oder Bewertungswörter`, !m, m?.[0]);
  }
}

// ------------------------------------------------------------------------------------------------------------------
teil('[10] Quelltext-Wächter');
{
  const knopf = lies('src/winterdex/KeinEinsatzKnopf.tsx');
  const karte = knopf.slice(knopf.indexOf('export function KeinEinsatzKarte'), knopf.indexOf('export function KeinEinsatzKnopf'));
  check('10a schlicht: genau EIN Eingabefeld (Notiz, optional) und EIN Knopf', (karte.match(/<input\b/g) ?? []).length === 1 && (karte.match(/<button\b/g) ?? []).length === 1 && /placeholder="Notiz \(optional\)"/.test(karte) && /maxLength=\{300\}/.test(karte));
  check('10b nur Inhaber/Verwalter, aus bei angeordnetem Einsatz und ohne Server-Teil', /const chef = rolle === 'owner' \|\| rolle === 'admin';/.test(knopf) && /if \(!chef \|\| angeordnet \|\| !heute\.data \|\| heute\.data\.art === 'fehlt'\) return null;/.test(knopf));
  const morgen = lies('src/winterdex/MorgenKopf.tsx');
  check('10c Übersicht: Karte unter der Einsatz-Steuerung, „angeordnet“ aus dem Team-Stand', /<KeinEinsatzKnopf client=\{client\} orgId=\{orgId\} tz=\{tz\} rolle=\{rolle\} angeordnet=\{team\.laedt \|\| team\.unbekannt \|\| \(stand\?\.ea\?\.length \?\? 0\) > 0\} \/>/.test(morgen));
  const rep = lies('src/winterdex/pages/Report.tsx');
  check('10d Nachweis lädt die Einschätzungen im Zeitraum und gibt sie mit', /ladeKeinEinsatz\(client, orgCtx\.org\.id, fromDate\.getTime\(\), bisEnde\.getTime\(\)\)/.test(rep) && /buildReportHtml\(orgCtx\.org, property, ops, periodLabel, wetter, lagen\)/.test(rep));
  const daten = lies('src/winterdex/akteDaten.ts');
  check('10e Akte lädt die Einschätzungen ± 24 Std. und gibt sie mit', /ladeKeinEinsatz\(sb, org\.id, von, bis\)/.test(daten) && /server, lagen, erstellt/.test(daten));
  const quelle = lies('src/winterdex/keinEinsatz.ts');
  // SQL-Nachtrag liegt im WinterDex-Repo (Geschwister-Ordner) — wenn vorhanden, Vertrag gegenprüfen
  const sqlPfad = ['WinterDex', 'WinterDex-wt-akte'].map((d) => path.join(here, '..', '..', d, 'supabase', 'NACHTRAG-SCHADENFALL-AKTE-2026-12-11.sql')).find((p) => existsSync(p));
  const sql = sqlPfad ? readFileSync(sqlPfad, 'utf8').replace(/\r\n/g, '\n') : null;
  const sqlTeil2 = sql && sql.includes('kein_einsatz_festhalten') ? sql : null;
  check('10f RPC-Aufruf passt zum SQL-Vertrag (kein_einsatz_festhalten: p_org, p_notiz, p_name, p_objekt)',
    /sb\.rpc\('kein_einsatz_festhalten', \{ p_org: orgId, p_notiz: notiz\.trim\(\) \|\| null, p_name: null, p_objekt: objektId \}\)/.test(quelle)
      && (sqlTeil2 === null || /function public\.kein_einsatz_festhalten\(p_org uuid, p_notiz text default null, p_name text default null,\s+p_objekt uuid default null\)/.test(sqlTeil2)),
    sqlTeil2 === null ? 'SQL-Datei mit Teil 2 nicht neben dem Dashboard (nur Aufruf geprüft)' : '');
  const spalten = quelle.match(/select\(`([^`$]+)/)?.[1].split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  check('10g gelesene Spalten gibt es in der Tabelle (+ lage)', spalten.length === 8 && (sqlTeil2 === null || [...spalten, 'lage'].every((c) => new RegExp(`\\n  ${c}\\s+(uuid|text|timestamptz|jsonb)`).test(sqlTeil2.slice(sqlTeil2.indexOf('create table if not exists public.kein_einsatz'))))), spalten);
  check('10h Schnappschuss-Schlüssel wie im SQL (objekte, zellen, warnungen, prognose, gemessen, a12, u12, art12, mm12)',
    sqlTeil2 === null || ["'objekte'", "'zellen'", "'warnungen'", "'prognose'", "'gemessen'", "'a12'", "'u12'", "'art12'", "'mm12'"].every((k) => sqlTeil2.includes(k)));
  const vor = lies('src/dev/AkteVorschau.tsx');
  check('10i Vorschau-Seite kein-einsatz', /params\.get\('seite'\) === 'kein-einsatz'/.test(vor) && /'kein-einsatz'\]\.includes/.test(lies('src/dev/Vorschau.tsx')));
  const detail = lies('src/winterdex/pages/PropertyDetail.tsx');
  check('10i2 Objekt-Seite: derselbe Knopf nur für dieses Objekt, nur bei aktivem Objekt',
    /\{org && property\.active && \(\s*<KeinEinsatzKnopf client=\{client\} orgId=\{org\.org\.id\} tz=\{betriebsZone\(org\.org\)\} rolle=\{org\.role\} angeordnet=\{false\} objektId=\{property\.id\} \/>/.test(detail));
  check('10j keine Beispieldaten im Betrieb (nur src/dev importiert akteBeispiel)', !/akteBeispiel/.test(knopf + quelle + rep + daten + morgen + detail));
}

console.log(`\n${fail ? 'FEHLER' : 'ALLES GRÜN'} — ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
