// CraftDex im Dashboard (Qualitätsrunde 01.12.2026) — Speicher-Nachbau, kein Server:
//   Teil 1  Auftrag bearbeiten: Termin mit Uhrzeit, unveränderter Termin behält die Erinnerung (notificationId),
//           Status freiwillig wie in der App
//   Teil 2  Auftrag löschen leert den Inhalt wie die App (sync.ts softDeleteProjects + deletedRowData)
//   Aufruf:  node tests/craftdex-dashboard.test.mjs
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';
import { appOrdner } from './app-stand.mjs';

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
check('Frist-Feld mit Uhrzeit (App-Wort „Frist“)', /key: 'deadline', label: 'Frist', kind: 'datetime'/.test(dlg));
check('Status-Feld nicht Pflicht, Option „— kein Status —“', /key: 'status',[\s\S]{0,140}options: \[\s*\{ value: '', label: '— kein Status —' \}/.test(dlg) && !/key: 'status',[^}]*required: true/.test(dlg));
check('Neuer Auftrag ohne Status-Vorgabe (wie App)', dlg.includes("{ category: 'handwerk', status: '' }"));

console.log('Teil 1b — Angaben ändern wie in der App (24.12.2026)');
{
  const arbeit = { ...blob, category: 'arbeit', subcategory: 'buero', customer: { name: 'Fam. Huber', phone: '0664 1234567' } };
  const kopf = { title: 'Küche', category: 'arbeit', status: undefined, description: undefined, estimatedHours: 8, budget: null, customerName: 'Fam. Huber', deadlineMs: null };
  const nach = async (start, aend) => {
    const c = fakeClient({ projects: [{ id: 'p1', user_id: 'u1', deleted: false, data: structuredClone(start) }] });
    await API.updateProjectHead(c, 'p1', { ...kopf, ...aend });
    return c.tabellen.projects[0].data;
  };
  let d = await nach(arbeit, { customerName: undefined });
  check('Kunde geleert → Name weg, Telefon aus der App bleibt', d.customer && d.customer.name === undefined && d.customer.phone === '0664 1234567', d.customer);
  d = await nach({ ...arbeit, customer: { name: 'Fam. Huber' } }, { customerName: undefined });
  check('Kunde nur mit Name geleert → kein Kunde', d.customer === undefined, d.customer);
  d = await nach(arbeit, { estimatedHours: null });
  check('geschätzte Stunden geleert → 0 statt still der alte Wert', d.estimatedHours === 0);
  check('gleicher Bereich → Unterkategorie bleibt', d.subcategory === 'buero');
  d = await nach(arbeit, { category: 'handwerk' });
  check('anderer Bereich → Unterkategorie fällt weg', d.subcategory === undefined);
  check('Betrag: nur größer als 0, auf Cent', K.positiverBetrag(0) === null && K.positiverBetrag(-5) === null && K.positiverBetrag(null) === null && K.positiverBetrag(12.345) === 12.35 && K.positiverBetrag(0.001) === null);
  const T = await lade('src/craftdex/types.ts');
  check('Bereich wie in der App: „Arbeit · Büro“, alte Werte zu Handwerk, Unbekanntes zu Sonstiges', T.bereichText({ category: 'arbeit', subcategory: 'buero' }) === '💼 Arbeit · Büro' && T.bereichText({ category: 'sport', subcategory: 'reha' }) === '🏃 Sport' && T.bereichVon('holz') === 'handwerk' && T.bereichVon('garten') === 'sonstiges' && T.bereichVon(null) === 'sonstiges');
}

console.log('Teil 2 — Löschen leert den Inhalt');
const voll = { ...blob, customer: { name: 'Fam. Huber', phone: '0664 1234567', address: 'Hauptstraße 1' }, photoBase64: 'iVBORw0KGgo…', description: 'Küche' };
const sb2 = fakeClient({ projects: [{ id: 'p1', user_id: 'u1', deleted: false, data: voll }] });
await API.softDeleteProject(sb2, 'p1');
const z = sb2.tabellen.projects[0];
check('deleted = true', z.deleted === true);
check('keine Kundendaten mehr in der Cloud', !('customer' in z.data) && !JSON.stringify(z.data).includes('Huber'), z.data);
check('keine Fotos mehr in der Cloud', !('photoBase64' in z.data) && !('photoUri' in z.data));
check('gültiges leeres Projekt wie die App', z.data.title === '' && Array.isArray(z.data.steps) && z.data.category === 'sonstiges');
// Gleich wie die App-Funktion (falls das App-Repo daliegt)
try {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(`${appOrdner('CraftDex')}/src/storage/merge.ts`, 'utf8').replace(/\r\n/g, '\n');
  const koerper = (t) => /export function deletedRowData\(\): Record<string, unknown> \{([\s\S]*?)\n\}/.exec(t)?.[1].replace(/\s+/g, ' ').trim();
  check('deletedRowData wortgleich mit CraftDex/src/storage/merge.ts', koerper(app) && koerper(app) === koerper(quelle('src/craftdex/kopfRegeln.ts')));
} catch {
  console.log('  (App-Repo nicht gefunden — Vergleich übersprungen)');
}

ende();
