// Prüft die Rechnung aus dem Leistungsnachweis im ObjektDex-Bereich (src/objektdex/rechnung/*, pages/Rechnung*.tsx):
//   • kern.ts, qr.ts, vorlage.ts sind byte-gleich mit der App (ObjektDex: mobile/src/rechnung/) — EINE Vorlage, gleiche
//     Rechenregeln; ohne App-Repo wird dieser Teil übersprungen (OBJEKTDEX_REPO setzen, sonst ../ObjektDex neben dem Dashboard)
//   • Bezahl-QR (EPC/GiroCode): eigener QR-Port Modul für Modul gleich mit qrcode-generator 2.0.4 (UTF-8-Bytes, Stufe M)
//   • Rechnen: Cent-Rundung, Steuer je Land, Storno, Nummern, Zeitrundung; Vorlage mit Pflichtangaben je Land + Anlage
//   • Quelltext-Wächter: Routen, Einstieg im PDF-Nachweis, nur Inhaber/Verwalter, keine Absolutaussagen, RPC-Namen = SQL
//
//   Aufruf:  node tests/objektdex-rechnung.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau ObjektDex 21.12.2026)
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import qrcode from 'qrcode-generator';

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
const liesWeb = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const OD = process.env.OBJEKTDEX_REPO ?? path.join(here, '..', '..', 'ObjektDex');

const K = await web('src/objektdex/rechnung/kern.ts');
const Q = await web('src/objektdex/rechnung/qr.ts');
const V = await web('src/objektdex/rechnung/vorlage.ts');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || extra === '' ? '' : '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra))}`);
};
const teil = (t) => console.log(`\n${t}`);

// ---------------------------------------------------------------------------- 1. gleiche Dateien wie die App
teil('[1] Gemeinsame Dateien byte-gleich mit der App');
const GEMEINSAM = ['kern.ts', 'qr.ts', 'vorlage.ts', 'einmal.ts'];
const appDir = path.join(OD, 'mobile', 'src', 'rechnung');
if (existsSync(path.join(appDir, 'kern.ts'))) {
  // einmal.ts gibt es in der App erst nach 1.1.15
  for (const f of GEMEINSAM.filter((x) => x !== 'einmal.ts' || existsSync(path.join(appDir, x)))) {
    const a = readFileSync(path.join(appDir, f), 'utf8').replace(/\r\n/g, '\n');
    const b = liesWeb(`src/objektdex/rechnung/${f}`);
    check(`${f} gleich in App und Dashboard`, a === b, a === b ? '' : `App ${a.length} Zeichen, Dashboard ${b.length} Zeichen`);
  }
} else {
  console.log(`  (übersprungen: App-Repo nicht gefunden — OBJEKTDEX_REPO setzen; gesucht: ${path.relative(process.cwd(), appDir) || appDir})`);
}
for (const f of GEMEINSAM) {
  const s = liesWeb(`src/objektdex/rechnung/${f}`);
  const importe = [...s.matchAll(/^import .* from '([^']+)';/gm)].map((m) => m[1]);
  check(`${f} importiert nur die gemeinsamen Dateien`, importe.every((i) => i === './kern' || i === './qr'), importe);
}

// ---------------------------------------------------------------------------- 2. QR gleich mit qrcode-generator
teil('[2] Bezahl-QR Modul für Modul wie qrcode-generator 2.0.4');
const latin1 = (text) => String.fromCharCode(...Q.utf8Bytes(text));
const vergleiche = (name, text) => {
  const m = Q.qrMatrix(text);
  const v = Q.qrVersionFor(Q.utf8Bytes(text).length);
  const ref = qrcode(v, 'M');
  ref.addData(latin1(text), 'Byte');
  ref.make();
  const n = ref.getModuleCount();
  let gleich = m.length === n;
  for (let r = 0; gleich && r < n; r++) for (let c = 0; c < n; c++) if (m[r][c] !== ref.isDark(r, c)) {
    gleich = false;
    break;
  }
  check(`${name} (Version ${v}, ${n}×${n})`, gleich);
};
const basis = {
  land: 'DE',
  einrichtung: {
    ...K.einrichtungMitStandard(null),
    name: 'Hausmeisterservice Jürgen Öztürk & Söhne',
    anschrift: 'Gartenstraße 5\n85221 Dachau',
    steuernummer: '107/123/45678',
    iban: 'DE89 3704 0044 0532 0130 00',
    bic: 'COBADEFFXXX',
  },
  empfaenger: { name: 'WEG Lindenstraße 12', anschrift: 'c/o Hausverwaltung Sonnig GmbH\nMarienplatz 1\n80331 München', uid: '' },
  objekt: { name: 'Lindenstraße 12', anschrift: 'Lindenstraße 12, 80331 München' },
  positionen: [{ text: 'Hausmeisterdienst', detail: '', menge: 3.25, einheit: 'Std.', einzelpreis_cent: 3850, art: 'arbeit' }],
  von: '2026-11-01',
  bis: '2026-11-30',
  datum: '2026-12-02',
  nummer: '2026-0007',
  bemerkung: '',
  anlage: [],
};
const d1 = K.rechnungBauen(basis);
const epc = K.epcText(d1);
check('EPC-Text entsteht (DE, mit IBAN)', typeof epc === 'string' && epc.startsWith('BCD\n002\n1\nSCT\n'), epc);
vergleiche('EPC mit Umlauten', epc);
vergleiche('kurz', 'BCD');
vergleiche('Umlaute + €', 'Größe € ÄÖÜ ß — Prüfung');
vergleiche('lang (EPC-Höchstlänge)', `BCD\n002\n1\nSCT\nCOBADEFFXXX\n${'Ä'.repeat(35)}\nDE89370400440532013000\nEUR999999.99\n\n\n${'x'.repeat(140)}`);
const bisBytes = (n) => {
  let t = 'A1b2C3ü€'.repeat(60);
  while (Q.utf8Bytes(t).length > n) t = t.slice(0, -1);
  return t;
};
for (let len = 1; len <= 331; len += 15) vergleiche(`bis ${len} Byte`, bisBytes(len));
vergleiche('genau 331 Byte (Version 13)', 'x'.repeat(331));
check('SVG des QR hat viewBox und Rechtecke', /^<svg[^>]+viewBox="0 0 \d+ \d+"/.test(Q.qrSvg(epc)) && Q.qrSvg(epc).includes('<path'), Q.qrSvg(epc).slice(0, 80));

// ---------------------------------------------------------------------------- 3. Rechnen
teil('[3] Rechnen: Cent, Steuer je Land, Storno, Nummern, Zeit');
check('3,25 Std. × 38,50 € = 125,13 € (kaufmännisch)', K.positionsBetrag(3.25, 3850) === 12513, K.positionsBetrag(3.25, 3850));
check('Steuer 19 % auf 125,13 € = 23,77 €', K.steuerBetrag(12513, 1900) === 2377, K.steuerBetrag(12513, 1900));
check('Summen DE: netto 125,13 · USt 23,77 · brutto 148,90', JSON.stringify(d1.summen) === JSON.stringify({ netto_cent: 12513, steuer_cent: 2377, brutto_cent: 14890 }), d1.summen);
const at = K.rechnungBauen({ ...basis, land: 'AT', einrichtung: { ...basis.einrichtung, steuernummer: '', uid: 'ATU12345678' } });
check('AT: 20 % USt', at.steuersatz_bp === 2000 && at.summen.steuer_cent === K.steuerBetrag(12513, 2000), at.summen);
const ch = K.rechnungBauen({ ...basis, land: 'CH', einrichtung: { ...basis.einrichtung, steuernummer: '', uid: 'CHE-123.456.789 MWST', iban: 'CH9300762011623852957' } });
check('CH: CHF und 8,1 % MWST', ch.waehrung === 'CHF' && ch.steuersatz_bp === 810, { w: ch.waehrung, s: ch.steuersatz_bp });
check('CH: kein EPC-QR (Swiss-QR erst später)', K.epcText(ch) === null);
const ku = K.rechnungBauen({ ...basis, einrichtung: { ...basis.einrichtung, kleinunternehmer: true } });
check('Kleinunternehmer: keine Steuer', ku.summen.steuer_cent === 0 && ku.summen.brutto_cent === ku.summen.netto_cent, ku.summen);
const neg = K.summen([{ menge: -3.25, einzelpreis_cent: 3850 }], 1900);
check('Storno = genau negativ', neg.netto_cent === -12513 && neg.steuer_cent === -2377 && neg.brutto_cent === -14890, neg);
check('Zeit 61 Min. → 75 Min. (15er-Rundung)', K.minutenAbgerechnet(61, 15) === 75);
check('Zeit 60 Min. → 60 Min.', K.minutenAbgerechnet(60, 15) === 60);
const nr = K.nummerLesen('2026-0042', 2026);
check('Nummer 2026-0042 → Präfix {JAHR}-, 4 Stellen, weiter bei 42', typeof nr === 'object' && nr.praefix === '{JAHR}-' && nr.stellen === 4 && nr.naechste === 42, nr);
check('Nummer ohne Ziffern am Ende → Hinweis', typeof K.nummerLesen('RE-', 2026) === 'string');
check('IBAN-Prüfziffer', K.ibanGueltig('DE89 3704 0044 0532 0130 00') && !K.ibanGueltig('DE89 3704 0044 0532 0130 01'));
check('Betrag „1.234,56“ → 123456 Cent', K.centAusText('1.234,56') === 123456, K.centAusText('1.234,56'));
check(
  'DE Kleinunternehmer ohne Steuernummer → Fehler (§ 34a UStDV)',
  K.rechnungPruefen(K.rechnungBauen({ ...basis, einrichtung: { ...basis.einrichtung, steuernummer: '', kleinunternehmer: true } })).fehler.some((f) => f.includes('34a')),
);
const groß = [{ ...basis.positionen[0], menge: 10, einzelpreis_cent: 4000 }];
const eHinweis = (o) => K.rechnungPruefen(K.rechnungBauen({ ...basis, positionen: groß, ...o })).hinweise.filter((h) => /E-Rechnung|800\.000|PDF|27 Abs\. 38/.test(h));
check('DE E-Rechnung ist v2: kein Hinweis 2026 und für Leistungen ab 2027', eHinweis({}).length === 0 && eHinweis({ von: '2027-01-01', bis: '2027-01-31', datum: '2027-02-04' }).length === 0 && eHinweis({ von: '2028-01-01', bis: '2028-01-31', datum: '2028-02-01' }).length === 0);
const dezDaten = (o = {}) => K.rechnungBauen({ ...basis, positionen: groß, von: '2026-12-01', bis: '2026-12-31', datum: '2027-01-04', ...o });
const dez = (o = {}) => K.rechnungPruefen(dezDaten(o)).hinweise.filter((h) => h === K.HINWEIS_E_RECHNUNG_2026).length;
check('Dezember-Lücke (§ 27 Abs. 38 UStG): Leistung 2026, Rechnung 2027 an Unternehmen über 250 € → genau ein Hinweis, kein Fehler', dez() === 1 && K.rechnungPruefen(dezDaten()).fehler.length === 0);
// § 33 Satz 4 UStDV: 210,08 € + 19 % = 250,00 € → kein Hinweis · 210,09 € + 19 % = 250,01 € → Hinweis
const pos250 = (cent) => ({ positionen: [{ ...basis.positionen[0], menge: 1, einzelpreis_cent: cent }] });
check('Dezember-Lücke: brutto genau 250,00 € → aus, 250,01 € → an', dezDaten(pos250(21008)).summen.brutto_cent === 25000 && dez(pos250(21008)) === 0 && dezDaten(pos250(21009)).summen.brutto_cent === 25001 && dez(pos250(21009)) === 1);
check('Dezember-Lücke aus: Privatperson/WEG, Kleinunternehmer, Datum 2026', dez({ empfaenger: { ...basis.empfaenger, privat: true } }) === 0 && dez({ einrichtung: { ...basis.einrichtung, kleinunternehmer: true } }) === 0 && dez({ datum: '2026-12-31' }) === 0);

// ---------------------------------------------------------------------------- 4. Vorlage: Pflichtangaben + Anlage
teil('[4] Vorlage: Pflichtangaben je Land, Anlage, Vorschau');
const anlage = [{ id: 'a', tag: '2026-11-03', von: '08:00', bis: '09:01', minuten: 61, minuten_abgerechnet: 75, person: 'Lena K.', leistungen: ['Treppenhausreinigung'], pruefcode: 'abc123' }];
const html = V.rechnungHtml({ ...d1, anlage }, { pruefcode: 'pc-1' });
const enthaelt = (t) => html.includes(t);
for (const [name, t] of [
  ['Rechnungsnummer', '2026-0007'],
  ['Absender mit Umlauten (escaped)', 'Hausmeisterservice Jürgen Öztürk &amp; Söhne'],
  ['Empfänger', 'WEG Lindenstraße 12'],
  ['Steuernummer', '107/123/45678'],
  ['Leistungszeitraum', '01.11.2026'],
  ['Steuersatz', '19'],
  ['Bruttobetrag', '148,90'],
  ['IBAN gruppiert', 'DE89 3704 0044 0532 0130 00'],
  ['Anlage Leistungsnachweis', 'Leistungsnachweis'],
  ['Einsatz in der Anlage', 'Treppenhausreinigung'],
  ['A4-Seite', 'A4'],
]) check(`DE: ${name}`, enthaelt(t), t);
check('DE: ohne „Privatperson / WEG“ kein Hinweis zur Aufbewahrung (§ 14b)', !html.includes('14b'));
const privatHtml = V.rechnungHtml(K.rechnungBauen({ ...basis, empfaenger: { ...basis.empfaenger, privat: true } }));
check('DE: Empfänger Privatperson / WEG → Hinweis Aufbewahrung (§ 14b)', privatHtml.includes(K.HINWEIS_AUFBEWAHRUNG_DE));
check('DE § 35a: Positionen gekennzeichnet + „Darin enthaltene Arbeitskosten (§ 35a EStG):“ unter den Summen', html.includes('>Arbeitskosten</div>') && html.includes('Darin enthaltene Arbeitskosten (§ 35a EStG):</td>'));
check('kein „Vorschau“-Wasserzeichen in der echten Rechnung', !/class="wasserzeichen"|VORSCHAU/.test(html));
const vorschau = V.rechnungHtml(d1, { vorschau: true });
check('Vorschau trägt Wasserzeichen', /Vorschau|VORSCHAU/.test(vorschau));
const kuHtml = V.rechnungHtml(ku);
check('Kleinunternehmer-Satz DE: Steuerbefreiung nach § 19 Abs. 1 UStG (§ 34a Satz 1 Nr. 5 UStDV)', kuHtml.includes('Steuerfreie Leistung – Steuerbefreiung für Kleinunternehmer nach § 19 Abs. 1 UStG.') && !kuHtml.includes('wird keine Umsatzsteuer berechnet'));
const atKu = V.rechnungHtml(K.rechnungBauen({ ...basis, land: 'AT', einrichtung: { ...basis.einrichtung, kleinunternehmer: true } }));
check('Kleinunternehmer-Satz AT (§ 6 Abs. 1 Z 27 UStG)', atKu.includes('§ 6 Abs. 1 Z 27 UStG'));
check('CH: MWST-Nummer und CHF', V.rechnungHtml(ch).includes('CHE-123.456.789 MWST') && V.rechnungHtml(ch).includes('CHF'));
const chKu = V.rechnungHtml(K.rechnungBauen({ ...basis, land: 'CH', einrichtung: { ...basis.einrichtung, steuernummer: '', uid: '', kleinunternehmer: true, iban: 'CH9300762011623852957' } }));
check('CH nicht MWST-pflichtig: keine Steuer, kein Steuerhinweis', !/MWST|ehrwertsteuer|zzgl\.|class="hinweis"/.test(chKu));
const boese = V.rechnungHtml({ ...d1, empfaenger: { ...d1.empfaenger, name: '<img src=x onerror=alert(1)>' } });
check('Eingaben werden escaped (kein HTML aus Daten)', !boese.includes('<img src=x'));
const viele = K.rechnungBauen({ ...basis, positionen: Array.from({ length: 120 }, (_, i) => ({ text: `Position ${i + 1} ${'sehr lange Bezeichnung '.repeat(4)}`, detail: '', menge: 1, einheit: 'pauschal', einzelpreis_cent: 100, art: 'arbeit' })) });
check('120 Positionen: Summe 120,00 € netto', viele.summen.netto_cent === 12000 && V.rechnungHtml(viele).includes('Position 120'));
check('Dateiname ohne Umlaute/Leerzeichen', /^Rechnung_2026-0007_[A-Za-z0-9_-]+\.pdf$/.test(V.rechnungDateiname(d1)), V.rechnungDateiname(d1));

// ---------------------------------------------------------------------------- 5. Quelltext-Wächter
teil('[5] Quelltext: Routen, Einstieg, Rollen, Wortwahl, RPC-Namen');
const area = liesWeb('src/objektdex/ObjektdexArea.tsx');
for (const r of ['rechnung', 'rechnungen', 'rechnungen/firmendaten']) check(`Route ${r}`, area.includes(`path="${r}"`));
check('Rechnungen NICHT in der Hauptnavigation', !/NavLink to=\{`\$\{base\}\/rechnung/.test(area));
const report = liesWeb('src/objektdex/pages/Report.tsx');
check('Einstieg „Als Rechnung abrechnen“ im PDF-Nachweis', report.includes('Als Rechnung abrechnen') && report.includes('isOwnerOrAdmin(role) && rechnungenSichtbar() && (\n              <RechnungEintrag'));
check('ohne Pro führt der Einstieg zur Abo-Seite', report.includes("pro === false ? `${base}/abo`"));
const seiten = ['Rechnung', 'Rechnungen', 'RechnungEinrichtung'].map((f) => [f, liesWeb(`src/objektdex/pages/${f}.tsx`)]);
for (const [f, s] of seiten) check(`${f}: nur Inhaber/Verwalter`, s.includes('if (!isOwnerOrAdmin(role)) return'));
const alles = [...seiten.map(([, s]) => s), liesWeb('src/objektdex/rechnung/kern.ts'), liesWeb('src/objektdex/rechnung/vorlage.ts')].join('\n');
// nur sichtbarer Text: Kommentarzeilen raus; „100%“ ohne Leerzeichen ist CSS (width: 100%)
const sichtbar = alles
  .split('\n')
  .filter((z) => !/^\s*(\/\/|\*|\/\*)/.test(z))
  .join('\n');
check('kein „rechtssicher“/„garantiert“/„100 %“', !/rechtssicher|garantiert|100 %/i.test(sichtbar), sichtbar.match(/.{0,40}(rechtssicher|garantiert|100 %).{0,20}/i)?.[0] ?? '');
check('Hinweis „Bitte vor dem Versand prüfen. Keine Steuerberatung.“', seiten[0][1].includes('Bitte vor dem Versand prüfen. Keine Steuerberatung.') && seiten[2][1].includes('Keine Steuerberatung.'));
check('Aufbewahrung erwähnt (Liste + Firmendaten)', seiten[1][1].includes('aufbewahren') && seiten[2][1].includes('aufbewahren'));
check('Druckfenster im Klick geöffnet (openReportWindowAfter)', seiten[0][1].includes('openReportWindowAfter(bauen)'));
check('Rechnungsseite vergibt keine Nummer selbst (nummer: \'\' in der Vorschau)', seiten[0][1].includes("nummer: '',"));
const daten = liesWeb('src/objektdex/rechnungDaten.ts');
const rpcs = [...daten.matchAll(/'(rechnung_[a-z_]+)'/g)].map((m) => m[1]).filter((n) => !/^rechnung_(fehlt|demo|offen)$/.test(n));
check('Datenschicht ruft 8 Server-Funktionen', new Set(rpcs).size === 8, [...new Set(rpcs)]);
const sql = path.join(OD, 'supabase', 'NACHTRAG-RECHNUNG-2026-12-02.sql');
if (existsSync(sql)) {
  const s = readFileSync(sql, 'utf8');
  for (const n of new Set(rpcs)) check(`SQL hat ${n}()`, new RegExp(`create or replace function public\\.${n}\\(`, 'i').test(s));
} else {
  console.log('  (SQL-Abgleich übersprungen: NACHTRAG-RECHNUNG-2026-12-02.sql im App-Repo nicht gefunden)');
}

console.log(`\n${ok} bestanden, ${fail} fehlgeschlagen`);
process.exit(fail ? 1 : 0);
