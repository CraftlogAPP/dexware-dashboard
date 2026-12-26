// Wechselzeit — Auszug als PDF (Familie Pro) im Browser: derselbe Aufbau wie die App (Wechselplan/mobile/src/lib/pdf.ts →
// buildHtml, Stand 02.12.2026): Plan-Kalender je Kind und Monat, Anfragen, Nachrichten, Ausgaben, Verlauf für einen
// Zeitraum. Neutral, ohne Wertung; alle Texte aus Daten werden HTML-maskiert. Ausgabe über das Druckfenster
// (lib/print.ts → „Als PDF speichern“). Reine Funktion (ohne React) — tests/wechselzeit-web.test.mjs prüft sie.
import type { DB, Slot } from './types';
import { daysInMonth, makeDay, makeResolver, monthGrid, shiftMonth, splitDay } from './lib/plan';
import { dayOf, fmtDay, fmtMoney, fmtStamp, monthTitle, topicLabel, WD_SHORT } from './lib/format';
import { logText, namesOf, STATUS_TEXT, swapSummary, swapTitle } from './lib/describe';
import { balance } from './lib/balance';

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x888888;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (c: number[]) => '#' + c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
/** Zwei Farben mischen (t = Anteil von b) — wie design/tokens.ts der App. */
export function mix(a: string, b: string, t: number): string {
  const x = rgb(a);
  const y = rgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}

export interface ExportRange {
  from: string;
  to: string;
}

/** So viele Kalendermonate zeigt der Plan höchstens; ist der Zeitraum länger, steht es darüber */
export const PLAN_MONATE = 37;

export function buildHtml(db: DB, range: ExportRange, now: Date = new Date()): string {
  const names = namesOf(db);
  // Elternfarbe nur als #RRGGBB (landet in einem style-Attribut)
  const colorOf = (slot: Slot) => {
    const c = db.members.find((m) => m.slot === slot)?.color ?? '';
    return /^#[0-9a-f]{6}$/i.test(c) ? c : slot === 'a' ? '#2E6E73' : '#B7802A';
  };
  const tint = (slot: Slot) => mix('#FFFFFF', colorOf(slot), 0.28);
  const nameOfUser = (id: string | null) => db.members.find((m) => m.user_id === id)?.display_name || (id ? 'Ehemaliges Mitglied' : '');
  const inRange = (iso: string) => {
    const d = dayOf(iso) ?? '';
    return d >= range.from && d <= range.to;
  };
  const kids = db.children.filter((c) => !c.deleted_at);

  // Plan je Kind und Monat (höchstens drei Jahre; „12 Monate“ zurück berühren 13 Kalendermonate)
  const [fy, fm] = splitDay(range.from)!;
  const [ty, tm] = splitDay(range.to)!;
  const months: [number, number][] = [];
  for (let ym: [number, number] = [fy, fm]; (ym[0] < ty || (ym[0] === ty && ym[1] <= tm)) && months.length < PLAN_MONATE; ym = shiftMonth(ym[0], ym[1], 1)) months.push(ym);
  const [ly, lm] = months[months.length - 1] ?? [ty, tm];
  const planEnde = makeDay(ly, lm, daysInMonth(ly, lm));
  // Wortlaut wie in der App (pdf.planGekuerzt)
  const gekuerzt = planEnde < range.to ? `<p>${esc(`Der Betreuungsplan zeigt höchstens ${PLAN_MONATE} Monate, hier ${fmtDay(range.from)} bis ${fmtDay(planEnde)}. Die Listen darunter umfassen den ganzen Zeitraum.`)}</p>` : '';
  const plan = (kids.length ? kids : [{ id: null as string | null, name: '' }])
    .map((k) => {
      const resolve = makeResolver(db.patterns, db.overrides, k.id);
      const cal = months
        .map(([y, m]) => {
          const rows = monthGrid(y, m)
            .map(
              (w) =>
                `<tr>${w
                  .map((d) => {
                    if (!d) return '<td></td>';
                    const r = resolve(d);
                    const out = d < range.from || d > range.to;
                    return `<td style="background:${r && !out ? tint(r.slot) : '#f3f0ea'};${out ? 'color:#bbb' : ''}">${splitDay(d)![2]}<span>${r && !out ? esc(names[r.slot][0]) : ''}${r?.source === 'override' && !out ? '*' : ''}</span></td>`;
                  })
                  .join('')}</tr>`,
            )
            .join('');
          return `<div class="month"><b>${esc(monthTitle(y, m))}</b><table class="cal"><tr>${WD_SHORT.map((w) => `<th>${w}</th>`).join('')}</tr>${rows}</table></div>`;
        })
        .join('');
      return `${kids.length > 1 ? `<h3>${esc(k.name)}</h3>` : ''}<div class="months">${cal}</div>`;
    })
    .join('');

  const swaps = db.swaps.filter((s) => inRange(s.created_at));
  const messages = db.messages.filter((m) => inRange(m.created_at));
  const expenses = db.expenses.filter((e) => inRange(e.created_at));
  const logs = db.logs.filter((l) => inRange(l.at));
  const readOf = (id: string, sender: string) => db.reads.find((r) => r.message_id === id && r.user_id !== sender)?.read_at;
  const bal = balance(db.expenses);
  const title = `Wechselzeit-Auszug ${fmtDay(range.from)} bis ${fmtDay(range.to)}`;

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
    body{font-family:Georgia,'Times New Roman',serif;color:#2B2620;font-size:10.5pt;margin:28px}
    h1{font-size:20pt;margin:0 0 4px} h2{font-size:13pt;margin:22px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px} h3{font-size:11pt;margin:12px 0 4px}
    .meta{color:#666;font-family:Helvetica,Arial,sans-serif;font-size:9pt} table{border-collapse:collapse;width:100%;font-family:Helvetica,Arial,sans-serif;font-size:9pt}
    td,th{border:1px solid #e3ddd2;padding:4px 5px;vertical-align:top;text-align:left} th{background:#f6f1e7}
    .months{display:flex;flex-wrap:wrap;gap:10px} .month{width:31%;page-break-inside:avoid} .cal td{height:22px;font-size:8pt;width:14%} .cal td span{float:right;font-weight:bold}
    .legend span{display:inline-block;padding:2px 8px;margin-right:8px;border-radius:4px} .foot{margin-top:24px;color:#777;font-size:8.5pt;font-family:Helvetica,Arial,sans-serif}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  </style></head><body>
  <h1>Auszug aus Wechselzeit</h1>
  <div class="meta">Erstellt am ${esc(fmtStamp(now.toISOString()))} · Zeitraum ${esc(fmtDay(range.from))} bis ${esc(fmtDay(range.to))}<br>
  Familie: ${esc(db.family.name)} · Eltern: ${esc(names.a)} und ${esc(names.b)}${kids.length ? ` · Kind${kids.length > 1 ? 'er' : ''}: ${esc(kids.map((k) => k.name).join(', '))}` : ''}</div>

  <h2>Betreuungsplan</h2>${gekuerzt}
  <div class="legend"><span style="background:${tint('a')}">${esc(names.a[0])} = ${esc(names.a)}</span><span style="background:${tint('b')}">${esc(names.b[0])} = ${esc(names.b)}</span> * = Ausnahme oder Tausch. Gemeint ist jeweils die Nacht.</div>
  ${plan}

  <h2>Anfragen (${swaps.length})</h2>
  ${swaps.length ? `<table><tr><th>Gestellt</th><th>Von</th><th>Art</th><th>Inhalt</th><th>Begründung</th><th>Ergebnis</th></tr>${swaps.map((s) => `<tr><td>${esc(fmtStamp(s.created_at))}</td><td>${esc(nameOfUser(s.requested_by))}</td><td>${esc(swapTitle(s))}</td><td>${esc(swapSummary(s, names))}</td><td>${esc(s.reason)}</td><td>${esc(STATUS_TEXT[s.status])}${s.answered_at ? `<br>${esc(fmtStamp(s.answered_at))}${s.answer_note ? ` – „${esc(s.answer_note)}“` : ''}` : ''}</td></tr>`).join('')}</table>` : '<p>Keine.</p>'}

  <h2>Nachrichten (${messages.length})</h2>
  ${messages.length ? `<table><tr><th>Zeit (Server)</th><th>Von</th><th>Thema</th><th>Nachricht</th><th>Gelesen</th></tr>${messages.map((m) => `<tr><td>${esc(fmtStamp(m.created_at))}</td><td>${esc(nameOfUser(m.sender_id))}</td><td>${esc(topicLabel(m.topic) ?? '')}</td><td>${esc(m.body).replace(/\n/g, '<br>')}${m.photos?.length ? `<br><i>${m.photos.length} Foto(s)</i>` : ''}</td><td>${esc(fmtStamp(readOf(m.id, m.sender_id) ?? ''))}</td></tr>`).join('')}</table>` : '<p>Keine.</p>'}

  <h2>Ausgaben (${expenses.length})</h2>
  ${expenses.length ? `<table><tr><th>Eingetragen</th><th>Was</th><th>Betrag</th><th>Bezahlt von</th><th>Aufteilung</th><th>Stand</th></tr>${expenses.map((e) => `<tr><td>${esc(fmtStamp(e.created_at))}</td><td>${esc(e.title)}${e.deleted_at ? ' (gelöscht)' : ''}</td><td>${esc(fmtMoney(e.amount_cents))}</td><td>${esc(names[e.paid_by_slot])}</td><td>${Number(e.split_pct_a)} / ${100 - Number(e.split_pct_a)}</td><td>${esc({ open: 'Offen', confirmed: 'Bestätigt', declined: 'Abgelehnt', settled: 'Ausgeglichen' }[e.status])}${e.decline_reason ? ` – „${esc(e.decline_reason)}“` : ''}</td></tr>`).join('')}</table>
  <p>Ausgleich offen (alle bestätigten, noch nicht ausgeglichenen Ausgaben): ${bal.net === 0 ? 'keiner' : `${esc(fmtMoney(Math.abs(bal.net)))} an ${esc(bal.net > 0 ? names.a : names.b)}`}.</p>` : '<p>Keine.</p>'}

  <h2>Verlauf (${logs.length})</h2>
  ${logs.length ? `<table><tr><th>Zeit (Server)</th><th>Ereignis</th></tr>${logs.map((l) => `<tr><td>${esc(fmtStamp(l.at))}</td><td>${esc(logText(l, names, nameOfUser(l.actor_id) || 'System'))}</td></tr>`).join('')}</table>` : '<p>Keine.</p>'}

  <div class="foot">Auszug aus Wechselzeit, erstellt am ${esc(fmtDay(makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate())))}. Nachrichten, Anfragen und Verlauf lassen sich in Wechselzeit nicht nachträglich ändern; Zeitangaben stammen vom Server. Dieser Auszug enthält keine rechtliche Bewertung.</div>
  </body></html>`;
}
