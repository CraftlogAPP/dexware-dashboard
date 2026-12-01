// SchutzDex „Zuweisungen“ (Entscheid Alex/Team-Lead 01.12.2026): Die App nutzt Zuweisungen nicht. Betriebe OHNE Bestand
// sehen den Menüpunkt nicht mehr, Übersicht/Mitarbeiter/Unterweisungen verweisen nicht darauf; Betriebe MIT Bestand
// behalten ihn (ehrlich als Büro-Planung beschriftet). Nichts wird gelöscht, keine Server-Änderung.
//   Aufruf:  node tests/schutzdex-zuweisungen.test.mjs   (Speicher-Nachbau, kein Server)
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const API = await lade('src/schutzdex/api.ts');
check('ohne Bestand → Menüpunkt aus', API.zuweisungenZeigen(0) === false);
check('mit Bestand → Menüpunkt da', API.zuweisungenZeigen(3) === true);
check('Zahl nicht feststellbar → Menüpunkt da (nie Zugang zu Daten nehmen)', API.zuweisungenZeigen(null) === true);
const leer = fakeClient({ assignment: [] });
const voll = fakeClient({ assignment: [{ id: 'a1', member_id: 'm1' }, { id: 'a2', member_id: 'm2' }] });
check('Zählen: leer = 0', (await API.countAssignments(leer)) === 0);
check('Zählen: Bestand = 2', (await API.countAssignments(voll)) === 2);
check('Zählen je Mitarbeiter', (await API.countAssignments(voll, { memberId: 'm1' })) === 1);
const kaputt = { from: () => ({ select: () => Promise.resolve({ count: null, error: { message: 'x' } }) }) };
check('Fehler → null (Menüpunkt bleibt)', (await API.countAssignments(kaputt)) === null);

const area = quelle('src/schutzdex/SchutzdexArea.tsx');
check('Menü: Zuweisungen nur bei Bestand', /\{!zuweisungen\.loading && zuweisungenZeigen\(zuweisungen\.data\) && \(\s*<NavLink to=\{`\$\{base\}\/zuweisungen`\}/.test(area));
check('Seite bleibt erreichbar (Route vorhanden)', area.includes('<Route path="zuweisungen" element={<Assignments />} />'));
const ov = quelle('src/schutzdex/pages/Overview.tsx');
check('Übersicht verlinkt nicht auf Zuweisungen', !/to="zuweisungen"|Alle Zuweisungen/.test(ov));
const mb = quelle('src/schutzdex/pages/Members.tsx');
check('Mitarbeiter: keine Zuweisungs-Spalte, Rückfrage nur bei Bestand', !mb.includes('Offene Zuweisungen') && /\$\{zuw \? '; ihre Zuweisungen werden entfernt' : ''\}/.test(mb));
const br = quelle('src/schutzdex/pages/Briefings.tsx');
check('Unterweisungen: Spalte „Zuweisungen“ nur bei Bestand', /const mitZuweisungen = assignments\.length > 0;/.test(br) && /\{mitZuweisungen && <th>Zuweisungen<\/th>\}/.test(br));
ende();
