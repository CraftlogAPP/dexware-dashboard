// SchutzDex im Büro (Qualitätsrunde 01.12.2026): Übersicht und Mitarbeiterliste rechnen den Unterweisungs-Stand wie die
// App — jede Unterweisung für jeden aktiven Mitarbeiter, fällig ein Jahr nach dem letzten BESTANDENEN Nachweis. Vorher
// zählten Zuweisungen (Tabelle assignment), die die App nicht nutzt → Büro „nichts überfällig“, App „abgelaufen“.
//   Aufruf:  node tests/schutzdex-stand.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const S = await lade('src/schutzdex/bueroStand.ts');
const now = new Date(2026, 11, 1, 10, 0, 0);
const tageVor = (n) => new Date(now.getTime() - n * 86400000).toISOString();
const members = [
  { id: 'a', aktiv: true },
  { id: 'b', aktiv: true },
  { id: 'c', aktiv: false },
  { id: 'd', aktiv: true },
];
const briefings = [{ id: 'X' }, { id: 'Y' }];
const completions = [
  { member_id: 'a', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(400) }, // abgelaufen
  { member_id: 'a', briefing_id: 'Y', check_passed: false, abgeschlossen_am: tageVor(5) }, // durchgefallen zählt nicht
  { member_id: 'b', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(345) }, // bald fällig
  { member_id: 'b', briefing_id: 'Y', check_passed: true, abgeschlossen_am: tageVor(10) },
  { member_id: 'c', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(900) }, // inaktiv → zählt nicht
  { member_id: 'd', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(20) },
  { member_id: 'd', briefing_id: 'Y', check_passed: true, abgeschlossen_am: tageVor(30) },
];
const st = S.bueroStand(members, briefings, completions, now);
check('a: abgelaufen (X vor 400 Tagen, Y nur durchgefallen)', st.jeMitarbeiter.get('a').state === 'expired');
check('b: bald fällig', st.jeMitarbeiter.get('b').state === 'soon');
check('d: alles aktuell', st.jeMitarbeiter.get('d').state === 'ok');
check('inaktiver Mitarbeiter zählt nicht', !st.jeMitarbeiter.has('c'));
check('1 Mitarbeiter mit abgelaufener Unterweisung', st.mitarbeiterAbgelaufen === 1);
check('abgelaufene Paare: genau a×X', st.abgelaufen.length === 1 && st.abgelaufen[0].memberId === 'a' && st.abgelaufen[0].briefingId === 'X');
check('bald fällig: genau b×X', st.bald.length === 1 && st.bald[0].memberId === 'b');
check('noch nie bestanden: a×Y', st.nochNie === 1);
const ohne = S.bueroStand(members, [], completions, now);
check('ohne Unterweisungen: nichts fällig, Stand „none“', ohne.abgelaufen.length === 0 && ohne.jeMitarbeiter.get('a').state === 'none');

const ov = quelle('src/schutzdex/pages/Overview.tsx');
const mb = quelle('src/schutzdex/pages/Members.tsx');
check('Übersicht rechnet mit bueroStand, nicht mehr mit Zuweisungen', ov.includes('bueroStand(members, briefings, allCompletions)') && !ov.includes('isOverdue') && !ov.includes('fetchAssignments'));
check('Übersicht lädt alle Nachweise (nicht nur 10) für den Stand', /fetchCompletions\(client\),/.test(ov));
check('Mitarbeiterliste zeigt den Stand wie die App', mb.includes('bueroStand(members, briefings, completions)') && mb.includes('memberStatusBadge(st)') && !mb.includes('Offene Zuweisungen'));

ende();
