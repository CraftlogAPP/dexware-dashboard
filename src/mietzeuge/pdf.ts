// Mietzeuge — PDF im Browser: Übergabeprotokoll (Einzug/Zwischenstand/Auszug) und Vergleich Einzug ↔ Auszug. Aufbau und
// Texte wie die App (Mietzeuge/mobile/src/pdf/protocol.ts + common.ts, Stand 02.12.2026; Prüfcode-Satz 09.12.2026, Rechts-Check H5): Prüfcode-Kasten mit QR zur
// Prüfseite, Kennzahlen, Beteiligte, Räume mit Prüfpunkten/Zustand/Notiz/Fotos (Prüfsumme, „aus der Galerie“), Zähler,
// Schlüssel, Unterschriften. Fotos kommen als signierte Links aus dem Speicher (nur Supabase-Links, lib/imgSrc).
// Ausgabe über das Druckfenster (lib/print.ts → „Als PDF speichern“). Reine Funktionen — tests/mietzeuge-web.test.mjs.
// Angeglichen an die App (fix/pdf-schnell, 02.12.2026): A4, ganzes Foto ohne Zuschnitt, „PDF erstellt am …“, Seitenfuß
// mit „Seite x von y“, Tabellenkopf auf jeder Seite, Mängel im Überblick, Raumzeile, „Abgeschlossen am …“ statt
// „Entwurf“, Linie unter der Unterschrift, immer hell.
import { qrSvg } from '../installateurdex/geld/qr';
import { isSafeImgSrc } from '../lib/imgSrc';
import { compare, COMPARE_LABEL, itemsOf, offenImVergleich, pointLabel, protocolRooms, readingsOf, verifyUrl, type Akte } from './lib/akte';
import { marksSvg } from './lib/marks';
import { fmtDay, money } from './lib/util';
import { DEPOSIT_KINDS, METER_KINDS, OTHER_ROLES, PROTOCOL_KINDS, STATES, type FileRef, type Item, type Land, type Protocol } from './types';

export function esc(s: unknown): string {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Foto-Links: Speicherpfad → signierte Adresse */
export type PhotoUrls = Record<string, string>;

export const PDF_CSS = `
  @page { size: A4; margin: 15mm 14mm 17mm; }
  /* Immer hell drucken — auch wenn Browser/System im dunklen Modus sind */
  :root { color-scheme: light only; }
  html, body { background: #FFFFFF; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F1F22; font-size: 10.5pt; line-height: 1.45; margin: 24px; }
  @media print { body { margin: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
  h1 { font-size: 22pt; margin: 0; color: #0F1F22; }
  h2 { font-size: 13pt; margin: 18pt 0 6pt; color: #0B5D57; border-bottom: 2px solid #D5F2EE; padding-bottom: 3pt; page-break-after: avoid; break-after: avoid; }
  .muted { color: #5B6B6E; }
  .brand { display: flex; align-items: center; justify-content: space-between; border-bottom: 3px solid #0F766E; padding-bottom: 8pt; margin-bottom: 12pt; }
  .brand .stand { font-size: 8.5pt; color: #5B6B6E; margin-top: 2pt; }
  .logo { font-weight: 900; font-size: 15pt; color: #0B5D57; }
  .logo span { color: #B7791F; }
  table { width: 100%; border-collapse: collapse; margin-top: 4pt; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th { text-align: left; font-size: 9pt; color: #5B6B6E; border-bottom: 1px solid #D5D8EA; padding: 4pt 5pt; }
  td { border-bottom: 1px solid #ECEEF7; padding: 5pt; vertical-align: top; }
  .num { text-align: right; white-space: nowrap; }
  .grid { display: flex; flex-wrap: wrap; gap: 8pt; }
  .kpi { flex: 1; min-width: 110pt; background: #F1F7F6; border-radius: 8pt; padding: 8pt 10pt; }
  .kpi b { display: block; font-size: 15pt; color: #0B5D57; }
  .pill { display: inline-block; padding: 1pt 6pt; border-radius: 8pt; font-size: 8.5pt; font-weight: 700; background: #D5F2EE; color: #0B5D57; }
  .pill.green { background: #DCFCE7; color: #166534; }
  .pill.amber { background: #FFEDD5; color: #9A3412; }
  .pill.red { background: #FEE2E2; color: #991B1B; }
  .foot { margin-top: 18pt; font-size: 8.5pt; color: #5B6B6E; border-top: 1px solid #E0E2EF; padding-top: 6pt; }
  .avoid { page-break-inside: avoid; break-inside: avoid; }
  .seal { border: 2px solid #B7791F; background: #FCF6E6; border-radius: 10pt; padding: 8pt 10pt; display: flex; gap: 10pt; align-items: center; }
  .seal .qr { width: 78pt; height: 78pt; flex: none; }
  .seal .qr svg { width: 100%; height: 100%; }
  .seal code { font-size: 8pt; word-break: break-all; color: #5B6B6E; }
  .nosign { border: 2px dashed #EA580C; background: #FFF4EA; border-radius: 10pt; padding: 8pt 10pt; color: #9A3412; }
  .nosign code { word-break: break-all; }
  /* Fotos: immer das GANZE Bild (kein Zuschnitt) in einem 120-pt-Rahmen — hochkant 90 × 120, quer 120 × 90
     (vorher schnitt der 4:3-Rahmen „cover“ Hochkant-Fotos zu, oben/unten fehlte ein Teil des Beweisfotos) */
  .photos { display: flex; flex-wrap: wrap; gap: 6pt; margin-top: 4pt; align-items: flex-start; }
  .photos figure { margin: 0; width: 120pt; page-break-inside: avoid; break-inside: avoid; }
  .photos .rahmen { width: 120pt; height: 120pt; display: flex; align-items: center; justify-content: center; background: #F4F7F7; border: 1px solid #DCE6E6; }
  .photos img { display: block; max-width: 118pt; max-height: 118pt; width: auto; height: auto; }
  .photos .mk { position: relative; }
  .photos .mk img { display: block; max-width: none; max-height: none; width: 100%; height: 100%; }
  .photos .mk svg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .photos .foto-fehlt { padding: 6pt; text-align: center; font-size: 8pt; color: #5B6B6E; }
  .photos figcaption { font-size: 6.5pt; color: #5B6B6E; overflow-wrap: anywhere; margin-top: 2pt; line-height: 1.3; }
  .photos figcaption .gal { color: #9A3412; font-weight: 700; word-break: normal; }
  .photos figure.galerie .rahmen { border: 2px solid #EA580C; }
  .sig { display: flex; gap: 16pt; margin-top: 8pt; }
  /* Unterschrift über der Linie, Name darunter (vorher stand die Linie über der Unterschrift) */
  .sig > div { flex: 1; font-size: 9pt; }
  .sig svg, .sig .leer { display: block; width: 100%; height: 70pt; border-bottom: 1px solid #0F1F22; margin-bottom: 3pt; }
  .pair { display: flex; gap: 6pt; }
  .pair > div { flex: 1; }
`;

/** Hinweis unter den Fotos — im Browser werden die Fotos nicht verkleinert, die Prüfsumme gehört zur Originaldatei. */
const PDF_PHOTO_NOTE =
  'Fotos sind vollständig (ohne Zuschnitt) eingebettet. Die Prüfsumme (#…) unter jedem Foto gehört zur Originaldatei in voller Auflösung, die in der App gespeichert ist. Fotos mit dem Vermerk „aus der Galerie“ wurden nicht in der App aufgenommen, ihre Aufnahmezeit ist unbekannt.';

/** Erstellungszeit des PDFs (Datum + Uhrzeit, deutsch). */
export function erstelltAm(d: Date = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())} Uhr`;
}

/** Text für CSS-Inhalte (Seitenfuß): nur harmlose Zeichen, keine Anführungszeichen/Backslashes. */
function cssText(s: string): string {
  return s.replace(/[^A-Za-z0-9ÄÖÜäöüßÀ-ÖØ-öø-ÿ .,:;·()/&+–-]/g, '').slice(0, 90);
}

/** Seitenfuß auf JEDER Seite: links Titel, rechts „Seite x von y“ (Chrome/Edge ab 131; ältere Browser lassen ihn weg). */
export function pageCss(titel: string): string {
  const schrift = "font-size: 7.5pt; color: #5B6B6E; font-family: -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;";
  return `@page { size: A4; margin: 15mm 14mm 17mm;
    @bottom-left { content: "Mietzeuge · ${cssText(titel)}"; ${schrift} }
    @bottom-right { content: "Seite " counter(page) " von " counter(pages); ${schrift} } }`;
}

function header(title: string, sub?: string, stand: string = erstelltAm()): string {
  return `<div class="brand"><div><h1>${esc(title)}</h1>${sub ? `<div class="muted">${esc(sub)}</div>` : ''}<div class="stand">PDF erstellt am ${esc(stand)}</div></div><div class="logo">Miet<span>zeuge</span></div></div>`;
}

const SVG_PATH = /^[MLQCZmlqcz0-9 .,-]*$/;
/** Unterschrift (SVG-Pfad, 300 × 120) — nur Zeichen eines Pfads, sonst leer. */
export function signatureSvg(d?: string | null): string {
  if (!d || !SVG_PATH.test(d) || d.length > 60000) return '<div class="leer"></div>';
  return `<svg viewBox="0 0 300 120" xmlns="http://www.w3.org/2000/svg"><path d="${d}" fill="none" stroke="#0F1F22" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** Herkunft ehrlich: Galerie-Fotos tragen sichtbar „aus der Galerie“ (Aufnahmezeit unbekannt, Datum = Übernahme). */
function photoCaption(f: FileRef, marked: boolean): string {
  const when = f.taken_at ? new Date(f.taken_at).toLocaleString('de-DE') : '';
  const origin = f.from_library
    ? `<span class="gal">aus der Galerie – nicht in der App aufgenommen</span>${when ? ` · übernommen ${esc(when)}` : ''}`
    : esc(when);
  return `${origin}${f.sha256 ? ` · #${esc(f.sha256.slice(0, 16))}` : ''}${marked ? ' · rot markiert (Original unverändert)' : ''}`;
}

/** Steht an der Stelle eines Fotos, das nicht geladen werden konnte (gleicher Satz wie im PDF der App). */
const FOTO_FEHLT = 'Dieses Foto fehlt im PDF. Es war beim Erstellen nicht verfügbar.';

export function photosHtml(files: FileRef[] | undefined, urls: PhotoUrls, max = 6): string {
  if (!files?.length) return '';
  const parts: string[] = [];
  for (const f of files.slice(0, max)) {
    if (f.mime && !f.mime.startsWith('image/')) continue;
    const src = urls[f.path];
    if (!isSafeImgSrc(src)) {
      parts.push(`<figure${f.from_library ? ' class="galerie"' : ''}><div class="rahmen"><span class="foto-fehlt">${FOTO_FEHLT}</span></div><figcaption>${photoCaption(f, false)}</figcaption></figure>`);
      continue;
    }
    const mk = marksSvg(f.marks);
    // fehlermuster-ok: src geprüft (isSafeImgSrc), mk besteht nur aus geprüften Zahlen (marksOk)
    // Markiertes Foto: Ebene genau in Bildgröße (ganzes Foto im 118-pt-Rahmen, kein Zuschnitt)
    const asp = f.marks?.aspect ?? 1;
    const w = asp >= 1 ? 118 : 118 * asp;
    const h = asp >= 1 ? 118 / asp : 118;
    const pic = mk
      ? `<div class="mk" style="width:${w.toFixed(1)}pt;height:${h.toFixed(1)}pt"><img src="${esc(src)}" data-fehlt="${FOTO_FEHLT}"/>${mk}</div>`
      : `<img src="${esc(src)}" data-fehlt="${FOTO_FEHLT}"/>`;
    parts.push(`<figure${f.from_library ? ' class="galerie"' : ''}><div class="rahmen">${pic}</div><figcaption>${photoCaption(f, !!mk)}</figcaption></figure>`);
  }
  const more = files.length > max ? `<div class="muted">+ ${files.length - max} weitere Fotos in der App</div>` : '';
  return parts.length ? `<div class="photos">${parts.join('')}</div>${more}` : '';
}

function sealBox(p: Protocol): string {
  if (p.seal_code) {
    const url = verifyUrl(p.seal_code);
    const qr = qrSvg(url);
    return `<div class="seal avoid"><div class="qr">${qr}</div><div><b>Prüfcode ${esc(p.seal_code)}</b><br/>
      Auf der Prüfseite lässt sich prüfen, ob Original-Fotos und Prüfsumme zum Prüfcode passen.<br/>
      Server-Zeitstempel: ${esc(p.sealed_at ? new Date(p.sealed_at).toLocaleString('de-DE') : '–')}<br/>
      Prüfen: ${esc(url)}<br/><code>Prüfsumme (SHA-256): ${esc(p.chain_hash ?? '')}</code></div></div>`;
  }
  if (p.chain_hash && p.status !== 'draft') {
    return `<div class="nosign avoid"><b>Prüfsumme ohne Server-Zeitstempel.</b> Die Prüfsumme (SHA-256) über das gesamte Protokoll ist unten angegeben; ein unabhängiger Zeitnachweis (Prüfcode mit Server-Zeitstempel) gehört zum Wohnungs-Paket.<br/><code>${esc(p.chain_hash)}</code></div>`;
  }
  // Abgeschlossen, aber ohne Prüfsumme — nicht „Entwurf“ nennen
  if (p.status !== 'draft') {
    return `<div class="nosign avoid"><b>Abgeschlossen${p.signed_at ? ` am ${esc(new Date(p.signed_at).toLocaleDateString('de-DE'))}` : ''}</b> — ohne Prüfsumme und ohne Prüfcode.</div>`;
  }
  return `<div class="nosign avoid"><b>Entwurf</b> — noch nicht abgeschlossen, ohne Prüfcode.</div>`;
}

/** Grün heißt geprüft und in Ordnung. „Noch offen“ und „Nicht vorhanden“ bleiben neutral, im Protokoll wie im Vergleich. */
const zustandFarbe = (s: Item['state']) => (s === 'defect' ? 'red' : s === 'ok' ? 'green' : '');

const anzahl = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`;

export function protocolHtml(a: Akte, p: Protocol, urls: PhotoUrls): string {
  const flat = a.flats.find((f) => f.id === p.flat_id);
  const land: Land = (flat?.land as Land | undefined) ?? a.org.land;
  const items = itemsOf(a, p.id);
  const rs = protocolRooms(a, p);
  const kind = PROTOCOL_KINDS[p.kind];
  const roomBlocks: string[] = [];
  for (const r of rs) {
    const its = items.filter((i) => i.room_id === r.id);
    if (!its.length) continue;
    const mangel = its.filter((i) => i.state === 'defect').length;
    const fotos = its.reduce((n, i) => n + (i.files?.length ?? 0), 0);
    const info = [anzahl(its.length, 'Prüfpunkt', 'Prüfpunkte'), mangel ? anzahl(mangel, 'Mangel', 'Mängel') : null, fotos ? anzahl(fotos, 'Foto', 'Fotos') : null].filter(Boolean).join(' · ');
    const rows = its.map((i) => {
      const st = STATES[i.state] ?? STATES.open;
      return `<tr><td style="width:26%"><b>${esc(pointLabel(i.point))}</b></td><td style="width:17%"><span class="pill ${zustandFarbe(i.state)}">${esc(st.label)}</span>${i.preexisting ? '<br/><span class="pill amber">schon beim Einzug</span>' : ''}</td><td>${esc(i.note ?? '')}${photosHtml(i.files, urls)}</td></tr>`;
    });
    roomBlocks.push(`<h2>${esc(r.name)} <span class="muted" style="font-size:9pt;font-weight:400">· ${esc(info)}</span></h2><table><thead><tr><th>Prüfpunkt</th><th>Zustand</th><th>Notiz &amp; Fotos</th></tr></thead><tbody>${rows.join('')}</tbody></table>`);
  }
  const readings = readingsOf(a, p.id).filter((r) => r.value || r.files?.length);
  const readingRows = readings.map((r) => {
    const mk = METER_KINDS[r.kind] ?? METER_KINDS.other;
    return `<tr><td>${esc(mk.label)}</td><td>${esc(r.number ?? '')}</td><td class="num"><b>${esc(r.value ?? '–')}</b> ${esc(mk.unit)}</td><td>${photosHtml(r.files, urls, 2)}</td></tr>`;
  });
  const keys = (p.keys ?? []).filter((k) => k.count > 0);
  const defectItems = items.filter((i) => i.state === 'defect');
  const defects = defectItems.length;
  const roomName = new Map(rs.map((r) => [r.id, r.name]));
  // Mängel im Überblick: alle Mängel auf einen Blick vor den Räumen (Details + Fotos stehen beim Raum)
  const defectRows = defectItems.map(
    (i) =>
      `<tr><td style="width:26%">${esc(roomName.get(i.room_id) ?? '')}</td><td style="width:22%"><b>${esc(pointLabel(i.point))}</b></td><td>${esc(i.note ?? '')}${i.preexisting ? ' <span class="pill amber">schon beim Einzug</span>' : ''}</td></tr>`
  );
  const stand = erstelltAm();
  const adresse = `${(p.status !== 'draft' && p.snap?.address) || flat?.address || flat?.name || ''}${flat?.floor ? ' · ' + flat.floor : ''}`;
  const open = items.filter((i) => i.state === 'open').length;
  const role = OTHER_ROLES[p.other_role ?? 'none'] ?? OTHER_ROLES.none;
  const title = `${kind.label} ${flat?.name ?? ''} ${fmtDay(p.date)}`.replace(/\s+/g, ' ').trim();
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"/><title>${esc(title)}</title><meta name="color-scheme" content="light only"/><style>${PDF_CSS}${pageCss(`${kind.label} · ${adresse}`)}</style></head><body>
  ${header(kind.label, adresse, stand)}
  ${sealBox(p)}
  <div class="grid avoid" style="margin-top:10pt">
    <div class="kpi">Datum<b>${esc(fmtDay(p.date))}</b></div>
    <div class="kpi">Prüfpunkte<b>${items.length - open}/${items.length}</b></div>
    <div class="kpi">Mängel<b>${defects}</b></div>
    <div class="kpi">Fotos<b>${items.reduce((n, i) => n + (i.files?.length ?? 0), 0)}</b></div>
  </div>
  <h2>Beteiligte</h2>
  <table>
    <tr><td style="width:30%">Mieter/in</td><td><b>${esc(p.tenant_name || '–')}</b></td></tr>
    <tr><td>${esc(role)}</td><td><b>${esc(p.other_name || '–')}</b></td></tr>
    <tr><td>Vermieter/in laut Vertrag</td><td>${esc(flat?.landlord_name || flat?.manager_name || '–')}</td></tr>
    ${flat?.deposit_amount ? `<tr><td>Kaution</td><td>${esc(money(flat.deposit_amount, land, 2))} · ${esc((DEPOSIT_KINDS[flat.deposit_kind ?? 'cash'] ?? DEPOSIT_KINDS.cash).label)}</td></tr>` : ''}
  </table>
  ${defectRows.length ? `<h2>Mängel im Überblick</h2><table><thead><tr><th>Raum</th><th>Prüfpunkt</th><th>Notiz</th></tr></thead><tbody>${defectRows.join('')}</tbody></table>` : ''}
  ${roomBlocks.join('')}
  ${readingRows.length ? `<h2>Zählerstände</h2><table><thead><tr><th>Zähler</th><th>Nummer</th><th class="num">Stand</th><th>Foto</th></tr></thead><tbody>${readingRows.join('')}</tbody></table>` : ''}
  ${keys.length ? `<h2>Schlüssel</h2><table>${keys.map((k) => `<tr><td>${esc(k.label)}</td><td class="num"><b>${Number(k.count) || 0}</b></td></tr>`).join('')}</table>` : ''}
  ${p.notes ? `<h2>Anmerkungen</h2><p>${esc(p.notes)}</p>` : ''}
  <div class="avoid">
  <h2>Unterschriften</h2>
  <div class="sig">
    <div>${signatureSvg(p.sign_tenant_svg)}Mieter/in: ${esc(p.tenant_name || '')}</div>
    <div>${signatureSvg(p.sign_other_svg)}${esc(role)}: ${esc(p.other_name || '')}</div>
  </div>
  ${p.signed_at ? `<p class="muted">Unterschrieben am ${esc(new Date(p.signed_at).toLocaleString('de-DE'))}</p>` : ''}
  </div>
  <div class="foot">Erstellt mit Mietzeuge am ${esc(stand)} · Fotos mit Prüfsumme (SHA-256) beim Aufnehmen. ${PDF_PHOTO_NOTE} Dieses Protokoll ist ein Nachweis des Zustands, keine Rechtsberatung.${p.seal_code ? ` Echtheit prüfen: ${esc(verifyUrl(p.seal_code))}` : ''}</div>
  </body></html>`;
}

// ---------------------------------------------------------------------------- Vergleichsbericht (Wohnungs-Paket)
export function compareHtml(a: Akte, before: Protocol, after: Protocol, urls: PhotoUrls): string {
  const flat = a.flats.find((f) => f.id === before.flat_id);
  const alle = compare(a, before, after);
  const rows = alle.filter((r) => r.before?.state === 'defect' || r.after?.state === 'defect');
  const offen = offenImVergleich(alle, after.kind).join(' ');
  // Nachher ist der Auszug oder (ohne Auszug) ein Zwischenstand — so heißt es auch im Bericht
  const nachName = (PROTOCOL_KINDS[after.kind] ?? PROTOCOL_KINDS.move_out).short;
  const stand = erstelltAm();
  const titel = `Vergleich Einzug ↔ ${nachName}`;
  const cell = (i?: Item) =>
    i
      ? `<span class="pill ${zustandFarbe(i.state)}">${esc((STATES[i.state] ?? STATES.open).label)}</span><br/>${esc(i.note ?? '')}${photosHtml(i.files, urls, 2)}`
      : '<span class="muted">nicht erfasst</span>';
  const blocks = rows.map((r) => {
    const lab = COMPARE_LABEL[r.kind];
    return `<div class="avoid" style="margin-bottom:10pt"><h2 style="margin-top:10pt">${esc(r.room.name)} · ${esc(pointLabel(r.point))} <span class="pill ${lab.tone}">${esc(lab.label)}</span></h2>
       <div class="pair"><div><b>Einzug ${esc(fmtDay(before.date))}</b><br/>${cell(r.before)}</div><div><b>${esc(nachName)} ${esc(fmtDay(after.date))}</b><br/>${cell(r.after)}</div></div></div>`;
  });
  const pre = rows.filter((r) => r.kind === 'preexisting').length;
  const neu = rows.filter((r) => r.kind === 'new_defect').length;
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"/><title>${esc(`Vergleich Einzug-${nachName} ${flat?.name ?? ''}`.trim())}</title><meta name="color-scheme" content="light only"/><style>${PDF_CSS}${pageCss(`${titel} · ${flat?.address ?? flat?.name ?? ''}`)}</style></head><body>
  ${header(titel, flat?.address ?? flat?.name ?? '', stand)}
  <div class="grid avoid">
    <div class="kpi">Schon beim Einzug<b>${pre}</b></div>
    <div class="kpi">Neu seit Einzug<b>${neu}</b></div>
    <div class="kpi">Einzug<b>${esc(fmtDay(before.date))}</b></div>
    <div class="kpi">${esc(nachName)}<b>${esc(fmtDay(after.date))}</b></div>
  </div>
  ${before.seal_code ? `<p>Einzugsprotokoll mit Prüfcode <b>${esc(before.seal_code)}</b> (${esc(verifyUrl(before.seal_code))})</p>` : ''}
  ${after.seal_code ? `<p>${esc((PROTOCOL_KINDS[after.kind] ?? PROTOCOL_KINDS.move_out).label)} mit Prüfcode <b>${esc(after.seal_code)}</b> (${esc(verifyUrl(after.seal_code))})</p>` : ''}
  ${blocks.length ? `${offen ? `<p><b>${esc(offen)}</b></p>` : ''}${blocks.join('')}` : `<p>${offen ? `Keine Mängel festgehalten. <b>${esc(offen)}</b>` : 'Keine Mängel in beiden Protokollen.'}</p>`}
  <div class="foot">Erstellt mit Mietzeuge am ${esc(stand)}. „Schon beim Einzug“ heißt: Der Mangel ist im Einzugsprotokoll vermerkt. ${PDF_PHOTO_NOTE} Keine Rechtsberatung.</div>
  </body></html>`;
}
