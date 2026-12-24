// SchutzDex im Büro (Qualitätsrunde 01.12.2026): Übersicht und Mitarbeiterliste rechnen den Unterweisungs-Stand wie die
// App — jede Unterweisung für jeden aktiven Mitarbeiter, fällig ein Jahr nach dem jüngsten Nachweis; zuletzt nicht bestanden = offen. Vorher
// zählten Zuweisungen (Tabelle assignment), die die App nicht nutzt → Büro „nichts überfällig“, App „abgelaufen“.
//   Aufruf:  node tests/schutzdex-stand.test.mjs
import { registerHooks } from 'node:module';
import { check, ende, lade, quelle } from './q-helfer.mjs';

const S = await lade('src/schutzdex/bueroStand.ts');
const now = new Date(2026, 11, 1, 10, 0, 0);
const tageVor = (n) => new Date(now.getTime() - n * 86400000).toISOString();
const members = [
  { id: 'a', aktiv: true },
  { id: 'b', aktiv: true },
  { id: 'c', aktiv: false },
  { id: 'd', aktiv: true },
  { id: 'e', aktiv: true },
  { id: 'f', aktiv: true },
];
const briefings = [{ id: 'X' }, { id: 'Y' }];
const completions = [
  { member_id: 'a', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(400) }, // abgelaufen
  { member_id: 'a', briefing_id: 'Y', check_passed: false, abgeschlossen_am: tageVor(5) }, // durchgefallen
  { member_id: 'b', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(345) }, // bald fällig
  { member_id: 'b', briefing_id: 'Y', check_passed: true, abgeschlossen_am: tageVor(10) },
  { member_id: 'c', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(900) }, // inaktiv → zählt nicht
  { member_id: 'd', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(20) },
  { member_id: 'd', briefing_id: 'Y', check_passed: true, abgeschlossen_am: tageVor(30) },
  { member_id: 'd', briefing_id: 'Y', check_passed: false, abgeschlossen_am: tageVor(31) }, // danach bestanden → erledigt
  { member_id: 'e', briefing_id: 'X', check_passed: true, abgeschlossen_am: tageVor(60) },
  { member_id: 'e', briefing_id: 'X', check_passed: false, abgeschlossen_am: tageVor(8) }, // bestanden, später durchgefallen → offen
  { member_id: 'e', briefing_id: 'Y', check_passed: true, abgeschlossen_am: tageVor(60) },
];
const st = S.bueroStand(members, briefings, completions, now);
check('a: abgelaufen (X vor 400 Tagen, Y nur durchgefallen)', st.jeMitarbeiter.get('a').state === 'expired');
check('b: bald fällig', st.jeMitarbeiter.get('b').state === 'soon');
check('d: alles aktuell', st.jeMitarbeiter.get('d').state === 'ok');
check('inaktiver Mitarbeiter zählt nicht', !st.jeMitarbeiter.has('c'));
check('1 Mitarbeiter mit abgelaufener Unterweisung', st.mitarbeiterAbgelaufen === 1);
check('abgelaufene Paare: genau a×X', st.abgelaufen.length === 1 && st.abgelaufen[0].memberId === 'a' && st.abgelaufen[0].briefingId === 'X');
check('bald fällig: genau b×X', st.bald.length === 1 && st.bald[0].memberId === 'b');
check('noch nie gemacht: f×X und f×Y', st.nochNie === 2 && st.jeMitarbeiter.get('f').state === 'partial');
check('e: früher bestanden, zuletzt durchgefallen → nicht bestanden, nicht „Unterwiesen ✓“', st.jeMitarbeiter.get('e').state === 'failed');
check('zuletzt durchgefallen: e×X vor a×Y (am längsten offen zuerst), bei 2 Mitarbeitern; d hat danach bestanden', JSON.stringify(st.durchgefallen.map((z) => z.memberId + z.briefingId)) === '["eX","aY"]' && st.mitarbeiterDurchgefallen === 2);
const ohne = S.bueroStand(members, [], completions, now);
check('ohne Unterweisungen: nichts fällig, Stand „none“', ohne.abgelaufen.length === 0 && ohne.jeMitarbeiter.get('a').state === 'none');

// ---- Excel-Liste: dieselbe Regel
const X = await lade('src/schutzdex/exportLists.ts');
const blaetter = X.briefingSheets({
  org: { name: 'Muster GmbH' },
  members: members.map((m) => ({ ...m, name: m.id, taetigkeit: null })),
  briefings: briefings.map((b) => ({ ...b, titel: b.id, created_at: '2025-01-01' })),
  completions: completions.map((c, i) => ({ ...c, id: String(i), briefing_version: 1, check_score: c.check_passed ? 100 : 30, signed_name: c.member_id, device_info: null, entry_hash: null })),
  assignments: [{ id: 'z', member_id: 'e', briefing_id: 'X', faellig_am: null, status: 'erledigt', wiederholung: 'jaehrlich' }],
  now,
});
const blatt = (n) => blaetter.find((b) => b.name === n);
const wert = (z) => (z && typeof z === 'object' && 'v' in z ? z.v : z);
const zeile = (n, f) => blatt(n).rows.find((r) => f(r.map(wert)))?.map(wert);
check('Excel Übersicht: e „1 nicht bestanden · 1 von 2 …“, Zelle X mit Tag des Versuchs', zeile('Übersicht', (r) => r[0] === 'e')?.[2] === '1 nicht bestanden · 1 von 2 Unterweisungen aktuell' && zeile('Übersicht', (r) => r[0] === 'e')[3] === 'nicht bestanden am 23.11.2026 — bitte wiederholen', zeile('Übersicht', (r) => r[0] === 'e'));
check('Excel Zu unterweisen: überfällig, nicht bestanden, noch nicht unterwiesen, bald fällig', JSON.stringify(blatt('Zu unterweisen').rows.map((r) => wert(r[0]) + wert(r[2]) + ' ' + wert(r[3]))) === JSON.stringify(['aX überfällig', 'eX nicht bestanden', 'aY nicht bestanden', 'fX noch nicht unterwiesen', 'fY noch nicht unterwiesen', 'bX bald fällig']), blatt('Zu unterweisen').rows.map((r) => r.map(wert)));
check('… e×X ohne Fälligkeitstag, „Zuletzt bestanden“ bleibt stehen (auch bei Zuweisungen)', zeile('Zu unterweisen', (r) => r[0] === 'e')[4] === null && zeile('Zu unterweisen', (r) => r[0] === 'e')[6] === tageVor(60) && zeile('Zuweisungen', (r) => r[0] === 'e')[5] === tageVor(60));
check('Excel Nachweise: der ältere bestandene Nachweis e×X nennt keine nächste Fälligkeit mehr, d×Y schon', blatt('Nachweise').rows.filter((r) => r[2] === 'e' && r[3] === 'X').every((r) => r[7] === null) && blatt('Nachweise').rows.some((r) => r[2] === 'd' && r[3] === 'Y' && r[7]));
check('Excel Info: „Nicht bestanden“ 2, „Alles aktuell“ 2 von 5', wert(zeile('Info', (r) => r[0] === 'Nicht bestanden')?.[1]) === 2 && zeile('Info', (r) => r[0] === 'Alles aktuell')[1] === '2 von 5 aktiven Mitarbeitern', blatt('Info').rows.map((r) => r.map(wert)).slice(5, 13));

check('Excel Hinweis ohne „rechtssicher“', X.EXPORT_NOTE.endsWith('als Nachweis dienen die unterschriebenen Nachweise in SchutzDex.') && !/rechtssicher/i.test(quelle('src/schutzdex/exportLists.ts')), X.EXPORT_NOTE);

// ---- „Vor Ort“: Stand einer Unterweisung
// stand.ts lädt auch Oberfläche (.tsx) mit, die Node nicht lesen kann → leerer Ersatz, briefingStand braucht sie nicht
registerHooks({
  resolve: (spec, ctx, next) =>
    /components\/ui$|\.\/context$/.test(spec)
      ? { url: 'data:text/javascript,export const useAsync=0,useLiveRefresh=0,usePendingSync=0,useSd=0;', shortCircuit: true }
      : next(spec, ctx),
});
const { briefingStand } = await lade('src/schutzdex/vorOrt/stand.ts');
const { letzterNachweisJePaar } = await lade('src/schutzdex/vorOrt/due.ts');
const heute = Date.now();
const nachweis = (m, ok, tage) => ({ member_id: m, briefing_id: 'X', check_passed: ok, abgeschlossen_am: new Date(heute - tage * 86400000).toISOString() });
const nur = briefingStand('X', [{ id: 'd' }, { id: 'e' }], letzterNachweisJePaar([nachweis('d', true, 20), nachweis('e', true, 60), nachweis('e', false, 8)]));
check('Vor Ort: „1 von 2 Mitarbeitern aktuell · 1 nicht bestanden“, rot, Schild „Nicht bestanden“', nur.tone === 'red' && nur.badge === 'Nicht bestanden' && nur.label === '1 von 2 Mitarbeitern aktuell · 1 nicht bestanden', nur);
check('Vor Ort: abgelaufen geht beim Schild vor', briefingStand('X', [{ id: 'd' }, { id: 'e' }], letzterNachweisJePaar([nachweis('d', true, 500), nachweis('e', false, 8)])).badge === 'Überfällig');

const ov = quelle('src/schutzdex/pages/Overview.tsx');
const mb = quelle('src/schutzdex/pages/Members.tsx');
check('Übersicht rechnet mit bueroStand, nicht mehr mit Zuweisungen', ov.includes('bueroStand(members, briefings, allCompletions)') && !ov.includes('isOverdue') && !ov.includes('fetchAssignments'));
check('Übersicht: nicht bestandene in der Liste vor „bald fällig“ und als eigene Kachel', ov.includes('[...stand.abgelaufen, ...stand.durchgefallen, ...stand.bald]') && ov.includes('stand.mitarbeiterDurchgefallen > 0 && ('));
check('nirgends mehr nur der letzte bestandene Nachweis', ['bueroStand.ts', 'exportLists.ts', 'vorOrt/due.ts', 'vorOrt/stand.ts', 'vorOrt/Listen.tsx', 'vorOrt/Durchfuehren.tsx'].every((f) => !quelle('src/schutzdex/' + f).includes('lastPassedByPair')));
check('Übersicht lädt alle Nachweise (nicht nur 10) für den Stand', /fetchCompletions\(client\),/.test(ov));
check('Mitarbeiterliste zeigt den Stand wie die App', mb.includes('bueroStand(members, briefings, completions)') && mb.includes('memberStatusBadge(st)') && !mb.includes('Offene Zuweisungen'));

ende();
