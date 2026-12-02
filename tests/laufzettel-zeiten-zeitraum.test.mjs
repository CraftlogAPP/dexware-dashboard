// Laufzettel — „Zeiten je Auftrag“ (data.timeJobs, Prüfbericht 02.12.2026 Fund 6): laufende/pausierte Aufträge zählen nur
// im Zeitraum, in dem sie begonnen haben — vorher standen sie in JEDER späteren Woche/jedem Monat und doppelt in Summen
// und Lohn-CSV.   Aufruf:  node tests/laufzettel-zeiten-zeitraum.test.mjs
process.env.TZ = 'Europe/Vienna';
const { check, ende, lade, fakeClient } = await import('./q-helfer.mjs');
const D = await lade('src/pinndex/data.ts');
const iso = (y, mo, d, h = 0) => new Date(y, mo - 1, d, h).toISOString();
const tabellen = {
  job: [
    { id: 'alt-pausiert', org_id: 'o1', status: 'paused', started_at: iso(2026, 11, 10, 8), finished_at: null, deleted_at: null },
    { id: 'laeuft', org_id: 'o1', status: 'running', started_at: iso(2026, 12, 1, 8), finished_at: null, deleted_at: null },
    { id: 'fertig', org_id: 'o1', status: 'done', started_at: iso(2026, 12, 2, 8), finished_at: iso(2026, 12, 2, 10), deleted_at: null },
    { id: 'naechste', org_id: 'o1', status: 'running', started_at: iso(2026, 12, 8, 8), finished_at: null, deleted_at: null },
  ],
};
const data = D.supabaseData(fakeClient(tabellen), 'o1');
// der Speicher-Client kennt kein range() (liefert jede Seite gleich) — daher je Auftrag einmal zählen
const ids = (l) => [...new Set(l.map((j) => j.id))].sort().join();
const woche = ids(await data.timeJobs(new Date(2026, 10, 30), new Date(2026, 11, 7)));
check('KW 49: nur „läuft“ (seit Di) + „fertig“ — der pausierte vom 10.11. nicht', woche === 'fertig,laeuft', woche);
const kw46 = ids(await data.timeJobs(new Date(2026, 10, 9), new Date(2026, 10, 16)));
check('KW 46: der pausierte steht in der Woche, in der er begonnen hat', kw46 === 'alt-pausiert', kw46);
const dez = ids(await data.timeJobs(new Date(2026, 11, 1), new Date(2027, 0, 1)));
check('Dezember: alle drei, der pausierte vom November nicht', dez === 'fertig,laeuft,naechste', dez);
ende();
