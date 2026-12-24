// TourDex im Dashboard: Land, Meilen, Sprache (24.12.2026) —
//   • Vorbelegung des Lands wie die App (Liste countries.ts), im Browser aus Zeitzone, Browsersprache, Sprache
//   • Großbritannien in Meilen, überall sonst Kilometer; gespeichert wird immer in Kilometern
//   • PDF: Kasten „Elektronisch geführtes Fahrtenbuch“ nur auf Deutsch, Schlusssatz nach dem eingestellten Land
//   • Excel: deutsche Oberfläche in Ortszeit Mitteleuropa wie bisher, sonst Zeitzone des Computers und ohne „Finanzamt“
//   • Kaufen im Browser nur in deutscher Oberfläche; ein Bestandsabo sehen, verwalten, kündigen, widerrufen geht in jeder Sprache
//   Aufruf:  node tests/tourdex-land.test.mjs   (TOURDEX_APP=<Arbeitskopie> vergleicht die Länderliste mit der App)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { check, ende, lade, quelle, WURZEL } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

const K = await lade('src/i18n/index.ts');
const L = await lade('src/tourdex/land.ts');
const REP = await lade('src/tourdex/report.ts');
const XL = await lade('src/tourdex/exportLists.ts');
const EK = await lade('src/lib/einzelKasse.ts');
const AA = await lade('src/lib/aboAnzeige.ts');
const I18N = path.join(WURZEL, 'src/i18n');
const SPRACHEN = readdirSync(I18N, { withFileTypes: true }).filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de').map((d) => d.name).sort();
const WB = Object.fromEntries(SPRACHEN.map((s) => [s, Object.assign({}, ...readdirSync(path.join(I18N, s)).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(path.join(I18N, s, f), 'utf8'))))]));
const auf = (s) => K.spracheFuerTest(s, s === 'de' ? null : { ...WB.en, ...WB[s] });

console.log('Teil 1 — Land');
const v = (zone, browser, sprache) => L.vorbelegtesLand({ zone, browser, sprache });
check('Zeitzone zuerst: London GB, Budapest HU, Wien AT, Berlin DE (auch bei dänischer Oberfläche)', v('Europe/London', ['hu'], 'hu') === 'GB' && v('Europe/Budapest', ['en-GB'], 'en') === 'HU' && v('Europe/Vienna', ['de'], 'de') === 'AT' && v('Europe/Berlin', ['da'], 'da') === 'DE');
check('Browsersprache aus dem Nachbarland ändert nichts: Brüssel nl-NL BE, Vaduz de-DE LI, Zürich fr-FR CH, Wien de-DE AT, London pl-PL GB', v('Europe/Brussels', ['nl-NL', 'nl'], 'nl') === 'BE' && v('Europe/Vaduz', ['de-DE', 'de'], 'de') === 'LI' && v('Europe/Zurich', ['fr-FR', 'fr'], 'fr') === 'CH' && v('Europe/Vienna', ['de-DE', 'de'], 'de') === 'AT' && v('Europe/London', ['pl-PL', 'pl'], 'pl') === 'GB');
check('London en-GB: GB', v('Europe/London', ['en-GB', 'en'], 'en') === 'GB' && v('Europe/London', ['en-US'], 'en') === 'GB');
check('deutsche Oberfläche auf Reisen: London und Rom mit de-DE bleiben DE, mit de-AT AT, auch wenn Englisch davor steht', v('Europe/London', ['de-DE', 'de', 'en-US', 'en'], 'de') === 'DE' && v('Europe/London', ['en-GB', 'de-DE'], 'de') === 'DE' && v('Europe/Rome', ['de-DE'], 'de') === 'DE' && v('Europe/London', ['de-AT'], 'de') === 'AT');
check('deutsche Oberfläche, Browser nennt zuerst ein anderes Land oder keines: Zeitzone', v('Europe/Rome', ['de-IT'], 'de') === 'IT' && v('Europe/Rome', ['it-IT', 'de-DE'], 'de') === 'IT' && v('Europe/London', ['de', 'en-GB'], 'de') === 'GB');
check('Feld auf Deutsch: Bozen und London mit de-DE ja; Berlin, Wien, Vaduz, Zürich und unbekannte Zeitzone nein', L.feldNoetig('Europe/Rome', 'DE') && L.feldNoetig('Europe/London', 'DE') && L.feldNoetig('', 'FR') && !L.feldNoetig('Europe/Berlin', 'DE') && !L.feldNoetig('Europe/Vienna', 'AT') && !L.feldNoetig('Europe/Vaduz', 'LI') && !L.feldNoetig('Europe/Zurich', 'CH') && !L.feldNoetig('', 'DE') && !L.feldNoetig('America/New_York', 'DE'));
check('ohne bekannte Zeitzone die Region der Browsersprache', v('America/New_York', ['en-US', 'fr-FR'], 'fr') === 'FR' && v('UTC', ['en-GB'], 'en') === 'GB' && v('Asia/Tokyo', ['de-AT'], 'de') === 'AT');
check('dann Land zur Sprache, sonst Deutschland', v('America/New_York', ['en-US', 'fr-FR'], 'fr') === 'FR' && v('UTC', ['pl'], 'pl') === 'PL' && v('', ['en-US'], 'en') === 'DE' && v('Asia/Tokyo', [''], 'de') === 'DE');
const APP = `${appOrdner('TourDex', 'TOURDEX_APP')}/src/constants/countries.ts`;
if (existsSync(APP) && /neutral\?: boolean/.test(readFileSync(APP, 'utf8'))) {
  const a = readFileSync(APP, 'utf8');
  const neutral = [...a.matchAll(/^\s+([A-Z]{2}): neutral\(/gm)].map((m) => m[1]);
  const voll = [...a.matchAll(/^\s+([A-Z]{2}): \{[\s\S]*?unit: '(km|mi)'/gm)].map((m) => `${m[1]}:${m[2]}`);
  const hier = Object.entries(L.LAENDER);
  check(`Länderliste wie die App (${voll.length} mit Satz, ${neutral.length} neutral)`, voll.length === 5 && hier.filter(([, x]) => x.neutral).map(([l]) => l).sort().join() === neutral.sort().join() && hier.filter(([, x]) => !x.neutral).map(([l, x]) => `${l}:${x.einheit}`).sort().join() === voll.sort().join(), { voll, neutral });
}
auf('de');
L.landFuerTest(null, 'AT');
check('deutsche Oberfläche in Österreich: kein Feld, Kilometer, Finanzamt-Satz', !L.landWaehlbar() && L.einheit() === 'km' && !L.landNeutral());
L.landFuerTest('GB');
check('schon gewählt: Feld bleibt sichtbar', L.landWaehlbar());
L.landFuerTest(null, 'DE', 'Europe/Rome');
check('deutsche Oberfläche in Südtirol mit de-DE: Feld sichtbar, bis zur Wahl Bericht wie bisher', L.landWaehlbar() && L.einheit() === 'km' && !L.landNeutral());
L.landFuerTest(null, 'FR');
check('deutsche Oberfläche in Frankreich: Feld sichtbar', L.landWaehlbar());
auf('da');
L.landFuerTest(null, 'DE');
check('dänische Oberfläche in Deutschland: Feld sichtbar', L.landWaehlbar());
check('Auswahl: 20 Länder, Namen in der eingestellten Sprache', L.landOptionen().length === 20 && L.landOptionen().some((o) => o.value === 'DE' && o.label === 'Tyskland'));

console.log('Teil 2 — Meilen und Kilometer');
auf('en');
L.landFuerTest('GB');
check('Meilen: 16,0934 km = 10 mi; leer bleibt leer', Math.abs(L.strecke(16.0934) - 10) < 1e-9 && L.strecke(null) === null && L.einheit() === 'mi');
check('Eingabe 10 mi → 16,093 km; unberührt bleibt der gespeicherte Wert', L.streckeAusFeld(10, null, 1) === 16.093 && L.streckeAusFeld(Number(L.streckeFeld(12.34, 1)), 12.34, 1) === 12.34);
auf('bg');
check('Bulgarisch schreibt „мили“ bzw. „км“', L.einheit() === 'мили' && (L.landFuerTest('BG'), L.einheit() === 'км'));
auf('de');
L.landFuerTest(null, 'DE');
check('Kilometer: Feld und Eingabe unverändert wie bisher', L.streckeFeld(7.35, 1) === '7.35' && L.streckeAusFeld(7.35, null, 1) === 7.35 && L.streckeFeld(null, 1) === '');

console.log('Teil 3 — Fahrtenbuch-PDF');
const fz = { id: 'v1', name: 'Wagen', type: 'car', initialOdometerKm: 1609.34 };
const fahrt = { id: 'a', updated_at: '', vehicle_id: 'v1', start_time: '2026-11-24T07:00:00.000Z', end_time: '2026-11-24T07:20:00.000Z', start_address: 'A', end_address: 'B', distance_km: 16.0934, category: 'business', purpose: 'X', confirmed: true, manual: false, canceled: false, cancel_reason: null, canceled_at: null, odometer_end_km: null, edits: [{ at: '2026-11-26T09:20:00.000Z', changes: [{ field: 'distanceKm', from: '8.0467', to: '16.0934' }] }] };
const pdf = () => REP.buildFahrtenbuchHtml('a@b.example', fz, [fahrt], '11/2026');
const NEUTRAL = 'td.report.schlussNeutral';
const FINANZAMT = 'td.report.schlussFinanzamt';
const KASTEN = 'td.report.elektronischGefuehrtesFahrtenbuc';
{
  const h = pdf();
  check('Deutsch, Deutschland: Kasten, Finanzamt-Satz, km', h.includes(K.$t(KASTEN)) && h.includes(K.$t(FINANZAMT)) && !h.includes(K.$t(NEUTRAL)) && h.includes('16,1 km</b>'));
  L.landFuerTest('LI');
  check('Deutsch, Liechtenstein: neutraler Schlusssatz (wie die App)', pdf().includes(K.$t(NEUTRAL)) && !pdf().includes(K.$t(FINANZAMT)));
}
const schlecht = [];
for (const s of SPRACHEN) {
  auf(s);
  for (const l of Object.keys(L.LAENDER)) {
    L.landFuerTest(l);
    const h = pdf();
    const neutral = L.LAENDER[l].neutral;
    if (h.includes('class="legal"') || h.includes(K.$t(neutral ? NEUTRAL : FINANZAMT)) !== true || h.includes(K.$t(neutral ? FINANZAMT : NEUTRAL)) || /Fahrtenbuch|Finanzamt/.test(h)) schlecht.push(`${s}/${l}`);
  }
}
check(`andere Sprachen: nie der deutsche Kasten, Schlusssatz nach dem Land (${SPRACHEN.length} × 20)`, schlecht.length === 0, schlecht.slice(0, 8));
auf('en');
L.landFuerTest('GB');
check('Großbritannien: Strecke, Zählerstand und Änderungsnachweis in Meilen', /<td class="num">10<\/td>/.test(pdf()) && /<td class="num">1,000<\/td>/.test(pdf()) && pdf().includes('5 mi → 10 mi') && pdf().includes('<th class="num">mi</th>') && !/\bkm\b/.test(pdf().replace(/<style>[\s\S]*?<\/style>/, '')), pdf().match(/.{30}\bkm\b.{30}/)?.[0]);

console.log('Teil 4 — Excel-Liste');
const blaetter = () => XL.tripSheets({ accountEmail: 'a@b.example', vehicles: [{ ...fz, isDefault: true, createdAt: '' }], trips: [fahrt, { ...fahrt, id: 'b', canceled: true, cancel_reason: 'y', canceled_at: '2026-11-25T09:00:00.000Z' }], period: { from: '2026-11-01', to: '2026-11-30' }, range: { fromIso: '2026-10-31T23:00:00.000Z', toIso: '2026-11-30T23:00:00.000Z' }, vehicleId: null, now: new Date('2026-12-01T10:00:00Z') });
const alles = (b) => JSON.stringify(b);
auf('de');
L.landFuerTest(null, 'DE');
{
  const b = blaetter();
  check('Deutsch wie bisher: Blattnamen, Zeitraum, Monat, Spalten, Ortszeit', b.map((x) => x.name).join() === 'Fahrten,Je Fahrzeug und Monat,Storniert,Info' && XL.periodLabel({ from: '2026-11-01', to: '2026-11-22' }) === '01.11.2026 – 22.11.2026' && b[1].rows[0][2] === '11.2026' && b[1].columns.map((c) => c.header).join('|') === 'Fahrzeug|Kennzeichen|Monat|Fahrten|km gesamt|km geschäftlich|km privat|km Arbeitsweg|Anteil geschäftlich (%)|davon unbestätigt' && XL.exportZone() === 'Europe/Berlin' && alles(b).includes('Alle Zeiten in Ortszeit (Mitteleuropa).') && alles(b).includes('1 (eigenes Blatt „Storniert“, nicht in den Summen)'), b[1].columns.map((c) => c.header));
}
const blattFehler = [];
for (const s of SPRACHEN) {
  auf(s);
  L.landFuerTest('GB');
  const b = blaetter();
  const namen = b.map((x) => x.name);
  if (namen.some((n) => n.length > 31 || /[:\\/?*[\]]/.test(n)) || new Set(namen).size !== 4) blattFehler.push(`${s}: ${namen.join()}`);
  if (/Finanzamt|Mitteleuropa|Fahrtenbuch/.test(alles(b))) blattFehler.push(`${s}: deutsche Reste`);
  if (!alles(b).includes(Intl.DateTimeFormat().resolvedOptions().timeZone)) blattFehler.push(`${s}: Zeitzone fehlt`);
  if (b[0].rows[0][7] !== 10 || b[0].rows[0][10] !== 1000) blattFehler.push(`${s}: nicht in Meilen`);
}
check('andere Sprachen: Blattnamen gültig für Excel, kein „Finanzamt“, Zeitzone des Computers genannt, Meilen', blattFehler.length === 0, blattFehler.slice(0, 6));

console.log('Teil 5 — Kaufen nur auf Deutsch, alles andere in jeder Sprache');
const app = { id: 'tourdex', name: 'TourDex', landingUrl: 'https://tourdex.dexware.app' };
const info = { suite: null, pro: null, suiteBackendActive: false, checked: true };
auf('de');
const deKauf = EK.einzelKonfig('tourdex', { env: {}, search: '' });
const link = { k: EK.kuendigenUrl(app), w: EK.widerrufenUrl(app), e: EK.einzelKasseFuer('tourdex') };
check('Deutsch: Kaufkarte wie bisher da', deKauf !== null && deKauf.modus === 'live', deKauf);
check('Deutsch: Kündigen, Widerrufen und Bestandsabo-Abfrage da', !!link.k && !!link.w && !!link.e);
const kauf = [];
const recht = [];
const verwalten = [];
for (const s of SPRACHEN) {
  auf(s);
  if (EK.einzelKonfig('tourdex', { env: {}, search: '' }) !== null || EK.einzelKonfig('tourdex', { env: { VITE_RC_PADDLE_SANDBOX_KEY: 'pdl_x' }, search: '?kasse=sandbox' }) !== null) kauf.push(s);
  if (!EK.kuendigenUrl(app)?.includes('kuendigen') || !EK.widerrufenUrl(app)?.includes('widerrufen') || EK.einzelKasseFuer('tourdex') !== link.e) recht.push(s);
  const mitAbo = AA.aboAnzeige(app, info, { orgPro: false, bonusUntil: null, kasseAn: false, webPro: { name: 'TourDex Pro', bis: '2027-12-01T00:00:00Z' } });
  if (!mitAbo.proActive || mitAbo.verwalten !== 'paddle' || !mitAbo.planName.includes('TourDex Pro')) verwalten.push(`${s}: ${JSON.stringify(mitAbo).slice(0, 200)}`);
}
check('andere Sprachen: keine Kaufkarte (auch nicht mit ?kasse=sandbox)', kauf.length === 0, kauf);
check('andere Sprachen: „Verträge hier kündigen“ und Widerruf bleiben', recht.length === 0, recht);
check('andere Sprachen: Abo aus dem Browser sichtbar und bei Paddle zu verwalten', verwalten.length === 0, verwalten.slice(0, 2));
check('andere Apps: Kasse von der Sprache unberührt', EK.einzelKonfig('gurtdex', { env: {}, search: '' }) !== null);
const texte = ['td.pro.imGratisPaketSind', 'td.pages.Report.dieExcelListeGehoert', 'td.pages.Report.proSchliesstDuHier'];
const imBrowser = SPRACHEN.flatMap((s) => texte.filter((k) => /browser|navigateur|przeglądar|prohlížeč|böngész|браузър|nettleser|webbläsar|selaim/i.test(WB[s][k] ?? '')).map((k) => `${s} ${k}`));
check('andere Sprachen: Texte versprechen keinen Kauf im Browser', imBrowser.length === 0, imBrowser);
const seite = quelle('src/components/AboPage.tsx');
check('Abo-Seite: Bestandsabo hängt an einzelKasseFuer, nur die Kaufkarte an einzelKonfig', seite.includes('const einzel = einzelKasseFuer(app.id);') && seite.includes('const einzelKonf = einzelKonfig(app.id,') && seite.includes('einzelKonf && onGekauft ?'));
const bereich = quelle('src/tourdex/TourdexArea.tsx');
check('Bereich: Dexware-Übersicht nur auf Deutsch, Kündigen-Link ohne Sprachbedingung', bereich.includes("dexwareLinks={$sprache() === 'de'}") && bereich.includes('const kuendigen = kuendigenUrl(app);') && bereich.includes('{kuendigen && <LegalLinks'));
auf('de');
ende();
