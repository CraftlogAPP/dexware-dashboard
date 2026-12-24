// WinterDex Dashboard, Karte „Heute Nacht“ Stufe 2 (02.12.2026, Alex: Dauerfrost ohne Neuschnee → jeden Tag „Glätte möglich“,
// „lebendigere Karte, unbedingt“): Lage-Art vom Server (bestehende/neue Glätte, Schmelzwasser), Kontroll-Status der betroffenen
// Objekte, Streumittel-Vorschlag mit Bezug auf die Streumittel des Betriebs, Szenen-Streifen (Sparkline + dezente Animation).
// Ohne Browser und ohne Netz; Gerät absichtlich auf UTC — Tag und Nacht gelten in Wiener Zeit.
//   [1] lage_art lesen: fehlt/kaputt → null; alte Antwort ohne lage_art = alles andere unverändert
//   [2] Szene je Lage (Vorrang), Nacht in Wiener Zeit
//   [3] Animation: nur sichtbar + Tab sichtbar + ohne „Bewegung reduzieren“; CSS endlich, nur transform/opacity, reduce → aus
//   [4] Streumittel-Vorschlag (alle Fälle, Wortlaut)
//   [5] Kontroll-Status: Ortstag Wien, letzter Einsatz je Objekt, storniert/nicht betroffen zählt nicht, abends nichts
//   [6] Sparkline: tiefster Punkt liegt auf der Kurve; Quelltext-Wächter der Karte
//   Aufruf:  node tests/heute-nacht-stufe2.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
const MD = await web('src/winterdex/morgenDaten.ts');
const DEMO = await web('src/winterdex/wetterDemo.ts');
const TZ = 'Europe/Vienna';
const H = 3_600_000;
const VOR_ORT = 'Ob dort noch Eis liegt, kann keine App aus der Ferne wissen – das zeigt nur die Kontrolle vor Ort.';
const LA_B = {
  k: 'b',
  titel: 'Bestehende Glätte',
  satz: 'Kein Neuschnee erwartet, Dauerfrost seit 4 Tagen – wo noch Eis oder Altschnee vom 26.11. liegt, bleibt es glatt, dazu stellenweise Reif. Kontrollieren und gezielt nachstreuen.',
  grundlage: 'Grundlage: Schneefall am 26.11. (ca. 3–10 cm) · seither tagsüber höchstens +3 °C · Dauerfrost seit 4 Tagen · Messstation ca. 5 km entfernt: 5 cm Schnee.',
  vor_ort: VOR_ORT,
  f: 4,
};

// =====================================================================================================================
console.log('\n[1] lage_art lesen');
{
  const alt = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST);
  check('alte Antwort (ohne lage_art): lage_art null', alt && alt.lage_art === null);
  const neu = HN.heuteNachtLesen({ ...DEMO.HN_PROBE_FROST, lage_art: LA_B });
  const { lage_art, ...rest } = neu;
  const { lage_art: _x, ...restAlt } = alt;
  check('mit lage_art: alle anderen Felder Zeichen für Zeichen wie ohne', JSON.stringify(rest) === JSON.stringify(restAlt));
  check('mit lage_art: Code, Titel, Satz, Grundlage, vor Ort, f gelesen', lage_art.k === 'b' && lage_art.titel === LA_B.titel && lage_art.satz === LA_B.satz && lage_art.grundlage === LA_B.grundlage && lage_art.vor_ort === VOR_ORT && lage_art.f === 4, lage_art);
  const L = HN.lageArtLesen;
  check('unbekannter Code / ohne Titel / kein Objekt → null', L({ ...LA_B, k: 'x' }) === null && L({ ...LA_B, titel: '' }) === null && L([LA_B]) === null && L(null) === null && L('b') === null);
  check('Satz über 260 Zeichen → kein Satz (nie abgeschnitten geraten), Titel bleibt', L({ ...LA_B, satz: 'x'.repeat(261) }).satz === null && L({ ...LA_B, satz: 'x'.repeat(261) }).titel === LA_B.titel);
  check('f unsinnig (−1, 2,5, 100, „4“ als Text gilt) → null bzw. Zahl', L({ ...LA_B, f: -1 }).f === null && L({ ...LA_B, f: 2.5 }).f === null && L({ ...LA_B, f: 100 }).f === null && L({ ...LA_B, f: '4' }).f === 4);
  check('Satz/Grundlage null bleiben null (Titel allein reicht)', JSON.stringify(L({ k: 'n', titel: 'Neue Glätte', satz: null, grundlage: null, vor_ort: VOR_ORT, f: null })) === JSON.stringify({ k: 'n', titel: 'Neue Glätte', satz: null, grundlage: null, vor_ort: VOR_ORT, f: null }));
  check('lageArtZeile: Stand > 12 Std. alt → keine Lage-Art', HN.lageArtZeile(neu, true) === null && HN.lageArtZeile(neu, false)?.k === 'b');
}

// =====================================================================================================================
console.log('\n[2] Szene je Lage (Vorrang), Nacht in Wiener Zeit');
{
  const NACHT = Date.parse('2026-12-02T20:00:00Z'); // 21:00 Wien
  const TAG = Date.parse('2026-12-02T10:00:00Z'); // 11:00 Wien
  const stunden = (ab, f) => Array.from({ length: 12 }, (_, i) => ({ ts: new Date(ab + i * H).toISOString(), t: -3, mm: 0, schnee_cm: null, art: 'trocken', ampel: 1, grund: null, ...(f ? f(i) : {}) }));
  const d = (g, opts = {}) => ({ glaette: g === null ? null : { g }, lage_art: opts.la ? { k: opts.la } : null, stunden: opts.stunden ?? stunden(NACHT) });
  const S = (x, j = NACHT) => HN.szeneArt(x, j, TZ);
  check('Glätte-Art s/n → schnee', S(d('s')) === 'schnee' && S(d('n')) === 'schnee');
  check('Stunde mit Schnee ab „möglich“ (ohne Glätte-Art) → schnee; Schnee bei grün nicht', S(d(null, { stunden: stunden(NACHT, (i) => (i === 3 ? { art: 'schnee', ampel: 2 } : {})) })) === 'schnee' && S(d(null, { stunden: stunden(NACHT, (i) => (i === 3 ? { art: 'schnee', ampel: 0 } : {})) })) !== 'schnee');
  check('Glätte-Art w/u/q/r/p → naesse', ['w', 'u', 'q', 'r', 'p'].every((g) => S(d(g)) === 'naesse'));
  check('Lage-Art „Schmelzwasser“ (t) → naesse, auch bei trockenem Frost', S(d('f', { la: 't' })) === 'naesse');
  check('Reif bei klarer Nacht: nachts sterne, tagsüber reif', S(d('k')) === 'sterne' && S(d('k', { stunden: stunden(TAG) }), TAG) === 'reif');
  check('Reif, Luft feucht → reif (auch mit bestehender Glätte)', S(d('m')) === 'reif' && S(d('m', { la: 'b' })) === 'reif');
  check('trockener Frost bzw. bestehende Glätte → frost', S(d('f')) === 'frost' && S(d(null, { la: 'b' })) === 'frost');
  check('Schnee hat Vorrang vor allem (s + Lage-Art b/t)', S(d('s', { la: 'b' })) === 'schnee' && S(d('s', { la: 't' })) === 'schnee');
  check('sonst: nachts trocken sterne, nachts Regen ruhig (nie Sterne zu Regen), tagsüber ruhig',
    S(d('b')) === 'sterne' && S(d('c', { stunden: stunden(NACHT, () => ({ art: 'regen', ampel: 0 })) })) === 'ruhig' && S(d('b', { stunden: stunden(TAG) }), TAG) === 'ruhig');
  // 07:30 UTC = 08:30 Wien: in Wien schon hell (Sonnenaufgang Dezember ca. 07:55), in UTC noch dunkel
  const MORGEN = Date.parse('2026-12-02T07:30:00Z');
  check('Tag/Nacht in Wiener Zeit, nicht in der Zone des Geräts (Gerät UTC 07:30 = Wien 08:30 → hell → reif)', S(d('k', { stunden: stunden(MORGEN) }), MORGEN) === 'reif');
  check('vergangene Stunden zählen nicht (Schnee vor 3 Std. → keine Schnee-Szene)', S(d(null, { stunden: stunden(NACHT - 3 * H, (i) => (i < 2 ? { art: 'schnee', ampel: 2 } : {})) })) !== 'schnee');
  check('ohne Glätte-Detail und ohne Stunden: tagsüber ruhig', HN.szeneArt({ glaette: null, lage_art: null, stunden: [] }, TAG, TZ) === 'ruhig');
}

// =====================================================================================================================
console.log('\n[3] Animation: nur sichtbar, endlich, Bewegung reduzieren');
{
  const L = HN.szeneLaeuft;
  check('läuft nur im Bild + Tab sichtbar + ohne „Bewegung reduzieren“',
    L({ sichtbar: true, tabSichtbar: true, reduziert: false }) && !L({ sichtbar: false, tabSichtbar: true, reduziert: false }) && !L({ sichtbar: true, tabSichtbar: false, reduziert: false }) && !L({ sichtbar: true, tabSichtbar: true, reduziert: true }));
  const css = lies('src/index.css');
  const ab = css.indexOf('/* ---------- Heute Nacht Stufe 2');
  const teil = ab >= 0 ? css.slice(ab) : '';
  const anims = [...teil.matchAll(/animation:\s*([^;]+);/g)].map((m) => m[1].trim()).filter((a) => a !== 'none !important');
  check('Stufe-2-CSS vorhanden, 5 Animationen, alle endlich (3 Durchläufe à 4 s), keine „infinite“',
    ab >= 0 && anims.length === 5 && anims.every((a) => /^hn-[a-z]+ 4s .* 3 (both|backwards)$/.test(a)) && !/infinite/.test(teil), anims);
  const frames = [...teil.matchAll(/@keyframes [a-z-]+ \{([\s\S]*?)\n\}/g)].map((m) => m[1]);
  check('Keyframes nur transform/opacity (keine Layout-Eigenschaften)', frames.length === 5 && frames.every((f) => [...f.matchAll(/([a-z-]+):/g)].every((m) => m[1] === 'transform' || m[1] === 'opacity')), frames.length);
  check('@media (prefers-reduced-motion: reduce) → Teilchen ohne Animation',
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.hn-szene \.hn-sz-p \{\s*animation: none !important;/.test(teil));
  check('Animation nur mit Klasse hn-szene-an (die setzt die Karte nur im Bild)', anims.length > 0 && [...teil.matchAll(/([^\n{}]+)\{[^}]*animation: hn-/g)].every((m) => /\.hn-szene-an /.test(m[1])));
  check('hell und dunkel: eigene Farben für Teilchen im hellen Bereich', /\[data-theme='light'\] \.hn-szene \{[^}]*--sz-teil:/.test(teil));
  const hn = lies('src/winterdex/HeuteNacht.tsx').replace(/^\s*\/\/.*$/gm, '');
  check('Streifen dekorativ (aria-hidden), IntersectionObserver + visibilitychange + matchMedia(reduce), kein Takt (setInterval/rAF)',
    /className=\{`hn-szene hn-szene-\$\{szene\}[^`]*`\} aria-hidden="true"/.test(hn) && /new IntersectionObserver/.test(hn) && /visibilitychange/.test(hn) && /prefers-reduced-motion: reduce/.test(hn) && !/setInterval|requestAnimationFrame/.test(hn));
}

// =====================================================================================================================
console.log('\n[4] Streumittel-Vorschlag');
{
  const V = HN.streuVorschlag;
  const ende = ' Örtliche Vorgaben zu Streumitteln beachten.';
  check('ohne Streumittel-Hinweis vom Server: kein Vorschlag', V(false, []) === null && V(false, null) === null);
  check('unbekannt (Spalte fehlt): allgemeiner Vorschlag', V(true, null) === `Vorschlag: abstumpfende Mittel wie Splitt oder Sand bereithalten.${ende}` && V(true, undefined) === V(true, null));
  check('alle an: „Bei dir hinterlegt: Splitt und Granulat – …“', V(true, []) === `Bei dir hinterlegt: Splitt und Granulat – damit gezielt nachstreuen.${ende}`);
  check('nur Splitt bzw. nur Granulat abstumpfend', V(true, ['Granulat', 'Salz']) === `Bei dir hinterlegt: Splitt – damit gezielt nachstreuen.${ende}` && V(true, ['Splitt']) === `Bei dir hinterlegt: Granulat – damit gezielt nachstreuen.${ende}`);
  check('nur Salz und Sole', V(true, ['Splitt', 'Granulat']) === `Bei dir sind nur Salz und Sole hinterlegt – für diese Kälte abstumpfende Mittel wie Splitt oder Sand bereithalten.${ende}`);
  check('nur Salz bzw. nur Sole', V(true, ['Splitt', 'Granulat', 'Sole']) === `Bei dir ist nur Salz hinterlegt – für diese Kälte abstumpfende Mittel wie Splitt oder Sand bereithalten.${ende}` && V(true, ['Splitt', 'Granulat', 'Salz']).startsWith('Bei dir ist nur Sole hinterlegt'));
  check('keine Rechtsaussage (nie „verboten“, „Pflicht“, „rechtssicher“)', [V(true, null), V(true, []), V(true, ['Splitt', 'Granulat'])].every((t) => !/verboten|pflicht|rechtssicher|garantiert/i.test(t)));
}

// =====================================================================================================================
console.log('\n[5] Kontroll-Status (Ortstag Wien)');
{
  const d = HN.heuteNachtLesen(DEMO.HN_PROBE_FROST);
  const ids = d.je_ort.map((o) => o.ref_id);
  const JETZT = Date.parse('2026-12-02T06:00:00Z'); // 07:00 Wien
  const op = (i, at, action, mat = null, canceled = false) => ({ property_id: ids[i], started_at: at, canceled, action, grit_material: mat });
  const ops = [
    op(0, '2026-12-01T23:30:00Z', 'gritted', 'Salz'), // 00:30 Wien am 02.12. → heute (in UTC noch der 01.12.)
    op(1, '2026-12-01T22:30:00Z', 'gritted', 'Salz'), // 23:30 Wien am 01.12. → gestern
    op(2, '2026-12-02T04:10:00Z', 'gritted', 'Salz'),
    op(2, '2026-12-02T05:10:00Z', 'checked_no_action'), // später am selben Objekt: zählt als „kontrolliert“
    op(3, '2026-12-02T05:20:00Z', 'cleared', null, true), // storniert
    { property_id: 'nicht-betroffen', started_at: '2026-12-02T05:00:00Z', canceled: false, action: 'cleared', grit_material: null },
  ];
  // Team-Stand: alles frisch, nichts offen, Wetter überall bekannt
  const KLAR = { offen: new Set(), sicher: new Set(ids) };
  const st = HN.kontrollStand(d, ops, JETZT, TZ, KLAR);
  check('2 von 4 betroffenen erledigt (Wiener Mitternacht, letzter Einsatz je Objekt, storniert/nicht betroffen zählen nicht)',
    st && st.betroffen === 4 && st.erledigt === 2 && st.gestreut === 1 && st.kontrolliert === 1 && st.geraeumt === 0, st);
  const z = HN.kontrollZeile(st);
  check('Zeile „2 von 4 betroffenen Objekten heute erledigt oder kontrolliert“ + „1 gestreut · 1 kontrolliert ohne Maßnahme“',
    z.zeile === '2 von 4 betroffenen Objekten heute erledigt oder kontrolliert' && z.unter === '1 gestreut · 1 kontrolliert ohne Maßnahme' && !z.alle, z);
  const alle = HN.kontrollStand(d, [0, 1, 2, 3].map((i) => op(i, '2026-12-02T05:00:00Z', i === 3 ? 'cleared_gritted' : 'cleared', 'Splitt')), JETZT, TZ, KLAR);
  const za = HN.kontrollZeile(alle);
  check('alle: „Alle 4 betroffenen Objekte heute erledigt ✓“; geräumt + gestreut zählt als gestreut', za.zeile === 'Alle 4 betroffenen Objekte heute erledigt ✓' && za.unter === '1 gestreut · 3 geräumt' && za.alle, za);
  const eins = { ...d, je_ort: [d.je_ort[0], ...d.je_ort.slice(1).map((o) => ({ ...o, ampel: 0 })), { art: 'strecke', ref_id: 's1', ampel: 2, grund: null }] };
  const ze = HN.kontrollZeile(HN.kontrollStand(eins, [op(0, '2026-12-02T05:00:00Z', 'checked_no_action')], JETZT, TZ, KLAR));
  check('ein betroffenes Objekt + Strecke: kein Häkchen, die Tour steht dabei', ze.zeile === '1 von 1 betroffenen Objekten heute erledigt oder kontrolliert · 1 Straßen-Tour betroffen' && ze.unter === '1 kontrolliert ohne Maßnahme' && !ze.alle, ze);
  const zo = HN.kontrollZeile(HN.kontrollStand({ ...eins, je_ort: eins.je_ort.filter((o) => o.art === 'objekt') }, [op(0, '2026-12-02T05:00:00Z', 'checked_no_action')], JETZT, TZ, KLAR));
  check('ein betroffenes Objekt ohne Strecke: „Das betroffene Objekt ist heute erledigt ✓“', zo.zeile === 'Das betroffene Objekt ist heute erledigt ✓' && zo.alle, zo);
  const touren = { ...d, je_ort: [...d.je_ort, ...['s1', 's2'].map((ref_id) => ({ art: 'strecke', ref_id, ampel: 2, grund: null }))] };
  const zt = HN.kontrollZeile(HN.kontrollStand(touren, [0, 1, 2, 3].map((i) => op(i, '2026-12-02T05:00:00Z', 'gritted', 'Salz')), JETZT, TZ, KLAR));
  check('alle Objekte fertig, 2 Touren betroffen: kein Häkchen, Touren stehen dabei', zt.zeile === '4 von 4 betroffenen Objekten heute erledigt oder kontrolliert · 2 Straßen-Touren betroffen' && !zt.alle, zt);
  check('noch keiner erledigt → keine Zeile (Karte sagt wie bisher „Betroffen: …“)', HN.kontrollZeile(HN.kontrollStand(d, [], JETZT, TZ, KLAR)) === null);
  // Ab 15 Uhr zählen nur Einsätze ab 15 Uhr, ab Mitternacht der neue Ortstag (24.12.2026, gleiche Fälle wie die App)
  {
    const je = (tz, ...orte) => orte.map(([i, iso]) => op(i, iso, 'gritted', 'Salz'));
    const n = (einsaetze, jetzt, tz = TZ) => HN.kontrollStand(d, einsaetze, Date.parse(jetzt), tz, KLAR).erledigt;
    const frueh = je(TZ, ...[0, 1, 2, 3].map((i) => [i, '2026-12-02T04:30:00Z'])); // alle vier um 05:30 Wien
    check('05:30 gestreut: 14:59 noch „Alle 4 … erledigt ✓“, ab 15:00 (Karte heißt „Heute Nacht“) keiner', n(frueh, '2026-12-02T13:59:00Z') === 4 && n(frueh, '2026-12-02T14:00:00Z') === 0 && n(frueh, '2026-12-02T16:00:00Z') === 0);
    check('17:00: keine Zeile „erledigt“ mehr (Karte sagt „Betroffen: …“)', HN.kontrollZeile(HN.kontrollStand(d, frueh, Date.parse('2026-12-02T16:00:00Z'), TZ, KLAR)) === null);
    const grenze = je(TZ, [0, '2026-12-02T13:59:00Z'], [1, '2026-12-02T14:00:00Z'], [2, '2026-12-02T16:00:00Z'], [3, '2026-12-02T22:59:00Z']); // 14:59, 15:00, 17:00, 23:59 Wien
    check('um 23:59 zählen 15:00, 17:00 und 23:59, aber nicht 14:59', n(grenze, '2026-12-02T22:59:00Z') === 3);
    check('00:00: der Abend zählt nicht mehr, nur Einsätze ab Mitternacht', n(grenze, '2026-12-02T23:00:00Z') === 0 && n([...grenze, op(0, '2026-12-02T23:20:00Z', 'cleared')], '2026-12-02T23:30:00Z') === 1);
    check('03:59 und 04:00 zählen gleich: ab Mitternacht', ['2026-12-03T02:59:00Z', '2026-12-03T03:00:00Z'].every((t) => n(grenze, t) === 0 && n(je(TZ, [1, '2026-12-02T23:20:00Z']), t) === 1));
    check('am nächsten Abend zählt die Nacht davor nicht mehr', n([...grenze, op(0, '2026-12-03T01:00:00Z', 'gritted')], '2026-12-03T17:00:00Z') === 0);
    // Zeitumstellung: Wien 28.03.2027 (02:00 → 03:00) und 25.10.2026 (03:00 → 02:00)
    check('Tag der Umstellung im März: ab 00:00, am Abend ab 15:00 Sommerzeit', n(je(TZ, [0, '2027-03-27T22:59:00Z'], [1, '2027-03-27T23:00:00Z']), '2027-03-28T01:30:00Z') === 1 && n(je(TZ, [0, '2027-03-28T12:59:00Z'], [1, '2027-03-28T13:00:00Z']), '2027-03-28T20:00:00Z') === 1);
    check('Tag der Umstellung im Oktober: ab 00:00, am Abend ab 15:00 Winterzeit', n(je(TZ, [0, '2026-10-24T21:59:00Z'], [1, '2026-10-24T22:00:00Z']), '2026-10-25T02:59:00Z') === 1 && n(je(TZ, [0, '2026-10-25T13:59:00Z'], [1, '2026-10-25T14:00:00Z']), '2026-10-25T20:00:00Z') === 1);
    check('Jahreswechsel und andere Zeitzone: Silvester 17:00 zählt um 00:30 nicht mehr; Helsinki rechnet in seiner Zeit', n(je(TZ, [0, '2026-12-31T16:00:00Z'], [1, '2026-12-31T23:10:00Z']), '2026-12-31T23:30:00Z') === 1 && n(je(TZ, [0, '2026-12-02T12:59:00Z'], [1, '2026-12-02T13:00:00Z']), '2026-12-02T13:30:00Z', 'Europe/Helsinki') === 1);
  }
  check('ohne Einsätze → kein Kontroll-Status', HN.kontrollStand(d, null, JETZT, TZ, KLAR) === null);
  check('ohne betroffene Objekte → kein Kontroll-Status', HN.kontrollStand({ ...d, je_ort: d.je_ort.map((o) => ({ ...o, ampel: 0 })) }, ops, JETZT, TZ, KLAR) === null);
  check('Einsatz ohne Maßnahme (ältere Daten) zählt als erledigt, aber in keinem Teil', (() => {
    const s = HN.kontrollStand(d, [{ property_id: ids[0], started_at: '2026-12-02T05:00:00Z', canceled: false }], JETZT, TZ, KLAR);
    return s.erledigt === 1 && s.gestreut + s.geraeumt + s.kontrolliert === 0 && HN.kontrollZeile(s).unter === null;
  })());
  // Wieder fällig laut Team-Stand (24.12.2026): alle vier um 17:00 gestreut, um 20:00 Neuschnee
  {
    const abend = [0, 1, 2, 3].map((i) => op(i, '2026-12-02T16:00:00Z', 'gritted', 'Salz'));
    const UM22 = Date.parse('2026-12-02T21:00:00Z');
    const obj = (i, x = {}) => ({ id: ids[i], offen: false, ab: '2026-12-01T23:00:00Z', g: 'tag', l: { s: '2026-12-02T16:00:00Z', t: '2026-12-02T16:00:00Z', n: null, ich: false }, d: [], w: true, ...x });
    const lage = (o, alt = false) => MD.faelligAus(MD.leseTeamStand({ v: 1, jetzt: '2026-12-02T21:00:00Z', tag_ab: '2026-12-01T23:00:00Z', etag: 'e', gleich: false, mitglieder: 3, runde: null, wetter: 'an', o }), alt);
    const zeile = (faellig, einsaetze = abend) => HN.kontrollZeile(HN.kontrollStand(d, einsaetze, UM22, TZ, faellig));
    const alleOk = [0, 1, 2, 3].map((i) => obj(i));
    const ohneHaken = (z) => z?.zeile === '4 von 4 betroffenen Objekten heute erledigt oder kontrolliert' && !z.alle;
    check('nichts wieder fällig, Wetter überall bekannt: „Alle 4 … erledigt ✓“', zeile(lage(alleOk)).alle && zeile(lage(alleOk)).zeile === 'Alle 4 betroffenen Objekte heute erledigt ✓');
    for (const g of ['neuschnee', 'schnee_vorbei', 'runde', 'wiederholung'])
      check(`eines wieder fällig (${g}): 3 von 4, gestreut 3`, (() => {
        const z = zeile(lage([obj(0, { offen: true, g, ab: '2026-12-02T19:00:00Z' }), ...alleOk.slice(1)]));
        return z.zeile === '3 von 4 betroffenen Objekten heute erledigt oder kontrolliert' && z.unter === '3 gestreut' && !z.alle;
      })());
    {
      const frueh = [0, 1, 2, 3].map((i) => op(i, '2026-12-02T23:30:00Z', 'gritted', 'Salz')); // 00:30 Wien
      const um = (iso, einsaetze, faellig) => HN.kontrollZeile(HN.kontrollStand(d, einsaetze, Date.parse(iso), TZ, faellig));
      check('00:30 gestreut, 03:30 nicht fällig: „Alle 4 … erledigt ✓“; bei altem Stand oder w an einem Objekt unbekannt ohne Häkchen',
        um('2026-12-03T02:30:00Z', frueh, lage(alleOk)).alle && ohneHaken(um('2026-12-03T02:30:00Z', frueh, lage(alleOk, true))) && ohneHaken(um('2026-12-03T02:30:00Z', frueh, lage([...alleOk.slice(0, 3), obj(3, { w: false })]))));
      check('17:00 gestreut: um 00:30 keine Zeile „erledigt“, auch wenn nichts offen ist', um('2026-12-02T23:30:00Z', abend, lage(alleOk)) === null);
    }
    check('alle wieder fällig: keine Zeile „erledigt“ (Karte sagt „Betroffen: …“)', zeile(lage(alleOk.map((o) => ({ ...o, offen: true, g: 'neuschnee' })))) === null);
    check('Team-Stand unbekannt oder nicht vorhanden: „4 von 4 …“ ohne Häkchen', MD.faelligAus(null, false) === null && ohneHaken(zeile(null)));
    check('alter Team-Stand: „4 von 4 …“ ohne Häkchen; was dort offen war, zählt weiter nicht', ohneHaken(zeile(lage(alleOk, true))) && zeile(lage([obj(0, { offen: true }), ...alleOk.slice(1)], true)).zeile.startsWith('3 von 4 '));
    check('Wetter an einem Objekt unbekannt (w fehlt oder false): kein Häkchen', ohneHaken(zeile(lage([obj(0, { w: false }), ...alleOk.slice(1)]))) && ohneHaken(zeile(lage([obj(0, { w: undefined }), ...alleOk.slice(1)]))));
    check('Objekt fehlt im Team-Stand: kein Häkchen', ohneHaken(zeile(lage(alleOk.slice(1)))));
    check('ein betroffenes Objekt ohne Team-Stand: kein „Das betroffene Objekt ist heute erledigt ✓“', HN.kontrollZeile(HN.kontrollStand(eins, abend, UM22, TZ, null)).zeile === '1 von 1 betroffenen Objekten heute erledigt oder kontrolliert · 1 Straßen-Tour betroffen');
  }
}

// =====================================================================================================================
console.log('\n[6] Sparkline + Quelltext-Wächter');
{
  const werte = [-5.3, -6.5, -7.2, -8.6, -9.3, -9.9, -10.4, -11.1, -12.3, -11.8, null, -11];
  const k = HN.temperaturKurve(werte, 1000, 44, 7);
  const p = HN.tiefsterPunkt(werte, 1000, 44, 7);
  check('tiefster Punkt = −12,3 °C an Stunde 9, liegt genau auf der Kurve', p && p.t === -12.3 && p.x === Math.round(((8 + 0.5) / 12) * 1000 * 10) / 10 && k.linien.some((l) => l.includes(`${p.x},${p.y}`)), p);
  check('weniger als zwei Werte → kein Punkt', HN.tiefsterPunkt([null, 3, null], 1000, 44, 7) === null);
  const hn = lies('src/winterdex/HeuteNacht.tsx').replace(/^\s*\/\/.*$/gm, '');
  check('Lage-Art im Text-Block zwischen Lage-Satz und Art-Zeile; Grundlage/vor Ort nur aufgeklappt',
    hn.indexOf('{la && LaI && (') > hn.indexOf('hn-lage') && hn.indexOf('{la && LaI && (') < hn.indexOf('{az && !ab && artBlock}') && /\{auf && la\.grundlage && /.test(hn) && /\{auf && la\.vor_ort && /.test(hn));
  const ov = lies('src/winterdex/pages/Overview.tsx');
  check('Übersicht gibt der Karte den Team-Stand des Kopfes; solange er lädt, kein Kontroll-Status; kein zweiter Weg zu „erledigt ✓“',
    /team=\{team\}/.test(ov) && lies('src/winterdex/MorgenKopf.tsx').includes('{children?.(team)}') && hn.includes('team?.laedt ? null : kontrollStand(') && !/\n\s+erledigt=\{/.test(hn));
  check('Kontroll-Zeile ersetzt „Betroffen“ nur, wenn es sie gibt; Vorschlag im Streumittel-Hinweis',
    /\{auf && kz \? \(/.test(hn) && hn.indexOf('hn-streu-vorschlag') > hn.indexOf('className="hn-streu"'));
  check('Streifen nur bei Karte mit Werten, aufgeklappt ohne Kurve (die steht dann in der Zeitleiste) — ohne Kurve und ohne Szene kein leerer Kasten',
    /zustand === 'karte' && !zuAlt && \(\(szKurve && !\(auf && !leer\)\) \|\| szene !== 'ruhig'\)/.test(hn) && /mitKurve=\{szKurve && !\(auf && !leer\)\}/.test(hn));
  check('Demo-Daten nicht in der Karte (nur Vorschau)', !/wetterDemo/.test(lies('src/winterdex/HeuteNacht.tsx')) && !/wetterDemo/.test(lies('src/winterdex/heuteNachtDaten.ts')));
}

console.log(`\n${fail ? 'FEHLER' : 'alles grün'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
