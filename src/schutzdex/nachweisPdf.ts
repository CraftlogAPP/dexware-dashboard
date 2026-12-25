// Unterweisungsnachweis drucken / als PDF im Browser (07.12.2026, Web-Paket SchutzDex B4) — Spiegel von
// SchutzDex src/lib/pdf.ts buildNachweisHtml (eine Seite je Nachweis, Rechtsgrundlage je Land, Unterschrift, Prüfcode).
// Gratis: Wasserzeichen „Erstellt mit SchutzDex Free“ (wie die App), Pro: ohne. Logo/Farbe gibt es nur in der App
// (liegt dort lokal auf dem Gerät). Unterschrift nur als echtes eingebettetes Bild — sonst „Keine Unterschrift erfasst“.
import type { SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../lib/orgApi';
import { nachweisSprache } from './sprachen';

export const MAX_NACHWEISE_JE_DRUCK = 100;
export const FREE_WASSERZEICHEN = 'Erstellt mit SchutzDex Free';

const LAND_LABEL: Record<string, string> = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz' };

const LEGAL_UNTERWEISUNG: Record<string, string> = {
  DE: 'Rechtsgrundlage: § 12 ArbSchG i. V. m. § 4 DGUV Vorschrift 1 — Unterweisung vor Aufnahme der Tätigkeit, bei Veränderungen im Aufgabenbereich und wiederkehrend (mindestens jährlich); der Nachweis dokumentiert Inhalt, Teilnehmer und Zeitpunkt.',
  AT: 'Rechtsgrundlage: § 14 ASchG — Unterweisung der Arbeitnehmer über Sicherheit und Gesundheitsschutz, nachweislich und in verständlicher Form; wiederkehrend sowie bei geänderten Arbeitsbedingungen.',
  CH: 'Rechtsgrundlage: Art. 6 VUV — Information und Anleitung der Arbeitnehmer über die Gefahren bei ihrer Tätigkeit; Wirksamkeit und Wiederholung nach EKAS-Praxis dokumentieren.',
};

/** Nachweis-Zeile mit allem, was der Druck braucht (select('*'): neuere Spalten fehlen in alten Datenbanken). */
export interface NachweisZeile {
  id: string;
  member_id: string | null;
  briefing_id: string | null;
  briefing_version: number | null;
  abgeschlossen_am: string;
  check_score: number | null;
  check_passed: boolean;
  signed_name: string | null;
  device_info: string | null;
  signature_path?: string | null;
  briefing_titel?: string | null;
  unterwiesen_von?: string | null;
  content_hash?: string | null;
  /** 'de' oder die Fremdsprache der Übersetzung daneben, und deren Prüfsumme (ab 12/2026) */
  sprache?: string | null;
  uebersetzung_hash?: string | null;
  received_at?: string | null;
  entry_hash?: string | null;
}

export interface NachweisKopf {
  orgName: string;
  land: string | null;
  branche: string | null;
}

const esc = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Nur eingebettete Bilder (data:image/…;base64) — eingeschleustes HTML/Links im Unterschriftsfeld fallen weg. */
export function unterschriftSrc(u: unknown): string {
  const s = String(u ?? '').trim();
  return /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(s) ? s.replace(/\s/g, '') : '';
}

function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('de-DE')} ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

const mono = (s: string, hinweis: string) =>
  `<span style="font-family:'Courier New',monospace;font-size:10px;word-break:break-all">${esc(s)}</span><div class="muted" style="font-size:10px">${esc(hinweis)}</div>`;

function seite(z: NachweisZeile, kopf: NachweisKopf, memberName: string, briefingTitel: string): string {
  const land = kopf.land ? LAND_LABEL[kopf.land] ?? kopf.land : '—';
  const version = z.briefing_version == null ? '—' : `v${z.briefing_version}`;
  const check =
    z.check_score == null
      ? 'Kein Verständnis-Check (Unterweisung ohne Fragen) — Kenntnisnahme per Unterschrift bestätigt'
      : `${esc(z.check_score)} % — <strong style="color:${z.check_passed ? '#16a34a' : '#dc2626'}">${z.check_passed ? 'Bestanden' : 'Nicht bestanden'}</strong>`;
  const sprache = nachweisSprache(z.sprache);
  const rows: Array<[string, string]> = [
    ['Betrieb', esc(kopf.orgName)],
    ['Land', esc(land)],
    ...(kopf.branche ? ([['Branche', esc(kopf.branche)]] as Array<[string, string]>) : []),
    ['Mitarbeiter', esc(memberName)],
    ['Unterweisung', `${esc(briefingTitel)} <span class="muted">(${esc(version)})</span>`],
    ...(sprache
      ? ([['Sprache', `${esc(sprache.text)}${sprache.zusatz ? ` <span class="muted">(${esc(sprache.zusatz)})</span>` : ''}`]] as Array<[string, string]>)
      : []),
    ['Durchgeführt am', esc(fmtDateTime(z.abgeschlossen_am))],
    ...(z.unterwiesen_von ? ([['Unterwiesen durch', esc(z.unterwiesen_von)]] as Array<[string, string]>) : []),
    ['Verständnis-Check', check],
    ['Gerät', esc(z.device_info ?? '—')],
    ...(z.received_at ? ([['Server-Eingang', esc(fmtDateTime(z.received_at))]] as Array<[string, string]>) : []),
    ...(z.content_hash
      ? ([['Inhaltsversion (SHA-256)', mono(z.content_hash, 'Prüfsumme über Titel, Inhalt und Fragen der Unterweisung, wie sie bei der Unterschrift gezeigt wurde.')]] as Array<[string, string]>)
      : []),
    ...(z.uebersetzung_hash
      ? ([['Übersetzung (SHA-256)', mono(z.uebersetzung_hash, 'Prüfsumme der gezeigten Übersetzung. Der deutsche Text stand immer daneben.')]] as Array<[string, string]>)
      : []),
    ...(z.entry_hash
      ? ([['Prüfcode (SHA-256)', mono(z.entry_hash, 'Vom Server beim Eingang berechnet; eine spätere Änderung des Nachweises ist technisch gesperrt.')]] as Array<[string, string]>)
      : []),
  ];
  const sig = unterschriftSrc(z.signature_path);
  return `
  <h1>Unterweisungsnachweis</h1>
  <p class="sub">Dokumentation gemäß Arbeitsschutz-Unterweisungspflicht</p>
  <p class="legal">${esc(LEGAL_UNTERWEISUNG[kopf.land ?? 'DE'] ?? LEGAL_UNTERWEISUNG.DE)}</p>
  <table>${rows.map(([k, v]) => `<tr><td class="key">${esc(k)}</td><td class="val">${v}</td></tr>`).join('')}</table>
  <div class="sigwrap">
    <div class="siglabel">Digitale Unterschrift</div>
    ${sig ? `<img class="sig" src="${sig}" alt="Unterschrift" />` : '<div class="sig sig-empty">Keine Unterschrift erfasst</div>'}
    <div class="name">${esc(z.signed_name ?? memberName)}</div>
  </div>
  <div class="footer">
    Dieser Nachweis wurde digital erstellt und ist unveränderlich gespeichert.
    ${z.content_hash ? `Die exakte zum Zeitpunkt der Bestätigung gezeigte Inhaltsversion (${esc(version)}) ist im Nachweis als Prüfsumme festgehalten.` : ''}
    Erstellt mit SchutzDex am ${esc(new Date().toLocaleDateString('de-DE'))}.
  </div>`;
}

const STYLE = `thead{display:table-header-group}tr{page-break-inside:avoid;break-inside:avoid}
  * { box-sizing: border-box; }
  @page { size: A4; margin: 14mm; }
  body { font-family: -apple-system, Helvetica, Arial, sans-serif; color: #11151c; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .sub { color: #6b7280; font-size: 13px; margin: 0 0 24px; }
  .legal { color: #6b7280; font-size: 10px; margin: 0 0 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 28px; }
  td { padding: 10px 8px; border-bottom: 1.5px solid #B3BAC5; font-size: 14px; vertical-align: top; }
  td.key { color: #6b7280; width: 38%; }
  .muted { color: #6b7280; }
  .siglabel { font-size: 13px; color: #6b7280; margin-bottom: 6px; }
  .sig { width: 320px; height: 140px; object-fit: contain; border: 1.5px solid #B3BAC5; border-radius: 8px; background: #fff; }
  .sig-empty { display: flex; align-items: center; justify-content: center; color: #6b7280; font-size: 13px; }
  .name { margin-top: 8px; font-size: 14px; }
  .footer { margin-top: 40px; padding-top: 16px; border-top: 1.5px solid #B3BAC5; color: #6b7280; font-size: 11px; line-height: 1.5; }
  .seite + .seite { page-break-before: always; break-before: page; }
  .watermark { position: fixed; top: 45%; left: 0; right: 0; text-align: center; transform: rotate(-24deg); font-size: 44px;
    font-weight: 800; color: rgba(37, 99, 235, 0.10); pointer-events: none; }`;

/** Druck-HTML: eine Seite je Nachweis. Namen/Titel kommen aus den Listen der Seite (Titel beim Unterschreiben bevorzugt). */
export function nachweiseHtml(
  zeilen: NachweisZeile[],
  kopf: NachweisKopf,
  namen: { mitarbeiter: Map<string, string>; unterweisungen: Map<string, string> },
  art: { pro: boolean },
): string {
  const seiten = zeilen
    .map((z) => {
      const name = (z.member_id ? namen.mitarbeiter.get(z.member_id) : null) ?? z.signed_name ?? '—';
      const titel = z.briefing_titel || (z.briefing_id ? namen.unterweisungen.get(z.briefing_id) : null) || '—';
      return `<div class="seite">${seite(z, kopf, name, titel)}</div>`;
    })
    .join('\n');
  const titel = zeilen.length === 1 ? 'Unterweisungsnachweis' : `Unterweisungsnachweise (${zeilen.length})`;
  return `<!DOCTYPE html>
<html lang="de">
<head><meta charset="utf-8" /><title>${esc(titel)}</title><style>${STYLE}</style></head>
<body>
  ${art.pro ? '' : `<div class="watermark">${esc(FREE_WASSERZEICHEN)}</div>`}
  ${seiten}
</body>
</html>`;
}

/** Nachweise samt Unterschrift laden (nur für den Druck — die Liste lädt sie bewusst nicht). Reihenfolge wie `ids`. */
export async function ladeNachweise(sb: SupabaseClient, ids: string[]): Promise<NachweisZeile[]> {
  if (ids.length === 0) return [];
  if (ids.length > MAX_NACHWEISE_JE_DRUCK)
    throw new Error(`Bitte höchstens ${MAX_NACHWEISE_JE_DRUCK} Nachweise auf einmal drucken — z. B. über den Mitarbeiter-Filter.`);
  const { data, error } = await sb.from('completion').select('*').in('id', ids);
  if (error) fail('Nachweise laden fehlgeschlagen', error);
  const nachId = new Map(((data ?? []) as NachweisZeile[]).map((z) => [z.id, z]));
  // Fehlt einer (inzwischen gelöscht, kein Zugriff mehr), nicht still weniger Seiten drucken
  const fehlen = ids.filter((id) => !nachId.has(id)).length;
  if (fehlen > 0)
    throw new Error(
      ids.length === 1
        ? 'Dieser Nachweis ließ sich nicht laden. Bitte die Seite neu laden und noch einmal versuchen.'
        : `Von ${ids.length} Nachweisen ${fehlen === 1 ? 'ließ sich einer' : `ließen sich ${fehlen}`} nicht laden, deshalb wurde nichts gedruckt. Bitte die Seite neu laden und noch einmal versuchen.`,
    );
  return ids.map((id) => nachId.get(id)!);
}
