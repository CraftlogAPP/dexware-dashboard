// Kunden-Seiten in 14 Sprachen (16.12.2026) — /nachweis und /abmelden auf de, en, fr, it, nl, fi, sv, nb, da, pl, hu, cs, ro, bg
// (src/kunden/kundenTexte.ts, src/kunden/texte/<code>.ts, src/kunden/kundenSprache.ts). Ohne Browser, ohne Netz, erfundene Daten.
//   [1] ENGLISCH UNVERÄNDERT: alle englischen Ausgaben = Momentaufnahme vor der Erweiterung (tests/kunden-englisch.json);
//       Deutsch unverändert prüft weiter tests/kunden-sprache.test.mjs
//   [2] Texte je Sprache: alle Schlüssel, gleiche Platzhalter, Mehrzahl-Formen nur zu vorhandenen Schlüsseln, Wetter-Vermerke
//   [3] Sprachwahl: ?l=<code> erzwingt, betrieb.sprache (eine der 14), sonst wie bisher; unbekannt → Englisch; Abmelde-Link
//   [4] Mehrzahl: pl 1/2/5/22, cs 1/3/5, ro 1/5/25 → richtige Form; Deutsch/Englisch durch die Mehrzahl-Hilfe unverändert
//   [5] Formate je Sprache: Gebietsschema (fr-CH, nl-BE, sv-FI …), 24 h, metrisch, Zonen-Kürzel, Datum/Uhrzeit/Zahl
//   [6] Seiten + Quelltext-Wächter, Beispiel-Betriebe (demo=fi/us) weiter lauffähig
//   Aufruf:  node tests/kunden-sprachen.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
//   Momentaufnahme neu schreiben (nur bei GEWOLLTER Änderung am Englischen):  node tests/kunden-sprachen.test.mjs --englisch-aufnehmen
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'UTC'; // Gerät auf UTC: Zeiten müssen trotzdem in der Zone des Betriebs stehen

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
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 600)}`);
};
const J = (x) => JSON.stringify(x);

const KT = await web('src/kunden/kundenTexte.ts');
const KS = await web('src/kunden/kundenSprache.ts');
const ND = await web('src/kunden/nachweisDaten.ts');

// ---------------------------------------------------------------------------------------------------- [1] Englisch
const MOMENTAUFNAHME = path.join(here, 'kunden-englisch.json');
const ZEITEN = ['2026-12-02T04:10:00Z', '2026-12-01T22:50:00Z', '2026-06-30T05:00:00Z', '2026-10-25T00:30:00Z', '2026-03-29T01:30:00Z', '2027-01-01T00:00:00Z'];
const TAGE = ['2026-10-01', '2026-12-02', '2027-02-28'];
const HEUTE = ['2026-12-16', '2027-01-05', '2026-10-01', '2027-09-30'];
const WETTER = [undefined, null, {}, { temp_c: -3.14 }, { temp_c: 0, snowfall_cm: 2.5, precip_mm: 3 }, { precip_mm: 0.2, wind_kmh: 19.9 }, { temp_c: 1, wind_kmh: 20, snowfall_cm: 0, precip_mm: 0 }, { temp_c: -12.06, snowfall_cm: 0.04, wind_kmh: 55.5 }, { temp_c: -3.1, snowfall_cm: 2.5, wind_kmh: 25 }, { temp_c: 0, precip_mm: 2.2 }];
const QUELLEN = [[{ source: 'open-meteo' }], [{}], [{ source: 'geosphere' }], [{ source: 'dwd+meteoschweiz' }, { source: 'geosphere' }], [{ quelle_text: 'Quelle: X' }], [undefined], [{ source: 'geosphere' }, { source: 'dwd' }]];
const MITTEL = [['Splitt', 'ca. 12 kg'], ['Salz', null], ['Eigenes Mittel', '3 Säcke'], ['Sole', ''], ['', null], ['Granulat', '5 kg'], ['Sonstiges', null]];
const ZAHLEN = [0, 1, 2, 3, 4, 5, 11, 12, 21, 22, 25, 100, 101, 1000, 1.5];
const LAENDER = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'ZA', 'IN', 'SG', 'FI', 'SE', 'NO', 'DK', 'PL', 'HU', 'CZ', 'RO', 'BG', 'IT', 'FR', 'BE', 'LU', 'NL', 'IS', 'AT', 'DE', 'CH', 'LI', undefined, '', 'XX', 'us'];
const FAELLE = [
  ['US', 'America/New_York'], ['US', 'UTC'], ['US', 'America/Los_Angeles'], ['CA', 'America/St_Johns'], ['CA', 'UTC'], ['GB', 'Europe/London'],
  ['IE', 'Europe/Dublin'], ['AU', 'Australia/Sydney'], ['IN', 'Asia/Kolkata'], ['FI', 'Europe/Helsinki'], ['SE', 'Europe/Stockholm'], ['FR', 'Europe/Paris'],
  ['IS', 'Atlantic/Reykjavik'], ['AT', 'Europe/Vienna'], ['DE', 'Europe/Berlin'], [undefined, 'Europe/Vienna'], [undefined, 'America/Chicago'], ['XX', 'UTC'],
];
const WERTE = { objekt: 'Maple Court', flaechen: 'Sidewalk', n: 2, gesamt: 3, von: '1 Oct 2026', bis: '2 Dec 2026', saison: '2026/27', code: 'a3f91c2b7d10', zeit: '2 Dec 2026, 05:34 EET', wert: '3 cm', land: ', Finland', zone: 'Europe/Helsinki', versatz: ', EET = UTC+2', betrieb: 'Sample LLC', tag: '30 Apr 2027', winterdex: 'WinterDex', vonBetrieb: ' from Sample LLC', anAdresse: ' (to v…@example.com)', email: 'v…@example.com' };
const plus = (iso, min) => new Date(Date.parse(iso) + min * 60_000).toISOString();

/** Alle englischen Ausgaben der Kunden-Seiten (Texte, Mehrzahl, Kennzahlen-Beschriftungen, Formate) als flaches Objekt. */
function englischeAusgaben() {
  const en = KT.KUNDEN_TEXTE.en;
  const texte = {};
  for (const k of Object.keys(en)) {
    texte[k] = KT.kundenText('en', k);
    if (/\{\{/.test(en[k])) texte[`${k} +werte`] = KT.kundenText('en', k, WERTE);
    if (/\{\{n\}\}/.test(en[k])) for (const n of ZAHLEN) texte[`${k} n=${n}`] = KT.kundenText('en', k, { ...WERTE, n });
  }
  // Beschriftungen der Seite neben bzw. mit einer Zahl (Auswahl 1 / sonst wie in NachweisSeite.tsx). Die Momentaufnahme
  // entstand vor der Mehrzahl-Hilfe mit g.t(…) — gleiche Werte belegen: tNebenZahl ändert am Englischen nichts.
  const seite = {};
  const g = KS.kundenFormat('en', 'GB', 'Europe/London');
  for (const n of ZAHLEN) {
    seite[`einsaetze n=${n}`] = g.tNebenZahl(n === 1 ? 'nachweis.zahl.einsatz' : 'nachweis.zahl.einsaetze', n);
    seite[`tage n=${n}`] = g.tNebenZahl(n === 1 ? 'nachweis.zahl.tag' : 'nachweis.zahl.tage', n);
    seite[`storniert n=${n}`] = g.t(n === 1 ? 'nachweis.zeitraum.storniert1' : 'nachweis.zeitraum.storniertN', { n });
    seite[`weitereFotos n=${n}`] = g.t(n === 1 ? 'einsatz.weitereFoto1' : 'einsatz.weitereFotoN', { n });
    seite[`warten n=${n}`] = g.t(n === 1 ? 'gedrosselt.text1' : 'gedrosselt.textN', { n });
  }
  const locale = {};
  for (const land of LAENDER) for (const zone of ['Europe/Vienna', 'America/New_York', 'UTC']) locale[`${land} ${zone}`] = KS.kundenLocale('en', land, zone);
  const allgemein = {};
  const at = KS.kundenFormat('en', 'AT', 'Europe/Vienna');
  for (const q of QUELLEN) allgemein[`quelle ${J(q)}`] = at.quelle(q);
  for (const [m, x] of MITTEL) allgemein[`streumittel ${m}|${x}`] = at.streumittel(m, x);
  for (const a of ['cleared', 'gritted', 'cleared_gritted', 'checked_no_action', 'unbekannt']) allgemein[`massnahme ${a}`] = at.massnahme(a);
  for (const s of ['vor_ort', 'gps', 'ohne', 'unbekannt']) allgemein[`gps ${s}`] = at.gps(s);
  const faelle = {};
  for (const [land, zone] of FAELLE) {
    const f = KS.kundenFormat('en', land, zone);
    // Listen in der Reihenfolge von ZEITEN / TAGE / WETTER / HEUTE (Werte statt langer Schlüssel)
    faelle[`${land ?? 'ohne Land'} ${zone}`] = {
      locale: f.locale,
      imperial: f.imperial,
      zone: f.zone,
      datum: ZEITEN.map((z) => f.datum(z)),
      datumZeit: ZEITEN.map((z) => f.datumZeit(z)),
      letzter: ZEITEN.map((z) => f.letzter(z)),
      spanne: ZEITEN.map((z) => [f.spanne(z), f.spanne(z, null), f.spanne(z, plus(z, 34)), f.spanne(z, plus(z, 150))].join(' | ')),
      tag: TAGE.map((t) => `${f.tag(t)} | ${f.tagUeberschrift(t)}`),
      zonenHinweis: [f.zonenHinweis(land, ZEITEN.map((z) => Date.parse(z))), f.zonenHinweis(land, [])],
      wetter: WETTER.map((w) => f.wetter(w)),
      zeitraumWahl: HEUTE.map((h) => f.zeitraumWahl(h).map((w) => `${w.id} ${w.von}–${w.bis} ${w.label}`).join(' | ')),
    };
  }
  return { texte, seite, locale, allgemein, faelle };
}

console.log('\n[1] Englisch unverändert (Momentaufnahme)');
{
  const jetzt = englischeAusgaben();
  if (process.argv.includes('--englisch-aufnehmen')) {
    writeFileSync(MOMENTAUFNAHME, `${JSON.stringify({ icu: process.versions.icu, ...jetzt }, null, 1)}\n`);
    console.log(`  Momentaufnahme geschrieben: ${path.basename(MOMENTAUFNAHME)}`);
  }
  const alt = JSON.parse(readFileSync(MOMENTAUFNAHME, 'utf8'));
  const icuHinweis = alt.icu === process.versions.icu ? '' : ` (Momentaufnahme mit ICU ${alt.icu}, hier ICU ${process.versions.icu} — Unterschiede können vom Gebietsschema-Datenstand kommen)`;
  for (const teil of ['texte', 'seite', 'locale', 'allgemein', 'faelle']) {
    const a = alt[teil];
    const b = jetzt[teil];
    const flach = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flach(v, `${p}${k} · `) : [[`${p}${k}`, v]]));
    const fa = new Map(flach(a));
    const fb = new Map(flach(b));
    const abw = [...new Set([...fa.keys(), ...fb.keys()])].filter((k) => fa.get(k) !== fb.get(k)).map((k) => [k, fa.get(k), fb.get(k)]);
    check(`Englisch „${teil}“: ${fa.size} Ausgaben gleich wie vorher${icuHinweis}`, abw.length === 0, abw.slice(0, 6));
  }
}

// ---------------------------------------------------------------------------------------------------- [2] Texte
const NEU = ['fr', 'it', 'nl', 'fi', 'sv', 'nb', 'da', 'pl', 'hu', 'cs', 'ro', 'bg'];
/** übliches Land je Sprache (für Formate und Beispiele) */
const HEIMAT = { fr: 'FR', it: 'IT', nl: 'NL', fi: 'FI', sv: 'SE', nb: 'NO', da: 'DK', pl: 'PL', hu: 'HU', cs: 'CZ', ro: 'RO', bg: 'BG' };
const ph = (s) => [...String(s).matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');

console.log('\n[2] Texte je Sprache');
{
  check('14 Sprachen in fester Reihenfolge', J(KT.SPRACHEN) === J(['de', 'en', ...NEU]) && J(Object.keys(KT.KUNDEN_TEXTE)) === J(KT.SPRACHEN));
  const { de, en } = KT.KUNDEN_TEXTE;
  const schluessel = Object.keys(de);
  const DEUTSCH = /ß|\b(Einsatz|Einsätze|Nachweis|Nachweise|Betrieb|Prüfcode|Zeitraum|bitte|Uhr|zzgl)\b/;
  const VERSPRECHEN = /garant|gwarant|zaruč|certifi|certyfik|tamper|infalsifi|court-proof|rechtssicher|gerichtsfest|beweissicher|fälschungssicher/i;
  for (const code of NEU) {
    const x = KT.KUNDEN_TEXTE[code];
    const fehlt = schluessel.filter((k) => typeof x[k] !== 'string' || !x[k].trim());
    const formen = new Intl.PluralRules(code).resolvedOptions().pluralCategories;
    const zuviel = Object.keys(x).filter((k) => {
      if (k in de) return false;
      const m = k.match(/^(.+)#(zero|one|two|few|many)$/);
      return !m || !(m[1] in de) || !formen.includes(m[2]);
    });
    const phAbw = Object.keys(x).filter((k) => ph(x[k]) !== ph(en[k.replace(/#\w+$/, '')]));
    const gefuellt = Object.keys(x).map((k) => KT.kundenText(code, k.replace(/#\w+$/, ''), WERTE)).join('\n');
    const reste = Object.entries(x).filter(([, v]) => DEUTSCH.test(v.replace(/\{\{\w+\}\}/g, '').replace(/Deutscher Wetterdienst/g, '')));
    const mz = Object.keys(x).filter((k) => k.includes('#'));
    check(
      `${code}: alle ${schluessel.length} Schlüssel, gleiche Platzhalter wie Englisch, ${mz.length} Mehrzahl-Formen (${[...new Set(mz.map((k) => k.split('#')[1]))].join('/') || '—'}) passend zur Sprache, keine deutschen Reste`,
      !fehlt.length && !zuviel.length && !phAbw.length && !/\{\{/.test(gefuellt) && !reste.length,
      { fehlt, zuviel, phAbw, reste: reste.slice(0, 3) },
    );
    const v = KT.WETTER_VERMERKE[code];
    check(
      `${code}: Wetter-Quellenvermerke vollständig (Anbieter + CC BY 4.0), keine Rechts-/Werbeversprechen`,
      ['geosphere', 'dwd', 'meteoschweiz', 'open-meteo'].every((a) => /\(CC BY 4\.0\)$/.test(v[a])) &&
        /GeoSphere Austria/.test(v.geosphere) && /Deutscher Wetterdienst/.test(v.dwd) && /Meteo(Swiss|Svizzera)|MétéoSuisse/.test(v.meteoschweiz) &&
        /Open-Meteo\.com/.test(v['open-meteo']) && /WinterDex/.test(v.nichtBeteiligt) &&
        !VERSPRECHEN.test(Object.values(x).join('\n') + Object.values(v).join('\n')),
      v,
    );
    check(
      `${code}: Marke/Fuß wie Deutsch/Englisch (WinterDex · winterdex.dexware.app, keine Werbung auf der Abmelde-Seite)`,
      /\{\{winterdex\}\}/.test(x['fuss.marke']) && x['fuss.marke'].endsWith('· winterdex.dexware.app') && /WinterDex/.test(x['abm.fuss']) &&
        !/utm_|https?:|dexware\.app\/\?/.test(Object.keys(x).filter((k) => k.startsWith('abm.')).map((k) => x[k]).join('\n')),
    );
  }
  check('Deutsch/Englisch ohne Mehrzahl-Formen (dort reicht „1“ / „N“)', !Object.keys(de).some((k) => k.includes('#')) && !Object.keys(en).some((k) => k.includes('#')));
}

// ---------------------------------------------------------------------------------------------------- [3] Sprachwahl
console.log('\n[3] Sprachwahl');
{
  const L = KS.spracheAusLink;
  const S = KS.kundenSprache;
  check('?l=<code> für alle 14 (auch groß geschrieben und neben anderen Angaben)', KT.SPRACHEN.every((c) => L(`?l=${c}`) === c && L(`?demo=ok&l=${c.toUpperCase()}`) === c));
  check('?l=no / nn → Norwegisch Bokmål, ?l=fr-CH → fr', L('?l=no') === 'nb' && L('?l=nn') === 'nb' && L('?l=fr-CH') === 'fr');
  check('?l= ohne / mit fremder Sprache → null (es, et, xx, leer)', [null, '', '?l=', '?l=es', '?l=et', '?l=xx', '?l=deutsch'].every((q) => L(q) === null));
  check('Berichtssprache des Betriebs gilt für alle 14 (auch gegen das Land: pl in AT, de in FI)', KT.SPRACHEN.every((c) => S({ sprache: c, land: 'AT' }) === c && S({ sprache: c, land: 'US' }) === c && S({ sprache: c }) === c));
  check('Berichtssprache mit Region/Unterstrich/groß: fr-CH, pl_PL, SV, nb-NO, no → nb', S({ sprache: 'fr-CH', land: 'CH' }) === 'fr' && S({ sprache: 'pl_PL' }) === 'pl' && S({ sprache: 'SV', land: 'FI' }) === 'sv' && S({ sprache: 'nb-NO' }) === 'nb' && S({ sprache: 'no', land: 'NO' }) === 'nb');
  check('unbekannte Berichtssprache → Englisch (es, et, lt, xx)', ['es', 'et', 'lt', 'xx'].every((s) => S({ sprache: s, land: 'AT' }) === 'en'));
  check('ohne Berichtssprache wie bisher: DE/AT/CH/LI/ohne Land → Deutsch, sonst Englisch', ['DE', 'AT', 'CH', 'LI', undefined, ''].every((l) => S({ land: l }) === 'de') && ['FI', 'FR', 'PL', 'US'].every((l) => S({ land: l }) === 'en') && S(undefined) === 'de');
  check('?l= schlägt die Berichtssprache', S({ sprache: 'pl', land: 'PL' }, '?l=fi') === 'fi' && S({ sprache: 'de', land: 'AT' }, '?l=bg') === 'bg' && S({ sprache: 'fr' }, '?l=en') === 'en' && S({ sprache: 'fr' }, '?l=es') === 'fr');
  const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
  check('Abmelde-Link /abmelden?l=<code>#<Schlüssel> für alle 14: Sprache aus „?“, Schlüssel unverändert aus „#“',
    KT.SPRACHEN.every((c) => {
      const u = new URL(`https://dashboard.dexware.app/abmelden?l=${c}#${TOKEN}`);
      return KS.spracheAusLink(u.search) === c && ND.tokenAusHash(u.hash) === TOKEN;
    }));
  check('Seitentitel je Sprache (Nachweis + Abmelde-Seite), nie leer, nie offene Platzhalter',
    KT.SPRACHEN.every((c) => {
      const t = KT.texteIn(c);
      return t('abm.seitenTitel').trim() && t('nachweis.titel').trim() && t('nachweis.titelObjekt', { objekt: 'Lindenweg 4' }).includes('Lindenweg 4') && !/\{\{/.test(t('nachweis.titelObjekt', { objekt: 'X' }));
    }));
}

// ---------------------------------------------------------------------------------------------------- [4] Mehrzahl
console.log('\n[4] Mehrzahl');
{
  // wie NachweisSeite.tsx: 1 → Einzahl-Schlüssel, sonst Mehrzahl-Schlüssel; Form der Sprache über die Zahl
  const kennzahl = (code, n, eins, viele) => KS.kundenFormat(code, HEIMAT[code], KS.kundenZone({ land: HEIMAT[code] })).tNebenZahl(n === 1 ? eins : viele, n);
  const einsaetze = (code, n) => kennzahl(code, n, 'nachweis.zahl.einsatz', 'nachweis.zahl.einsaetze');
  const tage = (code, n) => kennzahl(code, n, 'nachweis.zahl.tag', 'nachweis.zahl.tage');
  const mit = (code, n, eins, viele) => KT.kundenText(code, n === 1 ? eins : viele, { n });
  const plE = [1, 2, 5, 22].map((n) => einsaetze('pl', n));
  check('pl Kennzahl 1/2/5/22: zlecenie, zlecenia, zleceń, zlecenia', J(plE) === J(['zlecenie', 'zlecenia', 'zleceń', 'zlecenia']), plE);
  const plS = [1, 2, 5, 22].map((n) => mit('pl', n, 'nachweis.zeitraum.storniert1', 'nachweis.zeitraum.storniertN'));
  check('pl stornierte Einträge 1/2/5/22 (Zahl im Text, werte.n)',
    J(plS) === J(['oraz 1 anulowany wpis (oznaczony)', 'oraz 2 anulowane wpisy (oznaczone)', 'oraz 5 anulowanych wpisów (oznaczonych)', 'oraz 22 anulowane wpisy (oznaczone)']), plS);
  const plF = [2, 5, 22, 12].map((n) => mit('pl', n, 'einsatz.weitereFoto1', 'einsatz.weitereFotoN'));
  const plW = [1, 2, 5, 22].map((n) => mit('pl', n, 'gedrosselt.text1', 'gedrosselt.textN').replace(/^.* za ok\. /, ''));
  check('pl Fotos 2/5/22/12 und Minuten 1/2/5/22',
    J(plF.map((s) => s.split(' ').pop())) === J(['zdjęcia', 'zdjęć', 'zdjęcia', 'zdjęć']) && J(plW) === J(['1 minutę.', '2 minuty.', '5 minut.', '22 minuty.']), [plF, plW]);
  const csE = [1, 3, 5].map((n) => einsaetze('cs', n));
  const csT = [1, 3, 5].map((n) => tage('cs', n));
  const csS = [3, 5].map((n) => mit('cs', n, 'nachweis.zeitraum.storniert1', 'nachweis.zeitraum.storniertN'));
  check('cs 1/3/5: zásah, zásahy, zásahů · den, dny, dní · 3 stornované záznamy / 5 stornovaných záznamů',
    J(csE) === J(['zásah', 'zásahy', 'zásahů']) && J(csT.map((s) => s.split(' ')[0])) === J(['den', 'dny', 'dní']) &&
      csS[0].includes('3 stornované záznamy') && csS[1].includes('5 stornovaných záznamů'), [csE, csT, csS]);
  const roE = [1, 5, 25, 0, 101].map((n) => einsaetze('ro', n));
  const roS = [5, 25].map((n) => mit('ro', n, 'nachweis.zeitraum.storniert1', 'nachweis.zeitraum.storniertN'));
  check('ro 1/5/25 (+0/101): intervenție, intervenții, de intervenții (0 und 101 wie 5) · 5 înregistrări / 25 de înregistrări',
    J(roE) === J(['intervenție', 'intervenții', 'de intervenții', 'intervenții', 'intervenții']) && roS[0] === 'plus 5 înregistrări anulate (marcate)' && roS[1] === 'plus 25 de înregistrări anulate (marcate)', [roE, roS]);
  check('Sprachen mit zwei Formen: 1 Einzahl, sonst Mehrzahl (fr 0/1/2, fi 1/5)',
    J([0, 1, 2].map((n) => einsaetze('fr', n))) === J(['interventions', 'intervention', 'interventions']) && J([1, 5].map((n) => einsaetze('fi', n))) === J(['käynti', 'käyntiä']));
  check('mehrzahlForm: pl 22 → few, 25 → many, ro 25 → other; keine Zahl → null (Schlüssel selbst)',
    KT.mehrzahlForm('pl', 22) === 'few' && KT.mehrzahlForm('pl', 25) === 'many' && KT.mehrzahlForm('ro', 25) === 'other' && KT.mehrzahlForm('pl', NaN) === null &&
      KT.kundenTextNebenZahl('pl', 'nachweis.zahl.einsaetze', Infinity) === KT.KUNDEN_TEXTE.pl['nachweis.zahl.einsaetze'] && KT.kundenText('pl', 'nachweis.zeitraum.storniertN', { n: '22' }) === KT.KUNDEN_TEXTE.pl['nachweis.zeitraum.storniertN'].replace('{{n}}', '22'));
  // Deutsch/Englisch: die Mehrzahl-Hilfe liefert für jeden Schlüssel und jede Zahl genau den bisherigen Text
  const abw = [];
  for (const code of ['de', 'en']) {
    const f = KS.kundenFormat(code, code === 'de' ? 'AT' : 'GB', code === 'de' ? 'Europe/Vienna' : 'Europe/London');
    for (const k of Object.keys(KT.KUNDEN_TEXTE.de)) {
      for (const n of ZAHLEN) {
        const roh = KT.KUNDEN_TEXTE[code][k];
        const ohne = roh.replace(/\{\{(\w+)\}\}/g, (g, p) => (p in WERTE ? String(p === 'n' ? n : WERTE[p]) : g));
        if (f.tNebenZahl(k, n) !== roh || f.t(k, { ...WERTE, n }) !== ohne || KT.kundenTextNebenZahl(code, k, n, { ...WERTE, n }) !== ohne) abw.push([code, k, n]);
      }
    }
  }
  check(`Deutsch/Englisch: t/tNebenZahl mit Zahl = bisheriger Text (${Object.keys(KT.KUNDEN_TEXTE.de).length} Schlüssel × ${ZAHLEN.length} Zahlen × 2)`, abw.length === 0, abw.slice(0, 5));
}

// ---------------------------------------------------------------------------------------------------- [5] Formate
console.log('\n[5] Formate je Sprache');
{
  const Lc = KS.kundenLocale;
  check('Gebietsschema <sprache>-<LAND>, wenn Intl es kennt: fr-CH, fr-BE, fr-CA, fr-LU, nl-BE, sv-FI, it-CH',
    Lc('fr', 'CH', 'Europe/Zurich') === 'fr-CH' && Lc('fr', 'BE', 'Europe/Brussels') === 'fr-BE' && Lc('fr', 'CA', 'UTC') === 'fr-CA' && Lc('fr', 'lu', 'Europe/Luxembourg') === 'fr-LU' &&
      Lc('nl', 'BE', 'Europe/Brussels') === 'nl-BE' && Lc('sv', 'FI', 'Europe/Helsinki') === 'sv-FI' && Lc('it', 'CH', 'Europe/Zurich') === 'it-CH',
    ['fr-CH', 'fr-BE', 'fr-CA', 'nl-BE', 'sv-FI', 'it-CH'].map((t) => new Intl.DateTimeFormat(t).resolvedOptions().locale));
  const standard = { fr: 'fr-FR', it: 'it-IT', nl: 'nl-NL', fi: 'fi-FI', sv: 'sv-SE', nb: 'nb-NO', da: 'da-DK', pl: 'pl-PL', hu: 'hu-HU', cs: 'cs-CZ', ro: 'ro-RO', bg: 'bg-BG' };
  check('sonst Standard der Sprache (ohne Land, fremdes Land wie fr in AT / pl in US / it in DE)',
    NEU.every((c) => Lc(c, undefined, 'Europe/Vienna') === standard[c] && Lc(c, 'US', 'America/New_York') === standard[c] && Lc(c, 'XX', 'UTC') === standard[c]) &&
      Lc('fr', 'AT', 'Europe/Vienna') === 'fr-FR' && Lc('it', 'DE', 'Europe/Berlin') === 'it-IT',
    NEU.map((c) => [c, Lc(c, undefined, 'Europe/Vienna'), Lc(c, 'US', 'UTC')]));
  check('Heimatland je Sprache → dessen Gebietsschema (nb-NO auch, wo Intl nur „nb“ meldet)', NEU.every((c) => Lc(c, HEIMAT[c], 'UTC') === standard[c]), NEU.map((c) => Lc(c, HEIMAT[c], 'UTC')));
  const KEIN_FEHLER = /undefined|NaN|Invalid|\{\{|\[object/;
  const ZWOELF = /\b(AM|PM)\b|\b[ap]\.\s?m\./i;
  const kuerzelForm = /^(\p{Lu}{2,5}|UTC[+−]\d{1,2}(:\d\d)?)$/u;
  for (const code of NEU) {
    const fehler = [];
    for (const land of [HEIMAT[code], 'US', 'AT', 'CH', 'FI', undefined]) {
      const zone = KS.kundenZone({ land });
      for (const z of [zone, 'America/New_York', 'Europe/Helsinki', 'Europe/Vienna', 'UTC', 'Asia/Kolkata']) {
        const f = KS.kundenFormat(code, land, z);
        const aus = [
          ...ZEITEN.flatMap((t) => [f.datum(t), f.datumZeit(t), f.letzter(t), f.spanne(t), f.spanne(t, plus(t, 150))]),
          ...TAGE.flatMap((t) => [f.tag(t), f.tagUeberschrift(t)]),
          f.zonenHinweis(land, ZEITEN.map((t) => Date.parse(t))),
          f.zonenHinweis(land, []),
          ...WETTER.map((w) => f.wetter(w)),
          ...QUELLEN.map((q) => f.quelle(q)),
          ...MITTEL.map(([m, x]) => f.streumittel(m, x)),
          ...HEUTE.flatMap((h) => f.zeitraumWahl(h).map((w) => w.label)),
        ];
        const schlecht = aus.filter((s) => typeof s !== 'string' || !s.trim() || KEIN_FEHLER.test(s) || ZWOELF.test(s));
        if (schlecht.length) fehler.push([land, z, schlecht.slice(0, 3)]);
        if (f.imperial || WETTER.some((w) => /°F|mph|\bin\b/.test(f.wetter(w)))) fehler.push([land, z, 'imperial']);
        // Zonen-Kürzel: MEZ-Zonen ohne, sonst Buchstaben-Kürzel oder UTC±h
        const k = f.spanne('2026-12-02T13:05:00Z').replace(/^\S+\s?(h\s\d\d)?\s?/, '');
        if (KS.MEZ_ZONEN.has(f.zone) ? k !== '' : !kuerzelForm.test(k)) fehler.push([land, z, 'Kürzel', f.spanne('2026-12-02T13:05:00Z')]);
      }
    }
    // 24 Stunden: 13:05 UTC in Wien = 14:05 („14:05“, „14.05“, „14 h 05“)
    const f = KS.kundenFormat(code, HEIMAT[code], 'Europe/Vienna');
    const ref = (o, d) => new Intl.DateTimeFormat(f.locale, { ...o, timeZone: 'UTC' }).format(d);
    const tag = new Date(Date.UTC(2026, 11, 2, 12));
    const zahl = new Intl.NumberFormat(f.locale, { maximumFractionDigits: 1 }).format(-3.1);
    const gut =
      /^14\s?[:.h]\s?05$/.test(f.spanne('2026-12-02T13:05:00Z')) &&
      f.tag('2026-12-02') === ref({ day: 'numeric', month: 'short', year: 'numeric' }, tag) &&
      f.wetter({ temp_c: -3.14, snowfall_cm: 2.5, wind_kmh: 25 }).startsWith(`${zahl} °C · `) &&
      f.wetter({ temp_c: -3.14, snowfall_cm: 2.5, wind_kmh: 25 }).endsWith(' km/h') &&
      /\p{Lu}|\d/u.test(f.tagUeberschrift('2026-12-02')[0]) &&
      f.zeitraumWahl('2026-12-16').every((w, i) => /^(\p{Lu}|\d)/u.test(w.label) && w.von === ND.zeitraumWahl('2026-12-16')[i].von) &&
      f.quelle([{ source: 'open-meteo' }]) === KT.WETTER_VERMERKE[code]['open-meteo'] &&
      f.quelle([{ source: 'geosphere' }]).endsWith(`. ${KT.WETTER_VERMERKE[code].nichtBeteiligt}`) &&
      f.massnahme('cleared') === KT.KUNDEN_TEXTE[code]['massnahme.cleared'] && f.gps('vor_ort') === KT.KUNDEN_TEXTE[code]['gps.vor_ort'] &&
      f.streumittel('Salz', '5 kg') === `${KT.KUNDEN_TEXTE[code]['streumittel.Salz']} (5 kg)` && f.streumittel('Eigenmischung', null) === 'Eigenmischung';
    check(`${code} (${f.locale}): Datum/Uhrzeit/Zahl im Gebietsschema, 24 h, metrisch, Zonen-Kürzel, Texte der Sprache — ohne Fehler`, fehler.length === 0 && gut,
      fehler.length ? fehler.slice(0, 3) : [f.spanne('2026-12-02T13:05:00Z'), f.tag('2026-12-02'), f.wetter({ temp_c: -3.14, snowfall_cm: 2.5, wind_kmh: 25 }), f.tagUeberschrift('2026-12-02')]);
  }
  // Stichproben mit festem Wortlaut (Intl-Daten von Node 22+/ICU 7x)
  const fi = KS.kundenFormat('fi', 'FI', 'Europe/Helsinki');
  const pl = KS.kundenFormat('pl', 'PL', 'Europe/Warsaw');
  const fr = KS.kundenFormat('fr', 'CH', 'Europe/Zurich');
  const cs = KS.kundenFormat('cs', 'CZ', 'Europe/Prague');
  const bg = KS.kundenFormat('bg', 'BG', 'Europe/Sofia');
  check('Stichproben: fi „00.50–02.20 UTC+2“, pl „CET“, fr-CH ohne Kürzel (MEZ wie bisher ohne), cs „SEČ“, bg „UTC+2“ statt „Гринуич+2“',
    fi.spanne('2026-12-01T22:50:00Z', '2026-12-02T00:20:00Z') === '00.50–02.20 UTC+2' &&
      pl.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z') === '05:10–05:34 CET' &&
      fr.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z') === '05:10–05:34' &&
      /^05:10–05:34 SEČ$/.test(cs.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z')) &&
      bg.spanne('2026-12-02T04:10:00Z') === '06:10 UTC+2',
    [fi.spanne('2026-12-01T22:50:00Z', '2026-12-02T00:20:00Z'), pl.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z'), fr.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z'), cs.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z'), bg.spanne('2026-12-02T04:10:00Z')]);
  check('Zonen-Hinweis mit Landesnamen in der Sprache: „…, Suomi (Europe/Helsinki, UTC+2 / UTC+3)“, „…, Polska (… CET = UTC+1 …)“',
    fi.zonenHinweis('FI', [Date.parse('2026-12-02T04:10:00Z'), Date.parse('2026-07-02T04:10:00Z')]) === 'Kaikki kellonajat paikallista aikaa, Suomi (Europe/Helsinki, UTC+2 / UTC+3)' &&
      pl.zonenHinweis('PL', [Date.parse('2026-12-02T04:10:00Z')]) === 'Wszystkie godziny w czasie lokalnym, Polska (Europe/Warsaw, CET = UTC+1)' &&
      KS.kundenFormat('fr', 'US', 'UTC').zonenHinweis('US', [Date.now()]) === KT.KUNDEN_TEXTE.fr['zeit.alleUtc'],
    [fi.zonenHinweis('FI', [Date.parse('2026-12-02T04:10:00Z'), Date.parse('2026-07-02T04:10:00Z')]), pl.zonenHinweis('PL', [Date.parse('2026-12-02T04:10:00Z')])]);
  check('Monats-Knöpfe und Tages-Überschriften beginnen groß („Grudzień 2026“, „Mercredi, 2 décembre 2026“)',
    pl.zeitraumWahl('2026-12-16')[1].label === 'Grudzień 2026' && /^Mercredi,? 2 décembre 2026$/.test(fr.tagUeberschrift('2026-12-02')),
    [pl.zeitraumWahl('2026-12-16')[1].label, fr.tagUeberschrift('2026-12-02')]);
}

// ---------------------------------------------------------------------------------------------------- [6] Seiten
console.log('\n[6] Seiten + Quelltext-Wächter');
{
  const seite = lies('src/kunden/NachweisSeite.tsx');
  const abm = lies('src/kunden/AbmeldenSeite.tsx');
  check('Nachweis-Seite: Kennzahlen-Beschriftung über tNebenZahl mit der Zahl (Einsätze, Tage)',
    /f\.tNebenZahl\(k\.einsaetze === 1 \? 'nachweis\.zahl\.einsatz' : 'nachweis\.zahl\.einsaetze', k\.einsaetze\)/.test(seite) &&
      /f\.tNebenZahl\(k\.tage === 1 \? 'nachweis\.zahl\.tag' : 'nachweis\.zahl\.tage', k\.tage\)/.test(seite) && !/f\.t\(k\.(einsaetze|tage) === 1/.test(seite));
  check('Nachweis-Seite: übrige Zahlen-Texte bekommen die Zahl als n (Stornos, Fotos, Wartezeit)',
    /'nachweis\.zeitraum\.storniertN', \{ n: k\.storniert \}/.test(seite) && /'einsatz\.weitereFotoN', \{ n: fehlen \}/.test(seite) && /'gedrosselt\.textN', \{ n \}/.test(seite));
  check('beide Seiten: lang + Titel aus der Sprache, Abmelde-Seite Sprache nur aus „?l=“', /html\.setAttribute\('lang', sprache\)/.test(seite) && /html\.setAttribute\('lang', sprache\)/.test(abm) &&
    /spracheAusLink\(window\.location\.search\) \?\? 'de'/.test(abm) && /useSeitenRahmen\(sprache, t\('abm\.seitenTitel'\)\)/.test(abm));
  const dateien = NEU.map((c) => [c, lies(`src/kunden/texte/${c}.ts`)]);
  check('texte/<code>.ts: nur Typ-Import (kein Kreis zur Laufzeit), Objekte texte + wetterVermerke',
    dateien.every(([, s]) => (s.match(/^import /gm) ?? []).length === 1 && /^import type \{ KundenTexte, WetterVermerke \} from '\.\.\/kundenTexte';$/m.test(s) &&
      /^export const texte: KundenTexte = \{$/m.test(s) && /^export const wetterVermerke: WetterVermerke = \{$/m.test(s)));
  check('kein neues Paket (keine i18n-Bibliothek)', !/i18next|react-intl|lingui|formatjs/.test(lies('package.json')));

  // Beispiel-Betriebe (nur Dev-Server): demo=fi/us bleiben Englisch, mit &l=<code> jede Sprache
  globalThis.document = { createElement: () => ({ getContext: () => null }) }; // Fotos zeichnet sonst der Browser
  const DEMO = await web('src/kunden/nachweisDemo.ts');
  const probe = (art, suche) => {
    const a = DEMO.demoAntwort(art, null, null);
    const s = KS.kundenSprache(a.betrieb, suche);
    const f = KS.kundenFormat(s, a.betrieb.land, KS.kundenZone(a.betrieb));
    const texte = a.einsaetze.flatMap((e) => [f.spanne(e.beginn, e.ende), f.massnahme(e.massnahme), f.gps(e.gps), f.wetter(e.wetter), e.streumittel ? f.streumittel(e.streumittel, e.menge ?? null) : '']);
    texte.push(f.zonenHinweis(a.betrieb.land, a.einsaetze.map((e) => Date.parse(e.beginn))), f.quelle(a.einsaetze.map((e) => e.wetter)), f.datumZeit(a.stand));
    return { s, n: a.einsaetze.length, ok: texte.every((x) => typeof x === 'string' && !/undefined|NaN|Invalid|\{\{/.test(x)) };
  };
  const fiDemo = probe('fi', '?demo=fi');
  const usDemo = probe('us', '?demo=us');
  const atDemo = probe('ok', '?demo=ok');
  const fiFi = probe('fi', '?demo=fi&l=fi');
  const plAt = probe('ok', '?demo=ok&l=pl');
  delete globalThis.document;
  check('Beispiel-Betriebe: demo=fi/us Englisch, demo=ok Deutsch (wie bisher); mit &l=fi / &l=pl in der Sprache, alle Einsätze ohne Fehler',
    fiDemo.s === 'en' && usDemo.s === 'en' && atDemo.s === 'de' && fiFi.s === 'fi' && plAt.s === 'pl' && [fiDemo, usDemo, atDemo, fiFi, plAt].every((p) => p.ok && p.n > 0),
    [fiDemo, usDemo, atDemo, fiFi, plAt]);
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
