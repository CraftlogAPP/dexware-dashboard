// Wechselzeit-Beispieldaten für den Beispiel-Zugang (NUR Dev-Server: /app/wechselzeit?beispiel, docs/beispiel-zugang.md).
// Erfundene Familie „Familie Berger“: Anna (Elternteil a, angemeldet) und Tom (b), Kinder Mia (8) und Leo (5), Muster
// Woche/Woche seit gut zwei Monaten (Übergabe Freitag 18:00 an der Schule), Familie Pro aktiv. Alles hängt an „heute“.
// Zeigt: Plan mit „Heute bei“, nächster Übergabe, Ausnahmen (*), Terminen · 1 Anfrage wartet auf Anna, 1 eigene offen,
// erledigte · Nachrichten mit Themen, 2 ungelesen · Ausgaben in allen Zuständen mit Saldo · Verlauf.
// Schema wie Wechselplan/supabase/schema.sql (Tabellen family, member, child, plan_pattern, plan_override, swap_request,
// event, message, message_read, expense, log).
import { bsp, plus } from './typen.ts';
import type { BeispielDaten, Tabellen, Zeile } from './typen.ts';

const ANNA = bsp(31, 1);
const TOM = bsp(31, 2);
const FAM = bsp(32, 1);
const MIA = bsp(33, 1);
const LEO = bsp(33, 2);

const pad = (n: number) => String(n).padStart(2, '0');
/** Kalendertag (Ortszeit) relativ zu heute — nie über toISOString (UTC). */
function tag(delta: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + delta);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/**
 * Zeitpunkt vor `tage` (ganzen) Tagen um hh:mm Ortszeit; negativ = in der Zukunft. Vergangenes liegt nie nach „jetzt“
 * (heute später am Tag → einen Tag früher), damit Nachrichten und Anfragen nicht aus der Zukunft kommen.
 */
function um(tage: number, hh: number, mm: number): string {
  const d = new Date();
  d.setHours(hh, mm, 0, 0);
  d.setDate(d.getDate() - tage);
  if (tage >= 0 && d.getTime() > Date.now() - 5 * 60_000) d.setDate(d.getDate() - 1);
  return d.toISOString();
}
/** Wochentag heute: 0 = Montag … 6 = Sonntag */
const wt = (new Date().getDay() + 6) % 7;
/** Montag dieser Woche als Abstand zu heute */
const montag = -wt;
/** Nächster Samstag (mindestens 2 Tage entfernt) */
const samstag = 5 - wt + (5 - wt < 2 ? 7 : 0);

let seq = 0;
const logs: Zeile[] = [];
function log(at: string, actor: string | null, kind: string, ref: string | null, data: Zeile = {}) {
  seq += 1;
  logs.push({ id: bsp(39, seq), seq, family_id: FAM, actor_id: actor, kind, ref_id: ref, at, data });
}

// ---------------------------------------------------------------------------- Familie, Kinder, Muster
const familie = [
  {
    id: FAM,
    name: 'Familie Berger',
    created_by: ANNA,
    invite_code: null,
    invite_expires: null,
    split_pct_a: 50,
    absent_name: null,
    pro_override: false,
    pro_seen_at: new Date(Date.now() - 2 * 3600_000).toISOString(),
    created_at: um(80, 20, 14),
  },
];
const mitglieder = [
  { family_id: FAM, user_id: ANNA, slot: 'a', display_name: 'Anna', color: '#2E6E73', created_at: um(80, 20, 14), sees_from: um(80, 20, 14) },
  { family_id: FAM, user_id: TOM, slot: 'b', display_name: 'Tom', color: '#B7802A', created_at: um(78, 19, 2), sees_from: um(78, 19, 2) },
];
log(um(78, 19, 2), TOM, 'member_joined', TOM, { name: 'Tom' });
const kinder = [
  { id: MIA, family_id: FAM, name: 'Mia', birthdate: `${new Date().getFullYear() - 8}-03-14`, color: null, info: { doctor: 'Dr. Sommer', allergies: 'Erdnüsse', school: 'Grundschule am Park' }, updated_at: um(40, 9, 0), deleted_at: null },
  { id: LEO, family_id: FAM, name: 'Leo', birthdate: `${new Date().getFullYear() - 5}-09-02`, color: null, info: { school: 'Kita Sonnenblume' }, updated_at: um(90, 9, 0), deleted_at: null },
];
// Woche/Woche: Montag bis Sonntag bei Anna, dann eine Woche bei Tom — Start so gewählt, dass diese Woche Anna dran ist
const startMuster = tag(montag - 70);
const muster = [
  {
    id: bsp(34, 1),
    family_id: FAM,
    child_id: null,
    start_date: startMuster,
    cycle_days: 14,
    slots: 'aaaaaaabbbbbbb'.split(''),
    handover_time: '18:00:00',
    handover_place: 'Grundschule am Park',
    valid_until: null,
    created_by: ANNA,
    created_at: um(79, 21, 5),
  },
];
log(um(79, 21, 5), ANNA, 'pattern_set', bsp(34, 1), { start_date: startMuster, cycle_days: 14, handover_time: '18:00', handover_place: 'Grundschule am Park', child_id: null });

// ---------------------------------------------------------------------------- Anfragen + Ausnahmen
const anfragen: Zeile[] = [];
const ausnahmen: Zeile[] = [];
// (1) erledigt: Toms Tausch vor 5 Wochen — von Anna abgelehnt
anfragen.push({
  id: bsp(35, 1), family_id: FAM, child_id: null, kind: 'swap', dates: [tag(-30)], dates_slot: 'b', offer_dates: [], payload: {},
  reason: 'Ich bin an dem Wochenende auf einer Hochzeit eingeladen.', requested_by: TOM, status: 'declined', answered_by: ANNA,
  answered_at: um(35, 8, 12), answer_note: 'Da sind wir schon bei meinen Eltern — gern ein anderes Wochenende.', created_at: um(36, 21, 40),
});
log(um(36, 21, 40), TOM, 'swap_requested', bsp(35, 1), { kind: 'swap' });
log(um(35, 8, 12), ANNA, 'swap_declined', bsp(35, 1), { kind: 'swap', note: 'Da sind wir schon bei meinen Eltern — gern ein anderes Wochenende.' });
// (2) erledigt: Annas Ferien-Anfrage (Wochenende bei Oma, in gut drei Wochen) — von Tom angenommen → Ausnahme
const ferienVon = tag(samstag + 21);
const ferienBis = tag(samstag + 22);
anfragen.push({
  id: bsp(35, 2), family_id: FAM, child_id: null, kind: 'holiday', dates: [], dates_slot: null, offer_dates: [],
  payload: { from_date: ferienVon, to_date: ferienBis, slot: 'a', note: 'Oma wird 70', override_kind: 'holiday' },
  reason: 'Oma feiert ihren 70. — die Kinder sollen dabei sein.', requested_by: ANNA, status: 'accepted', answered_by: TOM,
  answered_at: um(12, 18, 3), answer_note: 'Klar, schöne Feier!', created_at: um(13, 20, 30),
});
ausnahmen.push({
  id: bsp(36, 1), family_id: FAM, child_id: null, from_date: ferienVon, to_date: ferienBis, slot: 'a', kind: 'holiday', note: 'Oma wird 70',
  source_swap_id: bsp(35, 2), created_by: TOM, created_at: um(12, 18, 3), deleted_at: null,
});
log(um(13, 20, 30), ANNA, 'swap_requested', bsp(35, 2), { kind: 'holiday' });
log(um(12, 18, 3), TOM, 'override_set', bsp(36, 1), { from_date: ferienVon, to_date: ferienBis, slot: 'a', kind: 'holiday' });
log(um(12, 18, 3), TOM, 'swap_accepted', bsp(35, 2), { kind: 'holiday', note: 'Klar, schöne Feier!' });
// (3) erledigt: Tausch vor 10 Tagen angenommen (ein Mittwoch an Tom)
const tauschTag = tag(-10);
anfragen.push({
  id: bsp(35, 3), family_id: FAM, child_id: MIA, kind: 'swap', dates: [tauschTag], dates_slot: 'b', offer_dates: [], payload: {},
  reason: 'Mia hat bei mir in der Nähe Probe für die Theater-AG.', requested_by: TOM, status: 'accepted', answered_by: ANNA,
  answered_at: um(16, 7, 45), answer_note: null, created_at: um(17, 19, 10),
});
ausnahmen.push({
  id: bsp(36, 2), family_id: FAM, child_id: MIA, from_date: tauschTag, to_date: tauschTag, slot: 'b', kind: 'swap', note: null,
  source_swap_id: bsp(35, 3), created_by: ANNA, created_at: um(16, 7, 45), deleted_at: null,
});
log(um(17, 19, 10), TOM, 'swap_requested', bsp(35, 3), { kind: 'swap' });
log(um(16, 7, 45), ANNA, 'override_set', bsp(36, 2), { from_date: tauschTag, to_date: tauschTag, slot: 'b', kind: 'swap' });
log(um(16, 7, 45), ANNA, 'swap_accepted', bsp(35, 3), { kind: 'swap' });
// (4) offen, wartet auf Anna: Tom möchte den kommenden Samstag, bietet den Samstag danach
anfragen.push({
  id: bsp(35, 4), family_id: FAM, child_id: null, kind: 'swap', dates: [tag(samstag)], dates_slot: 'b', offer_dates: [tag(samstag + 7)], payload: {},
  reason: 'Opa hat Geburtstag — ich würde Mia und Leo gern mitnehmen.', requested_by: TOM, status: 'open', answered_by: null,
  answered_at: null, answer_note: null, created_at: um(1, 20, 18),
});
log(um(1, 20, 18), TOM, 'swap_requested', bsp(35, 4), { kind: 'swap' });
// (5) offen, eigene: Anna fragt einen Tag in vier Wochen an (Ausflug)
anfragen.push({
  id: bsp(35, 5), family_id: FAM, child_id: null, kind: 'holiday', dates: [], dates_slot: null, offer_dates: [],
  payload: { from_date: tag(samstag + 27), to_date: tag(samstag + 27), slot: 'a', note: 'Zoo-Tag', override_kind: 'other' },
  reason: 'Ich habe frei und würde mit beiden in den Zoo.', requested_by: ANNA, status: 'open', answered_by: null,
  answered_at: null, answer_note: null, created_at: um(0, 8, 5),
});
log(um(0, 8, 5), ANNA, 'swap_requested', bsp(35, 5), { kind: 'holiday' });

// ---------------------------------------------------------------------------- Termine
const termine = [
  { n: 1, kind: MIA, title: 'Zahnarzt Kontrolle', t: um(-3, 15, 30), end: um(-3, 16, 0), place: 'Praxis Dr. Sommer, Lindenweg 4', bring: 'a', pick: null, note: null },
  { n: 2, kind: LEO, title: 'Elternabend Kita', t: um(-8, 19, 0), end: um(-8, 20, 30), place: 'Kita Sonnenblume', bring: null, pick: null, note: 'Thema: Übergang in die Schule' },
  { n: 3, kind: MIA, title: 'Fußballturnier', t: um(-(samstag + 7), 10, 0), end: um(-(samstag + 7), 14, 0), place: 'Sportplatz Nord', bring: 'b', pick: 'a', note: 'Trikot und Schienbeinschoner' },
  { n: 4, kind: LEO, title: 'Kinderarzt U-Untersuchung', t: um(9, 9, 15), end: null, place: 'Kinderarztpraxis am Markt', bring: 'b', pick: null, note: null },
  { n: 5, kind: MIA, title: 'Schwimmkurs (letzte Stunde)', t: um(4, 16, 0), end: um(4, 17, 0), place: 'Hallenbad', bring: 'a', pick: 'a', note: null },
].map((e) => {
  const id = bsp(37, e.n);
  const eingetragen = um(12 + e.n, 20, 30); // eingetragen immer in der Vergangenheit
  log(eingetragen, e.bring === 'b' ? TOM : ANNA, 'event_added', id, { title: e.title, starts_at: e.t });
  return {
    id, family_id: FAM, child_id: e.kind, title: e.title, starts_at: e.t, ends_at: e.end, place: e.place, bring_slot: e.bring, pickup_slot: e.pick,
    note: e.note, created_by: e.bring === 'b' ? TOM : ANNA, updated_at: eingetragen, deleted_at: null,
  };
});

// ---------------------------------------------------------------------------- Nachrichten (+ gelesen)
const nachrichten: Zeile[] = [];
const gelesen: Zeile[] = [];
const msgs: [number, number, number, string, string | null, string][] = [
  [9, 18, 22, TOM, 'handover', 'Bin heute um 18 Uhr an der Schule. Leo hat noch seine Turnschuhe bei mir, bringe ich mit.'],
  [9, 18, 40, ANNA, null, 'Danke! Mia braucht morgen die unterschriebene Einverständniserklärung für den Ausflug.'],
  [8, 7, 55, TOM, 'school', 'Habe sie unterschrieben in ihre Mappe gelegt.'],
  [6, 12, 10, ANNA, 'health', 'Leo hatte heute Nacht leichtes Fieber (38,1). Heute Morgen wieder gut, ist in der Kita. Ich behalte es im Blick.'],
  [6, 12, 31, TOM, 'health', 'Danke fürs Bescheid geben. Sag mir, falls ich ihn früher abholen soll.'],
  [4, 20, 2, ANNA, 'money', 'Die Rechnung vom Schwimmkurs habe ich als Ausgabe eingetragen.'],
  [3, 9, 14, TOM, null, 'Gesehen, bestätige ich heute Abend.'],
  [2, 19, 48, ANNA, 'school', 'Elternabend in der Kita nächste Woche — kannst du auch? Dann gehen wir beide hin.'],
  [1, 20, 25, TOM, 'other', 'Hab dir eine Anfrage für Samstag geschickt (Opas Geburtstag). Im Gegenzug kannst du den Samstag danach haben.'],
  [0, 7, 40, TOM, 'school', 'Elternabend passt mir. Treffen wir uns um 18:50 vor dem Eingang?'],
];
msgs.forEach(([tage, hh, mm, von, topic, body], i) => {
  const id = bsp(38, i + 1);
  const at = um(tage, hh, mm);
  nachrichten.push({ id, family_id: FAM, sender_id: von, topic, body, photos: [], created_at: at });
  log(at, von, 'message', id, { topic, photos: 0 });
  // Anna hat alles von Tom gelesen außer den letzten beiden; Tom hat alles von Anna gelesen außer der letzten
  const leser = von === TOM ? ANNA : TOM;
  const ungelesen = (von === TOM && i >= msgs.length - 2) || (von === ANNA && i === 7);
  if (!ungelesen) gelesen.push({ message_id: id, user_id: leser, read_at: plus(at, 25 + i * 3) });
});

// ---------------------------------------------------------------------------- Ausgaben
const ausgaben: Zeile[] = [];
const ausgabe = (n: number, o: { title: string; cents: number; paid: 'a' | 'b'; status: string; by: string; tage: number; kind?: string | null; decidedBy?: string; reason?: string }) => {
  const id = bsp(30, n);
  const at = um(o.tage, 19, 10 + n);
  const decided = o.status === 'open' ? null : plus(at, 22 * 60);
  ausgaben.push({
    id, family_id: FAM, child_id: o.kind ?? null, title: o.title, amount_cents: o.cents, paid_by_slot: o.paid, split_pct_a: 50, receipt: null,
    status: o.status, decided_by: o.status === 'open' ? null : (o.decidedBy ?? null), decided_at: decided, decline_reason: o.reason ?? null,
    created_by: o.by, created_at: at, deleted_at: null,
  });
  log(at, o.by, 'expense_added', id, { title: o.title, amount_cents: o.cents, paid_by_slot: o.paid });
  if (o.status !== 'open' && decided) log(decided, o.decidedBy ?? null, `expense_${o.status}`, id, { title: o.title, amount_cents: o.cents, reason: o.reason ?? null });
};
ausgabe(1, { title: 'Kinderarzt Zuzahlung', cents: 1000, paid: 'a', status: 'settled', by: ANNA, tage: 40, kind: LEO, decidedBy: ANNA });
ausgabe(2, { title: 'Spielkonsole', cents: 29900, paid: 'b', status: 'declined', by: TOM, tage: 26, decidedBy: ANNA, reason: 'War so nicht abgesprochen — bitte vorher fragen.' });
ausgabe(3, { title: 'Schulbücher', cents: 3480, paid: 'b', status: 'confirmed', by: TOM, tage: 20, kind: MIA, decidedBy: ANNA });
ausgabe(4, { title: 'Schwimmkurs Mia (10 Termine)', cents: 8500, paid: 'a', status: 'confirmed', by: ANNA, tage: 4, kind: MIA, decidedBy: TOM });
ausgabe(5, { title: 'Klassenfahrt Anzahlung', cents: 12000, paid: 'a', status: 'open', by: ANNA, tage: 2, kind: MIA });
ausgabe(6, { title: 'Winterjacke Leo', cents: 5990, paid: 'b', status: 'open', by: TOM, tage: 1, kind: LEO });

// ---------------------------------------------------------------------------- RPCs im Speicher (Antworten wie der Server)
const jetzt = () => new Date().toISOString();
const finde = (t: Tabellen, tab: string, id: unknown) => (t[tab] ?? []).find((z) => z.id === id);

export const daten: BeispielDaten = {
  app: 'wechselzeit',
  nutzer: { id: ANNA, email: 'anna.berger@beispiel.example' },
  tabellen: {
    family: familie,
    member: mitglieder,
    child: kinder,
    plan_pattern: muster,
    plan_override: ausnahmen,
    swap_request: anfragen,
    event: termine,
    message: nachrichten,
    message_read: gelesen,
    expense: ausgaben,
    log: logs.sort((a, b) => String(a.at).localeCompare(String(b.at))),
  },
  rpc: {
    family_pro_active: () => true,
    // Familie Pro neu (Server-Nachtrag 02.12.2026): Schalter wie der Standard am Server; Beispiel-Familie hat Pro
    pro_grenzen: () => ({ v: 1, ausgaben_gratis: 5, ausgaben_monat: 0, monat: '', kalender: true, bezug: true, bezug_max: 6, pro: true }),
    swap_answer: (a, t) => {
      const s = finde(t, 'swap_request', a.p_id);
      if (!s || s.status !== 'open') return null;
      Object.assign(s, { status: a.p_accept ? 'accepted' : 'declined', answered_by: ANNA, answered_at: jetzt(), answer_note: a.p_note ?? null });
      if (a.p_accept && s.kind === 'swap') {
        const neu = [
          ...(s.dates as string[]).map((d) => ({ d, slot: s.dates_slot })),
          ...(s.offer_dates as string[]).map((d) => ({ d, slot: s.dates_slot === 'a' ? 'b' : 'a' })),
        ];
        for (const n of neu)
          t.plan_override.push({ id: crypto.randomUUID(), family_id: FAM, child_id: s.child_id, from_date: n.d, to_date: n.d, slot: n.slot, kind: 'swap', note: null, source_swap_id: s.id, created_by: ANNA, created_at: jetzt(), deleted_at: null });
      }
      return null;
    },
    swap_withdraw: (a, t) => {
      const s = finde(t, 'swap_request', a.p_id);
      if (s && s.status === 'open') Object.assign(s, { status: 'withdrawn', answered_by: ANNA, answered_at: jetzt() });
      return null;
    },
    expense_decide: (a, t) => {
      const e = finde(t, 'expense', a.p_id);
      const to = a.p_decision === 'confirm' ? 'confirmed' : a.p_decision === 'decline' ? 'declined' : 'settled';
      if (e) Object.assign(e, { status: to, decided_by: ANNA, decided_at: jetzt(), decline_reason: to === 'declined' ? a.p_reason : e.decline_reason });
      return e ?? null;
    },
    expense_delete: (a, t) => {
      const e = finde(t, 'expense', a.p_id);
      if (e) e.deleted_at = jetzt();
      return null;
    },
  },
};

