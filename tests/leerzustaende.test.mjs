// Leerzustände mit Weg (C1 #6): leere Orts-Listen der 8 Prüf-Apps nennen Inhaber und Verwaltern den Knopf (und den
// Import), Mitarbeitern, wer anlegt (seit 12.12.2026 auch die Verwalter); die Übersicht sagt „Nichts fällig“, statt
// den Block wortlos wegzulassen; PrüfDex-Kunden und SchutzDex-Listen nennen den Weg (Unterweisungen + Nachweise
// entstehen in der App).
//   Aufruf:  node tests/leerzustaende.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const ORTE = {
  'leiterdex/pages/Sites.tsx': ['Standorte', '＋ Standort anlegen', 'Leitern importieren'],
  'feuerdex/pages/Sites.tsx': ['Standorte', '＋ Standort anlegen', 'Feuerlöscher importieren'],
  'gurtdex/pages/Sites.tsx': ['Standorte', '＋ Standort anlegen', 'PSA-Artikel importieren'],
  'hebedex/pages/Sites.tsx': ['Standorte', '＋ Standort anlegen', 'Teile importieren'],
  'toredex/pages/Sites.tsx': ['Objekte', '＋ Objekt anlegen', 'Tore importieren'],
  'geruestdex/pages/Sites.tsx': ['Baustellen', '＋ Baustelle anlegen', 'Baustellen importieren'],
  'regaldex/pages/Warehouses.tsx': ['Lager', '＋ Lager anlegen', 'Lager importieren'],
  'spieldex/pages/Playgrounds.tsx': ['Spielplätze', '＋ Spielplatz anlegen', 'Spielplätze importieren'],
};
for (const [f, [plural, knopf, imp]] of Object.entries(ORTE)) {
  const q = quelle(`src/${f}`);
  const leer = q.match(/<OrteLeer [^>]*\/>/)?.[0] ?? '';
  check(`${f}: Leerzustand mit Weg`, leer.includes(`plural="${plural}"`) && leer.includes('verwaltet={verwaltet}') && leer.includes('kannImport={canImport}'), leer);
  // Knopf- und Importtext im Leerzustand = echte Knöpfe der Seite (sonst sucht der Nutzer einen Knopf, den es nicht gibt)
  check(`${f}: genannte Knöpfe gibt es wirklich`, leer.includes(`knopf="${knopf}"`) && leer.includes(`importKnopf="${imp}"`) && q.split(knopf).length >= 3 && q.split(imp).length >= 3);
  check(`${f}: alter Kurztext weg`, !/card empty">Noch keine \S+ angelegt\.</.test(q));
}
for (const app of ['leiterdex', 'feuerdex', 'gurtdex', 'hebedex', 'toredex', 'geruestdex', 'regaldex', 'spieldex']) {
  const q = quelle(`src/${app}/pages/Overview.tsx`);
  // GerüstDex (Frist 30 Tage) und SpielDex (operative Kontrolle) schauen nur 14 Tage voraus, HebeDex in Rumänien (monatlich) 15:
  // „in den nächsten 30 Tagen“ wäre dort falsch
  const tage = ['geruestdex', 'spieldex', 'hebedex'].includes(app) ? ' tage={due.soonDays}' : '';
  check(`${app}: „Nichts fällig“ statt verschwundenem Block`, q.includes(`{due.list.length === 0 && due.total > 0 && <NichtsFaellig${tage} />}`));
}
const leer = quelle('src/pruefen/Leer.tsx');
check('Mitarbeiter: „legen der Inhaber und die Verwalter an“', leer.includes('legen der Inhaber und die Verwalter an — in der {appName}-App oder hier im Dashboard.') && !leer.includes('isOwner'));
check('Nichts fällig nennt die 30-Tage-Grenze aus due.ts', leer.includes('NichtsFaellig({ tage = DUE_SOON_DAYS }') && leer.includes('in den nächsten {tage} Tagen'));
{
  const PX = await lade('src/lib/pruefExport.ts');
  const org = { id: 'o', name: 'Muster', land: 'DE' };
  for (const [app, soll] of [['geruestdex', 14], ['spieldex', 14], ['leiterdex', 30], ['regaldex', 30], ['toredex', 30], ['feuerdex', 30], ['gurtdex', 30], ['hebedex', 30]]) {
    const spec = (await lade(`src/${app}/exportLists.ts`))[`${app.toUpperCase()}_EXPORT`];
    const tage = PX.dueOverview(spec, { org, sites: [], units: [], inspections: [], openDefects: [] }).soonDays;
    check(`${app}: „bald fällig“ schaut ${soll} Tage voraus`, tage === soll, tage);
  }
  for (const [app, land, soll] of [['geruestdex', 'GB', 3], ['hebedex', 'RO', 15], ['hebedex', 'GB', 30], ['toredex', 'FR', 30]]) {
    const spec = (await lade(`src/${app}/exportLists.ts`))[`${app.toUpperCase()}_EXPORT`];
    const tage = PX.dueOverview(spec, { org: { ...org, land }, sites: [], units: [], inspections: [], openDefects: [] }).soonDays;
    check(`${app} ${land}: „bald fällig“ schaut ${soll} Tage voraus`, tage === soll, tage);
  }
}
check('PrüfDex-Kunden: Weg', quelle('src/pruefdex/pages/Customers.tsx').includes('Noch keine Kunden. Leg oben mit „＋ Kunde anlegen“ den ersten an'));
check('SchutzDex-Unterweisungen: Leerzustand nennt Browser + App', quelle('src/schutzdex/pages/Briefings.tsx').includes('Du erstellst sie oben mit „Neue Unterweisung (KI)“ oder in der SchutzDex-App'));
const comp = quelle('src/schutzdex/pages/Completions.tsx');
check('SchutzDex-Nachweise: mit Filter eigener Text, ohne Filter der Weg', comp.includes("'Für diesen Mitarbeiter gibt es noch keine Nachweise.'") && comp.includes('Ein Nachweis entsteht, wenn ein Mitarbeiter eine Unterweisung'));
check('SchutzDex-Mitarbeiter: Weg', quelle('src/schutzdex/pages/Members.tsx').includes('Leg oben mit „＋ Mitarbeiter anlegen“ den ersten an'));
ende();
