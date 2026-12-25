// Laufzettel-Web — Funde 2, 3, 4, 5, 7 aus dem Prüfbericht 02.12.2026 (Gegenstück zur App):
//   2  Monteur sieht Aufträge, bei denen er Helfer ist (Übersicht, Pinnwand-Tagesansicht)
//   3  Mitglieder/Rolle werden laufend neu geladen; ein Update, das RLS still verwirft, meldet sich als Fehler
//   4  Server-Meldungen (englische Codes) kommen auf Deutsch an
//   5  Zeiten nicht lesbar (Rechte weg) → Bereich zeigt die bisherige Ansicht, die Übersicht fällt nicht aus
//   7  Bearbeiten schreibt nur geänderte Felder (überschreibt keine Zuweisung aus der App)
//   Aufruf:  node tests/laufzettel-web-funde.test.mjs
process.env.TZ = 'Europe/Vienna';
const { check, ende, lade, quelle, fakeClient } = await import('./q-helfer.mjs');
const L = await lade('src/pinndex/logic.ts');
const D = await lade('src/pinndex/data.ts');

const job = (p = {}) => ({
  id: 'j1', org_id: 'o1', title: 'Therme tauschen', customer_id: 'c1', customer_name: 'Familie Maier', customer_phone: null, address: 'Hauptstraße 5',
  note: null, scheduled_at: '2026-12-03T07:30:00+00:00', duration_min: 60, urgent: false, assignee_id: 'u-tom', helper_ids: ['u-jonas', 'u-lena'],
  status: 'new', seen_at: null, started_at: null, finished_at: null, work_seconds: 0, running_since: null, lat: 48.5, lng: 12.1, done_note: null, outcome: null,
  photos: [], result_photos: [], created_by: 'u-chef', created_at: '2026-12-01T08:00:00Z', updated_at: '2026-12-01T08:00:00Z', deleted_at: null, ...p,
});
const eingabe = (j) => ({
  title: j.title, customer_id: j.customer_id, customer_name: j.customer_name, customer_phone: j.customer_phone, address: j.address, note: j.note,
  scheduled_at: j.scheduled_at ? new Date(j.scheduled_at).toISOString() : null, duration_min: j.duration_min, urgent: j.urgent, assignee_id: j.assignee_id,
  helper_ids: [...(j.helper_ids ?? [])].reverse(), lat: j.lat, lng: j.lng,
});
const fehlerVon = async (f) => {
  try {
    await f();
    return '';
  } catch (e) {
    return e.message;
  }
};

// ---------- Fund 7: nur geänderte Felder ----------
{
  const alt = job();
  check('unverändert (Zeitstempel anders geschrieben, Helfer anders sortiert) → nichts', JSON.stringify(L.geaenderteFelder(alt, eingabe(alt))) === '{}', L.geaenderteFelder(alt, eingabe(alt)));
  const nurTitel = L.geaenderteFelder(alt, { ...eingabe(alt), title: 'Therme + Boiler tauschen' });
  check('nur Titel geändert → nur title (assignee_id bleibt draußen)', JSON.stringify(Object.keys(nurTitel)) === '["title"]');
  const neuTermin = L.geaenderteFelder(alt, { ...eingabe(alt), scheduled_at: new Date(2026, 11, 4, 8).toISOString() });
  check('Termin geändert → nur scheduled_at', JSON.stringify(Object.keys(neuTermin)) === '["scheduled_at"]');
  check('Termin entfernt → scheduled_at null', L.geaenderteFelder(alt, { ...eingabe(alt), scheduled_at: null }).scheduled_at === null);
  check('Helfer entfernt → helper_ids', JSON.stringify(L.geaenderteFelder(alt, { ...eingabe(alt), helper_ids: ['u-lena'] })) === '{"helper_ids":["u-lena"]}');

  // Server-Weg: In der App wurde inzwischen an Lena übergeben; das Web ändert nur den Titel → Lena bleibt
  const tabellen = { job: [job({ assignee_id: 'u-lena' })] };
  const sb = fakeClient(tabellen);
  const data = D.supabaseData(sb, 'o1');
  await data.saveJob(nurTitel, 'j1');
  const upd = sb.calls.filter((c) => c.aktion === 'update');
  check('Update enthält nur den Titel', upd.length === 1 && JSON.stringify(Object.keys(upd[0].nutzlast)) === '["title"]', upd.map((u) => u.nutzlast));
  check('Zuweisung aus der App bleibt erhalten', tabellen.job[0].assignee_id === 'u-lena' && tabellen.job[0].title === 'Therme + Boiler tauschen');
  const vorher = sb.calls.length;
  const zurueck = await data.saveJob({}, 'j1');
  check('nichts geändert → kein Update, Karte kommt zurück', !sb.calls.slice(vorher).some((c) => c.aktion === 'update') && zurueck?.id === 'j1');
}

// ---------- Fund 3: still verworfene Updates melden sich ----------
{
  const tabellen = { job: [job()], org: [{ id: 'o1', name: 'Betrieb', allow_open_pool: false }], customer: [{ id: 'c1', org_id: 'o1', deleted_at: null }] };
  const sb = fakeClient(tabellen, { darfSchreiben: () => false }); // wie RLS nach Rollenwechsel zum Monteur
  const data = D.supabaseData(sb, 'o1');
  const m1 = await fehlerVon(() => data.moveJob('j1', { scheduled_at: '2026-12-04T07:00:00.000Z' }));
  check('Verschieben ohne Rechte → Fehler statt „erledigt“', m1.includes(L.NICHTS_GEAENDERT), m1);
  check('Löschen ohne Rechte → Fehler', (await fehlerVon(() => data.deleteJob('j1'))).includes(L.NICHTS_GEAENDERT));
  check('Pool-Schalter ohne Rechte → Fehler', (await fehlerVon(() => data.setOpenPool(true))).includes(L.NICHTS_GEAENDERT));
  check('Kunde löschen ohne Rechte → Fehler', (await fehlerVon(() => data.deleteCustomer('c1'))).includes(L.NICHTS_GEAENDERT));
  const m2 = await fehlerVon(() => data.saveJob({ title: 'x' }, 'j1'));
  check('Bearbeiten ohne Rechte (single ohne Treffer) → verständlich statt PGRST116', /nicht mehr da oder du darfst/.test(m2) && !/PGRST116|JSON object/.test(m2), m2);
  const ok = D.supabaseData(fakeClient({ job: [job()] }), 'o1');
  check('mit Rechten: Verschieben ohne Fehler', (await fehlerVon(() => ok.moveJob('j1', { scheduled_at: '2026-12-04T07:00:00.000Z' }))) === '');
  const ctx = quelle('src/pinndex/context.tsx');
  const area = quelle('src/pinndex/PinndexArea.tsx');
  check('Mitglieder werden laufend neu geladen (60 s + nach Änderungen)', ctx.includes('useLiveRefresh([members.refresh], 60000)') && /members\.refresh\(\);/.test(ctx));
  check('Rolle/Betrieb werden laufend neu geladen', area.includes('useLiveRefresh([ctx.refresh], 60000)'));
}

// ---------- Fund 4: Server-Meldungen auf Deutsch ----------
{
  const faelle = [
    ['transition not allowed: new -> done', /inzwischen geändert/],
    ['not your job', /nicht \(mehr\) dir zugewiesen/],
    ['job not found', /gibt es nicht mehr/],
    ['assignee not in team', /nicht \(mehr\) im Team/],
    ['only owners can manage the team', /nur der Chef/],
    ['only owners can create invites', /Team-Code sehen nur/],
    ['bad seconds', /168 Stunden/],
    ['office cannot start work', /Büro startet keine Arbeit/],
    ['assignee is office', /Büro-Mitglieder bekommen keine/],
  ];
  for (const [en, de] of faelle) check(`„${en}“ → Deutsch`, de.test(L.serverText({ message: en }) ?? ''), L.serverText({ message: en }));
  check('Nur-lesen-Platz (hint) → fester Satz', /Nur lesen/.test(L.serverText({ message: 'x', hint: 'platz_nur_lesen' }) ?? ''));
  check('Unbekanntes bleibt null (allgemeine Meldung)', L.serverText({ message: 'irgendwas' }) === null);
  const sb = fakeClient({}, { rpc: { job_set_status: () => ({ data: null, error: { message: 'transition not allowed: done -> running', code: 'P0001' } }), job_fix_time: () => ({ data: null, error: { message: 'bad seconds', code: 'P0001' } }) } });
  const data = D.supabaseData(sb, 'o1');
  const s1 = await fehlerVon(() => data.setStatus('j1', 'running'));
  check('setStatus: deutscher Satz, kein englischer Code', /inzwischen geändert/.test(s1) && !/transition/.test(s1), s1);
  const s2 = await fehlerVon(() => data.fixTime('j1', 999 * 3600, 'x'));
  check('fixTime: „bad seconds“ verständlich', /168 Stunden/.test(s2) && !/bad seconds/.test(s2), s2);
}

// ---------- Fund 5: Zeiten nicht lesbar ----------
{
  const sb = fakeClient({});
  sb.from = () => {
    const q = { select: () => q, eq: () => q, gte: () => q, lt: () => q, order: () => q, range: () => q, in: () => q, then: (res) => res({ data: null, error: { code: '42501', message: 'permission denied for table zeit' } }) };
    return q;
  };
  const data = D.supabaseData(sb, 'o1', { zeit: true });
  const z = await data.zeit(new Date(2026, 11, 1), new Date(2026, 11, 2));
  check('Leserecht auf zeit weg → null (bisherige Ansicht) statt Fehler', z === null, z);
  check('Übersicht: Fehler der Zeiten lässt die Startseite stehen und wird vermerkt', quelle('src/pinndex/pages/Overview.tsx').includes('data.zeit(addDays(today, -1), addDays(today, 1)).catch(() => ((zeitFehlt = true), null))'));
}

// ---------- Fund 2: Helfer-Aufträge beim Monteur ----------
{
  const ov = quelle('src/pinndex/pages/Overview.tsx');
  const bo = quelle('src/pinndex/pages/Board.tsx');
  check('Übersicht: Monteur-Zeile mit isMine (auch Helfer)', ov.includes("role === 'worker' ? isMine(j, m.user_id) : j.assignee_id === m.user_id"));
  check('Pinnwand-Tagesansicht: eigene Spalte mit isMine', bo.includes("role === 'worker' && lane.id === me.user_id ? isMine(j, me.user_id)"));
  check('isMine: Helfer zählt', L.isMine({ assignee_id: 'u-tom', helper_ids: ['u-jonas'] }, 'u-jonas') && !L.isMine({ assignee_id: 'u-tom', helper_ids: [] }, 'u-jonas'));
}

ende();
