// WinterDex Dashboard, Karte „Heute Nacht“: Wetter-Detail (01.12.2026, Alex: „−6 bis −10 °C, die Karte zeigt nur möglich —
// genauer werden“). Glätte-Art (Art-Zeile), stellenweise/verbreitet, Verlauf in Zeiträumen, Streumittel-Hinweis, Grenze,
// Glätte-Art im Tooltip je Stunde. Daten: ECHTE Vorhersage von heute Abend (wetterDemo.ts HN_PROBE_FROST, mit dem Worker-Code
// GD1 gerechnet; derselbe Lauf ohne GD1 = HN_PROBE_FROST_VORHER). Ohne Browser und ohne Netz.
//   [1] Lesen: glaette + stunden[].grund; ältere Server-Fassung → null (Karte wie bisher); kaputte Daten nie ein Absturz
//   [2] Art-Zeile, Erklärung des Umfangs, Verlauf („bis …“, „von–bis“, „ab …“, „nächste Stunden“) in Wiener Zeit
//   [3] Streifen: 2-Std.-Spalten nehmen die schwerere Art; Tooltip nennt die Art (Titel/Umfang vom Server)
//   [4] Quelltext-Wächter: Art-Zeile immer, Verlauf nur aufgeklappt, schmal als Liste mit Umbruch, keine Animation
//   Aufruf:  node tests/wetter-detail.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

// Gerät absichtlich auf UTC: Uhrzeiten müssen trotzdem Wiener Zeit sein
process.env.TZ = 'UTC';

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
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 500)}`);
};

const HN = await web('src/winterdex/heuteNachtDaten.ts');
const DEMO = await web('src/winterdex/wetterDemo.ts');
const TZ = 'Europe/Vienna';
const JETZT = Date.parse('2026-12-01T18:32:00Z'); // 19:32 Wien

console.log('\n[1] Lesen');
const d = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST);
const alt = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST_VORHER);
check('glaette gelesen: Art „Reif, Luft feucht“, stellenweise, Satz, 3 Phasen, Streumittel, Grenze, 12 Arten',
  d.glaette?.g === 'm' && d.glaette.titel === 'Reif, Luft feucht' && d.glaette.umfang === 'stellenweise' && /^Ab ca\. 23:00 – glatt vor allem/.test(d.glaette.satz ?? '') &&
    d.glaette.phasen.length === 3 && /taut Streusalz kaum noch/.test(d.glaette.streu ?? '') && /Lufttemperatur in 2 m Höhe/.test(d.glaette.grenze ?? '') && Object.keys(d.glaette.arten).length === 12,
  d.glaette);
check('stunden[].grund gelesen (f, k, …, m)', d.stunden[0].grund === 'f' && d.stunden[1].grund === 'k' && d.stunden[4].grund === 'm', d.stunden.slice(0, 5).map((s) => s.grund));
check('ältere Server-Fassung: glaette null, grund null → Karte wie bisher', alt.glaette === null && alt.stunden.every((s) => s.grund === null) && HN.artZeile(alt) === null && HN.verlauf(alt, JETZT, TZ).length === 0);
const kaputt = HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, glaette: { g: 'mm', titel: 5, phasen: [{ von: 'x', bis: '2026-12-01T20:00:00Z', titel: 'A' }, 'Unsinn'], arten: { m: 3, 1: { titel: 'x' } }, umfang_text: 7 } });
check('kaputte Daten: keine Art-Zeile, keine Phasen, keine Arten — nie ein Absturz', kaputt.glaette?.g === null && kaputt.glaette.phasen.length === 0 && Object.keys(kaputt.glaette.arten).length === 0 && HN.artZeile(kaputt) === null);
check('zu langer Server-Text wird nicht gezeigt (nie abgeschnitten geraten)', HN.glaetteLesen({ g: 'm', titel: 'x'.repeat(61), phasen: [] }).g === null);

console.log('\n[2] Art-Zeile, Umfang, Verlauf');
const az = HN.artZeile(d);
check('Art-Zeile: Titel, Umfang, Satz vom Server', az?.titel === 'Reif, Luft feucht' && az.umfang === 'stellenweise' && az.satz === d.glaette.satz, az);
check('Erklärung: „Stellenweise: an einzelnen Stellen wie Brücken, Schatten und Senken.“', HN.umfangErklaerung(d) === 'Stellenweise: an einzelnen Stellen wie Brücken, Schatten und Senken.' && HN.umfangErklaerung(d, 'verbreitet') === 'Verbreitet: auf allen ungestreuten Flächen.');
const vl = HN.verlauf(d, JETZT, TZ);
check('Verlauf 19:32: „bis 20:00“ Frost ohne Niederschlag · „20:00–23:00“ Reif bei klarer Nacht · „ab 23:00“ Reif, Luft feucht (Wiener Zeit)',
  vl.map((z) => `${z.zeit}|${z.titel}`).join(' / ') === 'bis 20:00|Frost ohne Niederschlag / 20:00–23:00|Reif bei klarer Nacht / ab 23:00|Reif, Luft feucht', vl.map((z) => `${z.zeit}|${z.titel}`));
check('Werte-Zeile vom Server unverändert („klar · windstill“)', vl.every((z) => /klar · windstill$/.test(z.werte)), vl.map((z) => z.werte));
const spaet = HN.verlauf(d, Date.parse('2026-12-01T23:10:00Z'), TZ);
check('00:10: nur noch die laufende Phase, „nächste Stunden“', spaet.length === 1 && spaet[0].zeit === 'nächste Stunden' && spaet[0].g === 'm', spaet);
const plus = HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, glaette: { ...DEMO.HN_PROBE_FROST.glaette, g: null, titel: null, umfang: null, satz: null, phasen: [{ von: '2026-12-01T18:00:00Z', bis: '2026-12-02T06:00:00Z', g: 'b', titel: 'Plusgrade', umfang: null, werte: 'ca. 4 °C' }] } });
check('keine Glätte-Art (Plusgrade): keine Art-Zeile, Verlauf ruhig', HN.artZeile(plus) === null && HN.verlauf(plus, JETZT, TZ)[0]?.ruhig === true);

console.log('\n[3] Streifen und Tooltip');
const sp12 = HN.streifen(d.stunden, 12);
const sp6 = HN.streifen(d.stunden, 6);
check('12 Spalten: grund je Stunde; 6 Spalten: die schwerere Art zweier Stunden (f + k → k)', sp12[0].grund === 'f' && sp6[0].grund === 'k' && sp6[1].grund === 'k' && sp6[2].grund === 'm', [sp12[0].grund, sp6[0].grund, sp6[1].grund, sp6[2].grund]);
const tipp = HN.stundenTipp(sp12[1], TZ, d.glaette.arten);
check('Tooltip 20–21 Uhr: „Glätte-Art“ = „Reif bei klarer Nacht · stellenweise“', tipp.art === 'Reif bei klarer Nacht · stellenweise' && tipp.stufe === 'Glätte möglich', tipp);
check('Tooltip ohne Server-Detail: keine Art (nie erfunden)', HN.stundenTipp(HN.streifen(alt.stunden, 12)[1], TZ, null).art === null);
check('Vorher/Nachher (gleicher Lauf): Regel „klare Nacht“ macht 20–23 Uhr gelb, vorher grau',
  sp12.slice(1, 4).every((s) => s.ampel === 1) && HN.streifen(alt.stunden, 12).slice(1, 4).every((s) => s.ampel === 0));

console.log('\n[4] Quelltext-Wächter');
const hn = lies('src/winterdex/HeuteNacht.tsx').replace(/^\s*\/\/.*$/gm, '');
const css = lies('src/index.css');
check('Art-Zeile im Text-Block (immer sichtbar), Verlauf nur aufgeklappt, Streumittel und Grenze im Verlauf',
  hn.indexOf('{az && !ab && artBlock}') > hn.indexOf('<div className="hn-text">') && hn.indexOf('const artBlock = az ? (') > 0 && /\{auf && vl\.length > 0 && \(/.test(hn) && hn.indexOf('d.glaette?.streu') > hn.indexOf('hn-verlauf') && hn.indexOf('d.glaette?.grenze') > hn.indexOf('hn-verlauf'));
check('Tooltip bekommt die Arten des Servers', /stundenTipp\(s, tz, arten\)/.test(hn) && /arten=\{glaette\?\.arten \?\? null\}/.test(hn));
check('schmal: Tabelle als Liste mit Umbruch (white-space normal, table/tbody block); breit: Verlauf über die ganze Breite',
  /\.hn-verlauf table,\n\s*\.hn-verlauf tbody \{ display: block; width: 100%; \}/.test(css) && /\.hn-verlauf td \{[^}]*white-space: normal;/.test(css) && /\.hn-mit-zeit > \.hn-verlauf \{ grid-column: 1 \/ -1; grid-row: 3; \}/.test(css));
check('Umfang-Marke hell und dunkel ohne eigene Farbe für das Wort (Wort steht immer dabei), keine Animation',
  /\.hn-umfang \{[^}]*color: var\(--text\);/.test(css) && !/hn-verlauf[^}]*animation/.test(css) && !/setInterval|requestAnimationFrame/.test(hn));

console.log('\n[Z] Zeitabschnitte (Alex 08.12.2026: nichts Vergangenes, die kommende Nacht als eigener Abschnitt)');
{
  // Di 08.12. 12:00 Wien: Regen in den 12 Std., Schneeglätte erst Mi früh (aus dem Fenster der Frühwarnung)
  const MI = Date.parse('2026-12-08T11:00:00Z');
  const iso = (t, h) => new Date(t + h * 3_600_000).toISOString();
  const nacht = (t, satz = 'Ab ca. Mi 05:00 – glatt auf allen ungeräumten Flächen.') =>
    HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, glaette: { ...DEMO.HN_PROBE_FROST.glaette, g: 's', titel: 'Schneeglätte', umfang: 'verbreitet', satz,
      phasen: [{ von: iso(t, 0), bis: iso(t, 12), g: 'c', titel: 'Regen bei Plusgraden', umfang: null, werte: 'ca. 2 °C' }] } });
  check('Art in laufender Phase → „jetzt“ (Probe Frost 19:32)', HN.artZeit(d, JETZT) === 'jetzt' && HN.artZeile(d, JETZT)?.wann === 'jetzt');
  const sp = nacht(MI);
  const azS = HN.artZeile(sp, MI);
  check('nicht in den 12 Std., Satz „Ab ca.“ → „spaeter“ (kommende Nacht), Satz unverändert', HN.artZeit(sp, MI) === 'spaeter' && azS?.wann === 'spaeter' && azS.satz === 'Ab ca. Mi 05:00 – glatt auf allen ungeräumten Flächen.', azS);
  const ab = HN.abschnitte(azS, MI, TZ);
  check('mittags: „Heute bis 24 Uhr“ + „Nacht auf Mittwoch“', ab?.oben === 'Heute bis 24 Uhr' && ab.spaeter === 'Nacht auf Mittwoch', ab);
  check('10:00 „Heute bis 22 Uhr“, 13:30 „Bis morgen 1 Uhr“',
    HN.abschnitte(azS, Date.parse('2026-12-08T09:00:00Z'), TZ)?.oben === 'Heute bis 22 Uhr' && HN.abschnitte(azS, Date.parse('2026-12-08T12:30:00Z'), TZ)?.oben === 'Bis morgen 1 Uhr');
  check('abends (Titel „Heute Nacht“): keine Abschnitte, nur „spaeter“ bekommt welche', HN.abschnitte(azS, Date.parse('2026-12-08T17:00:00Z'), TZ) === null && HN.abschnitte(HN.artZeile(d, JETZT), JETZT, TZ) === null && HN.abschnitte(null, MI, TZ) === null);
  check('ohneWochentag wie App', HN.ohneWochentag('Ab ca. Mi 05:00 – glatt.') === 'Ab ca. 05:00 – glatt.' && HN.ohneWochentag('Seit ca. Mo 22:00 – x.') === 'Seit ca. 22:00 – x.' && HN.ohneWochentag('Ab ca. 05:00 – x.') === 'Ab ca. 05:00 – x.');
  const FR = Date.parse('2026-12-09T07:00:00Z');
  const vorbei = nacht(FR, 'Seit ca. Di 22:00 – glatt auf allen ungeräumten Flächen.');
  check('vorbei (Rückblick, „Seit ca.“, nicht in den 12 Std.): keine Art-Zeile', HN.artZeit(vorbei, FR) === 'vorbei' && HN.artZeile(vorbei, FR) === null);
  check('vorbei (alter Stand, Phasen mit der Art zu Ende): keine Art-Zeile', HN.artZeile(d, JETZT + 24 * 3_600_000) === null);
  check('ohne Zeitpunkt wie bisher (Aufrufer ohne Uhrzeit)', HN.artZeile(sp)?.wann === 'jetzt');
  check('Szene: Schneeglätte erst in der kommenden Nacht → kein Schneefall jetzt', HN.szeneArt(sp, MI, TZ) !== 'schnee');
  const AB_ = { oben: 'Heute bis 24 Uhr', spaeter: 'Nacht auf Mittwoch' };
  check('Kopf: ohne Abschnitte Ampel wie bisher; heute glatt → „Heute bis 24 Uhr“ mit Stufe der 12 Std.; heute ruhig → „Nacht auf …“, mindestens möglich',
    JSON.stringify(HN.abschnittKopf(null, 0, 1)) === JSON.stringify({ titel: null, ampel: 1, heute: null }) &&
      JSON.stringify(HN.abschnittKopf(AB_, 2, 2)) === JSON.stringify({ titel: 'Heute bis 24 Uhr', ampel: 2, heute: null }) &&
      JSON.stringify(HN.abschnittKopf(AB_, 0, 1)) === JSON.stringify({ titel: 'Nacht auf Mittwoch', ampel: 1, heute: 'Heute bis 24 Uhr' }) &&
      HN.abschnittKopf(AB_, null, null).ampel === 1);
  const spR = { ...sp, ampel_gesamt: 0, lage: { ...sp.lage, satz: 'Regen ab ca. 14:00, Tiefstwert ca. 2 °C.' } };
  const kk = HN.kartenKopf(spR, MI, TZ);
  check('mittags heute ruhig: Kopf „Nacht auf Mittwoch“ · „Glätte möglich“ (nie ✓ über Glätte in der Nacht), Karte gilt als Gefahr',
    kk.kopf.titel === 'Nacht auf Mittwoch' && kk.kopf.heute === 'Heute bis 24 Uhr' && kk.amp.wort === 'Glätte möglich' && kk.gefahr === true, [kk.kopf, kk.amp]);
  check('Vorlese-Satz: „Nacht auf Mittwoch: Heute bis 24 Uhr: Regen …“', HN.vorleseSatz(spR, MI, TZ).startsWith('Nacht auf Mittwoch: Heute bis 24 Uhr: Regen ab ca. 14:00'), HN.vorleseSatz(spR, MI, TZ));
  const LA = (k, satz) => ({ lage_art: { k, titel: k === 'n' ? 'Neue Glätte' : 'Bestehende Glätte', satz, grundlage: null, vor_ort: 'Ob dort noch Eis liegt …', f: 0 } });
  check('„Neue Glätte“ nur mit eigenem Satz und ohne Art-Zeile; „Bestehende Glätte“ bleibt; zu alt → null',
    HN.lageArtZeile(LA('n', null)) === null && HN.lageArtZeile(LA('n', 'Nur Reif.'), false, true) === null && HN.lageArtZeile(LA('n', 'Nur Reif.'))?.k === 'n' &&
      HN.lageArtZeile(LA('b', 'x'), false, true)?.k === 'b' && HN.lageArtZeile(LA('b', 'x'), true) === null);
  check('Karte: Abschnitt „Nacht auf …“ am Ende des Text-Blocks, Titel oben aus den Abschnitten, Erklärung nicht doppelt',
    hn.indexOf('<li className="hn-abschnitt"') > hn.indexOf('<ul className="hn-infos">') && hn.indexOf('<li className="hn-abschnitt"') < hn.indexOf('{m && (') && /((szKurve && !(auf && !leer)) || szene !== 'ruhig')/.test(hn) &&
      /<h2 id="hn-titel">\{kopf\.titel \?\? titel\}<\/h2>/.test(hn) && /\{kopf\.heute && d\.lage\.satz && /.test(hn) && /\{erkl && !ab && \(/.test(hn) && /\.hn-abschnitt \{[^}]*border-top: 1px solid var\(--border\);/.test(css));
}

console.log(`\n${fail ? 'FEHLER' : 'alles grün'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
