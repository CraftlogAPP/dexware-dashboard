// Texte der Gewerk-Bereiche (Qualitätsrunde 01.12.2026): Leerzustände und Hinweise sagen, was wirklich geht —
// kein „Cloud-Sync aktivieren“ (gibt es in den Apps nicht, Abgleich läuft mit der Anmeldung), kein „lege sie in der App
// an“ neben einem Anlegen-Knopf, kein „nur in der App“ seit „Vor Ort“, kein Fachjargon.
//   Aufruf:  node tests/gewerk-texte.test.mjs
import { check, ende, quelle } from './q-helfer.mjs';

const seiten = [
  'src/craftdex/pages/Overview.tsx', 'src/tourdex/pages/Overview.tsx', 'src/tourdex/pages/Vehicles.tsx', 'src/tourdex/pages/Places.tsx',
  'src/tourdex/pages/TripDetail.tsx', 'src/tourdex/pages/Report.tsx', 'src/dokudex/pages/Projects.tsx', 'src/kfzdex/pages/Drivers.tsx',
  'src/kfzdex/pages/Vehicles.tsx', 'src/kfzdex/pages/Overview.tsx', 'src/schutzdex/pages/Assignments.tsx', 'src/schutzdex/pages/Completions.tsx',
  'src/schutzdex/pages/Members.tsx', 'src/schutzdex/pages/Overview.tsx',
];
const verboten = [
  [/Cloud-Sync/, '„Cloud-Sync“ (gibt es in den Apps nicht)'],
  [/Lege sie in der KfzDex-App an/, 'Verweis auf die App neben dem Anlegen-Knopf'],
  [/nur in der App/, '„nur in der App“ (es gibt „Vor Ort“)'],
  [/append-only|Datensätze im Betrieb/, 'Fachjargon'],
  [/setzt die\s+App beim Besuch|setzt die App beim Besuch/, 'falsches Versprechen (Koordinaten setzt man in der App von Hand)'],
  [/Kein GPS-Pfad gespeichert/, 'irreführend (die App speichert nie einen Pfad)'],
  [/vorher in der App bestätigen/, 'Bestätigen geht auch im Dashboard'],
  [/in der Cloud\.</, '„… in der Cloud.“ als Leertext'],
];
for (const f of seiten) {
  const q = quelle(f);
  const treffer = verboten.filter(([re]) => re.test(q)).map(([, w]) => w);
  check(`${f.replace('src/', '')}: keine veralteten/irreführenden Texte`, treffer.length === 0, treffer.join('; '));
}
check('TourDex-Orte: 0/0 heißt „noch keine“ Koordinaten', /p\.latitude === 0 && p\.longitude === 0/.test(quelle('src/tourdex/pages/Places.tsx')));
ende();
