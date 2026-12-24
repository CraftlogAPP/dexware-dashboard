// Spaltenköpfe aller Sprachen → deutscher Spaltenkopf (Mehrsprachigkeit Dashboard, Prüfbericht C13). Vorlage und Export
// der Objektliste tragen die Überschriften in der Sprache der Oberfläche; der Import erkennt sie über diese Tabelle in
// jeder Sprache wieder. Quelle: die Überschriften der Vorlage (TEMPLATE_HEADER), des Objektlisten-Exports (propertySheets)
// und die Feldnamen der Zuordnung (FIELDS) — deutsch gelesen, dazu ihre Übersetzungen aus den Wörterbüchern (Teile
// wd.importObjects.* / wd.exportLists.*); nur, was die deutsche Erkennung (guessMapping) einem Feld zuordnet. Sprachen ohne
// eigene Übersetzung zeigen Englisch. Dazu die neutralen Zeiten-Köpfe der Betriebe außerhalb DE/AT/CH
// (src/winterdex/zeitenNeutral.ts → wd.zeitenNeutral.*, auch Deutsch) — Rundweg geprüft in tests/zeiten-neutral.test.mjs [7].
// Zweite Tabelle für ObjektDex: was nur dessen Import kennt (Ansprechpartner vor Ort, Breiten-/Längengrad, eigene Worte der
// Vorlage) — Rundweg geprüft in tests/objektlisten-rundweg.test.mjs.
//   node tools/i18n/spalten.mjs            → schreibt src/i18n/spalten-tabelle.ts
//   node tools/i18n/spalten.mjs --pruefen  → schreibt nichts, Ausgang 1, wenn die Tabelle nicht aktuell ist
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deutschLaden } from './lib.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const W = path.join(HIER, '..', '..');
const I18N = path.join(W, 'src/i18n');
const ZIEL = path.join(I18N, 'spalten-tabelle.ts');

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
globalThis.window = globalThis.window ?? { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };

const teile = readdirSync(path.join(I18N, 'de')).filter((f) => f.endsWith('.ts')).map((f) => f.replace(/\.ts$/, ''));
const DE = deutschLaden(teile.map((t) => path.join(I18N, 'de', `${t}.ts`)));
const lies = (s) =>
  Object.assign(
    {},
    ...teile.map((t) => {
      try {
        return JSON.parse(readFileSync(path.join(I18N, s, `${t}.json`), 'utf8'));
      } catch {
        return {};
      }
    }),
  );
const sprachen = readdirSync(I18N, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^[a-z]{2}$/.test(d.name) && d.name !== 'de')
  .map((d) => d.name)
  .sort();
// Erkennung NUR deutsch: die bisherige Tabelle leeren (sonst erkennt sie sich selbst)
const { SPALTEN_AUF_DEUTSCH } = await import(pathToFileURL(path.join(I18N, 'spalten-tabelle.ts')).href);
for (const k of Object.keys(SPALTEN_AUF_DEUTSCH)) delete SPALTEN_AUF_DEUTSCH[k];
const { guessMapping, TEMPLATE_HEADER, FIELDS } = await import(pathToFileURL(path.join(W, 'src/winterdex/importObjects.ts')).href);
const { propertySheets } = await import(pathToFileURL(path.join(W, 'src/winterdex/exportLists.ts')).href);
const { OD_FIELDS, VORLAGE_SPALTEN } = await import(pathToFileURL(path.join(W, 'src/objektdex/importObjekte.ts')).href);
const { guessFieldMapping } = await import(pathToFileURL(path.join(W, 'src/lib/tableImport.ts')).href);
const { kopfForm } = await import(pathToFileURL(path.join(I18N, 'spalten.ts')).href);

/** Feld, dem die deutsche Erkennung die Überschrift zuordnet (oder null) */
const feldVon = (kopf) => Object.keys(guessMapping([kopf]))[0] ?? null;

const EN = lies('en');
const tabelle = new Map(); // Form → { de, feld }
const streit = new Set();
const koepfe = new Set([...TEMPLATE_HEADER, ...propertySheets({}, [])[0].columns.map((c) => c.header), ...FIELDS.map((f) => f.label)]);
const quellen = Object.keys(DE).filter((k) => /^wd\.(importObjects|exportLists)\./.test(k) && koepfe.has(DE[k]));
let kopfZahl = 0;
for (const k of quellen) {
  const de = DE[k];
  const feld = feldVon(de);
  if (!feld) continue;
  kopfZahl++;
  for (const s of sprachen) {
    const t = lies(s)[k] ?? EN[k];
    if (typeof t !== 'string') continue;
    const f = kopfForm(t);
    if (!f || feldVon(t) === feld) continue; // erkennt die deutsche Erkennung schon richtig
    const da = tabelle.get(f);
    if (da && da.feld !== feld) streit.add(f);
    else if (!da) tabelle.set(f, { de, feld });
  }
}
// Neutrale Zeiten (17.12.2026, src/winterdex/zeitenNeutral.ts): Betriebe außerhalb DE/AT/CH bekommen in Vorlage und Export
// „Räumzeiten …“, „Service hours …“, „Hoitoajat …“ statt „Pflichtzeiten …“ — dieselbe Spalte, also derselbe deutsche Kopf.
// Paare (Original-Schlüssel → wd.zeitenNeutral.*) aus dem Quelltext; alle Sprachen samt Deutsch (was die deutsche
// Erkennung schon zuordnet, z. B. „Räumzeiten Mo–Fr“, bleibt dort).
const NEUTRAL = [...readFileSync(path.join(W, 'src/winterdex/zeitenNeutral.ts'), 'utf8').matchAll(/'(wd\.(?:importObjects|exportLists)\.[^']+)': \(\) => \$t\('(wd\.zeitenNeutral\.[^']+)'\)/g)].map((m) => [m[1], m[2]]);
if (NEUTRAL.length < 6) throw new Error(`zeitenNeutral.ts: nur ${NEUTRAL.length} Paare für Vorlage/Export gefunden`);
let neutralZahl = 0;
for (const [k, nk] of NEUTRAL) {
  const de = DE[k];
  const feld = koepfe.has(de) ? feldVon(de) : null;
  if (!feld) continue;
  for (const s of ['de', ...sprachen]) {
    const t = s === 'de' ? DE[nk] : (lies(s)[nk] ?? EN[nk]);
    if (typeof t !== 'string') throw new Error(`${nk} fehlt (${s})`);
    const f = kopfForm(t);
    if (!f || feldVon(t) === feld) continue; // erkennt die deutsche Erkennung schon richtig
    const da = tabelle.get(f);
    if (da && da.feld !== feld) streit.add(f);
    else if (!da) {
      tabelle.set(f, { de, feld });
      neutralZahl++;
    }
  }
}
// Übliche Spaltennamen je Sprache, die nicht wörtlich aus Vorlage/Export kommen (Listen aus anderen Programmen: „ZIP“,
// „City“, „Postnummer“, „Kod pocztowy“ …) — Import außerhalb DE/AT/CH, 16.12. Nur eindeutige Wörter; was die deutsche
// Erkennung schon einem Feld zuordnet, bleibt dort, Mehrdeutiges fällt weg (wie oben).
const ZUSATZ = {
  PLZ: ['ZIP', 'ZIP code', 'Postcode', 'Postal code', 'Post code', 'Postnummer', 'Postnr', 'Postinumero', 'Code postal', 'CAP', 'Irányítószám', 'Kod pocztowy', 'PSČ', 'Cod poștal', 'Пощенски код'],
  Ort: ['City', 'Town', 'Postort', 'Stad', 'Poststed', 'Kaupunki', 'Paikkakunta', 'Postitoimipaikka', 'Plaats', 'Woonplaats', 'Ville', 'Localité', 'Città', 'Comune', 'Località', 'Város', 'Település', 'Miasto', 'Miejscowość', 'Město', 'Obec', 'Oraș', 'Localitate', 'Град', 'Населено място'],
  Straße: ['Street', 'Street address', 'Address line 1', 'Address 1', 'Gatuadress', 'Gateadresse', 'Vejnavn', 'Gadenavn', 'Katuosoite', 'Straatnaam', 'Rue', 'Via', 'Utca', 'Ulica', 'Ulice', 'Strada', 'Stradă', 'Улица'],
  Hausnummer: ['House number', 'House no', 'Husnummer', 'Husnr', 'Talonnumero', 'Huisnummer', 'Numero civico', 'Házszám', 'Nr domu', 'Numer domu', 'Číslo popisné', 'Číslo domu'],
  Adresse: ['Address', 'Full address', 'Adress', 'Osoite', 'Adres', 'Indirizzo', 'Cím', 'Adresa', 'Adresă', 'Адрес'],
  Name: ['Property name', 'Object name', 'Site name', 'Object', 'Objet', 'Objektnamn', 'Kohde', 'Obiekt', 'Obiect', 'Обект', 'Nazwa', 'Název', 'Denumire', 'Megnevezés', 'Nom'],
  Auftraggeber: ['Customer', 'Client', 'Asiakas', 'Klant', 'Ügyfél', 'Objednatel', 'Zleceniodawca', 'Klient', 'Клиент', 'Kund'],
  Kontakt: ['Contact', 'Contact person', 'Yhteyshenkilö', 'Contactpersoon', 'Personne de contact', 'Referente', 'Kapcsolattartó', 'Osoba kontaktowa', 'Kontaktní osoba', 'Persoană de contact', 'Лице за контакт'],
  Telefon: ['Phone', 'Telephone', 'Phone number', 'Mobile', 'Puhelin', 'Puhelinnumero', 'Telefoon', 'Téléphone', 'Telefono', 'Telefonszám', 'Numer telefonu', 'Телефон'],
  'E-Mail': ['Email address', 'E-post', 'Sähköposti', 'Courriel', 'Имейл'],
  Notizen: ['Notes', 'Comments', 'Remarks', 'Anmärkningar', 'Merknader', 'Bemærkninger', 'Huomautukset', 'Opmerkingen', 'Remarques', 'Megjegyzés', 'Uwagi', 'Poznámka', 'Observații', 'Бележки'],
};
let zusatzZahl = 0;
for (const [de, woerter] of Object.entries(ZUSATZ)) {
  const feld = feldVon(de);
  if (!feld) throw new Error(`ZUSATZ: „${de}“ erkennt die deutsche Erkennung nicht`);
  for (const w of woerter) {
    const f = kopfForm(w);
    const deutsch = feldVon(w);
    if (!f || deutsch === feld) continue; // erkennt die deutsche Erkennung schon richtig
    if (deutsch) throw new Error(`ZUSATZ: „${w}“ ordnet die deutsche Erkennung ${deutsch} zu, nicht ${feld}`);
    const da = tabelle.get(f);
    if (da && da.feld !== feld) streit.add(f);
    else if (!da) {
      tabelle.set(f, { de, feld });
      zusatzZahl++;
    }
  }
}
for (const f of streit) tabelle.delete(f);
// ObjektDex: Köpfe der eigenen Vorlage und die Koordinaten der WinterDex-Objektliste. Nur, was die Tabelle oben nicht schon auf
// dasselbe Feld führt (der WinterDex-Import kennt weder Koordinaten noch „vor Ort“).
const odFeld = (kopf) => Object.keys(guessFieldMapping(OD_FIELDS, [kopf]))[0] ?? null;
const odTabelle = new Map();
const odQuellen = Object.keys(DE).filter((k) => (/^od\.importObjekte\./.test(k) && VORLAGE_SPALTEN.includes(DE[k])) || /^wd\.exportLists\.(breitengrad|laengengrad)$/.test(k));
for (const k of odQuellen) {
  const feld = odFeld(DE[k]);
  if (!feld) throw new Error(`ObjektDex-Import kennt „${DE[k]}“ nicht`);
  for (const s of sprachen) {
    const t = lies(s)[k] ?? EN[k];
    const f = kopfForm(t);
    if (odFeld(tabelle.get(f)?.de ?? t) === feld) continue;
    const da = odTabelle.get(f);
    if (da && da.feld !== feld) throw new Error(`ObjektDex: „${t}“ steht für zwei Spalten`);
    odTabelle.set(f, { de: DE[k], feld });
  }
}
const zeilen = (m) => [...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([f, { de }]) => `  ${JSON.stringify(f)}: ${JSON.stringify(de)},\n`).join('');
const text =
  `// ERZEUGT von tools/i18n/spalten.mjs — NICHT VON HAND ÄNDERN.\n` +
  `// Spaltenkopf (Vergleichsform kopfForm, alle Sprachen) → deutscher Spaltenkopf; ${kopfZahl} deutsche Überschriften, ${sprachen.length} Sprachen.\n` +
  `export const SPALTEN_AUF_DEUTSCH: Readonly<Record<string, string>> = {\n` +
  zeilen(tabelle) +
  `};\n` +
  `/** Nur für den Import in ObjektDex: Ansprechpartner vor Ort, Koordinaten, eigene Worte der Vorlage */\n` +
  `export const SPALTEN_OBJEKTDEX: Readonly<Record<string, string>> = {\n` +
  zeilen(odTabelle) +
  `};\n`;
if (process.argv.includes('--pruefen')) {
  const alt = readFileSync(ZIEL, 'utf8').replace(/\r\n/g, '\n');
  console.log(alt === text ? 'spalten-tabelle.ts aktuell' : 'spalten-tabelle.ts VERALTET — node tools/i18n/spalten.mjs');
  process.exit(alt === text ? 0 : 1);
}
writeFileSync(ZIEL, text);
console.log(`${tabelle.size} Spaltenköpfe, ${odTabelle.size} nur für ObjektDex (${kopfZahl} deutsche, ${sprachen.length} Sprachen, ${neutralZahl} neutrale Zeiten, ${zusatzZahl} übliche dazu)${streit.size ? `; mehrdeutig, weggelassen: ${[...streit].join(', ')}` : ''}`);
