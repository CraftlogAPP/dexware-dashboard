// Wartungsvertrag im Betriebsportal (24.12.2026): „nicht geladen“ ist nicht dasselbe wie „nicht hinterlegt“.
// Vorher öffnete sich das Formular auch dann, wenn die Firmendaten oder die eigenen Prüfpunkte gerade nicht luden. Ein
// Kleinunternehmer druckte so einen Vertrag mit Umsatzsteuer, ein Betrieb mit eigenen Prüfpunkten den Standard-Umfang.
//   [1] Server antwortet: das Formular rechnet mit den Firmendaten des Betriebs
//   [2] eine Abfrage scheitert: „Erneut versuchen“, kein Formular
//   [3] Server antwortet, der Betrieb hat noch nichts hinterlegt: Formular mit den Vorgaben des Landes, wie bisher
// Die Seite wird wirklich dargestellt (vite), nur useAsync und useInst sind ersetzt; die Abfragen laufen durch dieselben
// Dateien wie im Portal (geld/api.ts, pruefpunkte/data.ts) gegen einen nachgebauten Server.
//   Aufruf:  node tests/wartungsvertrag-ladefehler.test.mjs
import { createElement as el } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';
import { check, ende, fakeClient, lade, WURZEL } from './q-helfer.mjs';

const { supabaseGeld } = await lade('src/installateurdex/geld/api.ts');
const { supabasePruefpunkte } = await lade('src/installateurdex/pruefpunkte/data.ts');

const vite = await createServer({
  root: WURZEL,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  plugins: [
    {
      name: 'pruefstand',
      enforce: 'pre',
      resolveId(id, von) {
        if (!von?.endsWith('/vertrag/Wartungsvertrag.tsx')) return undefined;
        if (id === '../../components/ui') return '\0pruef-ui';
        if (id === '../context') return '\0pruef-kontext';
        return undefined;
      },
      load(id) {
        if (id === '\0pruef-ui') return "export { LoadGuard, useUnsavedGuard } from '/src/components/ui.tsx';\nexport const useAsync = (fn) => globalThis.__pruefLaden(fn);";
        if (id === '\0pruef-kontext') return 'export const useInst = () => globalThis.__pruefBetrieb;';
        return undefined;
      },
    },
  ],
});
const { Wartungsvertrag } = await vite.ssrLoadModule('/src/installateurdex/vertrag/Wartungsvertrag.tsx');

const ANLAGE = {
  id: 'a1', org_id: 'o', site_id: 's1', name: 'Therme Keller', kind: 'gas', manufacturer: null, model: null, serial_no: null, interval_months: 12,
  contract: false, contract_price: 100, location: null, retired: false, is_demo: false,
};

/** Abfrage, die ohne Verbindung endet: supabase-js wirft dann nicht, sondern liefert den Fehler in der Antwort. */
function ohneNetz() {
  const b = { select: () => b, eq: () => b, maybeSingle: () => b, then: (res) => res({ data: null, error: { message: 'TypeError: Failed to fetch' } }) };
  return b;
}

/** Stellt die Seite dar: erst die Ladefunktion holen, dann laufen lassen, dann mit dem Ergebnis zeichnen. scheitert = Spalte der Abfrage. */
async function seite({ profil = null, pruefpunkte = null, land = 'DE', scheitert = '' }) {
  const server = fakeClient({ org: [{ id: 'o', name: 'Heizung Muster', land, invoice_profile: profil, checklists: pruefpunkte }] });
  const client = { ...server, from: (t) => ({ select: (spalten) => (scheitert && spalten.includes(scheitert) ? ohneNetz() : server.from(t).select(spalten)) }) };
  globalThis.__pruefBetrieb = {
    base: '',
    isOwner: true,
    org: { id: 'o', name: 'Heizung Muster', land, maintenance_prices: {}, brand_color: null, logo_url: null },
    data: { site: async () => ({ id: 's1', name: 'Haus Muster', operator_name: null, address: 'Weg 1', customer_email: null }), assets: async () => [ANLAGE] },
    ext: { geld: supabaseGeld(client), pruefpunkte: supabasePruefpunkte(client), auswertung: {} },
  };
  const stand = { data: null, loading: true, error: null, reload() {}, refresh() {} };
  let laden = null;
  globalThis.__pruefLaden = (fn) => {
    laden = fn;
    return stand;
  };
  const zeichnen = () =>
    renderToStaticMarkup(el(MemoryRouter, { initialEntries: ['/kunden/s1/vertrag'] }, el(Routes, null, el(Route, { path: '/kunden/:id/vertrag', element: el(Wartungsvertrag) }))))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ');
  zeichnen();
  // wie useAsync: Ergebnis oder Meldung
  try {
    stand.data = await laden();
  } catch (e) {
    stand.error = e instanceof Error ? e.message : String(e);
  }
  stand.loading = false;
  return zeichnen();
}

const formular = (t) => t.includes('Zusammenfassung und Druck');
const summe = (t) => /Gesamt je Jahr: ([\d.,]+)\s€( inkl\. USt)?/.exec(t)?.slice(1).join('') ?? '';
const punkte = (t) => Number(/· (\d+) Prüfpunkte/.exec(t)?.[1] ?? NaN);

const KLEIN = { legalName: 'Muster e. U.', kleinunternehmer: true };
const EIGENE = { service: { gas: { add: ['Kaminzug prüfen'] } } };

console.log('[1] Server antwortet');
const klein = await seite({ profil: KLEIN, pruefpunkte: EIGENE });
check('Kleinunternehmer: 100,00 € ohne Umsatzsteuer', formular(klein) && summe(klein) === '100,00', summe(klein));
const satz7 = await seite({ profil: { vatRate: 7 } });
check('eigener Steuersatz 7 % gilt', summe(satz7) === '107,00 inkl. USt', summe(satz7));

console.log('[2] Eine Abfrage scheitert');
const ohneFirma = await seite({ profil: KLEIN, pruefpunkte: EIGENE, scheitert: 'invoice_profile' });
check('Firmendaten nicht geladen: kein Formular, keine Summe', !formular(ohneFirma) && summe(ohneFirma) === '', summe(ohneFirma));
check('… sondern Meldung und „Erneut versuchen“', ohneFirma.includes('Rechnungsdaten konnten nicht geladen werden') && ohneFirma.includes('Erneut versuchen'), ohneFirma);
const ohnePunkte = await seite({ profil: KLEIN, pruefpunkte: EIGENE, scheitert: 'checklists' });
check('eigene Prüfpunkte nicht geladen: kein Formular', !formular(ohnePunkte), punkte(ohnePunkte));
check('… sondern Meldung und „Erneut versuchen“', ohnePunkte.includes('Prüfpunkte konnten nicht geladen werden') && ohnePunkte.includes('Erneut versuchen'), ohnePunkte);

console.log('[3] Server antwortet, der Betrieb hat noch nichts hinterlegt');
const neuDE = await seite({});
check('Deutschland: Formular mit 19 %', formular(neuDE) && summe(neuDE) === '119,00 inkl. USt', summe(neuDE));
const neuAT = await seite({ land: 'AT' });
check('Österreich: Formular mit 20 %', formular(neuAT) && summe(neuAT) === '120,00 inkl. USt', summe(neuAT));
check('Standard-Prüfpunkte, der eigene kommt nur mit Eintrag dazu', punkte(neuDE) > 0 && punkte(klein) === punkte(neuDE) + 1, [punkte(neuDE), punkte(klein)]);
check('fehlende Firmendaten werden im Vertrag abgefragt', neuDE.includes('Deine Firmendaten'));

await vite.close();
ende();
