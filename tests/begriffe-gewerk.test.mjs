// Begriffe wie in den Apps (Entscheid Team-Lead 01.12.2026: App-Wörter gewinnen) — CraftDex: Projekte / Frist / Bereich
// statt Aufträge / Termin / Kategorie; KfzDex: Prüf-Historie / Mitglied statt UVV-Historie / Mitarbeiter.
// Nur sichtbare Texte; die Adresse /app/craftdex/auftraege bleibt (Lesezeichen).
//   Aufruf:  node tests/begriffe-gewerk.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { check, ende, WURZEL } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

function dateien(ordner) {
  return readdirSync(ordner).flatMap((n) => {
    const p = path.join(ordner, n);
    return statSync(p).isDirectory() ? dateien(p) : /\.(tsx?|mjs)$/.test(n) ? [p] : [];
  });
}
/** Zeilen ohne Kommentare */
const sichtbar = (f) => readFileSync(f, 'utf8').replace(/\r\n/g, '\n').split('\n').filter((z) => !/^\s*(\/\/|\*|\/\*)/.test(z)).join('\n');

const craft = dateien(path.join(WURZEL, 'src/craftdex')).map(sichtbar).join('\n');
for (const [alt, neu] of [[/Auftr[äa]g/, 'Projekt'], [/\bTermin/, 'Frist'], [/Kategorie/, 'Bereich']]) {
  const treffer = craft.split('\n').filter((z) => alt.test(z) && !/auftraege/.test(z.replace(alt, '')));
  check(`CraftDex: kein „${alt.source}“ mehr sichtbar (App: „${neu}“)`, treffer.length === 0, treffer.slice(0, 3).join(' | '));
}
check('CraftDex: Menü „Projekte“, Adresse bleibt /auftraege', /to=\{`\$\{base\}\/auftraege`\}><Hammer className="i" aria-hidden \/> Projekte<\/NavLink>/.test(craft));
const appDe = `${appOrdner('CraftDex')}/src/i18n/locales/de.ts`;
if (existsSync(appDe)) {
  const de = readFileSync(appDe, 'utf8');
  check('CraftDex-App nennt sie so: Projekte / Frist / Bereich', /projects: 'Projekte'/.test(de) && /deadline: 'Frist'/.test(de) && /area: 'Bereich'/.test(de));
}

check('Startseite: CraftDex-Kachel spricht von Projekten wie Landing und App', /tagline: 'Projekt-Tagebuch für Handwerk: Schritte, Fotos, Material & Stunden'/.test(readFileSync(path.join(WURZEL, 'src/apps/registry.ts'), 'utf8')));

const kfz = dateien(path.join(WURZEL, 'src/kfzdex')).map(sichtbar).join('\n');
check('KfzDex: „Prüf-Historie“ statt „UVV-Historie“', !kfz.includes('UVV-Historie') && kfz.includes('<h2>Prüf-Historie</h2>'));
check('KfzDex: „Mitglied“ statt „Mitarbeiter“', !/'Mitarbeiter'|>Mitarbeiter</.test(kfz) && kfz.includes("'Inhaber' : 'Mitglied'"));
const appKfz = `${appOrdner('KfzDex')}/App.tsx`;
if (existsSync(appKfz)) {
  // Seit 1.1.24 (mehrere Sprachen) steht der Titel im Wörterbuch der App
  const woerter = path.join(path.dirname(appKfz), 'src/i18n/de/app.ts');
  const quelltext = readFileSync(appKfz, 'utf8');
  check(
    'KfzDex-App nennt den Verlauf „Prüf-Historie“',
    quelltext.includes("options={{ title: 'Prüf-Historie' }}") ||
      (quelltext.includes("options={{ title: t('app.pruefHistorie') }}") && existsSync(woerter) && /'app\.pruefHistorie': 'Prüf-Historie',/.test(readFileSync(woerter, 'utf8'))),
  );
}
ende();
