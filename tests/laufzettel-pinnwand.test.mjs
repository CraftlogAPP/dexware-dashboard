// Laufzettel — Wochen-Pinnwand im Web (src/pinndex/wochenwand.ts + data.moveJob): Tage, Verteilung, Verschieben.
// Worum es geht: Landet jede Karte am richtigen LOKALEN Tag (Wiener Zeit, auch über die Zeitumstellung), schreibt das
// Ziehen/Menü genau die Spalten, die auch die App schreibt (assignee_id, scheduled_at), und bleibt die Uhrzeit erhalten?
//   Aufruf:  node tests/laufzettel-pinnwand.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
process.env.TZ = 'Europe/Vienna'; // vor dem ersten Date — Tests rechnen wie ein Browser in Österreich

const { check, ende, lade, quelle, fakeClient } = await import('./q-helfer.mjs');
const W = await lade('src/pinndex/wochenwand.ts');
const L = await lade('src/pinndex/logic.ts');
const D = await lade('src/pinndex/data.ts');

let n = 0;
const job = (p = {}) => ({
  id: `j${++n}`,
  org_id: 'o1',
  title: `Auftrag ${n}`,
  customer_id: null,
  customer_name: null,
  customer_phone: null,
  address: null,
  note: null,
  scheduled_at: null,
  duration_min: null,
  urgent: false,
  assignee_id: null,
  helper_ids: [],
  status: 'new',
  seen_at: null,
  started_at: null,
  finished_at: null,
  work_seconds: 0,
  running_since: null,
  done_note: null,
  outcome: null,
  photos: [],
  result_photos: [],
  created_by: 'u-chef',
  created_at: '2026-11-20T08:00:00.000Z',
  updated_at: '2026-11-20T08:00:00.000Z',
  deleted_at: null,
  ...p,
});
/** lokale Zeit (Wien) → ISO */
const lokal = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).toISOString();
const member = (user_id, role, display_name, extra = {}) => ({ org_id: 'o1', user_id, role, display_name, color: null, active: true, created_at: '2026-11-01T00:00:00Z', ...extra });

console.log('Zeitzone:', Intl.DateTimeFormat().resolvedOptions().timeZone);

// ---------- Woche: 7 lokale Tage, auch über die Zeitumstellung ----------
{
  // Herbst: So 25.10.2026 03:00 → 02:00 (Woche Mo 19.10.–So 25.10.)
  const tage = W.wochenTage(new Date(2026, 9, 19), new Date(2026, 9, 21, 12));
  check('Herbst-Woche: 7 Tage Mo 19.10.–So 25.10.', tage.map((t) => t.key).join(',') === '2026-10-19,2026-10-20,2026-10-21,2026-10-22,2026-10-23,2026-10-24,2026-10-25', tage.map((t) => t.key));
  check('heute/vorbei/Wochenende richtig markiert', tage[2].heute && tage[0].vergangen && tage[1].vergangen && !tage[3].vergangen && tage[5].wochenende && tage[6].wochenende && !tage[4].wochenende);
  // Frühling: So 29.03.2026 02:00 → 03:00
  const fr = W.wochenTage(new Date(2026, 2, 23), new Date(2026, 2, 1));
  check('Frühjahrs-Woche: endet am So 29.03.', fr[6].key === '2026-03-29' && new Set(fr.map((t) => t.key)).size === 7, fr.map((t) => t.key));
  const mo = L.weekStart(new Date(2026, 9, 25, 23, 30));
  check('weekStart(So 25.10. 23:30) = Mo 19.10. lokal', L.dayKey(mo) === '2026-10-19' && mo.getHours() === 0);
}

// ---------- Kalendertag eines Termins: lokal, nicht UTC ----------
{
  check('00:30 Wiener Zeit gehört zum neuen Tag (UTC wäre noch der Vortag)', W.terminTag({ scheduled_at: '2026-12-02T23:30:00.000Z' }) === '2026-12-03');
  check('23:30 Wiener Zeit bleibt am Tag', W.terminTag({ scheduled_at: lokal(2026, 12, 2, 23, 30) }) === '2026-12-02');
  check('ohne Termin → null', W.terminTag({ scheduled_at: null }) === null);
}

// ---------- Verteilen: Ablage oben + Tage ----------
{
  const jetzt = new Date(2026, 11, 2, 9, 0); // Mi 02.12.2026
  const tage = W.wochenTage(new Date(2026, 10, 30), jetzt);
  const ohne = job({ title: 'ohne Termin' });
  const ohneFertig = job({ title: 'ohne Termin, erledigt', status: 'done' });
  const mo = job({ title: 'Mo 10:00', scheduled_at: lokal(2026, 11, 30, 10), status: 'done' });
  const miSpaet = job({ title: 'Mi 13:30', scheduled_at: lokal(2026, 12, 2, 13, 30) });
  const miLaeuft = job({ title: 'Mi läuft', scheduled_at: lokal(2026, 12, 2, 15, 0), status: 'running' });
  const miFrueh = job({ title: 'Mi 07:30', scheduled_at: lokal(2026, 12, 2, 7, 30) });
  const nacht = job({ title: 'So 23:50', scheduled_at: lokal(2026, 12, 6, 23, 50) });
  const liegen = job({ title: 'liegen geblieben', scheduled_at: lokal(2026, 11, 24, 9), status: 'seen' });
  const altFertig = job({ title: 'alt, erledigt', scheduled_at: lokal(2026, 11, 24, 9), status: 'done' });
  const naechsteWoche = job({ title: 'nächste Woche', scheduled_at: lokal(2026, 12, 7, 8) });
  const v = W.verteile([ohne, ohneFertig, mo, miSpaet, miLaeuft, miFrueh, nacht, liegen, altFertig, naechsteWoche], tage, jetzt);
  check('Ablage: nur offene ohne Termin', v.ohneTermin.map((j) => j.title).join('|') === 'ohne Termin', v.ohneTermin.map((j) => j.title));
  check('Liegen geblieben: offen + vor der Woche', v.liegengeblieben.map((j) => j.title).join('|') === 'liegen geblieben', v.liegengeblieben.map((j) => j.title));
  check('Mittwoch: läuft oben, dann nach Uhrzeit', v.proTag['2026-12-02'].map((j) => j.title).join('|') === 'Mi läuft|Mi 07:30|Mi 13:30', v.proTag['2026-12-02'].map((j) => j.title));
  check('Erledigte bleiben an ihrem Tag sichtbar', v.proTag['2026-11-30'].length === 1);
  check('So 23:50 am Sonntag (nicht Montag)', v.proTag['2026-12-06'].map((j) => j.title).join() === 'So 23:50');
  check('Karten anderer Wochen fallen weg', !Object.values(v.proTag).flat().some((j) => j.title === 'nächste Woche'));

  // Künftige Woche ansehen: heutige offene Karte ist NICHT „liegen geblieben“
  const kw51 = W.wochenTage(new Date(2026, 11, 14), jetzt);
  const v2 = W.verteile([miSpaet, liegen], kw51, jetzt);
  check('Künftige Woche: nur wirklich überfällige liegen geblieben', v2.liegengeblieben.map((j) => j.title).join('|') === 'liegen geblieben', v2.liegengeblieben.map((j) => j.title));
}

// ---------- Verschieben: genau die Spalten der App, Uhrzeit bleibt ----------
{
  const ERLAUBT = new Set(['assignee_id', 'scheduled_at']); // Spaltenrechte job (schema.sql grant update) + App: assignJob/saveJob
  const nurErlaubt = (p) => p !== null && Object.keys(p).every((k) => ERLAUBT.has(k));

  const ohne = job();
  const p1 = W.verschiebePatch(ohne, { tag: '2026-12-03', person: '' });
  const d1 = new Date(p1.scheduled_at);
  check('ohne Termin → Tag: 08:00 Ortszeit wie die App', L.dayKey(d1) === '2026-12-03' && d1.getHours() === 8 && d1.getMinutes() === 0, p1);
  check('… und Person bleibt (kein assignee_id im Patch)', !('assignee_id' in p1) && nurErlaubt(p1));

  // Zeitumstellung: Fr 23.10. 07:30 (Sommerzeit) → Mo 26.10. 07:30 (Winterzeit)
  const herbst = job({ scheduled_at: lokal(2026, 10, 23, 7, 30) });
  const p2 = W.verschiebePatch(herbst, { tag: '2026-10-26', person: '' });
  check('über die Zeitumstellung: Uhrzeit bleibt 07:30', p2.scheduled_at === '2026-10-26T06:30:00.000Z' && herbst.scheduled_at === '2026-10-23T05:30:00.000Z', p2);

  const mi = job({ scheduled_at: lokal(2026, 12, 2, 13, 30), assignee_id: 'u-tom' });
  check('gleicher Tag → nichts zu tun', W.verschiebePatch(mi, { tag: '2026-12-02', person: '' }) === null);
  check('gleicher Tag + gleiche Person → nichts', W.verschiebePatch(mi, { tag: '2026-12-02', person: 'u-tom' }) === null);
  check('„Tag bleibt“ (Tagesansicht) → nur Person', JSON.stringify(W.verschiebePatch(mi, { tag: W.TAG_BLEIBT, person: 'u-lena' })) === '{"assignee_id":"u-lena"}');
  check('Ablage → Termin entfernen', JSON.stringify(W.verschiebePatch(mi, { tag: W.OHNE_TERMIN, person: '' })) === '{"scheduled_at":null}');
  check('Ablage ohne bisherigen Termin → nichts', W.verschiebePatch(ohne, { tag: W.OHNE_TERMIN, person: '' }) === null);
  check('„Nicht zugewiesen“ → assignee_id null', JSON.stringify(W.verschiebePatch(mi, { tag: '', person: W.NIEMAND })) === '{"assignee_id":null}');
  const beide = W.verschiebePatch(mi, { tag: '2026-12-04', person: 'u-lena' });
  check('Zelle „Person × Tag“ → beides, Uhrzeit 13:30 bleibt', beide.assignee_id === 'u-lena' && new Date(beide.scheduled_at).getHours() === 13 && new Date(beide.scheduled_at).getMinutes() === 30 && L.dayKey(new Date(beide.scheduled_at)) === '2026-12-04' && nurErlaubt(beide), beide);
  check('Unsinn als Tag wird nicht geschrieben', W.verschiebePatch(mi, { tag: '2026-1-5', person: '' }) === null && W.verschiebePatch(mi, { tag: 'morgen', person: '' }) === null);
}

// ---------- Formular: Termin ohne Uhrzeit = 08:00 wie die App (vorher 00:00) ----------
{
  const s = new Date(L.scheduledIso('2026-12-03', ''));
  check('Formular: Tag ohne Uhrzeit → 08:00 Ortszeit', L.dayKey(s) === '2026-12-03' && s.getHours() === 8 && s.getMinutes() === 0, s.toString());
  const t = new Date(L.scheduledIso('2026-10-25', '07:15'));
  check('Formular: Uhrzeit am Tag der Zeitumstellung bleibt 07:15', L.dayKey(t) === '2026-10-25' && t.getHours() === 7 && t.getMinutes() === 15);
  check('Formular: ohne Tag kein Termin', L.scheduledIso('', '10:00') === null);
}

// ---------- Sperren + Rechte ----------
{
  check('Monteur darf nicht einteilen', !!W.ziehSperre({ status: 'new' }, false));
  check('Erledigt/abgesagt/läuft bleiben stehen', ['done', 'canceled', 'running'].every((s) => !!W.ziehSperre({ status: s }, true)));
  check('Neu/gesehen/Pause dürfen umgeplant werden', ['new', 'seen', 'paused'].every((s) => W.ziehSperre({ status: s }, true) === null));
  const team = [member('u-chef', 'owner', 'Sabine Kurz'), member('u-tom', 'worker', 'Tom Berger'), member('u-petra', 'dispatcher', 'Petra Lang'), member('u-alt', 'worker', 'Ex Monteur', { active: false })];
  check('Büro bekommt keine Aufträge (wie Server pinn_assignable)', !W.personErlaubt(team, 'u-petra'));
  check('Chef und aktive Monteure ja, Ausgetretene nein', W.personErlaubt(team, 'u-chef') && W.personErlaubt(team, 'u-tom') && !W.personErlaubt(team, 'u-alt'));
  check('„Niemand“ und „bleibt“ immer erlaubt', W.personErlaubt(team, W.NIEMAND) && W.personErlaubt(team, ''));
  check('Menü „Zuweisen an“: Monteure, dann Chef — ohne Büro/Ausgetretene', W.zuweisbar(team).map((m) => m.user_id).join() === 'u-tom,u-chef');
  const zeilen = W.personenZeilen(team, [{ assignee_id: 'u-chef' }], 'owner', 'u-chef', false);
  check('Zeilen Chef-Sicht: Nicht zugewiesen + Monteur + Chef mit Karten', zeilen.map((z) => z.id).join() === 'none,u-chef,u-tom', zeilen.map((z) => z.id));
  check('Zeilen Monteur-Sicht: nur er selbst (ohne offenen Pool)', W.personenZeilen(team, [], 'worker', 'u-tom', false).map((z) => z.id).join() === 'u-tom');
  check('Zeilen Monteur-Sicht mit offenem Pool: + Nicht zugewiesen', W.personenZeilen(team, [], 'worker', 'u-tom', true).map((z) => z.id).join() === 'none,u-tom');
}

// ---------- Tastatur, Texte, Tageslast ----------
{
  check('Alt+→ über die Zeitumstellung: Sa 24.10. → So 25.10. → Mo 26.10.', W.nachbarTag({ scheduled_at: lokal(2026, 10, 24, 9) }, 1) === '2026-10-25' && W.nachbarTag({ scheduled_at: lokal(2026, 10, 24, 9) }, 2) === '2026-10-26');
  check('Alt+← ohne Termin: von heute aus', W.nachbarTag({ scheduled_at: null }, -1, new Date(2026, 11, 1, 10)) === '2026-11-30');
  const team = [member('u-tom', 'worker', 'Tom Berger')];
  check('Hinweistext Tag + Person', W.zielText({ scheduled_at: lokal(2026, 12, 3, 8), assignee_id: 'u-tom' }, team) === 'Do 03.12. · Tom Berger', W.zielText({ scheduled_at: lokal(2026, 12, 3, 8), assignee_id: 'u-tom' }, team));
  check('Hinweistext Ablage / niemand', W.zielText({ scheduled_at: null }, team) === 'ohne Termin' && W.zielText({ assignee_id: null }, team) === 'Nicht zugewiesen');
  const last = W.tagesLast([{ status: 'new', duration_min: 120 }, { status: 'done', duration_min: 90 }, { status: 'canceled', duration_min: 60 }, { status: 'seen', duration_min: null }]);
  check('Tageslast ohne Abgesagte', last.anzahl === 3 && last.offen === 2 && last.minuten === 210, last);
  check('Texte: „3 Aufträge · 3:30 h“, „1 Auftrag“, „frei“', W.lastText(last) === '3 Aufträge · 3:30 h' && W.lastText({ anzahl: 1, offen: 1, minuten: 0 }) === '1 Auftrag' && W.lastText({ anzahl: 0, offen: 0, minuten: 0 }) === 'frei');
  check('Überfällig = Tag vor heute und offen', W.ueberfaellig({ status: 'seen', scheduled_at: lokal(2026, 12, 1, 15) }, new Date(2026, 11, 2, 8)) && !W.ueberfaellig({ status: 'new', scheduled_at: lokal(2026, 12, 2, 7) }, new Date(2026, 11, 2, 9)) && !W.ueberfaellig({ status: 'done', scheduled_at: lokal(2026, 11, 1, 7) }, new Date(2026, 11, 2, 9)));
}

// ---------- Server-Weg: data.moveJob schreibt nur den Patch, mit org_id, A1-Regel ----------
{
  const tabellen = {
    job: [
      { id: 'j-a', org_id: 'o1', status: 'seen', assignee_id: 'u-tom', scheduled_at: lokal(2026, 12, 2, 8) },
      { id: 'j-b', org_id: 'o1', status: 'running', assignee_id: 'u-tom', scheduled_at: lokal(2026, 12, 2, 7, 30) },
      { id: 'j-c', org_id: 'o2', status: 'new', assignee_id: null, scheduled_at: null },
    ],
  };
  const sb = fakeClient(tabellen);
  const data = D.supabaseData(sb, 'o1');
  const patch = W.verschiebePatch(tabellen.job[0], { tag: '2026-12-04', person: 'u-lena' });
  await data.moveJob('j-a', patch);
  const upd = sb.calls.filter((c) => c.tabelle === 'job' && c.aktion === 'update');
  check('moveJob: genau ein update auf job mit genau dem Patch', upd.length === 1 && JSON.stringify(upd[0].nutzlast) === JSON.stringify(patch), upd);
  check('moveJob: Karte hat neuen Tag + Person (Uhrzeit 08:00 bleibt)', tabellen.job[0].assignee_id === 'u-lena' && L.dayKey(new Date(tabellen.job[0].scheduled_at)) === '2026-12-04' && new Date(tabellen.job[0].scheduled_at).getHours() === 8);
  let fehler = '';
  try {
    await data.moveJob('j-b', { assignee_id: 'u-lena' });
  } catch (e) {
    fehler = e.message;
  }
  check('A1: laufenden Auftrag nicht umhängen (Server-Stand geprüft)', fehler === L.UMHAENGEN_TEXT && tabellen.job[1].assignee_id === 'u-tom', fehler);
  let fremd = '';
  try {
    await data.moveJob('j-c', { scheduled_at: lokal(2026, 12, 3, 8) });
  } catch (e) {
    fremd = e.message;
  }
  check('fremder Betrieb bleibt unberührt (Filter org_id) und meldet „nichts gespeichert“', tabellen.job[2].scheduled_at === null && fremd.includes(L.NICHTS_GEAENDERT), fremd);
}

// ---------- Datumsregel im Quelltext ----------
{
  for (const f of ['src/pinndex/wochenwand.ts', 'src/pinndex/pages/BoardWeek.tsx', 'src/pinndex/pages/Board.tsx']) {
    check(`${f}: kein toISOString().slice(0, 10)`, !/toISOString\(\)\s*\.slice\(\s*0\s*,\s*10\s*\)/.test(quelle(f)));
  }
  check('Board schreibt nur über data.moveJob (kein eigenes update)', !/\.from\(\s*'job'\s*\)/.test(quelle('src/pinndex/pages/Board.tsx') + quelle('src/pinndex/pages/BoardWeek.tsx')));
}

ende();
