// Laufzettel — Arbeitszeitbuch (je Person, Monat) und Stundenzettel (je Auftrag/Kunde) zum Drucken / „Als PDF speichern“
// (Ausgabe über lib/print.ts → Browser-Druckdialog). Aufbau wie AngebotDex (installateurdex/planung/zeitbuchDruck.ts).
// Das Druckfenster hat denselben Ursprung wie das Dashboard — deshalb wird JEDER Wert maskiert (esc), Bilder gibt es keine.
// Eigenständige Marke: im sichtbaren Inhalt nur „Laufzettel“.

import { dayKey, parseDay, WD_SHORT } from '../logic';
import type { ZeitAenderung, ZeitBlock } from '../types';
import {
  datumLang,
  fmtHM,
  fmtSaldo,
  fmtStd,
  fussnoten,
  lawBuch,
  lawName,
  monatName,
  stunden2,
  stundenText,
  uhr,
  sollGezaehlt,
  zeitraumSumme,
  type LawLand,
  type Soll,
  type TagZeile,
  type ZettelZeile,
} from './logic';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pad = (n: number) => String(n).padStart(2, '0');
const tagText = (key: string) => {
  const d = parseDay(key);
  return `${WD_SHORT[d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.`;
};
const heuteText = (now: number) => {
  const d = new Date(now);
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const css = `
  @page{margin:13mm 11mm} body{font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif;font-size:9pt;color:#1B1F24;margin:0}
  .bar{height:6px;background:#1B1F24;border-radius:3px;margin-bottom:12px}
  h1{font-size:16pt;margin:0 0 2px} .sub{color:#646B74} .firm{font-size:8.5pt;color:#4A5560;margin-top:2px}
  .kpis{display:flex;gap:8px;margin:12px 0 8px} .kpi{flex:1;background:#F3F4F6;border-radius:8px;padding:7px 9px;font-size:8pt;color:#646B74}
  .kpi b{display:block;font-size:13pt;color:#1B1F24}
  table{width:100%;border-collapse:collapse;margin-top:6px} thead{display:table-header-group} tr{page-break-inside:avoid}
  th{text-align:left;border-bottom:2px solid #1B1F24;padding:3px 4px;font-size:7.2pt;color:#646B74;text-transform:uppercase;letter-spacing:.3px}
  td{border-bottom:1px solid #E5E7EB;padding:3px 4px;vertical-align:top} .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .day{white-space:nowrap;font-weight:700} tr.frei td{color:#9AA0A6;background:#FAFAF8} .tot td{font-weight:800;border-top:2px solid #1B1F24}
  .m{color:#8A9098;font-size:7.5pt} sup{color:#B45309;font-weight:700} .warn{color:#B45309}
  .box{border:1.5px solid #D5DBE2;border-radius:8px;padding:7px 11px;margin-top:10px;page-break-inside:avoid} .box b.t{display:block;font-size:7.5pt;text-transform:uppercase;letter-spacing:.4px;color:#646B74;margin-bottom:3px}
  .box ol,.box ul{margin:2px 0 0;padding-left:18px} .box li{margin:1px 0}
  .sig{display:flex;gap:28px;margin-top:24px;page-break-inside:avoid} .sig div{flex:1} .line{border-bottom:1px solid #333;height:34px} .lab{font-size:8pt;color:#555;margin-top:3px}
  footer{margin-top:14px;color:#8A9098;font-size:7pt;line-height:1.5} section{page-break-after:always} section:last-child{page-break-after:auto}`;

export interface BuchPerson {
  name: string;
  /** jeder Kalendertag des Monats (tageDerPerson) */
  tage: TagZeile[];
  /** alle Blöcke der Person im Monat (auch gestrichene) — für die Fußnoten */
  blocks: ZeitBlock[];
  verlauf: ZeitAenderung[];
}

/** Arbeitszeitbuch eines Monats: eine Seite je Person, jeder Kalendertag, Fußnoten je Korrektur/Nachreichung, Unterschriften. */
export function arbeitszeitbuchHtml(o: { orgName: string; monat: Date; land: LawLand; soll: Soll | null; /** Betrieb hat kein Land gewählt (buchOrg) */ ohneLand?: boolean; personen: BuchPerson[]; now: number }): string {
  const titel = `${monatName(o.monat.getMonth(), o.land)} ${o.monat.getFullYear()}`;
  const mitSoll = !!o.soll;
  const heuteKey = dayKey(new Date(o.now));
  const sections = o.personen.map((p) => {
    const fn = fussnoten(p.blocks, p.verlauf);
    let sollLaeuft = false;
    const summe = zeitraumSumme(p.tage, { soll_woche_min: o.soll?.wocheMin ?? null, soll_tage: o.soll?.tage ?? [] }, o.now);
    const hinweise = p.tage.filter((t) => t.hinweise.length);
    const rows = p.tage
      .map((t) => {
        const nrs = [...new Set([...t.blocks, ...t.gestrichen].flatMap((b) => fn.je.get(b.id) ?? []))];
        const sup = nrs.length ? `<sup>${nrs.join(',')}</sup>` : '';
        // Zeile = was in die Summe eingeht (laufender Tag: höchstens das Gearbeitete), sonst passt die Summe nicht zur Spalte
        const sollT = sollGezaehlt(t, heuteKey);
        if (sollT !== t.soll) sollLaeuft = true;
        const sollZelle = mitSoll ? `<td class="n">${sollT ? fmtHM(sollT) : ''}</td>` : '';
        if (!t.blocks.length) {
          const leer = t.feiertag ? `<b>${esc(t.feiertag)}</b>` : parseDay(t.key).getDay() === 0 || parseDay(t.key).getDay() === 6 ? 'frei' : '—';
          return `<tr class="frei"><td class="day">${esc(tagText(t.key))}${sup}</td><td colspan="${mitSoll ? 7 : 6}">${leer}${t.gestrichen.length ? ` <span class="m">(gestrichen)</span>` : ''}</td></tr>`;
        }
        const ende = t.ende ? `${esc(uhr(t.ende))}${dayKey(new Date(t.ende)) !== t.key ? ' <span class="m">+1</span>' : ''}` : t.endeFehlt ? '<span class="warn">fehlt</span>' : 'läuft';
        return `<tr class="tag"><td class="day">${esc(tagText(t.key))}${sup}</td><td class="n">${esc(uhr(t.beginn!))}</td><td class="n">${ende}</td><td class="n">${t.summen.pause ? fmtHM(t.summen.pause) : ''}</td><td class="n"><b>${fmtHM(t.summen.arbeit)}</b>${t.hinweise.length ? ' <span class="warn">⚠</span>' : ''}</td><td class="n">${t.summen.kunde ? fmtHM(t.summen.kunde) : ''}</td>${sollZelle}<td>${esc(t.kunden.join(', '))}${t.feiertag ? ` <span class="m">(${esc(t.feiertag)})</span>` : ''}</td></tr>`;
      })
      .join('');
    const kpiSoll = summe.soll !== null ? `<div class="kpi">Soll bis heute / Saldo<b>${fmtHM(summe.soll)} · ${esc(fmtSaldo(summe.saldo ?? 0))}</b></div>` : '';
    const hinweisBox = hinweise.length
      ? `<div class="box"><b class="t">Hinweise Arbeitszeit${lawName(o.land) ? ` (${esc(lawName(o.land))})` : ''} — ohne Gewähr</b><ul>${hinweise.map((t) => `<li><b>${esc(tagText(t.key))}</b>: ${t.hinweise.map(esc).join(' ')}</li>`).join('')}</ul></div>`
      : '';
    const fnBox = fn.liste.length ? `<div class="box"><b class="t">Änderungen und Nachreichungen</b><ol>${fn.liste.map((f) => `<li value="${f.nr}">${esc(f.text)}</li>`).join('')}</ol></div>` : '';
    return `<section>
      <div class="bar"></div>
      <h1>Arbeitszeitbuch ${esc(titel)}</h1>
      <div class="sub"><b>${esc(p.name)}</b></div>
      <div class="firm">${esc(o.orgName)}</div>
      <div class="kpis"><div class="kpi">Arbeitszeit<b>${fmtStd(summe.arbeit)}</b></div><div class="kpi">davon beim Kunden<b>${fmtStd(summe.kunde)}</b></div><div class="kpi">Arbeitstage<b>${summe.tage}</b></div><div class="kpi">Pausen<b>${fmtStd(summe.pause)}</b></div>${kpiSoll}</div>
      <table><thead><tr><th>Tag</th><th class="n">Beginn</th><th class="n">Ende</th><th class="n">Pause</th><th class="n">Arbeitszeit</th><th class="n">beim Kunden</th>${mitSoll ? '<th class="n">Soll</th>' : ''}<th>Kunden</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr class="tot"><td colspan="4">Summe ${esc(titel)}</td><td class="n">${fmtHM(summe.arbeit)}</td><td class="n">${fmtHM(summe.kunde)}</td>${mitSoll ? `<td class="n">${summe.soll !== null ? fmtHM(summe.soll) : ''}</td>` : ''}<td>${summe.saldo !== null ? `Saldo ${esc(fmtSaldo(summe.saldo))}` : ''}</td></tr></tfoot></table>
      ${fnBox}${hinweisBox}
      <div class="sig"><div><div class="line"></div><div class="lab">Datum, Unterschrift Mitarbeiter/in</div></div><div><div class="line"></div><div class="lab">Datum, Unterschrift Arbeitgeber/in</div></div></div>
      <footer>${esc(lawBuch(o.land))} — Beginn, Ende, Pausen und Dauer der Arbeitszeit je Tag, gestempelt in der Laufzettel-App. Arbeitszeit = Beginn bis Ende ohne Pausen; Fahrten zwischen Kunden zählen zur Arbeitszeit. Ein Arbeitstag gehört zum Tag seines Beginns (+1 = Ende am Folgetag). Gestrichene Zeiten zählen nicht.${o.ohneLand ? ' Für den Betrieb ist kein Land gewählt, deshalb ohne Feiertage, Soll und Gesetzes-Hinweise.' : ''}${sollLaeuft ? ' Der laufende Tag zählt beim Soll höchstens die schon gearbeitete Zeit, nach Feierabend voll.' : ''} Hochgestellte Zahlen verweisen auf „Änderungen und Nachreichungen“ (wer, wann, alter und neuer Wert, Grund) — nichts wird still geändert.${p.blocks.some((b) => b.nachgetragen && !b.korrigiert_am) ? ' Einzelne Uhrzeiten hat die Person selbst nachgetragen (in der App vermerkt).' : ''} Hinweise ohne Gewähr, keine Rechtsberatung. Erstellt am ${esc(heuteText(o.now))} mit Laufzettel.</footer>
    </section>`;
  });
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"/><title>${esc(`Arbeitszeitbuch ${titel} – ${o.orgName}`)}</title><style>${css}</style></head><body>${sections.join('') || '<p>Keine Zeiten.</p>'}</body></html>`;
}

/** Stundenzettel je Auftrag oder Kunde zum Gegenzeichnen (Helfer mit eigener Zeile, Anfahrt auf Wunsch). */
export function stundenzettelHtml(o: { orgName: string; titel: string; unter?: string | null; zeilen: ZettelZeile[]; notiz?: string | null; now: number }): string {
  const tage = [...new Set(o.zeilen.map((z) => z.key))].sort();
  const zeitraum = tage.length ? (tage.length === 1 ? datumLang(o.zeilen[0].von) : `${datumLang(o.zeilen.find((z) => z.key === tage[0])!.von)} – ${datumLang(o.zeilen.filter((z) => z.key === tage[tage.length - 1]).pop()!.von)}`) : '';
  // Summe aus den gerundeten Zeilen (wie die Excel-Listen)
  const summe = Math.round(o.zeilen.reduce((s, z) => s + stunden2(z.min), 0) * 100) / 100;
  const rows = o.zeilen
    .map(
      (z) =>
        `<tr><td class="day">${esc(tagText(z.key))}</td><td>${esc(z.person)}${z.helfer ? ' <span class="m">(Helfer)</span>' : ''}${z.anfahrt ? ' <span class="m">— Anfahrt</span>' : ''}</td><td class="n">${esc(uhr(z.von))}</td><td class="n">${z.bis ? esc(uhr(z.bis)) : 'läuft'}</td><td class="n">${esc(stundenText(z.min))}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"/><title>${esc(`Stundenzettel ${o.titel}`)}</title><style>${css}</style></head><body>
    <div class="bar"></div>
    <h1>Stundenzettel</h1>
    <div class="sub"><b>${esc(o.titel)}</b>${o.unter ? ` · ${esc(o.unter)}` : ''}</div>
    <div class="firm">${esc(o.orgName)}${zeitraum ? ` · ${esc(zeitraum)}` : ''}</div>
    <table><thead><tr><th>Datum</th><th>Mitarbeiter/in</th><th class="n">von</th><th class="n">bis</th><th class="n">Std.</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="5">Keine Zeiten.</td></tr>'}</tbody>
    <tfoot><tr class="tot"><td colspan="4">Summe</td><td class="n">${esc(summe.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }))}</td></tr></tfoot></table>
    ${o.notiz ? `<div class="box"><b class="t">Notiz beim Fertigmelden</b>${esc(o.notiz)}</div>` : ''}
    <div class="sig"><div><div class="line"></div><div class="lab">Datum, Unterschrift Kunde — Arbeitsstunden bestätigt</div></div><div><div class="line"></div><div class="lab">Datum, Unterschrift ${esc(o.orgName || 'Betrieb')}</div></div></div>
    <footer>Zeiten „beim Kunden“ aus der Laufzettel-App, je Person eine Zeile (Helfer eigene Zeile); Stunden je Zeile auf 2 Stellen gerundet, Summe aus den gerundeten Zeilen.${o.zeilen.some((z) => z.anfahrt) ? ' „Anfahrt“ = Fahrt direkt vor dem Termin.' : ''} Erstellt am ${esc(heuteText(o.now))} mit Laufzettel.</footer>
    </body></html>`;
}
