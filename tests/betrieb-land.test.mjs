// Team → „Betrieb bearbeiten“: Ein Betrieb außerhalb von DE, AT und CH findet sein eigenes Land in der Auswahl.
// Vorher fehlte es, der Browser zeigte dann den ersten Eintrag („Deutschland“).
//   Nur erfundene Daten, kein Netz.   Aufruf:  node tests/betrieb-land.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const K = await lade('src/i18n/index.ts');
const { landName, landWahl } = await lade('src/lib/landName.ts');
const DACH = [{ value: 'DE', label: 'Deutschland' }, { value: 'AT', label: 'Österreich' }, { value: 'CH', label: 'Schweiz' }];
const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const land of ['DE', 'AT', 'CH']) check(`${land}: Auswahl unverändert`, gleich(landWahl(DACH, land), DACH), landWahl(DACH, land));
check('ohne Land: Auswahl unverändert', gleich(landWahl(DACH, ''), DACH));
check('Italien steht als viertes dabei, mit seinem Code', gleich(landWahl(DACH, 'IT'), [...DACH, { value: 'IT', label: 'Italien' }]), landWahl(DACH, 'IT'));
globalThis.__dexwareWb = { pl: {}, fr: {}, en: {} }; // im Browser lädt die Seite das Wörterbuch, hier reicht ein leeres
check('Name in der Sprache der Seite', K.inSprache('pl', () => landName('IT')) === 'Włochy' && K.inSprache('fr', () => landName('PL')) === 'Pologne' && K.inSprache('en', () => landName('GB')) === 'United Kingdom');
check('unbekannter Wert: der Wert selbst', landName('X1') === 'X1' && landName('Italien') === 'Italien', [landName('X1'), landName('Italien')]);
const team = quelle('src/components/TeamPage.tsx');
check('„Betrieb bearbeiten“ nimmt diese Auswahl', /options: landWahl\(\[[^\]]*\], orgCtx\.org\.land\)/.test(team));
ende();
