// Gerätelisten in anderen Sprachen einlesen (PrüfDex und die acht Prüf-Apps, 24.12.2026): Die Apps gibt es in 14 Sprachen, die
// Listen der Betriebe also auch. Überschriften, Auswahl-Werte, „ja/nein“ und der Status eines Orts werden auf Deutsch gelesen,
// bevor die Erkennung (lib/tableImport.ts, importUnits.ts, pruefdex/importDevices.ts) sie sieht. Was sie auf Deutsch schon
// kennt, bleibt, wie es ist. Wörter: importWorte.ts. Test: tests/import-sprachen.test.mjs.
import { kopfAufDeutsch, kopfForm } from '../i18n/spalten.ts';
import { guessFieldMapping, yesNo, type ImportField } from '../lib/tableImport';
import { AUSGESONDERT, JA, KOEPFE_JE_APP, NEIN, ORT_AKTIV, ORT_PAUSIERT, UEBLICHE_KOEPFE, WERTE_JE_APP } from './importWorte';

/** „Length (m)“ → „Length“: Zusätze in Klammern stehen mal da und mal nicht */
const ohneKlammer = (s: string) => s.replace(/\([^()]*\)/g, ' ');

/** „N° de série“, „Numéro série“, „No. série“ → „nr serie“: Füllwörter zählen nicht, „Nummer“ hat viele Kürzel */
const FUELLWORT = new Set(['de', 'du', 'des', 'd', 'la', 'le', 'les', 'l', 'di', 'del', 'della', 'dell', 'of', 'the', 'van']);
const NUMMER = new Set(['n', 'no', 'nr', 'nº', 'num', 'number', 'numero', 'nummer', 'numer', 'cislo', 'c', 'szam', 'numar', 'номер', '№']);
const kern = (s: string) => {
  const k = ohneKlammer(s)
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .split(/[^\p{L}0-9№º]+/u)
    .filter((w) => w && !FUELLWORT.has(w))
    .map((w) => (NUMMER.has(w) ? 'nr' : w))
    .join(' ');
  // „Nr.“ allein ist oft nur die laufende Nummer der Liste
  return k === 'nr' ? '' : k;
};

/**
 * Wörter → Ziele. Gesucht wird erst das ganze Wort, dann ohne Klammer-Zusatz, dann ohne Füllwörter. Mehrere Ziele („Client“: Kunde
 * oder Auftraggeber) kommen nur mit `mehrere` zurück, sonst zählt ungenau nur, was eindeutig ist.
 */
function verzeichnis(paare: Iterable<readonly [string, string]>, mehrere = false): (s: string) => readonly string[] {
  const stufen = [(s: string) => kopfForm(s), (s: string) => kopfForm(ohneKlammer(s)), kern].map((form) => ({ form, ziele: new Map<string, string[]>() }));
  for (const [wort, ziel] of paare)
    for (const { form, ziele } of stufen) {
      const k = form(wort);
      if (!k) continue;
      const da = ziele.get(k);
      if (!da) ziele.set(k, [ziel]);
      else if (!da.includes(ziel)) da.push(ziel);
    }
  return (s) => {
    const alle = stufen.map(({ form, ziele }) => ziele.get(form(s)) ?? []);
    // „Capacité (kg)“ ist die Füllmenge, „Capacité“ die Tragfähigkeit: bei mehreren Bedeutungen alle anbieten, die genaue zuerst
    if (mehrere) return alle.flat();
    return alle[0].length ? alle[0].slice(0, 1) : (alle.find((da) => da.length === 1) ?? []);
  };
}

/** Übliche Überschriften haben mitunter zwei Bedeutungen — die App nimmt die, die sie kennt */
const ueblich = verzeichnis([...Object.entries(UEBLICHE_KOEPFE).flatMap(([de, w]) => w.map((x) => [x, de] as const)), ...AUSGESONDERT.map((x) => [x, 'Ausgesondert'] as const)], true);

/** Deutsche Überschriften, die in einer anderen Sprache etwas anderes heißen: „Charge“ ist auf Deutsch eine Losnummer, auf Französisch die Füllung */
const DEUTSCH = new Set(['charge']);

/** Überschrift → deutsche Überschrift, die das Feld der App erkennt; unbekannt oder schon deutsch: unverändert. */
export function kopfLeser(appId: string, fields: readonly ImportField[]): (ueberschrift: string) => string {
  const kennt = (h: string | undefined): h is string => !!h && Object.keys(guessFieldMapping(fields, [h])).length > 0;
  const eigene = verzeichnis(
    Object.entries(KOEPFE_JE_APP[appId] ?? {}).flatMap(([key, w]) => {
      const feld = fields.find((f) => f.key === key.replace('?', ''));
      const kopf = key.endsWith('?') ? feld?.weak?.[0] : feld?.exact[0];
      return kopf ? w.map((x) => [x, kopf] as const) : [];
    }),
  );
  const gemerkt = new Map<string, string>();
  return (h) => {
    const da = gemerkt.get(h);
    if (da !== undefined) return da;
    const kandidaten = kennt(h) || DEUTSCH.has(kopfForm(h)) ? [] : [...eigene(h), ...ueblich(h), kopfAufDeutsch(h), kopfAufDeutsch(ohneKlammer(h))];
    const deutsch = kandidaten.find(kennt) ?? h;
    gemerkt.set(h, deutsch);
    return deutsch;
  };
}

/** Spalte „Status“ (Stato, Stan, Tila …)? Dort steht oft das Prüfergebnis oder „da“ für vorhanden, nicht „ausgesondert: ja“. */
const STATUS = new Set(['Status', 'Zustand', 'État', 'Tila', 'Kunto', 'Toestand', 'Tillstånd', 'Tilstand', ...(UEBLICHE_KOEPFE.Status ?? [])].map(kopfForm));
export const istStatus = (ueberschrift: string): boolean => STATUS.has(kopfForm(ueberschrift));
/** finnisch „ausgesondert“ und „durchgefallen“ in einem */
const DURCHGEFALLEN = new Set(['hylätty'].map(kopfForm));

/** Zelle eines Auswahlfelds → deutscher Wert. `weg`/`status`: Schlüssel der Spalten „ausgesondert“ und „Status“ (des Orts). */
export function wertLeser(appId: string, { weg, status }: { weg: string; status?: string }): (key: string, zelle: string, ueberschrift?: string) => string {
  const je = new Map(Object.entries(WERTE_JE_APP[appId] ?? {}).map(([key, o]) => [key, verzeichnis(Object.entries(o).flatMap(([de, w]) => w.map((x) => [x, de] as const)))]));
  const wegWorte = [...AUSGESONDERT, ...(KOEPFE_JE_APP[appId]?.[weg] ?? [])];
  const antwort = verzeichnis([...JA.map((x) => [x, 'ja'] as const), ...NEIN.map((x) => [x, 'nein'] as const), ...wegWorte.map((x) => [x, 'ausgesondert'] as const)]);
  const antwortStatus = verzeichnis(wegWorte.filter((x) => !DURCHGEFALLEN.has(kopfForm(x))).map((x) => [x, 'ausgesondert'] as const));
  const ort = verzeichnis([...[...ORT_AKTIV, ...JA].map((x) => [x, 'aktiv'] as const), ...[...ORT_PAUSIERT, ...NEIN].map((x) => [x, 'pausiert'] as const)]);
  return (key, zelle, ueberschrift = '') => {
    if (!zelle) return zelle;
    if (key === weg) return yesNo(zelle) === null ? ((istStatus(ueberschrift) ? antwortStatus : antwort)(zelle)[0] ?? zelle) : zelle;
    if (key === status) return ort(zelle)[0] ?? zelle;
    return je.get(key)?.(zelle)[0] ?? zelle;
  };
}
