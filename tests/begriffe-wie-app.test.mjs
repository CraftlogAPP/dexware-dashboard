// Begriffe und Leerzustände wie in den Apps (Qualitätsrunde 01.12.2026): kein Fachjargon („additiv“, „Append-only“),
// „Behoben von“ freiwillig wie in der App, nicht aktive Orte heißen wie in der App („stillgelegt“, GerüstDex
// „abgeschlossen“), Leertext bei Standardfilter, „Vor Ort“ im Leertext der Übersicht, PDF-Namen gleich in Menü, Seite und
// Knopf, Abo-Seite mit echter Überschrift und Laufzeit in Worten, Team-Seite mit dem Wort der App.
//   Aufruf:  node tests/begriffe-wie-app.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { check, ende, lade, quelle } from './q-helfer.mjs';

const APPS = ['leiterdex', 'feuerdex', 'toredex', 'gurtdex', 'hebedex', 'geruestdex', 'regaldex', 'spieldex'];
const DEF = { regaldex: 'Damages' };
const LISTE = { regaldex: ['Warehouses', 'WarehouseDetail'], spieldex: ['Playgrounds', 'PlaygroundDetail'] };
for (const a of APPS) {
  const def = quelle(`src/${a}/pages/${DEF[a] ?? 'Defects'}.tsx`);
  const insp = quelle(`src/${a}/pages/Inspections.tsx`);
  check(`${a}: kein „additiv“/„Append-only“`, !/additiv|Append-only/.test(def + insp));
  check(`${a}: „Behoben von“ freiwillig wie in der App`, /\{ key: 'resolver_name', label: 'Behoben von', placeholder: 'Name fürs Protokoll' \}/.test(def));
  // „alles in Ordnung“ nur ohne Ort-Filter und nur, wenn auch die letzten Prüfungen keinen nie erfassten Mangel nennen (24.12.2026)
  check(`${a}: Leertext bei „Nur offene“ ohne Ort-Filter = „alles in Ordnung“, mit nie erfasstem Mangel nicht`,
    /const alles = status === 'open' && !\w+;/.test(def) &&
      /const nichtErfasst = !baseState\.data \|\| due\.neuZuPruefen\.some\(\(r\) => r\.ohneEintrag\);/.test(def) &&
      /alles && !nichtErfasst \? 'Keine offenen (Mängel|Schäden) — alles in Ordnung\.' : alles \? 'Keine offenen (Mängel|Schäden) erfasst\.'/.test(def));
  for (const p of LISTE[a] ?? ['Sites', 'SiteDetail']) {
    check(`${a}/${p}: nicht aktiv heißt wie in der App`, new RegExp(`inaktiv="${a === 'geruestdex' ? 'abgeschlossen' : 'stillgelegt'}"`).test(quelle(`src/${a}/pages/${p}.tsx`)));
  }
  check(`${a}: Übersicht-Leertext nennt „Vor Ort“`, quelle(`src/${a}/pages/Overview.tsx`).includes('in der App oder unter „Vor Ort“ prüft'));
}
check('WinterDex-Einsätze ohne „Append-only“', !quelle('src/winterdex/pages/Operations.tsx').includes('Append-only'));
check('ToreDex/GurtDex: Menü „Prüfbericht-PDF“ wie Seite und App', ['toredex/ToredexArea.tsx', 'gurtdex/GurtdexArea.tsx'].every((f) => quelle(`src/${f}`).includes('/> Prüfbericht-PDF</NavLink>')));
check('ToreDex-Bericht heißt wie in der App „Prüfbericht Tore & Türen“', quelle('src/toredex/report.ts').includes('<h1>Prüfbericht Tore &amp; Türen</h1>'));
check('HebeDex: Knopf „Prüfbuch erstellen“ wie Menü/Überschrift', quelle('src/hebedex/pages/Report.tsx').includes('Prüfbuch erstellen'));

const ui = quelle('src/components/ui.tsx');
check('StatusBadge: Standard bleibt „pausiert“ (WinterDex u. a.)', /inaktiv = 'pausiert'/.test(ui));

const ABO = await lade('src/lib/abo.ts');
check('Laufzeit: …_yearly → Jahresabo', ABO.periodLabel('normal', 'craftdex_pro_yearly') === 'Jahresabo');
check('Laufzeit: …:monthly → Monatsabo', ABO.periodLabel('normal', 'leiterdex_pro:monthly') === 'Monatsabo');
check('Laufzeit: Testphase bleibt', ABO.periodLabel('trial', 'x_yearly') === 'Testphase');
check('Laufzeit: unbekannt → Abo', ABO.periodLabel('normal', 'x') === 'Abo' && ABO.periodLabel(null) === 'Abo');
const abo = quelle('src/components/AboPage.tsx');
check('Abo-Seite: echte Überschrift (h1) wie alle Seiten', abo.includes('<h1>Abo &amp; Tarif</h1>'));
const team = quelle('src/components/TeamPage.tsx');
check('Team-Seite: „<Prüfer|Mitarbeiter> einladen“ auch beim Einmal-Code', !team.includes('<h2>Mitarbeiter einladen</h2>') && team.includes('„Team beitreten“'));
ende();
