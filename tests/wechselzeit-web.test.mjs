// Wechselzeit im Browser (02.12.2026): Logik der Web-Ansicht ohne Server.
//   [1] Plan-Rechnung (Kopie der App): Muster, Ausnahme gewinnt, Monatsraster, Sommerzeit, Schaltjahr, Übergabe-Uhrzeit
//   [2] Datumsregeln: Kalendertag in Ortszeit (Wien kurz nach Mitternacht), nie toISOString().slice(0,10) im Bereich
//   [3] Eltern/Anfragen/Ausgaben-Rechte wie Server (swap_answer, expense_decide, expense_delete), Saldo
//   [4] Familie Pro: nur true schaltet frei (null = nicht prüfbar → gesperrt), Seiten fragen proOffen
//   [5] Server-Wege: dieselben Tabellen/RPCs wie die App, Nachricht ohne Absender/Zeit vom Gerät, nichts löschen/ändern
//   [6] Auszug als PDF: maskiert, höchstens 12 Monate, Elternfarbe nur #RRGGBB
//   [7] Registry/Anmeldung: unlisted, eigene Marke, kein Suite-Abo, keine Dexware-Übersicht, Rechtstexte der App-Website;
//       Familie Pro im Browser (Runde 2 Paddle, 02.12.2026): nur Seite „Familie Pro“ (pages/Abo.tsx), erst mit dem Schalter
//   [8] Familie Pro neu (02.12.2026): Gratis-Ausgaben je Monat (pro_grenzen, Wiener Zeit), Bezugsperson sieht nur Plan +
//       Termine (bezug_daten), kein Kalender-Link im Web, ohne Server-Nachtrag genau wie vorher
//   Aufruf: node tests/wechselzeit-web.test.mjs
process.env.TZ = 'Europe/Vienna';
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { readdirSync, statSync } from 'node:fs';

/** Quelltext ohne Kommentare (Hinweise wie „nie toISOString().slice(0,10)“ sollen nicht anschlagen) */
const code = (f) => quelle(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
import path from 'node:path';

const P = await lade('src/wechselzeit/lib/plan.ts');
const W = await lade('src/wechselzeit/lib/web.ts');
const B = await lade('src/wechselzeit/lib/balance.ts');
const D = await lade('src/wechselzeit/data.ts');
const PDF = await lade('src/wechselzeit/pdf.ts');
const { daten } = await lade('src/dev/beispiel/wechselzeit.ts');
const C = await lade('src/dev/beispiel/client.ts');

const pat = (o = {}) => ({ id: 'p1', family_id: 'f', child_id: null, start_date: '2026-11-02', cycle_days: 14, slots: 'aaaaaaabbbbbbb'.split(''), handover_time: '18:00:00', handover_place: null, valid_until: null, created_by: 'u', created_at: '2026-11-01T10:00:00Z', ...o });
const ovr = (o = {}) => ({ id: 'o1', family_id: 'f', child_id: null, from_date: '2026-11-10', to_date: '2026-11-10', slot: 'b', kind: 'swap', note: null, source_swap_id: null, created_by: 'u', created_at: '2026-11-05T10:00:00Z', deleted_at: null, ...o });

console.log('\n[1 Plan-Rechnung]');
{
  const r = P.makeResolver([pat()], [ovr()], null);
  check('Woche/Woche: Mo 02.11. bis So 08.11. bei a, ab Mo 09.11. bei b', r('2026-11-02').slot === 'a' && r('2026-11-08').slot === 'a' && r('2026-11-09').slot === 'b');
  check('Ausnahme gewinnt (10.11. → b als Ausnahme)', r('2026-11-10').source === 'override' && r('2026-11-10').slot === 'b');
  const r2 = P.makeResolver([pat()], [ovr({ slot: 'a', from_date: '2026-11-11', to_date: '2026-11-12' })], null);
  check('mehrtägige Ausnahme a in einer b-Woche', r2('2026-11-11').slot === 'a' && r2('2026-11-12').slot === 'a' && r2('2026-11-13').slot === 'b');
  check('gelöschte Ausnahme zählt nicht', P.makeResolver([pat()], [ovr({ deleted_at: '2026-11-06T00:00:00Z' })], null)('2026-11-10').source === 'pattern');
  check('vor dem Musterstart: kein Plan', P.makeResolver([pat()], [], null)('2026-11-01') === null);
  const g = P.monthGrid(2026, 12);
  check('Dezember 2026 beginnt am Dienstag (Montag zuerst)', g[0][0] === null && g[0][1] === '2026-12-01' && g.flat().filter(Boolean).length === 31);
  check('Schaltjahr: Februar 2028 hat 29 Tage', P.monthGrid(2028, 2).flat().filter(Boolean).length === 29 && P.isDay('2028-02-29') && !P.isDay('2027-02-29'));
  check('Sommerzeit verschiebt keinen Tag (29.03. und 25.10.2026)', P.addDays('2026-03-28', 1) === '2026-03-29' && P.addDays('2026-03-29', 1) === '2026-03-30' && P.addDays('2026-10-24', 2) === '2026-10-26');
  const hv = P.holderAt(new Date(2026, 10, 9, 17, 0), null, [pat()], []);
  const hn = P.holderAt(new Date(2026, 10, 9, 18, 30), null, [pat()], []);
  check('Übergabetag vor 18:00 noch beim Vortag (a), danach b', hv === 'a' && hn === 'b');
  const nx = P.nextHandover(new Date(2026, 10, 3, 9, 0), null, [pat()], []);
  check('nächste Übergabe Mo 09.11. 18:00 von a zu b', nx?.day === '2026-11-09' && nx.time === '18:00' && nx.from === 'a' && nx.to === 'b');
  const s = P.nightsShare('2026-11-02', '2026-11-15', P.makeResolver([pat()], [], null));
  check('Anteil Nächte 7/7', s.a === 7 && s.b === 7 && s.open === 0);
}

console.log('\n[2 Datumsregeln]');
{
  check('localDay in Wien kurz nach Mitternacht = neuer Tag (UTC wäre der Vortag)', P.localDay(new Date('2026-12-01T23:30:00Z')) === '2026-12-02');
  const er = W.exportRange('90', '2026-12-02');
  check('Auszug „3 Monate“ = 90 Tage bis heute (wie App)', er.from === '2026-09-03' && er.to === '2026-12-02');
  check('eigener Zeitraum: Bis vor Von → ungültig, falscher Tag → ungültig', W.exportRange('own', '2026-12-02', { from: '2026-12-02', to: '2026-12-01' }) === null && W.exportRange('own', '2026-12-02', { from: '2026-02-30', to: '2026-03-01' }) === null);
  const dateien = [];
  const sammle = (d) => {
    for (const f of readdirSync(d)) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) sammle(p);
      else if (/\.(ts|tsx)$/.test(f)) dateien.push(path.relative(path.resolve(import.meta.dirname, '..'), p).replace(/\\/g, '/'));
    }
  };
  for (const d of ['src/wechselzeit', 'src/mietzeuge']) sammle(path.resolve(import.meta.dirname, '..', d));
  const boese = dateien.filter((f) => /toISOString\(\)\.slice\(0,\s*10\)|toISOString\(\)\.split\('T'\)/.test(code(f)));
  check('kein toISOString().slice(0,10) in src/wechselzeit und src/mietzeuge', boese.length === 0, boese);
}

console.log('\n[3 Rechte und Saldo wie der Server]');
{
  const db = structuredClone(daten.tabellen);
  const DB = { family: db.family[0], members: db.member, children: db.child, patterns: db.plan_pattern, overrides: db.plan_override, swaps: db.swap_request, events: db.event, messages: db.message, reads: db.message_read, expenses: db.expense, logs: db.log };
  const anna = daten.nutzer.id;
  const tom = DB.members.find((m) => m.slot === 'b').user_id;
  const par = W.parentsOf(DB, anna);
  check('Eltern: Anna (a, ich) / Tom (b), Buchstaben A/T', par.a.name === 'Anna' && par.a.isMe && par.b.name === 'Tom' && par.a.letter === 'A' && par.b.letter === 'T');
  check('gleicher Anfangsbuchstabe → zwei Buchstaben (wie App)', W.letters('Tom', 'Tina').join('/') === 'To/Ti');
  const kaputt = W.parentsOf({ ...DB, members: DB.members.map((m) => (m.slot === 'a' ? { ...m, color: 'red;background:url(x)' } : m)) }, anna);
  check('Elternfarbe nur als #RRGGBB (sonst Standard Petrol)', kaputt.a.color === '#2E6E73');
  const g = W.swapGroups(DB.swaps, anna);
  check('Anfragen: 1 wartet auf mich (von Tom), 1 eigene offen, 3 erledigt', g.toMe.length === 1 && g.toMe[0].requested_by === tom && g.mine.length === 1 && g.done.length === 3);
  check('antworten nur der andere, nur offen; zurückziehen nur eigene', W.canAnswer(g.toMe[0], anna) && !W.canAnswer(g.toMe[0], tom) && W.canWithdraw(g.mine[0], anna) && !W.canWithdraw(g.mine[0], tom) && !W.canAnswer(g.done[0], anna));
  const e = (o) => ({ id: 'e', family_id: 'f', child_id: null, title: 'x', amount_cents: 1000, paid_by_slot: 'a', split_pct_a: 50, receipt: null, status: 'open', decided_by: null, decided_at: null, decline_reason: null, created_by: tom, created_at: '2026-11-01T10:00:00Z', deleted_at: null, ...o });
  const A = (x, slot = 'a', alone = false) => W.expenseActions(e(x), anna, slot, alone).join(',');
  check('Ausgabe des anderen, offen → bestätigen/ablehnen', A({}) === 'confirm,decline');
  check('eigene offene → nur löschen', A({ created_by: anna }) === 'delete');
  check('bestätigt, ich habe bezahlt → Ausgleich erhalten', A({ status: 'confirmed', paid_by_slot: 'a' }) === 'settle');
  check('bestätigt, der andere hat bezahlt → nichts (bestätigt der Empfänger)', A({ status: 'confirmed', paid_by_slot: 'b' }) === '');
  check('allein: offen → erledigt markieren + löschen', A({ created_by: anna }, 'a', true) === 'settle,delete');
  check('gelöscht/abgelehnt/ausgeglichen → keine Knöpfe', A({ deleted_at: '2026-11-02T00:00:00Z' }) === '' && A({ status: 'declined' }) === '' && A({ status: 'settled' }) === '');
  const bal = B.balance(DB.expenses);
  check('Saldo Beispiel: 25,10 € an Anna offen, 179,90 € unbestätigt', bal.net === 2510 && bal.pending === 17990, bal);
  check('Gruppen zu zweit wie App', W.expenseGroups(DB.expenses, anna, false).map(([t, l]) => `${t}:${l.length}`).join('|') === 'Wartet auf dich:1|Wartet auf den anderen:1|Bestätigt, Ausgleich offen:2|Erledigt:2');
  check('ungelesen: 2 Nachrichten von Tom', W.unreadIds(DB, anna).length === 2);
}

console.log('\n[4 Familie Pro]');
{
  check('proOffen: nur true', W.proOffen(true) && !W.proOffen(false) && !W.proOffen(null));
  const rpcNull = { rpc: async () => ({ data: null, error: null }) };
  const rpcFehler = { rpc: async () => ({ data: null, error: { message: 'kaputt' } }) };
  const rpcJa = { rpc: async () => ({ data: true, error: null }) };
  check('family_pro_active: null/Fehler → null (gesperrt), true → true', (await D.familyPro(rpcNull)) === null && (await D.familyPro(rpcFehler)) === null && (await D.familyPro(rpcJa)) === true);
  const aus = quelle('src/wechselzeit/pages/Ausgaben.tsx');
  const ver = quelle('src/wechselzeit/pages/Verlauf.tsx');
  check('Ausgaben: Eintragen nur mit proOffen oder freier Gratis-Ausgabe, vor dem Speichern Pro frisch beim Server', /const open = proOffen\(pro\)/.test(aus) && /const kannEintragen = open \|\| \(gratis && lage\.rest > 0\)/.test(aus) && /\{kannEintragen && \(\s*<button[^>]*onClick=\{\(\) => setAdding\(true\)\}/.test(aus) && /const pro = await familyPro\(client\);\s*if \(pro !== true && !gratisFrei\)/.test(aus));
  check('PDF nur mit proOffen (sonst gesperrter Knopf + Hinweis)', /if \(!open\) return;/.test(ver) && /PDF erstellen \(Familie Pro\)/.test(ver));
  check('kein Kauf auf den Arbeitsseiten (kein Paddle/RevenueCat/Kauf-Link in Ausgaben, Verlauf, Teilen, Bereich)', !/paddle|revenuecat|pay\.rev\.cat|webCheckout/i.test(['src/wechselzeit/parts.tsx', 'src/wechselzeit/pages/Ausgaben.tsx', 'src/wechselzeit/pages/Verlauf.tsx', 'src/wechselzeit/WechselzeitArea.tsx'].map(code).join('\n')));
  // Runde 2 (02.12.2026): Familie Pro im Browser — eine eigene Seite, nur Eltern, im Menü erst mit dem Schalter (bzw. Sandbox)
  const bereich = code('src/wechselzeit/WechselzeitArea.tsx');
  const abo = code('src/wechselzeit/pages/Abo.tsx');
  check('Familie Pro im Browser: Route „abo“ nur für Eltern, Menüpunkt nur mit einzelKonfig (Schalter bzw. ?kasse=sandbox)',
    /<Route path="abo" element=\{<NurEltern><AboPage \/><\/NurEltern>\} \/>/.test(bereich) && /const kaufen = !!einzelKonfig\(app\.id, \{ env: import\.meta\.env, search \}\);/.test(bereich) && /\{kaufen && \(\s*<NavLink to=\{`\$\{base\}\/abo`\}>/.test(bereich));
  check('Familie Pro im Browser: keine Kasse, wenn Familie Pro schon läuft (egal welcher Elternteil) oder nicht prüfbar; Rechtstexte + Kündigungsseite der App-Website',
    /sperre=\{\s*pro === true \?/.test(abo) && /: pro === null \?/.test(abo) && /recht=\{\{ agb: `\$\{app\.landingUrl\}\/agb\.html`/.test(abo) && /kuendigen=\{`\$\{app\.landingUrl\}\/kuendigen\.html`\}/.test(abo) && /fuer="eure Familie"/.test(abo));
  check('Kauf im Browser: „Verträge hier kündigen“ (§ 312k) unter jeder Seite des Bereichs, nur mit Schalter, Ziel kuendigen.html der App-Website',
    /\{kaufen && <LegalLinks base=\{app\.landingUrl\} kuendigen=\{`\$\{app\.landingUrl\}\/kuendigen\.html`\} \/>\}\s*<\/main>/.test(bereich) && /<Outlet \/>/.test(bereich));
  check('Kündigungs-Link im Gesetzeswortlaut „Verträge hier kündigen“', /Verträge hier kündigen/.test(quelle('src/components/LegalLinks.tsx')) && /Verträge hier kündigen/.test(quelle('src/components/EinzelKaufseite.tsx')) && !/Vertrag hier kündigen/.test(quelle('src/components/LegalLinks.tsx') + quelle('src/components/EinzelKaufseite.tsx')));
}

console.log('\n[5 Server-Wege wie die App]');
{
  const sb = C.beispielClient(daten);
  const db = await D.loadFamily(sb, daten.nutzer.id);
  check('Familie geladen über member → family → Tabellen', db?.family.name === 'Familie Berger' && db.members.length === 2 && db.swaps.length === 5 && db.messages.length === 10 && db.expenses.length === 6);
  check('Nachrichten und Verlauf zeitlich sortiert', db.messages.every((m, i, l) => !i || l[i - 1].created_at <= m.created_at) && db.logs.every((m, i, l) => !i || l[i - 1].at <= m.at));
  check('fremdes Konto ohne Familie → null', (await D.loadFamily(sb, 'b0000099-0000-4000-8000-000000000001')) === null);
  // Schreiben: genau die Felder der App
  const calls = [];
  const spion = {
    from: (t) => ({ insert: async (row) => (calls.push({ t, row }), { error: null }) }),
    rpc: async (name, args) => (calls.push({ rpc: name, args }), { data: null, error: null }),
  };
  await D.sendMessage(spion, 'fam', '  Hallo  ', 'school');
  const m = calls.at(-1);
  check('Nachricht: insert message mit id/family_id/topic/body/photos[] — ohne sender_id/created_at (setzt der Server)', m.t === 'message' && m.row.body === 'Hallo' && m.row.topic === 'school' && Array.isArray(m.row.photos) && !m.row.photos.length && !('sender_id' in m.row) && !('created_at' in m.row) && /^[0-9a-f-]{36}$/.test(m.row.id));
  let leer = false;
  try { await D.sendMessage(spion, 'fam', '   ', null); } catch { leer = true; }
  check('leere Nachricht wird nicht gesendet', leer);
  await D.answerSwap(spion, 's1', true, '  ok ');
  await D.withdrawSwap(spion, 's2');
  await D.decideExpense(spion, 'e1', 'decline', ' zu teuer ');
  await D.deleteExpense(spion, 'e2');
  const r = calls.filter((c) => c.rpc).map((c) => `${c.rpc}:${JSON.stringify(c.args)}`).join(' | ');
  check('RPCs wie App: swap_answer/swap_withdraw/expense_decide/expense_delete mit p_-Parametern', r === 'swap_answer:{"p_id":"s1","p_accept":true,"p_note":"ok"} | swap_withdraw:{"p_id":"s2"} | expense_decide:{"p_id":"e1","p_decision":"decline","p_reason":"zu teuer"} | expense_delete:{"p_id":"e2"}', r);
  await D.addExpense(spion, 'fam', { childId: null, title: ' Jacke ', amountCents: 4990, paidBy: 'a', splitPctA: 50 });
  const x = calls.at(-1);
  check('Ausgabe: insert ohne Status/Entscheidung/Ersteller (setzt der Server), Beleg null', x.t === 'expense' && x.row.title === 'Jacke' && x.row.receipt === null && !('status' in x.row) && !('created_by' in x.row) && !('decided_by' in x.row));
  await D.markRead(spion, 'u1', ['m1']);
  check('gelesen: insert message_read {message_id, user_id}', JSON.stringify(calls.at(-1)) === '{"t":"message_read","row":{"message_id":"m1","user_id":"u1"}}');
  const src = ['src/wechselzeit/data.ts', ...readdirSync(path.resolve(import.meta.dirname, '../src/wechselzeit/pages')).map((f) => `src/wechselzeit/pages/${f}`)].map(code).join('\n');
  check('kein update/delete/upsert und kein Upload/Löschen im Speicher (Nachrichten unveränderbar, Fotos nur in der App)', !/\.update\(|\.delete\(|\.upsert\(|\.upload\(|\.remove\(/.test(src));
  check('member nur mit genannten Spalten (push_token gesperrt)', /MEMBER_COLS = 'family_id, user_id, slot, display_name, color, created_at'/.test(quelle('src/wechselzeit/data.ts')));
}

console.log('\n[6 Auszug als PDF]');
{
  const db = structuredClone({ family: daten.tabellen.family[0], members: daten.tabellen.member, children: daten.tabellen.child, patterns: daten.tabellen.plan_pattern, overrides: daten.tabellen.plan_override, swaps: daten.tabellen.swap_request, events: daten.tabellen.event, messages: daten.tabellen.message, reads: daten.tabellen.message_read, expenses: daten.tabellen.expense, logs: daten.tabellen.log });
  db.messages.push({ id: 'x', family_id: db.family.id, sender_id: daten.nutzer.id, topic: null, body: '<script>alert(1)</script>', photos: [], created_at: new Date().toISOString() });
  db.members[1].color = '#fff;background:url(https://boese.example)';
  const heute = P.localDay();
  const html = PDF.buildHtml(db, { from: P.addDays(heute, -400), to: heute });
  check('Titel und Hinweis wie App („Auszug aus Wechselzeit“, keine rechtliche Bewertung)', html.includes('<h1>Auszug aus Wechselzeit</h1>') && html.includes('keine rechtliche Bewertung'));
  check('Texte maskiert (kein eingeschleustes Skript)', !html.includes('<script>alert') && html.includes('&lt;script&gt;'));
  check('Elternfarbe ungültig → Standard (keine fremde Adresse im Bericht)', !html.includes('boese.example'));
  const [vj, vm] = P.addDays(heute, -400).split('-').map(Number);
  const [bj, bm] = heute.split('-').map(Number);
  check('alle Monate des Zeitraums im Plan, für beide Kinder', (html.match(/<div class="month">/g) ?? []).length === ((bj - vj) * 12 + bm - vm + 1) * 2);
  check('Saldo im Bericht (25,10 € an Anna)', /Ausgleich offen[^<]*25,10\s€ an Anna/.test(html));
}

console.log('\n[7 Registry und Anmeldung]');
{
  const reg = quelle('src/apps/registry.ts');
  const eintrag = /id: 'wechselzeit',[\s\S]*?\n  \},/.exec(reg)?.[0] ?? '';
  check('Wechselzeit: auf der Startseite (seit 02.12.2026), notInSuite, eigeneMarke, privatApp, Projekt trhiwxgjelpurkpmhpft', /unlisted: false/.test(eintrag) && /notInSuite: true/.test(eintrag) && /eigeneMarke: true/.test(eintrag) && /privatApp: true/.test(eintrag) && /supabase: WECHSELZEIT_SUPABASE/.test(eintrag) && /trhiwxgjelpurkpmhpft\.supabase\.co/.test(reg));
  const key = /WECHSELZEIT_SUPABASE[\s\S]*?anonKey:\s*'([^']+)'/.exec(reg)?.[1] ?? '';
  const claim = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString() || '{}');
  check('nur der öffentliche anon-Schlüssel (nie service_role)', claim.role === 'anon' && claim.ref === 'trhiwxgjelpurkpmhpft');
  check('keine eigene Kasse in der registry (kein webCheckout/paddleKasse); revenueCat nur der öffentliche App-Schlüssel (Lesen: läuft schon ein Abo?)',
    !/webCheckout|paddleKasse/.test(eintrag) && /revenueCat: 'goog_[A-Za-z0-9]+',/.test(eintrag));
  const login = quelle('src/auth/LoginScreen.tsx');
  const area = quelle('src/components/AppArea.tsx');
  check('Anmeldung: ohne Dexware-Übersicht, „im Browser“ statt „Dashboard“, Rechtstexte der App-Website', /\{!app\.privatApp && dexwareAngeboteSichtbar\(null\) && <SuiteHint \/>\}/.test(login) && /app\.privatApp \? `\$\{app\.name\} im Browser`/.test(login) && /<LegalLinks\s+base=\{app\.privatApp \? app\.landingUrl : undefined\}\s+kuendigen=\{kuendigenUrl\(app\)\}\s+seiten=\{fussRecht\(app\.landingUrl\)\}\s*\/>/.test(login) &&
    /export const KUENDIGUNG_SEITE: readonly string\[\] = \['wechselzeit'/.test(quelle('src/lib/einzelKasse.ts')));
  check('Kopfzeile: kein Knopf „Alle Dashboards“ bei privatApp', /\{!app\.privatApp && dexwareLinks && \(\s*<Link\s+className="btn ghost small all-dash"/.test(area));
  check('App-Symbol vorhanden (public/icons/wechselzeit.png)', statSync(path.resolve(import.meta.dirname, '../public/icons/wechselzeit.png')).size > 1000);
  check('Bereich in App.tsx eingetragen', /wechselzeit: lazy\(\(\) =>\s*import\('\.\/wechselzeit\/WechselzeitArea'\)/.test(quelle('src/App.tsx')));
}

console.log('\n[8 Familie Pro neu: Gratis-Ausgaben, Bezugsperson, ohne Server-Nachtrag wie vorher]');
{
  const G = await lade('src/wechselzeit/lib/proGrenzen.ts');
  const E = await lade('src/wechselzeit/lib/errors.ts');
  const ex = (at, del = null) => ({ id: at, family_id: 'f', child_id: null, title: 'x', amount_cents: 100, paid_by_slot: 'a', split_pct_a: 50, receipt: null, status: 'open', decided_by: null, decided_at: null, decline_reason: null, created_by: 'u', created_at: at, deleted_at: del });
  const liste = [ex('2026-12-01T08:00:00Z'), ex('2026-12-15T08:00:00Z'), ex('2026-12-16T08:00:00Z', '2026-12-16T09:00:00Z'), ex('2026-11-30T22:00:00Z'), ex('2026-11-30T23:30:00Z')];
  const jetzt = new Date('2026-12-20T10:00:00Z');
  check('Gratis-Lage: Pro → keine Grenze (null)', W.gratisLage(true, 5, liste, jetzt) === null);
  check('Gratis-Lage: Server ohne Gratis-Ausgaben (0) → null = wie vorher', W.gratisLage(false, 0, liste, jetzt) === null && W.gratisLage(null, 0, liste, jetzt) === null);
  const l = W.gratisLage(false, 5, liste, jetzt);
  check('Gratis-Lage Dezember: 3 gezählt (Wien: 30.11. 23:30 UTC = Dezember; gelöschte zählen nicht), noch 2 frei', l?.monat === '2026-12' && l.genutzt === 3 && l.rest === 2, l);
  check('Pro unbekannt (null) zählt wie ohne Pro', W.gratisLage(null, 5, liste, jetzt)?.rest === 2);
  check('Zähler-Text wie die App', W.zaehlerText(l) === 'Gratis: noch 2 von 5 Ausgaben im Dezember.' && W.zaehlerText({ monat: '2026-12', genutzt: 5, grenze: 5, rest: 0 }) === 'Gratis: alle 5 Ausgaben im Dezember erfasst. Weitere mit Familie Pro.' && W.zaehlerText(null) === null);
  check('Pro-Liste: ohne Gratis-Ausgaben die bisherige, sonst „ohne Monatsgrenze“', W.proFeatures(0).join('|') === 'Mehrere Kinder|Ausgaben mit Belegen und Ausgleich|Auszug als PDF (Verlauf, Plan, Nachrichten, Ausgaben)|Fotos in Nachrichten' && W.proFeatures(5)[1] === 'Ausgaben ohne Monatsgrenze, mit Belegen und Ausgleich');
  check('Fehlertexte wie die neue App (Monatsgrenze, Lesezugang)', E.errorText({ message: 'pro required: expenses (monthly limit 5)' }) === 'Diesen Monat sind die Gratis-Ausgaben schon erfasst. Weitere Ausgaben gehören zu Familie Pro.' && E.errorText({ message: 'pro required: expenses' }) === 'Ausgaben gehören zu Familie Pro.' && E.errorText({ message: 'not a parent' }) === 'Das können nur die Eltern.');

  // Server-Wege: pro_grenzen / bezug_daten — fehlt der Nachtrag, liefert PostgREST einen Fehler (Funktion unbekannt)
  const fehltRpc = { rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.pro_grenzen' } }) };
  check('pro_grenzen fehlt (Server ohne Nachtrag) → null → Bereich wie vorher (GRENZEN_AUS)', (await D.proGrenzen(fehltRpc)) === null && G.GRENZEN_AUS.ausgabenGratis === 0);
  const g = await D.proGrenzen({ rpc: async (n) => ({ data: n === 'pro_grenzen' ? { v: 1, ausgaben_gratis: 5, ausgaben_monat: 2, kalender: true, bezug: true, bezug_max: 6, pro: false } : null, error: null }) });
  check('pro_grenzen mit Nachtrag → Grenzen', g?.ausgabenGratis === 5 && g.bezug === true);
  check('pro_grenzen „kein_mitglied“/Unsinn → null', (await D.proGrenzen({ rpc: async () => ({ data: { v: 1, fehler: 'kein_mitglied' }, error: null }) })) === null && (await D.proGrenzen({ rpc: async () => { throw new Error('weg'); } })) === null);

  // Konto ohne member-Zeile: ohne Nachtrag „Noch keine Familie“ (null), mit Nachtrag als Bezugsperson nur Plan + Termine
  const sb = C.beispielClient(daten);
  const fremd = 'b0000099-0000-4000-8000-000000000001';
  const ohneNachtrag = { from: sb.from, rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.bezug_daten' } }) };
  check('ohne Nachtrag: Konto ohne Familie → null (Seite „Noch keine Familie“ wie bisher)', (await D.loadBereich(ohneNachtrag, fremd)) === null);
  const elt = await D.loadBereich(sb, daten.nutzer.id);
  check('Elternteil: wie bisher (alle Tabellen, kein bezug)', elt?.bezug === null && elt.db.family.name === 'Familie Berger' && elt.db.messages.length === 10 && elt.db.expenses.length === 6);
  const ROH = {
    v: 1, rolle: 'bezug', name: 'Oma Erna', seit: '2026-12-02T08:00:00Z', ruht: false, heute: '2026-12-02',
    familie: { id: 'f1', name: 'Familie Berger' },
    eltern: [{ slot: 'a', name: 'Anna', farbe: '#2E6E73', dabei: true }, { slot: 'b', name: 'Tom', farbe: '#B7802A', dabei: true }],
    kinder: [{ id: 'k1', name: 'Mia', farbe: null }],
    muster: [{ id: 'm1', child_id: null, start_date: '2026-11-30', cycle_days: 14, slots: [...'aaaaaaabbbbbbb'], handover_time: '17:00', handover_place: 'Schule', valid_until: null, created_at: '2026-11-01T00:00:00Z' }],
    ausnahmen: [],
    termine: [{ id: 't1', child_id: 'k1', title: 'Zahnarzt', starts_at: '2026-12-05T09:00:00Z', ends_at: null, place: 'Praxis', bring_slot: 'a', pickup_slot: null, note: null }],
  };
  const aufrufe = [];
  const bezugRpc = (antworten) => ({ from: sb.from, rpc: async (n) => (aufrufe.push(n), { data: antworten[n]?.() ?? null, error: null }) });
  const be = await D.loadBereich(bezugRpc({ bezug_daten: () => ROH }), fremd);
  check('Bezugsperson: Familie aus bezug_daten, nur Eltern als Mitglieder, keine Nachrichten/Ausgaben/Verlauf/Anfragen', be?.bezug?.name === 'Oma Erna' && be.db.members.length === 2 && be.db.messages.length + be.db.expenses.length + be.db.logs.length + be.db.swaps.length + be.db.reads.length === 0);
  check('… Termin ohne Notiz, Plan rechnet wie die App', be?.db.events[0]?.note === null && P.makeResolver(be.db.patterns, be.db.overrides, 'k1')('2026-12-08')?.slot === 'b');
  check('… Eltern-Namen und -Farben im Format der Ansicht (parentsOf), ich bin keiner', W.parentsOf(be.db, fremd).a.name === 'Anna' && !W.parentsOf(be.db, fremd).a.isMe && !W.parentsOf(be.db, fremd).b.isMe);
  aufrufe.length = 0;
  let geprueft = false;
  const ruht = await D.loadBereich(bezugRpc({ bezug_daten: () => (geprueft ? ROH : { ...ROH, ruht: true, grund: 'pro', muster: undefined, termine: undefined }), bezug_pro_pruefen: () => ((geprueft = true), true) }), fremd);
  check('„ruht, Pro“ → einmal bezug_pro_pruefen, bei Erfolg neu geladen (wie die App)', aufrufe.join(',') === 'bezug_daten,bezug_pro_pruefen,bezug_daten' && ruht?.bezug?.ruht === false, aufrufe);
  const bleibt = await D.loadBereich(bezugRpc({ bezug_daten: () => ({ ...ROH, ruht: true, grund: 'pro' }), bezug_pro_pruefen: () => false }), fremd);
  check('… ohne Erfolg bleibt „ruht“', bleibt?.bezug?.ruht === true);
  check('rolle null (keine Bezugsperson) → null', (await D.loadBereich(bezugRpc({ bezug_daten: () => ({ v: 1, rolle: null }) }), fremd)) === null);

  // Bereich: Bezugsperson sieht nur Plan + Termine, kein Realtime, keine Kalender-Links im Web
  const area = code('src/wechselzeit/WechselzeitArea.tsx');
  for (const seite of ['anfragen', 'nachrichten', 'ausgaben', 'verlauf']) {
    check(`Route „${seite}“ nur für Eltern (NurEltern → Plan)`, new RegExp(`path="${seite}" element=\\{<NurEltern>`).test(area));
  }
  check('Route „termine“ auch für Bezugspersonen', /path="termine" element=\{<TerminePage \/>\}/.test(area));
  check('NurEltern leitet Bezugspersonen zum Plan', /bezug \? <Navigate to=\{base\} replace \/>/.test(area));
  const bezugShell = /function BezugShell\(\) \{[\s\S]*?\n\}/.exec(area)?.[0] ?? '';
  check('Bezugs-Navigation: nur Plan und Termine', (bezugShell.match(/<NavLink /g) ?? []).length === 2 && /\/termine/.test(bezugShell) && !/anfragen|nachrichten|ausgaben|verlauf/.test(bezugShell));
  check('Bezugsperson: kein Realtime (familyId nur für Eltern)', /const familyId = istBezug \? undefined : fam\.data\?\.db\.family\.id;/.test(area));
  check('Bereich lädt über loadBereich (member wie bisher, sonst bezug_daten)', /useAsync\(\(\) => loadBereich\(client, userId\)/.test(area));
  const alles = readdirSync(path.resolve(import.meta.dirname, '../src/wechselzeit'), { recursive: true }).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => code(`src/wechselzeit/${String(f).replace(/\\/g, '/')}`)).join('\n');
  check('kein Kalender-Link im Web (kalender_link/lage/widerrufen werden nicht aufgerufen)', !/rpc\(\s*'kalender_/.test(alles) && !/kalenderLinks\(/.test(alles.replace(/export function kalenderLinks[\s\S]*?\n\}/, '')));
  check('Bezugsperson tritt im Web nicht bei (kein code_einloesen/bezug_beitreten), Eltern-Seiten unverändert', !/code_einloesen|bezug_beitreten|bezug_verlassen|bezug_einladen/.test(alles));
  check('Beispiel-Zugang kennt pro_grenzen (keine Warnung im Beispiel)', /pro_grenzen: \(\) =>/.test(quelle('src/dev/beispiel/wechselzeit.ts')));
}

console.log('\n[9 Schlechtes Netz und andere Währung]');
{
  const F = await lade('src/wechselzeit/lib/format.ts');
  const T = await lade('src/wechselzeit/lib/describe.ts');
  const NETZ = { message: 'TypeError: Failed to fetch' };

  // Kommt nur die Antwort nicht an, darf der zweite Klick nichts doppelt speichern
  const merker = { current: null };
  const eins = D.kennungFuer(merker, ['Hallo', 'school']);
  check('gleiche Eingabe noch einmal → gleiche Kennung', D.kennungFuer(merker, ['Hallo', 'school']) === eins && /^[0-9a-f-]{36}$/.test(eins));
  check('andere Eingabe → neue Kennung', D.kennungFuer(merker, ['Hallo!', 'school']) !== eins);
  const zeilen = new Map();
  let antwortFehlt = true;
  const server = {
    from: () => ({
      insert: async (row) => {
        if (zeilen.has(row.id)) return { error: { code: '23505', message: 'duplicate key value violates unique constraint' } };
        zeilen.set(row.id, row);
        const weg = antwortFehlt;
        antwortFehlt = false;
        return { error: weg ? NETZ : null };
      },
    }),
  };
  const zweimal = async (senden) => {
    zeilen.clear();
    antwortFehlt = true;
    const m = { current: null };
    let erster = false;
    await senden(m).catch(() => { erster = true; });
    await senden(m);
    return erster && zeilen.size === 1;
  };
  check('Nachricht: gespeichert, Antwort fehlt, noch einmal gesendet → steht einmal da', await zweimal((m) => D.sendMessage(server, 'fam', 'Hallo', null, D.kennungFuer(m, ['Hallo', '']))));
  const jacke = { childId: null, title: 'Jacke', amountCents: 4990, paidBy: 'a', splitPctA: 50 };
  check('Ausgabe: ebenso', await zweimal((m) => D.addExpense(server, 'fam', jacke, D.kennungFuer(m, jacke))));
  const nach = quelle('src/wechselzeit/pages/Nachrichten.tsx');
  const aus = quelle('src/wechselzeit/pages/Ausgaben.tsx');
  check('beide Seiten geben die Kennung mit und laden nach einem Fehler neu', /sendMessage\(client, db\.family\.id, text, topic \|\| null, id\)/.test(nach) && /addExpense\(client, db\.family\.id, neu, id\)/.test(aus) && [nach, aus].every((q) => /setError\(errorText\(e(rr)?\)\);\s+refresh\(\);/.test(q)));
  check('nach dem Senden beginnt eine neue Nachricht mit neuer Kennung', /kennung\.current = null;\s+setText\(''\);/.test(nach));

  // Eine Störung ist kein „Noch keine Familie“
  const sb = C.beispielClient(daten);
  const fremd = 'b0000099-0000-4000-8000-000000000001';
  const wirft = async (fehler) => {
    try {
      await D.loadBereich({ from: sb.from, rpc: async () => ({ data: null, error: fehler }) }, fremd);
      return false;
    } catch (e) {
      return e.message === fehler.message;
    }
  };
  check('Bezugsperson: keine Verbindung oder Server überlastet → Fehler, nicht „Noch keine Familie“', (await wirft(NETZ)) && (await wirft({ code: '57014', message: 'canceling statement due to statement timeout' })));

  // Währung der Familie
  const familie = (o, mitSpalte = true) => {
    const gefragt = [];
    const echt = sb.from('family');
    return {
      gefragt,
      from: (tabelle) => {
        if (tabelle !== 'family') return sb.from(tabelle);
        return {
          select: (spalten) => {
            gefragt.push(spalten.includes('waehrung'));
            if (!mitSpalte && spalten.includes('waehrung')) return { eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '42703', message: 'column family.waehrung does not exist' } }) }) };
            return { eq: (s, w) => ({ maybeSingle: async () => { const a = await echt.select('*').eq(s, w).maybeSingle(); return { ...a, data: a.data && { ...a.data, ...o } }; } }) };
          },
        };
      },
    };
  };
  const glatt = (s) => s.replace(/\s/g, ' ');
  const laden = async (o, spalte) => { const k = familie(o, spalte); const db = await D.loadFamily(k, daten.nutzer.id); return { k, db }; };
  const franken = await laden({ waehrung: 'CHF' });
  check('Familie in Franken → Beträge in CHF, Feld „Betrag in CHF“', glatt(F.fmtMoney(4990)) === '49,90 CHF' && F.waehrungKurz() === 'CHF');
  const satz = (kind, data) => glatt(T.logText({ kind, data }, { a: 'Anna', b: 'Tom' }, 'Anna'));
  check('… Verlauf ebenso', satz('expense_added', { title: 'Jacke', amount_cents: 4990 }) === 'Anna hat die Ausgabe „Jacke“ (49,90 CHF) eingetragen.');
  check('… und der Auszug: kein €', (() => { const h = glatt(PDF.buildHtml(franken.db, { from: '2026-10-01', to: '2026-12-31' }).replace(/&nbsp;/g, ' ')); return h.includes(' CHF') && !h.includes('€'); })());
  check('Wechsel der Währung steht mit alt und neu im Verlauf, andere Änderungen wie bisher', satz('family_changed', { art: 'waehrung', alt: 'EUR', neu: 'CHF' }) === 'Anna hat die Währung von EUR auf CHF geändert.' && satz('family_changed', { name: 'x' }) === 'Anna hat die Familien-Einstellungen geändert.');
  check('… mehr als 100.000,00 geht wie am Server', F.parseMoney('250.000,00') === 25_000_000);
  await laden({ waehrung: 'HUF' });
  check('Forint ohne Nachkommastellen, wenn ganz', glatt(F.fmtMoney(1_250_000)) === '12.500 HUF');
  await laden({ waehrung: 'EUR' });
  check('Euro wie bisher: Zeichen, Höchstbetrag', glatt(F.fmtMoney(8450)) === '84,50 €' && F.waehrungKurz() === '€' && F.parseMoney('100.000,00') === 10_000_000 && F.parseMoney('100.000,01') === null);
  await laden({ waehrung: 'XYZ' });
  check('unbekannte Währung → Euro', F.waehrungKurz() === '€');
  const ohne = await laden({}, false);
  check('Server ohne die Spalte: Familie lädt trotzdem, in Euro', ohne.db?.family.name === 'Familie Berger' && ohne.k.gefragt.join() === 'true,false' && F.waehrungKurz() === '€');
  const danach = await laden({}, false);
  check('… und die Spalte wird danach nicht mehr abgefragt', danach.k.gefragt.join() === 'false');
}

ende();
