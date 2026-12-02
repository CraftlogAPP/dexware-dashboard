// Rechnung als HTML (→ PDF): EINE Vorlage für App (expo-print) und Dashboard (Druckdialog des Browsers).
// GEMEINSAME DATEI: byte-gleich in mobile/src/rechnung/vorlage.ts und src/objektdex/rechnung/vorlage.ts (Test vergleicht).
// Eingabe ist nur der gespeicherte Daten-Schnappschuss (RechnungDaten) — dieselbe Rechnung sieht deshalb heute, in
// zehn Jahren, in der App und im Browser gleich aus. Logo und Akzentfarbe sind Schmuck (fehlen im Browser).
// Texte auf der Rechnung in Sie-Form (Geschäftsbrief an den Auftraggeber); keine Versprechen wie „rechtssicher“.
import { epcText } from './kern';
import type { AnlageEinsatz, RechnungDaten } from './kern';
import { ARBEITSKOSTEN_TEXT, ART_TEXT, dauerText, geld, ibanText, HINWEIS_AUFBEWAHRUNG_DE, LAND, rundungText, tagText, zahl } from './kern';
import { qrSvg } from './qr';

export const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
/** mehrzeiliger Text → Zeilen mit <br> (leere Zeilen weg) */
const zeilen = (t: string): string =>
  String(t ?? '')
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(esc)
    .join('<br>');
/** Anschrift in einer Zeile (Rücksendeangabe über dem Empfänger) */
const einzeilig = (t: string): string =>
  String(t ?? '')
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .join(' · ');

/** Nur eingebettete Bilder als Logo (keine fremden Adressen im PDF). */
export function logoSrc(u: string | null | undefined): string {
  const s = String(u ?? '').trim();
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s) ? s : '';
}
const farbe = (c: string | null | undefined): string => (c && /^#[0-9A-Fa-f]{6}$/.test(c) ? c : '#1F2A37');

const EINHEIT_MEHRZAHL: Record<string, string> = { Einsatz: 'Einsätze', Monat: 'Monate', Stück: 'Stück' };
const einheitText = (menge: number, einheit: string) => (Math.abs(menge) === 1 ? einheit : EINHEIT_MEHRZAHL[einheit] ?? einheit);
const satzText = (bp: number) => zahl(bp / 100) + ' %';

export interface VorlageOptionen {
  /** Vorschau vor dem Erstellen: Wasserzeichen, Nummer „wird vergeben“, kein Zahl-QR */
  vorschau?: boolean;
  /** PNG/JPEG als Daten-URI (App: Pro-Logo) */
  logo?: string | null;
  /** Akzentfarbe #RRGGBB (App: Pro-Farbe) */
  akzent?: string | null;
  /** Prüfcode der gespeicherten Rechnung (SHA-256 des Schnappschusses) */
  pruefcode?: string | null;
}

/** Dateiname „Rechnung_2026-0007_WEG_Lindenstrasse.pdf“ (ohne Umlaute/Sonderzeichen). */
export function rechnungDateiname(d: Pick<RechnungDaten, 'art' | 'nummer' | 'empfaenger'>): string {
  const teil = [d.art === 'storno' ? 'Stornorechnung' : 'Rechnung', d.nummer || 'Vorschau', d.empfaenger.name]
    .join('_')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 90);
  return `${teil || 'Rechnung'}.pdf`;
}

function anlageHtml(d: RechnungDaten, nummer: string): string {
  if (!d.anlage.length) return '';
  const summe = d.anlage.reduce((n, a) => n + a.minuten, 0);
  const summeAbg = d.anlage.reduce((n, a) => n + a.minuten_abgerechnet, 0);
  const zeile = (a: AnlageEinsatz) => `<tr>
      <td class="nw">${tagText(a.tag)}</td>
      <td class="nw">${esc(a.von)}${a.bis && a.bis !== a.von ? '–' + esc(a.bis) : ''}</td>
      <td class="r nw">${a.minuten ? dauerText(a.minuten).replace(' Std.', '') : '–'}</td>
      <td class="r nw">${a.minuten_abgerechnet ? dauerText(a.minuten_abgerechnet).replace(' Std.', '') : '–'}</td>
      <td>${esc(a.person) || '–'}</td>
      <td>${a.leistungen.length ? a.leistungen.map(esc).join(', ') : 'Kontrolle vor Ort'}</td>
      <td class="mono">${esc(a.pruefcode.slice(0, 12))}</td>
    </tr>`;
  return `<section class="anlage">
    <h2>Anlage zur ${d.art === 'storno' ? 'Stornorechnung' : 'Rechnung'} Nr. ${esc(nummer)}: Leistungsnachweis</h2>
    <p class="muted">Objekt: ${esc(d.objekt.name)}${d.objekt.anschrift ? ' – ' + esc(einzeilig(d.objekt.anschrift)) : ''} · Leistungszeitraum ${tagText(d.leistung_von)} – ${tagText(d.leistung_bis)} · ${d.anlage.length} ${d.anlage.length === 1 ? 'Einsatz' : 'Einsätze'}</p>
    <table class="liste">
      <thead><tr><th>Datum</th><th>Uhrzeit</th><th class="r">Dauer</th><th class="r">abgerechnet</th><th>Person</th><th>Leistungen</th><th>Prüfcode</th></tr></thead>
      <tbody>${d.anlage.map(zeile).join('')}</tbody>
      <tfoot><tr><td colspan="2"><b>Summe</b></td><td class="r nw"><b>${dauerText(summe)}</b></td><td class="r nw"><b>${dauerText(summeAbg)}</b></td><td colspan="3"></td></tr></tfoot>
    </table>
    <p class="klein muted">Dauer = dokumentierte Zeit vom Beginn bis zum Abschluss des Einsatzes vor Ort; „abgerechnet“ = ${esc(rundungText(d.rundung_min))}
    (nur bei Abrechnung nach Stunden maßgeblich). Jeder Einsatz wurde vor Ort digital erfasst und beim Eingang auf dem Server
    mit Eingangszeit und einem Prüfcode (SHA-256 über alle Nachweisfelder) versiegelt; Einträge lassen sich danach nicht mehr ändern.</p>
  </section>`;
}

export function rechnungHtml(d: RechnungDaten, o: VorlageOptionen = {}): string {
  const regeln = LAND[d.land];
  const akzent = farbe(o.akzent);
  const storno = d.art === 'storno';
  const titel = storno ? 'Stornorechnung' : 'Rechnung';
  const nummer = o.vorschau || !d.nummer ? '' : d.nummer;
  const nummerAnzeige = nummer ? esc(nummer) : '<span class="muted">wird beim Erstellen vergeben</span>';
  const a = d.absender;
  const logo = logoSrc(o.logo);
  const w = d.waehrung;
  const zeitraum = d.leistung_von === d.leistung_bis ? tagText(d.leistung_von) : `${tagText(d.leistung_von)} – ${tagText(d.leistung_bis)}`;
  const steuerZeile = d.kleinunternehmer
    ? ''
    : `<tr><td>zzgl. ${satzText(d.steuersatz_bp)} ${esc(regeln.steuerKurz)} auf ${esc(geld(d.summen.netto_cent, w))}</td><td class="r">${esc(geld(d.summen.steuer_cent, w))}</td></tr>`;
  const epc = !o.vorschau && !storno ? epcText({ ...d, nummer }) : null;
  const qr = epc ? qrSvg(epc, 118) : '';
  const bank = a.iban
    ? `<div class="bank"><b>${esc(a.kontoinhaber || a.name)}</b><br>IBAN ${esc(ibanText(a.iban))}${a.bic ? `<br>BIC ${esc(a.bic)}` : ''}${a.bank ? `<br>${esc(a.bank)}` : ''}</div>`
    : '';
  const faellig =
    d.zahlungsziel_tage > 0 ? `bis zum <b>${tagText(d.faellig_am)}</b> ohne Abzug` : '<b>sofort</b> ohne Abzug';
  const zahlung = storno
    ? `<p>Die Rechnung Nr. ${esc(d.storno_von?.nummer ?? '')} vom ${tagText(d.storno_von?.datum ?? '')} wird hiermit storniert.
       Bereits gezahlte Beträge werden verrechnet oder erstattet.</p>`
    : `<div class="zahlung">
        <div class="zahltext">
          <p>Bitte überweisen Sie den Rechnungsbetrag von <b>${esc(geld(d.summen.brutto_cent, w))}</b> ${faellig}${a.iban ? ' unter Angabe der Rechnungsnummer auf folgendes Konto:' : '.'}</p>
          ${bank}
        </div>
        ${qr ? `<div class="qr">${qr}<div class="klein muted">Mit der Banking-App scannen</div></div>` : ''}
      </div>`;
  const steuerIds = [
    a.steuernummer ? `Steuernummer ${esc(a.steuernummer)}` : '',
    a.uid ? `${esc(regeln.uidLabel)} ${esc(a.uid)}` : '',
  ].filter(Boolean);
  const kontakt = [a.telefon ? `Tel. ${esc(a.telefon)}` : '', a.email ? esc(a.email) : ''].filter(Boolean);
  const metaZeile = (k: string, v: string) => (v ? `<tr><td>${k}</td><td>${v}</td></tr>` : '');

  // DE § 35a: jede Position als Arbeitskosten oder Material/Sonstiges kennzeichnen, Summe darunter
  const kennzeichnen = d.arbeitskosten_cent != null;
  const positionen = d.positionen
    .map(
      (p) => `<tr>
      <td class="nw muted">${p.nr}</td>
      <td><div class="ptext">${esc(p.text)}</div>${p.detail ? `<div class="klein muted">${esc(p.detail)}</div>` : ''}${kennzeichnen ? `<div class="klein muted">${esc(ART_TEXT[p.art === 'material' ? 'material' : 'arbeit'])}</div>` : ''}</td>
      <td class="r nw">${zahl(p.menge)} ${esc(einheitText(p.menge, p.einheit))}</td>
      <td class="r nw">${esc(geld(p.einzelpreis_cent, w))}</td>
      <td class="r nw">${esc(geld(p.betrag_cent, w))}</td>
    </tr>`,
    )
    .join('');

  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8" />
<title>${titel} ${esc(nummer || 'Vorschau')}</title>
<style>
  @page { size: A4; margin: 16mm 16mm 18mm 18mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body { font-family: -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #111827; font-size: 10.5pt; line-height: 1.4;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .muted { color: #6B7280; }
  .klein { font-size: 8.5pt; }
  .r { text-align: right; }
  .nw { white-space: nowrap; }
  .mono { font-family: 'Courier New', monospace; font-size: 8pt; color: #4B5563; }
  .kopf { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 2px solid ${akzent}; padding-bottom: 10px; }
  .firma { font-size: 15pt; font-weight: 800; color: ${akzent}; }
  .logo { max-height: 60px; max-width: 190px; object-fit: contain; }
  .ruecksende { font-size: 7.5pt; color: #6B7280; margin-top: 18px; border-bottom: 1px solid #D1D5DB; display: inline-block; padding-bottom: 1px; }
  .adresse { display: flex; justify-content: space-between; gap: 24px; margin-top: 6px; }
  .empf { min-height: 92px; font-size: 11pt; }
  table { border-collapse: collapse; }
  .meta td { padding: 1px 0 1px 12px; vertical-align: top; }
  .meta td:first-child { color: #6B7280; padding-left: 0; white-space: nowrap; }
  h1 { font-size: 17pt; margin: 22px 0 4px; }
  h2 { font-size: 13pt; margin: 0 0 4px; color: ${akzent}; }
  .pos { width: 100%; margin-top: 10px; }
  .pos th, .liste th { text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .03em; color: #374151; border-bottom: 1.5px solid ${akzent}; padding: 5px 6px; }
  .pos th.r, .liste th.r { text-align: right; }
  .pos td { padding: 6px; border-bottom: 1px solid #E5E7EB; vertical-align: top; }
  .ptext { font-weight: 600; }
  thead { display: table-header-group; }
  tfoot { display: table-row-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  .summen { margin: 8px 0 0 auto; min-width: 300px; }
  .summen td { padding: 3px 6px; }
  .summen .gesamt td { border-top: 2px solid ${akzent}; font-weight: 800; font-size: 12pt; padding-top: 6px; }
  .summen .darin td { font-size: 9pt; color: #374151; padding-top: 4px; }
  .block { margin-top: 14px; page-break-inside: avoid; break-inside: avoid; }
  .zahlung { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-top: 16px; page-break-inside: avoid; break-inside: avoid; }
  .zahltext p { margin: 0 0 6px; }
  .bank { border-left: 3px solid ${akzent}; padding: 2px 0 2px 10px; }
  .qr { text-align: center; }
  .qr svg { display: block; margin: 0 auto 2px; }
  .hinweis { font-size: 9pt; color: #374151; margin: 4px 0; }
  .fuss { margin-top: 26px; padding-top: 8px; border-top: 1px solid #D1D5DB; font-size: 8pt; color: #4B5563; display: flex; gap: 18px; flex-wrap: wrap; page-break-inside: avoid; break-inside: avoid; }
  .fuss div { min-width: 150px; flex: 1; }
  .anlage { page-break-before: always; break-before: page; }
  .liste { width: 100%; margin-top: 8px; font-size: 9pt; }
  .liste td { padding: 4px 6px; border-bottom: 1px solid #E5E7EB; vertical-align: top; }
  .liste tfoot td { border-top: 1.5px solid ${akzent}; border-bottom: none; }
  .vorschau { position: fixed; top: 38%; left: 0; right: 0; text-align: center; transform: rotate(-24deg); font-size: 64pt; font-weight: 900;
              color: rgba(220, 38, 38, 0.13); letter-spacing: .08em; z-index: 0; pointer-events: none; }
  .vorschau-band { background: #FEF3C7; color: #92400E; border-radius: 6px; padding: 6px 10px; font-size: 9pt; margin-bottom: 10px; }
</style></head><body>
${o.vorschau ? '<div class="vorschau">VORSCHAU</div><div class="vorschau-band"><b>Vorschau</b> – noch keine gültige Rechnung. Die Nummer wird beim Erstellen vergeben.</div>' : ''}
<header class="kopf">
  <div>
    <div class="firma">${esc(a.name)}</div>
    <div class="klein muted">${zeilen(a.anschrift)}${kontakt.length ? '<br>' + kontakt.join(' · ') : ''}</div>
  </div>
  ${logo ? `<img class="logo" src="${logo}" alt="Logo" />` : ''}
</header>
<div class="ruecksende">${esc(a.name)} · ${esc(einzeilig(a.anschrift))}</div>
<div class="adresse">
  <div class="empf">
    <b>${esc(d.empfaenger.name)}</b><br>${zeilen(d.empfaenger.anschrift)}
    ${d.empfaenger.uid ? `<br><span class="klein muted">${esc(regeln.uidLabel)} ${esc(d.empfaenger.uid)}</span>` : ''}
  </div>
  <table class="meta">
    ${metaZeile(`${titel}snummer`, nummerAnzeige)}
    ${metaZeile(`${titel}sdatum`, tagText(d.datum))}
    ${metaZeile('Leistungszeitraum', zeitraum)}
    ${metaZeile('Leistungsort', esc(d.objekt.name) + (d.objekt.anschrift ? '<br>' + zeilen(d.objekt.anschrift) : ''))}
    ${storno && d.storno_von ? metaZeile('zur Rechnung', `${esc(d.storno_von.nummer)} vom ${tagText(d.storno_von.datum)}`) : ''}
    ${!storno && d.zahlungsziel_tage > 0 ? metaZeile('Zahlbar bis', tagText(d.faellig_am)) : ''}
  </table>
</div>

<h1>${titel} ${nummer ? 'Nr. ' + esc(nummer) : ''}</h1>
${
  storno && d.storno_von
    ? `<p>Stornierung der Rechnung Nr. ${esc(d.storno_von.nummer)} vom ${tagText(d.storno_von.datum)}${d.storno_von.grund ? ` – Grund: ${esc(d.storno_von.grund)}` : ''}.</p>`
    : `<p>Für die im Leistungszeitraum am Objekt ${esc(d.objekt.name)} erbrachten Leistungen berechnen wir Ihnen${d.anlage.length ? ' (Einzelnachweis siehe Anlage)' : ''}:</p>`
}

<table class="pos">
  <thead><tr><th>Pos.</th><th>Bezeichnung</th><th class="r">Menge</th><th class="r">Einzelpreis</th><th class="r">Betrag</th></tr></thead>
  <tbody>${positionen}</tbody>
</table>
<table class="summen">
  ${d.kleinunternehmer ? '' : `<tr><td>Nettobetrag</td><td class="r">${esc(geld(d.summen.netto_cent, w))}</td></tr>`}
  ${steuerZeile}
  <tr class="gesamt"><td>${storno ? 'Stornobetrag' : 'Rechnungsbetrag'}${d.kleinunternehmer ? '' : ' (brutto)'}</td><td class="r">${esc(geld(d.summen.brutto_cent, w))}</td></tr>
  ${kennzeichnen ? `<tr class="darin"><td>${esc(ARBEITSKOSTEN_TEXT)}:</td><td class="r">${esc(geld(d.arbeitskosten_cent ?? 0, w))}</td></tr>` : ''}
</table>

<div class="block">
  ${d.kleinunternehmer && regeln.kleinText ? `<p class="hinweis">${esc(regeln.kleinText)}</p>` : ''}
  ${d.land === 'DE' && d.empfaenger.privat === true && !d.kleinunternehmer && !storno ? `<p class="hinweis">${esc(HINWEIS_AUFBEWAHRUNG_DE)}</p>` : ''}
  ${d.bemerkung ? `<p>${zeilen(d.bemerkung)}</p>` : ''}
</div>

${zahlung}

<footer class="fuss">
  <div><b>${esc(a.name)}</b><br>${zeilen(a.anschrift)}</div>
  ${kontakt.length || steuerIds.length ? `<div>${[...kontakt, ...steuerIds].join('<br>')}</div>` : ''}
  ${a.iban ? `<div>${esc(a.bank || 'Bankverbindung')}<br>IBAN ${esc(ibanText(a.iban))}${a.bic ? '<br>BIC ' + esc(a.bic) : ''}</div>` : ''}
  ${a.fusszeile ? `<div>${zeilen(a.fusszeile)}</div>` : ''}
  ${o.pruefcode && !o.vorschau ? `<div style="flex-basis:100%" class="mono">Prüfcode dieser ${titel}: ${esc(o.pruefcode.slice(0, 16))}</div>` : ''}
</footer>

${anlageHtml(d, nummer || '(Vorschau)')}
</body></html>`;
}
