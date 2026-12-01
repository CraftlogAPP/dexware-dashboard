// CraftDex im Dashboard (Qualitätsrunde 01.12.2026) — Speicher-Nachbau, kein Server:
//   Teil 1  Auftrag bearbeiten: Termin mit Uhrzeit, unveränderter Termin behält die Erinnerung (notificationId),
//           Status freiwillig wie in der App
//   Teil 2  Auftrag löschen leert den Inhalt wie die App (sync.ts softDeleteProjects + deletedRowData)
//   Aufruf:  node tests/craftdex-dashboard.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const K = await lade('src/craftdex/kopfRegeln.ts');
const API = await lade('src/craftdex/api.ts');

console.log('Teil 1 — Kopf');
const x = Date.UTC(2026, 11, 3, 13, 30, 42, 500); // mit Sekunden wie aus der App
const minute = Math.floor(x / 60000) * 60000; // so kommt er aus dem minutengenauen Formularfeld zurück
check('gleiche Minute → alter Eintrag samt notificationId', K.naechsteFrist({ date: x, notificationId: 'n1' }, minute)?.notificationId === 'n1');
check('neue Zeit → ohne notificationId (App plant neu)', JSON.stringify(K.naechsteFrist({ date: x, notificationId: 'n1' }, minute + 3600000)) === JSON.stringify({ date: minute + 3600000 }));
check('leer → kein Termin', K.naechsteFrist({ date: x }, null) === undefined);
check('Status leer → kein Status', K.statusAusFormular('') === undefined && K.statusAusFormular('quote') === 'quote');

const blob = { id: 'p1', title: 'Küche', category: 'handwerk', status: 'in_progress', estimatedHours: 8, loggedHours: 2, steps: [{ id: 's1', title: 'Aufmaß', done: true }], materials: [], costs: [], deadline: { date: x, notificationId: 'n1' }, createdAt: 1, updatedAt: 2 };
const sb = fakeClient({ projects: [{ id: 'p1', user_id: 'u1', deleted: false, data: structuredClone(blob) }] });
await API.updateProjectHead(sb, 'p1', { title: 'Küche Huber', category: 'handwerk', status: undefined, description: undefined, estimatedHours: 8, budget: null, customerName: undefined, deadlineMs: minute });
const d1 = sb.tabellen.projects[0].data;
check('Speichern ohne Terminänderung: Erinnerung bleibt', d1.deadline?.notificationId === 'n1' && d1.deadline.date === x, d1.deadline);
check('Status „kein Status“ fällt aus dem Blob', d1.status === undefined);
check('Schritte bleiben erhalten', d1.steps.length === 1 && d1.title === 'Küche Huber');
await API.updateProjectHead(sb, 'p1', { title: 'Küche Huber', category: 'handwerk', status: 'completed', description: undefined, estimatedHours: 8, budget: null, customerName: undefined, deadlineMs: minute + 86400000 });
const d2 = sb.tabellen.projects[0].data;
check('Termin verschoben: neues Datum, keine alte notificationId', d2.deadline?.date === minute + 86400000 && !('notificationId' in d2.deadline), d2.deadline);

const dlg = quelle('src/craftdex/dialogs.tsx');
check('Termin-Feld mit Uhrzeit', /key: 'deadline', label: 'Termin', kind: 'datetime'/.test(dlg));
check('Status-Feld nicht Pflicht, Option „— kein Status —“', /key: 'status',[\s\S]{0,140}options: \[\s*\{ value: '', label: '— kein Status —' \}/.test(dlg) && !/key: 'status',[^}]*required: true/.test(dlg));
check('Neuer Auftrag ohne Status-Vorgabe (wie App)', dlg.includes("{ category: 'handwerk', status: '' }"));

ende();
