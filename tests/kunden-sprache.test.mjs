// Kunden-Seiten zweisprachig (16.12.2026) — /nachweis und /abmelden auf Deutsch und Englisch (src/kunden/kundenTexte.ts,
// src/kunden/kundenSprache.ts). Ohne Browser, ohne Netz, erfundene Daten.
//   [1] Sprache: ?l=de|en erzwingt, sonst Berichtssprache des Betriebs (betrieb.sprache), sonst Land (DE/AT/CH/LI → Deutsch)
//       (seit den 14 Sprachen gelten auch fr, it, nl, fi, sv, nb, da, pl, hu, cs, ro, bg — tests/kunden-sprachen.test.mjs)
//   [2] Zeitzone: betrieb.zone, sonst Land; DE/AT/CH und ohne Land genau wie bisher (nachweisZone); USA/Kanada ohne Zone → UTC
//   [3] DEUTSCH UNVERÄNDERT: Text-Tabelle = eingefrorener bisheriger Wortlaut; jedes Format bei „de“ = bisheriger Helfer
//   [4] ENGLISCH VOLLSTÄNDIG: gleiche Schlüssel, gleiche Platzhalter, keine deutschen Reste; Formate (12/24 h, Zone, °F)
//   [5] Abmelde-Link: /abmelden?l=en#<Schlüssel> (Sprache vor „#“, Schlüssel unverändert dahinter)
//   [6] Quelltext-Wächter: keine deutschen Texte mehr in den Seiten, keine Rechts-/Werbeversprechen
//   Aufruf:  node tests/kunden-sprache.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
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
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
};
const J = (x) => JSON.stringify(x);

const KT = await web('src/kunden/kundenTexte.ts');
const KS = await web('src/kunden/kundenSprache.ts');
const ND = await web('src/kunden/nachweisDaten.ts');
const FMT = await web('src/lib/format.ts');
const LB = await web('src/winterdex/labels.ts');
const NZ = await web('src/winterdex/nachweisZeit.ts');
const TY = await web('src/winterdex/types.ts');

console.log('\n[1] Sprache');
{
  check('?l=en / ?l=de / ?l=EN', KS.spracheAusLink('?l=en') === 'en' && KS.spracheAusLink('?l=de') === 'de' && KS.spracheAusLink('?demo=ok&l=EN') === 'en');
  check('ohne / fremde Sprache im Link → null', KS.spracheAusLink('') === null && KS.spracheAusLink('?l=es') === null && KS.spracheAusLink(null) === null);
  const S = (b, q) => KS.kundenSprache(b, q);
  check('ohne Betrieb / ohne Land → Deutsch (wie bisher)', S(undefined) === 'de' && S({}) === 'de' && S({ land: '' }) === 'de');
  check('AT/DE/CH/LI → Deutsch', ['AT', 'DE', 'CH', 'LI'].every((l) => S({ land: l }) === 'de'));
  check('FI/SE/GB/US/CA → Englisch', ['FI', 'SE', 'GB', 'US', 'CA'].every((l) => S({ land: l }) === 'en'));
  check('Berichtssprache schlägt Land (sprache en in AT → Englisch, de in US → Deutsch)', S({ land: 'AT', sprache: 'en' }) === 'en' && S({ land: 'US', sprache: 'de' }) === 'de' && S({ land: 'AT', sprache: 'de-AT' }) === 'de');
  check('andere Berichtssprache (es, et) → Englisch', S({ land: 'ES', sprache: 'es' }) === 'en' && S({ land: 'EE', sprache: 'et' }) === 'en');
  check('?l= im Link schlägt alles', S({ land: 'AT', sprache: 'de' }, '?l=en') === 'en' && S({ land: 'US', sprache: 'en' }, '?l=de') === 'de' && S(undefined, '?l=en') === 'en');
}

console.log('\n[2] Zeitzone');
{
  const Z = KS.kundenZone;
  check('AT/DE/CH/ohne Land: genau wie bisher (nachweisZone)',
    ['AT', 'DE', 'CH', undefined, null, ''].every((l) => Z({ land: l }) === NZ.nachweisZone(l)) && Z(undefined) === NZ.nachweisZone(undefined));
  check('betrieb.zone gewinnt (gültig)', Z({ land: 'US', zone: 'America/Chicago' }) === 'America/Chicago' && Z({ land: 'AT', zone: 'Europe/Vienna' }) === 'Europe/Vienna');
  check('DE/AT/CH/ohne Land mit MEZ-Zone vom Server → trotzdem wie bisher (deutscher Hinweis nennt dieselbe Zone)',
    Z({ land: 'DE', zone: 'Europe/Vienna' }) === 'Europe/Berlin' && Z({ land: 'AT', zone: 'Europe/Berlin' }) === 'Europe/Vienna' && Z({ land: 'CH', zone: 'Europe/Vaduz' }) === 'Europe/Zurich' && Z({ zone: 'Europe/Zurich' }) === 'Europe/Vienna');
  check('nicht-MEZ-Zone gilt auch bei DE/AT/CH (Ausnahmefall)', Z({ land: 'AT', zone: 'America/New_York' }) === 'America/New_York' && Z({ zone: 'Europe/Helsinki' }) === 'Europe/Helsinki');
  check('ungültige Zone → aus dem Land', Z({ land: 'FI', zone: 'Mars/Basis' }) === 'Europe/Helsinki' && Z({ land: 'AT', zone: '../x' }) === 'Europe/Vienna' && Z({ land: 'DE', zone: 42 }) === 'Europe/Berlin');
  check('Länder-Tabelle: FI/SE/LI/IS/GB', Z({ land: 'FI' }) === 'Europe/Helsinki' && Z({ land: 'SE' }) === 'Europe/Stockholm' && Z({ land: 'LI' }) === 'Europe/Vaduz' && Z({ land: 'IS' }) === 'Atlantic/Reykjavik' && Z({ land: 'GB' }) === 'Europe/London');
  check('USA/Kanada/unbekannt ohne Zone → UTC', Z({ land: 'US' }) === 'UTC' && Z({ land: 'CA' }) === 'UTC' && Z({ land: 'XX' }) === 'UTC');
  const ungueltig = Object.entries(KS.LAND_ZONE).filter(([, z]) => !KS.zoneGueltig(z));
  check(`alle ${Object.keys(KS.LAND_ZONE).length} Länder-Zonen kennt Intl`, ungueltig.length === 0, ungueltig);
  check('MEZ-Zonen ohne Kürzel, sonst mit', KS.zonenKuerzel('Europe/Vienna', 'en-GB', Date.UTC(2026, 11, 2)) === '' && KS.zonenKuerzel('Europe/Helsinki', 'en-GB', Date.UTC(2026, 11, 2)) === 'EET' && KS.zonenKuerzel('America/New_York', 'en-US', Date.UTC(2026, 6, 2)) === 'EDT');
}

console.log('\n[3] Deutsch unverändert');
// Bisheriger Wortlaut der Seiten (Stand vor der Zweisprachigkeit, Zeichen für Zeichen) — jede Änderung hier ist eine
// Änderung am deutschen Text und muss bewusst geschehen.
const DEUTSCH_EINGEFROREN = {
  'nachweis.titel': 'Winterdienst-Nachweis',
  'nachweis.titelObjekt': 'Winterdienst-Nachweis – {{objekt}}',
  'nachweis.laden': 'Nachweise werden geladen …',
  'nachweis.flaechen': 'Flächen: {{flaechen}}',
  'nachweis.zeitraumAria': 'Zeitraum',
  'nachweis.pdf': 'Als PDF speichern',
  'nachweis.von': 'von',
  'nachweis.bis': 'bis',
  'nachweis.anzeigen': 'Anzeigen',
  'nachweis.zahl.einsatz': 'Einsatz',
  'nachweis.zahl.einsaetze': 'Einsätze',
  'nachweis.zahl.tag': 'Tag mit Einsatz',
  'nachweis.zahl.tage': 'Tage mit Einsatz',
  'nachweis.zahl.vonGesamt': '{{n}} von {{gesamt}}',
  'nachweis.zahl.vorOrt': 'vor Ort per GPS bestätigt',
  'nachweis.zahl.letzter': 'letzter Einsatz',
  'nachweis.zeitraum': 'Zeitraum: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'zzgl. {{n}} stornierter Eintrag (gekennzeichnet)',
  'nachweis.zeitraum.storniertN': 'zzgl. {{n}} stornierte Einträge (gekennzeichnet)',
  'nachweis.zeitraum.laedt': 'wird geladen …',
  'nachweis.gekuerzt': 'Gezeigt werden die neuesten 1.000 Einsätze dieses Zeitraums — für ältere bitte einen kürzeren Zeitraum wählen.',
  'nachweis.fotosGekuerzt': 'Fotos älterer Einsätze dieses Zeitraums sind hier nicht enthalten (höchstens 300 Fotos je Abruf) — bitte einen kürzeren Zeitraum wählen.',
  'nachweis.leer': 'Im gewählten Zeitraum sind keine Einsätze dokumentiert.',
  'nachweis.fotoDialog': 'Foto',
  'nachweis.fotoGross': 'Foto zum Einsatz',
  'zeitraum.saison': 'Saison {{saison}}',
  'zeitraum.eigen': 'Eigener Zeitraum',
  'einsatz.storniert': 'Storniert — vom Betrieb zurückgenommen, zählt nicht als Einsatz',
  'einsatz.nachgetragen': 'Nachgetragen',
  'einsatz.fotoAria': 'Foto {{n}} groß anzeigen',
  'einsatz.fotoAlt': 'Foto {{n}} zum Einsatz',
  'einsatz.weitereFoto1': '{{n}} weiteres Foto liegt beim Betrieb vor',
  'einsatz.weitereFotoN': '{{n}} weitere Fotos liegen beim Betrieb vor',
  'einsatz.pruefcode': 'Prüfcode {{code}}',
  'einsatz.eingang': 'Server-Eingang {{zeit}}',
  'massnahme.cleared': 'Geräumt',
  'massnahme.gritted': 'Gestreut',
  'massnahme.cleared_gritted': 'Geräumt + gestreut',
  'massnahme.checked_no_action': 'Kontrolliert — keine Maßnahme nötig',
  'gps.vor_ort': 'Vor Ort per GPS bestätigt',
  'gps.gps': 'GPS-Stempel vorhanden, am Objekt nicht bestätigt',
  'gps.ohne': 'Ohne GPS-Stempel',
  'streumittel.Splitt': 'Splitt',
  'streumittel.Salz': 'Salz',
  'streumittel.Sole': 'Sole',
  'streumittel.Granulat': 'Granulat',
  'streumittel.Sonstiges': 'Sonstiges',
  'wetter.schneefall': 'Schneefall {{wert}}',
  'wetter.niederschlag': 'Niederschlag {{wert}}',
  'wetter.wind': 'Wind {{wert}}',
  'zeit.alleOrtszeit': 'Alle Uhrzeiten in Ortszeit{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Alle Uhrzeiten in UTC',
  'pdf.ios': 'Als PDF: im Druckfenster oben auf das Teilen-Symbol tippen → „In Dateien sichern“ (oder direkt per Mail/WhatsApp senden).',
  'pdf.android': 'Als PDF: im Druckdialog oben als Drucker „Als PDF speichern“ wählen.',
  'pdf.sonst': 'Im Druckdialog „Als PDF speichern“ wählen.',
  'fuss.titel': 'Nachweis der dokumentierten Einsätze.',
  'fuss.text': 'Die Angaben stammen aus der Einsatz-Dokumentation von {{betrieb}}. Server-Eingang und den Abgleich des GPS-Stempels mit dem Objekt-Standort hält der Server beim Eingang fest; jeder Eintrag trägt einen Prüfcode und lässt sich danach nicht mehr ändern — stornierte Einträge bleiben gekennzeichnet sichtbar. Die Wetterlage wurde zum Einsatzzeitpunkt automatisch abgerufen.',
  'fuss.ohneGps': 'GPS-Koordinaten werden hier nicht gezeigt.',
  'fuss.ohneGpsNamen': 'GPS-Koordinaten und Namen der Mitarbeitenden werden hier nicht gezeigt.',
  'fuss.stand': 'Stand: {{zeit}}',
  'fuss.gueltigBis': 'Dieser Link ist gültig bis {{tag}}.',
  'fuss.marke': 'Nachweis erstellt mit {{winterdex}} – die App für den Winterdienst · winterdex.dexware.app',
  'fuss.mehr': 'Weitere Apps für Objektbetreuung und Prüfpflichten:',
  'fuss.datenschutz': 'Datenschutz',
  'fuss.impressum': 'Impressum',
  'ruht.titel': 'Nachweise ruhen derzeit',
  'ruht.text': 'Die Online-Nachweise für {{objekt}} sind im Moment nicht freigeschaltet.',
  'ruht.objektLeer': 'dieses Objekt',
  'ruht.kontakt': 'Bitte wenden Sie sich für Nachweise direkt an {{betrieb}}.',
  'ruht.betriebLeer': 'Ihren Winterdienst-Betrieb',
  'ungueltig.titel': 'Dieser Link ist nicht gültig',
  'ungueltig.text': 'Der Link wurde möglicherweise vom Winterdienst-Betrieb zurückgezogen, ist abgelaufen oder unvollständig kopiert.',
  'ungueltig.tipp': 'Bitte fragen Sie beim Betrieb nach einem aktuellen Link.',
  'keinLink.titel': 'Link unvollständig',
  'keinLink.text': 'Bitte öffnen Sie den vollständigen Link aus der Nachricht Ihres Winterdienst-Betriebs — er endet mit einer langen Zeichenfolge nach „#“.',
  'gedrosselt.titel': 'Bitte kurz warten',
  'gedrosselt.text1': 'Von diesem Anschluss kamen sehr viele Abrufe in kurzer Zeit. Bitte versuchen Sie es in etwa {{n}} Minuten erneut.',
  'gedrosselt.textN': 'Von diesem Anschluss kamen sehr viele Abrufe in kurzer Zeit. Bitte versuchen Sie es in etwa {{n}} Minuten erneut.',
  'fehler.titel': 'Gerade nicht erreichbar',
  'fehler.text': 'Die Nachweise können im Moment nicht geladen werden. Bitte versuchen Sie es in einigen Minuten erneut.',
  'fehler.knopf': 'Erneut versuchen',
  'abm.seitenTitel': 'Nachweis-Mails abbestellen',
  'abm.keinLink.titel': 'Link unvollständig',
  'abm.keinLink.text': 'Bitte den Abmelde-Link vollständig aus der Mail öffnen (ganz unten in der Nachweis-Mail).',
  'abm.start.titel': 'Nachweis-Mails abbestellen',
  'abm.start.text': 'Sie bekommen nach Tagen mit Winterdienst-Einsatz automatisch einen Nachweis per Mail. Möchten Sie diese Mails nicht mehr bekommen?',
  'abm.knopf': 'Abbestellen',
  'abm.moment': 'Einen Moment …',
  'abm.ab.titel': 'Abbestellt',
  'abm.ab.text': 'Sie bekommen keine Nachweis-Mails{{vonBetrieb}} mehr{{anAdresse}}. Die Nachweise selbst bleiben beim Betrieb gespeichert.',
  'abm.vonBetrieb': ' von {{betrieb}}',
  'abm.anAdresse': ' (an {{email}})',
  'abm.wieder': 'Doch wieder anmelden',
  'abm.aktiv.titel': 'Wieder angemeldet',
  'abm.aktiv.text': 'Sie bekommen die Nachweis-Mails{{vonBetrieb}} wieder – nach jedem Tag mit Einsatz eine Mail.',
  'abm.gesperrt.titel': 'Keine Nachweis-Mails mehr',
  'abm.gesperrt.text': 'An diese Adresse gehen keine Nachweis-Mails{{vonBetrieb}} mehr. Bei Fragen wenden Sie sich bitte direkt an den Betrieb.',
  'abm.ungueltig.titel': 'Dieser Link ist nicht gültig',
  'abm.ungueltig.text': 'Der Abmelde-Link ist unvollständig oder nicht mehr aktiv.',
  'abm.fehler.titel': 'Gerade nicht möglich',
  'abm.fehler.text': 'Bitte versuchen Sie es in ein paar Minuten noch einmal.',
  'abm.zurueck': 'Zurück',
  'abm.fuss': 'Nachweis erstellt mit WinterDex',
  // ObjektDex-Abmeldung (#o=, 19.12.2026)
  'abm.od.start.text': 'Sie bekommen den Leistungsnachweis für ein Objekt automatisch per Mail. Möchten Sie diese Mails nicht mehr bekommen?',
  'abm.od.aktiv.text': 'Sie bekommen die Nachweis-Mails{{vonBetrieb}} wieder.',
  'abm.od.fuss': 'Nachweis erstellt mit ObjektDex',
};
{
  const de = KT.KUNDEN_TEXTE.de;
  const abw = Object.keys(DEUTSCH_EINGEFROREN).filter((k) => de[k] !== DEUTSCH_EINGEFROREN[k]);
  const neu = Object.keys(de).filter((k) => !(k in DEUTSCH_EINGEFROREN));
  check(`Text-Tabelle Deutsch = eingefrorener Wortlaut (${Object.keys(DEUTSCH_EINGEFROREN).length} Texte)`, abw.length === 0 && neu.length === 0, { abw, neu });
  check('Maßnahmen = ACTION_LABELS, GPS = GPS_TEXT (eine Quelle)',
    Object.entries(TY.ACTION_LABELS).every(([k, v]) => de[`massnahme.${k}`] === v) && Object.entries(ND.GPS_TEXT).every(([k, v]) => de[`gps.${k}`] === v));

  // Formate: bei „de“ exakt die bisherigen Helfer (für alle bisherigen Länder + ohne Land)
  const zeiten = ['2026-12-02T04:10:00Z', '2026-12-01T22:50:00Z', '2026-06-30T05:00:00Z', '2026-10-25T00:30:00Z', '2026-03-29T01:30:00Z', '2027-01-01T00:00:00Z'];
  const alteSpanne = (b, e, tz) => `${FMT.fmtTime(b, tz).replace(' Uhr', '')}${e ? `–${FMT.fmtDate(e, tz) !== FMT.fmtDate(b, tz) ? `${FMT.fmtDate(e, tz)}, ` : ''}${FMT.fmtTime(e, tz)}` : ' Uhr'}`;
  const wetter = [undefined, null, {}, { temp_c: -3.14 }, { temp_c: 0, snowfall_cm: 2.5, precip_mm: 3 }, { precip_mm: 0.2, wind_kmh: 19.9 }, { temp_c: 1, wind_kmh: 20, snowfall_cm: 0, precip_mm: 0 }, { temp_c: -12.06, snowfall_cm: 0.04, wind_kmh: 55.5 }];
  const quellen = [[{ source: 'open-meteo' }], [{}], [{ source: 'geosphere' }], [{ source: 'dwd+meteoschweiz' }, { source: 'geosphere' }], [{ quelle_text: 'Quelle: X' }], [undefined]];
  for (const land of ['AT', 'DE', 'CH', undefined]) {
    const tz = KS.kundenZone({ land });
    const f = KS.kundenFormat('de', land, tz);
    const fehler = [];
    for (const z of zeiten) {
      if (f.datum(z) !== FMT.fmtDate(z, tz)) fehler.push(['datum', z]);
      if (f.datumZeit(z) !== FMT.fmtDateTime(z, tz)) fehler.push(['datumZeit', z]);
      if (f.letzter(z) !== `${FMT.fmtDate(z, tz).slice(0, 6)}, ${FMT.fmtTime(z, tz)}`) fehler.push(['letzter', z]);
      for (const e of [...zeiten, undefined]) if (f.spanne(z, e) !== alteSpanne(z, e, tz)) fehler.push(['spanne', z, e]);
    }
    for (const t of ['2026-10-01', '2026-12-02', '2027-02-28']) {
      if (f.tag(t) !== ND.tagText(t) || f.tagUeberschrift(t) !== ND.tagUeberschrift(t)) fehler.push(['tag', t]);
    }
    const ms = zeiten.map((z) => Date.parse(z));
    if (f.zonenHinweis(land, ms) !== NZ.zonenHinweis(tz, land, ms) || f.zonenHinweis(land, []) !== NZ.zonenHinweis(tz, land, [])) fehler.push(['zonenHinweis']);
    for (const w of wetter) if (f.wetter(w) !== LB.weatherLabel(w)) fehler.push(['wetter', w]);
    for (const q of quellen) if (f.quelle(q) !== LB.quelleFuer(q)) fehler.push(['quelle', q]);
    for (const [m, x] of [['Splitt', 'ca. 12 kg'], ['Salz', null], ['Eigenes Mittel', '3 Säcke'], ['Sole', '']]) if (f.streumittel(m, x) !== LB.gritLabel(m, x)) fehler.push(['streumittel', m]);
    for (const a of Object.keys(TY.ACTION_LABELS)) if (f.massnahme(a) !== ND.massnahmeText(a)) fehler.push(['massnahme', a]);
    for (const g of ['vor_ort', 'gps', 'ohne']) if (f.gps(g) !== ND.GPS_TEXT[g]) fehler.push(['gps', g]);
    for (const h of ['2026-12-16', '2027-01-05', '2026-10-01', '2027-09-30']) if (J(f.zeitraumWahl(h)) !== J(ND.zeitraumWahl(h))) fehler.push(['zeitraumWahl', h]);
    check(`Formate „de“ = bisherige Helfer (Land ${land ?? 'unbekannt'}, ${tz})`, fehler.length === 0 && f.locale === 'de-DE' && !f.imperial, fehler.slice(0, 5));
  }
  const f = KS.kundenFormat('de', 'AT', 'Europe/Vienna');
  check('Beispiele wie bisher: „05:10–05:34 Uhr“, über Mitternacht mit Datum, ohne Ende „05:40 Uhr“',
    f.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z') === '05:10–05:34 Uhr' &&
      f.spanne('2026-12-01T22:50:00Z', '2026-12-02T00:20:00Z') === '23:50–02.12.2026, 01:20 Uhr' &&
      f.spanne('2026-11-28T04:40:00Z') === '05:40 Uhr');
  check('Beispiele wie bisher: Stand, Hinweis, Wetter',
    f.datumZeit('2026-12-16T08:00:00Z') === '16.12.2026, 09:00 Uhr' &&
      f.zonenHinweis('AT', [Date.parse('2026-12-02T04:10:00Z')]) === 'Alle Uhrzeiten in Ortszeit Österreich (Europe/Vienna, MEZ = UTC+1)' &&
      f.wetter({ temp_c: -3.1, snowfall_cm: 2.5, wind_kmh: 25 }) === '-3,1 °C · Schneefall 2,5 cm · Wind 25 km/h');
  check('Platzhalter füllen, fehlende bleiben stehen', KT.kundenText('de', 'ruht.text') === 'Die Online-Nachweise für {{objekt}} sind im Moment nicht freigeschaltet.' &&
    KT.kundenText('de', 'nachweis.zahl.vonGesamt', { n: 4, gesamt: 6 }) === '4 von 6' && KT.kundenText('de', 'einsatz.pruefcode', { code: '{{x}}' }) === 'Prüfcode {{x}}');
  check('Antwort „ruht“: ohne Sprache/Land wie bisher nur Namen, mit Sprache/Land für die Seite',
    J(ND.antwortLesen(200, { status: 'ruht', betrieb: { name: 'B', logo: 'x' }, objekt: { name: 'O' } })) === J({ status: 'ruht', betrieb: { name: 'B' }, objekt: { name: 'O' } }) &&
      J(ND.antwortLesen(200, { status: 'ruht', betrieb: { name: 'B', sprache: 'en', land: 'US' }, objekt: { name: 'O' } })) === J({ status: 'ruht', betrieb: { name: 'B', sprache: 'en', land: 'US' }, objekt: { name: 'O' } }));
}

console.log('\n[4] Englisch vollständig');
{
  const { de, en } = KT.KUNDEN_TEXTE;
  const fehlt = Object.keys(de).filter((k) => typeof en[k] !== 'string' || !en[k].trim());
  const extra = Object.keys(en).filter((k) => !(k in de));
  check(`alle ${Object.keys(de).length} Schlüssel auf Englisch, keine zusätzlichen`, fehlt.length === 0 && extra.length === 0, { fehlt, extra });
  const ph = (s) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
  const phAbw = Object.keys(de).filter((k) => ph(de[k]) !== ph(en[k]));
  check('gleiche Platzhalter in beiden Sprachen', phAbw.length === 0, phAbw);
  // Deutsche Reste: Umlaute/ß und typische deutsche Wörter (Eigennamen wie „Deutscher Wetterdienst“ stehen nicht in der Tabelle)
  const DEUTSCH = /[äöüÄÖÜß„]|\b(und|oder|der|die|das|mit|nicht|bitte|Uhr|Einsatz|Einsätze|Nachweis|Betrieb|Objekt|Zeitraum|Stand|Prüfcode|Datenschutz|Impressum|von|bis|zzgl|Fotos?)\b/;
  const reste = Object.entries(en).filter(([, v]) => DEUTSCH.test(v.replace(/\{\{\w+\}\}/g, '').replace(/Deutscher Wetterdienst/g, '')));
  check('keine deutschen Reste in den englischen Texten', reste.length === 0, reste);
  const gleich = Object.keys(de).filter((k) => de[k] === en[k]);
  check('nichts versehentlich unübersetzt (gleich nur „Wind {{wert}}“)', J(gleich) === J(['wetter.wind']), gleich);

  // Formate Englisch
  const us = KS.kundenFormat('en', 'US', 'America/New_York');
  check('USA: en-US, 12 h, Zonen-Kürzel, °F/in/mph',
    us.locale === 'en-US' && us.imperial &&
      us.spanne('2026-12-02T10:40:00Z', '2026-12-02T10:52:00Z') === '5:40 AM–5:52 AM EST' &&
      us.datumZeit('2026-07-01T12:00:00Z') === 'Jul 1, 2026, 8:00 AM EDT' &&
      us.wetter({ temp_c: -3.1, snowfall_cm: 2.5, wind_kmh: 25 }) === '26.4 °F · Snowfall 1 in · Wind 16 mph' &&
      us.wetter({ temp_c: 0, precip_mm: 2.2 }) === '32 °F · Precipitation 0.09 in',
    [us.spanne('2026-12-02T10:40:00Z', '2026-12-02T10:52:00Z'), us.datumZeit('2026-07-01T12:00:00Z'), us.wetter({ temp_c: -3.1, snowfall_cm: 2.5, wind_kmh: 25 }), us.wetter({ temp_c: 0, precip_mm: 2.2 })]);
  const fi = KS.kundenFormat('en', 'FI', 'Europe/Helsinki');
  check('Finnland: en-GB, 24 h, EET, metrisch, Tag/Überschrift',
    fi.locale === 'en-GB' && !fi.imperial &&
      fi.spanne('2026-12-01T22:50:00Z', '2026-12-02T00:20:00Z') === '00:50–02:20 EET' &&
      fi.spanne('2026-12-01T21:50:00Z', '2026-12-01T22:20:00Z') === '23:50–2 Dec 2026, 00:20 EET' &&
      fi.tag('2026-10-01') === '1 Oct 2026' && /^Wednesday,? 2 December 2026$/.test(fi.tagUeberschrift('2026-12-02')) &&
      fi.wetter({ temp_c: -1.4, precip_mm: 0.2 }) === '-1.4 °C · Precipitation 0.2 mm',
    [fi.spanne('2026-12-01T22:50:00Z', '2026-12-02T00:20:00Z'), fi.spanne('2026-12-01T21:50:00Z', '2026-12-01T22:20:00Z'), fi.tag('2026-10-01'), fi.tagUeberschrift('2026-12-02')]);
  const at = KS.kundenFormat('en', 'AT', 'Europe/Vienna');
  check('Österreich auf Englisch (?l=en): ohne Kürzel an den Zeiten, Hinweis mit CET',
    at.spanne('2026-12-02T04:10:00Z', '2026-12-02T04:34:00Z') === '05:10–05:34' &&
      at.zonenHinweis('AT', [Date.parse('2026-12-02T04:10:00Z')]) === 'All times in local time, Austria (Europe/Vienna, CET = UTC+1)',
    at.zonenHinweis('AT', [Date.parse('2026-12-02T04:10:00Z')]));
  const utc = KS.kundenFormat('en', 'US', 'UTC');
  check('USA ohne Zone: ehrlich „All times in UTC“, Kürzel UTC', utc.zonenHinweis('US', [Date.now()]) === 'All times in UTC' && utc.spanne('2026-12-02T04:10:00Z').endsWith(' UTC'));
  check('Zeitraum-Auswahl englisch', J(at.zeitraumWahl('2026-12-16').map((w) => w.label)) === J(['Season 2026/27', 'December 2026', 'November 2026', 'Custom period']) &&
    J(at.zeitraumWahl('2026-12-16').map((w) => [w.von, w.bis])) === J(ND.zeitraumWahl('2026-12-16').map((w) => [w.von, w.bis])));
  check('Maßnahmen/GPS/Streumittel englisch, freie Streumittel unverändert',
    at.massnahme('cleared_gritted') === 'Cleared + gritted' && at.gps('vor_ort') === 'Confirmed on site by GPS' &&
      at.streumittel('Splitt', '12 kg') === 'Grit (12 kg)' && at.streumittel('Sole', null) === 'Brine' && at.streumittel('Eigenmischung', null) === 'Eigenmischung');
  check('Wetter-Quellen englisch (Wortlaut der App)',
    at.quelle([{ source: 'open-meteo' }]) === 'Weather data: Open-Meteo.com (CC BY 4.0)' &&
      at.quelle([{ source: 'geosphere' }, { source: 'dwd' }]) === 'Data source: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0) · Data basis: Deutscher Wetterdienst, own calculations (CC BY 4.0). Evaluated by WinterDex; the organisations named are not involved.',
    at.quelle([{ source: 'geosphere' }, { source: 'dwd' }]));
  // ganze englische Seite (alle Textteile, erfundene Werte) ohne deutsche Reste
  const werte = { objekt: 'Maple Court', flaechen: 'Sidewalk', n: 2, gesamt: 3, von: '1 Oct 2026', bis: '2 Dec 2026', saison: '2026/27', code: 'a3f91c2b7d10', zeit: '2 Dec 2026, 05:34 EET', wert: '3 cm', land: ', Finland', zone: 'Europe/Helsinki', versatz: ', EET = UTC+2', betrieb: 'Sample LLC', tag: '30 Apr 2027', winterdex: 'WinterDex', vonBetrieb: ' from Sample LLC', anAdresse: ' (to v…@example.com)', email: 'v…@example.com' };
  const seite = Object.keys(en).map((k) => KT.kundenText('en', k, werte)).join('\n');
  check('englische Seite: keine offenen Platzhalter, keine deutschen Reste', !/\{\{/.test(seite) && !DEUTSCH.test(seite.replace(/Deutscher Wetterdienst/g, '')));
}

console.log('\n[5] Abmelde-Link mit Sprache');
{
  const TOKEN = 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z';
  const u = new URL(`https://dashboard.dexware.app/abmelden?l=en#${TOKEN}`);
  check('Format /abmelden?l=en#<Schlüssel>: Sprache aus „?“, Schlüssel unverändert aus „#“', KS.spracheAusLink(u.search) === 'en' && ND.tokenAusHash(u.hash) === TOKEN && u.pathname === '/abmelden');
  const d = new URL(`https://dashboard.dexware.app/abmelden#${TOKEN}`);
  check('ohne „?l=“ (bisheriger Link) → Deutsch, Schlüssel wie bisher', (KS.spracheAusLink(d.search) ?? 'de') === 'de' && ND.tokenAusHash(d.hash) === TOKEN);
  check('?l=de → Deutsch', KS.spracheAusLink(new URL(`https://dashboard.dexware.app/abmelden?l=de#${TOKEN}`).search) === 'de');
  const seite = lies('src/kunden/AbmeldenSeite.tsx');
  check('Abmelde-Seite: Sprache nur aus „?l=“, sonst Deutsch', /spracheAusLink\(window\.location\.search\) \?\? 'de'/.test(seite));
  const n = lies('src/kunden/NachweisSeite.tsx');
  check('Nachweis-Seite: ?l= wirkt auch dort (/nachweis?l=en#<Schlüssel>)', /kundenSprache\(betrieb, suche\)/.test(n) && /const suche = useMemo\(\(\) => window\.location\.search, \[\]\);/.test(n));
}

console.log('\n[6] Quelltext-Wächter');
{
  const ohneKommentare = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  for (const f of ['src/kunden/NachweisSeite.tsx', 'src/kunden/AbmeldenSeite.tsx']) {
    const code = ohneKommentare(lies(f));
    const treffer = code.match(/[äöüÄÖÜß„“]|>\s*[A-ZÄÖÜ][a-zäöüß]+ [a-zäöüß]+/g);
    check(`${f}: keine festen deutschen Texte mehr (alle aus kundenTexte.ts)`, !treffer, treffer);
  }
  const tabelle = lies('src/kunden/kundenTexte.ts');
  check('keine Rechts-/Werbeversprechen (de/en)', !/rechtssicher|gerichtsfest|beweissicher|garantiert|court-proof|legally (compliant|binding)|tamper-proof|guarantee|certified/i.test(tabelle));
  check('Seiten setzen lang passend zur Sprache', /html\.setAttribute\('lang', sprache\)/.test(lies('src/kunden/NachweisSeite.tsx')) && /html\.setAttribute\('lang', sprache\)/.test(lies('src/kunden/AbmeldenSeite.tsx')));
  check('kein neues Paket (keine i18n-Bibliothek)', !/i18next|react-intl|lingui|formatjs/.test(lies('package.json')));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
