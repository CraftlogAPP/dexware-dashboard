// Laufzettel — Arbeitszeit aus dem Web (Prüfbericht 02.12.2026):
//   Fund 1: Startet/pausiert/beendet jemand im Web einen EIGENEN Auftrag, stempelt das Web die Arbeitszeit wie die App
//           (zeit/stempeln.ts = App zeitNachAuftrag + stempelPlan, RPC zeit_speichern). Fremde Aufträge stempeln nichts.
//   Aufruf:  node tests/laufzettel-zeit-web.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
process.env.TZ = 'Europe/Vienna';

const { check, ende, lade, quelle, fakeClient } = await import('./q-helfer.mjs');
const S = await lade('src/pinndex/zeit/stempeln.ts');
const D = await lade('src/pinndex/data.ts');

const T = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const iso = (ms) => new Date(ms).toISOString();
let n = 0;
const neueId = () => `z${++n}`;
const block = (p) => ({
  id: `b${++n}`,
  org_id: 'o1',
  user_id: 'u-tom',
  user_name: 'Tom',
  art: 'fahrt',
  job_id: null,
  kunde: null,
  beginn: iso(T(2026, 12, 2, 7)),
  ende: null,
  nachgetragen: false,
  notiz: null,
  korrigiert_von: null,
  korrigiert_name: null,
  korrigiert_am: null,
  korrektur_grund: null,
  nachgereicht_am: null,
  gestrichen_am: null,
  gestrichen_von: null,
  gestrichen_name: null,
  gestrichen_grund: null,
  created_at: iso(T(2026, 12, 2, 7)),
  updated_at: iso(T(2026, 12, 2, 7)),
  ...p,
});
const ICH = { userId: 'u-tom', name: 'Tom', orgId: 'o1', buero: false };
const ORG = { id: 'o1', zeit_an: true, seat_limit: 5, seat_override: null };
const TOM = { user_id: 'u-tom', display_name: 'Tom Berger', role: 'worker', active: true };
const JOB = { id: 'j1', title: 'Therme tauschen', customer_name: 'Familie Maier', address: 'Hauptstraße 5', assignee_id: 'u-tom', helper_ids: [] };

/** Datenquelle im Speicher: zeit() wie RLS „eigene“, zeitSpeichern = Upsert je ID (wie zeit_speichern) */
function speicher(start = []) {
  const bloecke = [...start];
  const calls = { zeit: 0, speichern: [] };
  return {
    bloecke,
    calls,
    async zeit(from, to, userId) {
      calls.zeit += 1;
      return bloecke.filter((b) => (!userId || b.user_id === userId) && Date.parse(b.beginn) >= from.getTime() && Date.parse(b.beginn) < to.getTime());
    },
    async zeitSpeichern(blocks) {
      calls.speichern.push(blocks.map((b) => ({ ...b })));
      for (const b of blocks) {
        const i = bloecke.findIndex((x) => x.id === b.id);
        if (i >= 0) bloecke[i] = { ...b };
        else bloecke.push({ ...b });
      }
    },
  };
}

// ---------- stempelPlan (wörtlich wie die App) ----------
{
  const t = T(2026, 12, 2, 9, 0);
  const p1 = S.stempelPlan([], ICH, { typ: 'auftrag', jobId: 'j1', kunde: 'Familie Maier' }, t, neueId);
  check('kein Tag offen → Auftrag startet den Tag (ein Block beim Kunden)', p1.length === 1 && p1[0].art === 'auftrag' && p1[0].job_id === 'j1' && p1[0].beginn === iso(t) && p1[0].ende === null);
  const fahrt = block({ art: 'fahrt', beginn: iso(T(2026, 12, 2, 7)) });
  const p2 = S.stempelPlan([fahrt], ICH, { typ: 'auftrag', jobId: 'j1', kunde: 'X' }, t, neueId);
  check('Fahrt läuft → Fahrt endet 09:00, Kundenzeit beginnt 09:00', p2.length === 2 && p2[0].id === fahrt.id && p2[0].ende === iso(t) && p2[1].art === 'auftrag' && p2[1].beginn === iso(t));
  const kunde = block({ art: 'auftrag', job_id: 'j1', beginn: iso(T(2026, 12, 2, 9)) });
  check('gleicher Auftrag läuft schon → nichts doppelt', S.stempelPlan([kunde], ICH, { typ: 'auftrag', jobId: 'j1', kunde: 'X' }, t + 60_000, neueId).length === 0);
  const t2 = T(2026, 12, 2, 11, 30);
  const p3 = S.stempelPlan([kunde], ICH, { typ: 'auftragEnde', jobId: 'j1' }, t2, neueId);
  check('Fertig/Unterbrechen → Kundenzeit endet, weiter mit Fahrt & Sonstiges', p3.length === 2 && p3[0].ende === iso(t2) && p3[1].art === 'fahrt' && p3[1].beginn === iso(t2));
  check('Büro: ohne Auftrag heißt es „Arbeit“', S.stempelPlan([kunde], { ...ICH, buero: true }, { typ: 'auftragEnde', jobId: 'j1' }, t2, neueId)[1].art === 'sonst');
  check('fremder Auftrag beendet → eigene Kundenzeit bleibt', S.stempelPlan([kunde], ICH, { typ: 'auftragEnde', jobId: 'j9' }, t2, neueId).length === 0);
  const p4 = S.stempelPlan([kunde], ICH, { typ: 'auftragEnde', jobId: 'j1' }, T(2026, 12, 2, 8, 50), neueId);
  check('Uhr nachgegangen: nie Ende vor Beginn', p4[0].ende === kunde.beginn);
  const alt = block({ art: 'fahrt', beginn: iso(T(2026, 12, 1, 7)) });
  check('vergessener Feierabend (> 16 Std.) gilt nicht als laufend', S.stempelPlan([alt], ICH, { typ: 'auftrag', jobId: 'j1', kunde: 'X' }, t, neueId).length === 1);
}

// ---------- zeitNachAuftrag: wer stempelt wann ----------
{
  const t0 = T(2026, 12, 2, 9, 0);
  const d = speicher([block({ art: 'fahrt', beginn: iso(T(2026, 12, 2, 7, 15)) })]);
  const start = await S.zeitNachAuftrag(d, ORG, TOM, JOB, 'running', t0, neueId);
  check('Fund 1: eigener Auftrag im Web gestartet → Kundenzeit gestempelt', start.length === 2 && d.bloecke.some((b) => b.art === 'auftrag' && b.job_id === 'j1' && b.ende === null && b.kunde === 'Familie Maier'));
  const pause = await S.zeitNachAuftrag(d, ORG, TOM, JOB, 'paused', T(2026, 12, 2, 10, 0), neueId);
  check('Pause im Web = Auftrag unterbrochen → Fahrt & Sonstiges', pause.length === 2 && pause[1].art === 'fahrt');
  await S.zeitNachAuftrag(d, ORG, TOM, JOB, 'running', T(2026, 12, 2, 10, 20), neueId);
  const fertig = await S.zeitNachAuftrag(d, ORG, TOM, JOB, 'done', T(2026, 12, 2, 11, 45), neueId);
  check('Fertig → Kundenzeit 10:20–11:45 geschlossen', fertig.length === 2 && fertig[0].beginn === iso(T(2026, 12, 2, 10, 20)) && fertig[0].ende === iso(T(2026, 12, 2, 11, 45)));
  const kundeMin = d.bloecke.filter((b) => b.art === 'auftrag').reduce((s, b) => s + (Date.parse(b.ende) - Date.parse(b.beginn)) / 60000, 0);
  check('Summe beim Kunden = 60 + 85 Min.', kundeMin === 145, kundeMin);
  check('genau ein Block läuft danach (Fahrt & Sonstiges)', d.bloecke.filter((b) => !b.ende).length === 1 && d.bloecke.find((b) => !b.ende).art === 'fahrt');
  check('„gesehen“ stempelt nichts', (await S.zeitNachAuftrag(d, ORG, TOM, JOB, 'seen', T(2026, 12, 2, 12), neueId)).length === 0);

  const helfer = speicher();
  const alsHelfer = await S.zeitNachAuftrag(helfer, ORG, TOM, { ...JOB, assignee_id: 'u-lena', helper_ids: ['u-tom'] }, 'running', t0, neueId);
  check('Helfer zählt als eigener Auftrag (wie App isMine)', alsHelfer.length === 1);

  const chef = speicher();
  const fremd = await S.zeitNachAuftrag(chef, ORG, { ...TOM, user_id: 'u-chef', role: 'owner' }, JOB, 'running', t0, neueId);
  check('Chef startet Monteurs Auftrag → keine Zeit für den Chef', fremd.length === 0 && chef.calls.zeit === 0 && chef.calls.speichern.length === 0);
  const aus = speicher();
  check('Zeiterfassung aus → nichts', (await S.zeitNachAuftrag(aus, { ...ORG, zeit_an: false }, TOM, JOB, 'running', t0, neueId)).length === 0 && aus.calls.zeit === 0);
  check('ohne Nachtrag (zeit_an fehlt) → nichts', (await S.zeitNachAuftrag(speicher(), { id: 'o1', seat_limit: 5, seat_override: null }, TOM, JOB, 'running', t0, neueId)).length === 0);
  const buero = { ...TOM, user_id: 'u-petra', role: 'dispatcher' };
  check('Büro ohne Team-Abo → nichts (Server lehnte ab)', (await S.zeitNachAuftrag(speicher(), { ...ORG, seat_limit: 1 }, buero, { ...JOB, assignee_id: 'u-petra' }, 'running', t0, neueId)).length === 0);
  check('Büro mit Team-Abo → stempelt', (await S.zeitNachAuftrag(speicher(), ORG, buero, { ...JOB, assignee_id: 'u-petra' }, 'running', t0, neueId)).length === 1);
  check('inaktive Person → nichts', (await S.zeitNachAuftrag(speicher(), ORG, { ...TOM, active: false }, JOB, 'running', t0, neueId)).length === 0);
}

// ---------- data.zeitSpeichern: RPC zeit_speichern wie die App (Reihenfolge, Parameter) ----------
{
  const sb = fakeClient({}, { rpc: { zeit_speichern: () => ({ data: {}, error: null }) } });
  const data = D.supabaseData(sb, 'o1', { zeit: true });
  const zu = block({ id: 'alt', art: 'fahrt', ende: iso(T(2026, 12, 2, 9)) });
  const neu = block({ id: 'neu', art: 'auftrag', job_id: 'j1', beginn: iso(T(2026, 12, 2, 9)) });
  await data.zeitSpeichern([zu, neu]);
  const rpc = sb.calls.filter((c) => c.rpc);
  check('zwei Aufrufe zeit_speichern, erst schließen, dann neu', rpc.length === 2 && rpc[0].rpc === 'zeit_speichern' && rpc[0].args.p_id === 'alt' && rpc[1].args.p_id === 'neu');
  check('Parameter wie App-Warteschlange (p_org, p_art, p_beginn, p_ende, p_job, p_notiz, p_nachgetragen)', JSON.stringify(Object.keys(rpc[1].args).sort()) === JSON.stringify(['p_art', 'p_beginn', 'p_ende', 'p_id', 'p_job', 'p_nachgetragen', 'p_notiz', 'p_org']) && rpc[1].args.p_org === 'o1' && rpc[1].args.p_job === 'j1' && rpc[0].args.p_job === null && rpc[1].args.p_nachgetragen === false);
  const sb2 = fakeClient({}, { rpc: { zeit_speichern: () => ({ data: null, error: { message: 'Nur lesen: Dein Betrieb hat mehr Mitarbeiter als Plätze.', hint: 'platz_nur_lesen', code: 'P0001' } }) } });
  let msg = '';
  try {
    await D.supabaseData(sb2, 'o1').zeitSpeichern([neu]);
  } catch (e) {
    msg = e.message;
  }
  check('Ablehnung des Servers kommt verständlich an (deutsch, ohne Code)', msg.startsWith('Nur lesen:'), msg);
}

// ---------- Verdrahtung im Auftragsblatt (Gegenprobe: auf master fehlt sie) ----------
{
  const js = quelle('src/pinndex/JobSheet.tsx').replace(/\s+/g, ' ');
  check('Detail: nach data.setStatus wird gestempelt', js.includes('await data.setStatus(job.id, to, extra); await zeitStempeln(to);'));
  check('Detail: Absagen stempelt das Ende der Kundenzeit', js.includes("await data.setStatus(job.id, 'canceled'); if (await zeitStempeln('canceled'))"));
  check('Formular: Absagen stempelt ebenfalls', js.includes("await zeitNachAuftrag(data, org, me, job, 'canceled');"));
}

ende();
