// Gefährdungsbeurteilung im Browser (07.12.2026, Web-Paket SchutzDex) — Spiegel der App:
//   Datenzugriff   = SchutzDex src/lib/queries.ts (createAssessment, updateAssessmentContent, declareAssessment)
//   KI-Entwurf     = SchutzDex src/lib/ai.ts (POST /generate-assessment am Worker safedex-backend, Anmelde-Token als Bearer)
//   Prüfung        = SchutzDex src/lib/aiValidate.ts (validateAssessment, safeGefaehrdungen) — bitte gleich halten
//   Selbsterklärung = SchutzDex src/lib/pdf.ts (buildAssessmentHtml) — hier als Druckfenster („Als PDF speichern“)
// Server-Grenzen gelten unverändert: neue Beurteilung nur mit Pro (Auslöser assessment_gratis_grenze), der Worker
// lehnt den KI-Entwurf ohne Pro mit 402 ab. Was erklärt ist, bleibt wie erklärt (Update nur bei erklaert_am IS NULL).

import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { fail } from '../lib/orgApi';

export type RisikoStufe = 'niedrig' | 'mittel' | 'hoch';
export type AssessmentStatus = 'entwurf' | 'aktiv' | 'archiviert';
export type Land = 'DE' | 'AT' | 'CH';

export interface Gefaehrdung {
  bereich: string;
  gefaehrdung: string;
  risiko: RisikoStufe;
  massnahmen: string[];
}

export interface Assessment {
  id: string;
  org_id: string;
  titel: string;
  branche: string | null;
  taetigkeit: string | null;
  land: string | null;
  content: unknown;
  status: AssessmentStatus;
  generiert_von: string;
  version: number;
  erklaert_am: string | null;
  erklaert_von: string | null;
  vor_ort_geprueft_am?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Entwurf {
  titel: string;
  content: Gefaehrdung[];
}

export const RISIKEN: RisikoStufe[] = ['niedrig', 'mittel', 'hoch'];

export const KI_URL = 'https://safedex-backend.alex-pfalz03.workers.dev';
const KI_TIMEOUT_MS = 90_000;

// ───────────────────────── Prüfen (wie aiValidate.ts der App) ─────────────────────────

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter((s) => s.length > 0) : []);

/** Titel, mind. 1 Gefährdung; jede mit Text, Risiko-Stufe und mind. 1 Maßnahme. Wirft mit lesbarem Grund. */
export function pruefeEntwurf(raw: unknown): Entwurf {
  if (!raw || typeof raw !== 'object') throw new Error('Antwort ist kein Objekt');
  const r = raw as Record<string, unknown>;
  const titel = text(r.titel);
  if (!titel) throw new Error('Titel fehlt');
  if (!Array.isArray(r.content) || r.content.length === 0) throw new Error('Es ist keine Gefährdung eingetragen');
  const content = (r.content as unknown[]).map((g, i): Gefaehrdung => {
    const o = (g && typeof g === 'object' ? g : {}) as Record<string, unknown>;
    const gefaehrdung = text(o.gefaehrdung);
    if (!gefaehrdung) throw new Error(`Gefährdung ${i + 1} hat keinen Text`);
    const risiko = text(o.risiko).toLowerCase() as RisikoStufe;
    if (!RISIKEN.includes(risiko)) throw new Error(`Gefährdung ${i + 1} hat keine gültige Risiko-Stufe`);
    const massnahmen = strings(o.massnahmen);
    if (massnahmen.length === 0) throw new Error(`Gefährdung ${i + 1} hat keine Maßnahme`);
    return { bereich: text(o.bereich), gefaehrdung, risiko, massnahmen };
  });
  return { titel, content };
}

/** Gespeicherte Gefährdungen für Anzeige/PDF: nie werfen; unbekannte Risiko-Stufe → 'mittel'. */
export function safeGefaehrdungen(v: unknown): Gefaehrdung[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((g) => g && typeof g === 'object')
    .map((g) => {
      const o = g as Record<string, unknown>;
      const r = text(o.risiko).toLowerCase() as RisikoStufe;
      return {
        bereich: text(o.bereich),
        gefaehrdung: text(o.gefaehrdung),
        risiko: RISIKEN.includes(r) ? r : 'mittel',
        massnahmen: strings(o.massnahmen),
      };
    });
}

// ───────────────────────── KI-Entwurf ─────────────────────────

function kiFehler(status: number, code: string): string {
  if (status === 429 && code === 'quota_exceeded') return 'Das Tageskontingent für KI-Entwürfe ist erreicht. Bitte morgen erneut versuchen.';
  if (status === 429) return 'Zu viele Anfragen in kurzer Zeit. Bitte eine Minute warten und erneut versuchen.';
  if (status === 402)
    return 'Diese KI-Funktion gehört zu SchutzDex Pro. Wurde Pro gerade erst gekauft, bitte eine Minute warten und erneut versuchen.';
  if (status === 401) return 'Die Anmeldung konnte nicht geprüft werden. Bitte ab- und wieder anmelden und erneut versuchen.';
  if (status === 502) return 'Die KI hat eine unvollständige Antwort geliefert. Bitte erneut versuchen.';
  if (status === 503) return 'Die KI ist gerade nicht verfügbar. Bitte später erneut versuchen.';
  return `Die KI ist gerade nicht erreichbar (Status ${status}). Bitte erneut versuchen.`;
}

export function kiEntwurf(
  session: Session | null,
  input: { land: Land; branche: string; taetigkeit?: string },
): Promise<Entwurf> {
  return kiPost(session, '/generate-assessment', input, pruefeEntwurf);
}

/** Aufruf am KI-Worker mit dem Anmelde-Token; die Antwort wird mit `pruefe` geprüft, bevor sie angezeigt wird. */
export async function kiPost<T>(session: Session | null, pfad: string, input: unknown, pruefe: (raw: unknown) => T): Promise<T> {
  const token = session?.access_token;
  if (!token) throw new Error('Bitte neu anmelden — die Anmeldung ist abgelaufen.');
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), KI_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${KI_URL}${pfad}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(input),
      signal: ctl.signal,
    });
  } catch {
    throw new Error(
      ctl.signal.aborted
        ? 'Die KI hat nicht rechtzeitig geantwortet. Bitte erneut versuchen — es wurde nichts gespeichert.'
        : 'Keine Verbindung zur KI. Bitte Internetverbindung prüfen und erneut versuchen.',
    );
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const code = await res
      .json()
      .then((j) => String((j as { error?: unknown })?.error ?? ''))
      .catch(() => '');
    throw new Error(kiFehler(res.status, code));
  }
  try {
    return pruefe(await res.json());
  } catch (e) {
    throw new Error(`Die KI hat eine unvollständige Antwort geliefert (${e instanceof Error ? e.message : e}). Bitte erneut versuchen.`);
  }
}

// ───────────────────────── Datenbank ─────────────────────────

export async function fetchAssessments(sb: SupabaseClient): Promise<Assessment[]> {
  const { data, error } = await sb
    .from('assessment')
    .select('*')
    .order('created_at', { ascending: false })
    .order('id', { ascending: true });
  if (error) fail('Gefährdungsbeurteilungen konnten nicht geladen werden', error);
  return (data ?? []) as Assessment[];
}

export async function getAssessment(sb: SupabaseClient, id: string): Promise<Assessment | null> {
  const { data, error } = await sb.from('assessment').select('*').eq('id', id).maybeSingle();
  if (error) fail('Gefährdungsbeurteilung konnte nicht geladen werden', error);
  return (data as Assessment | null) ?? null;
}

export async function createAssessment(
  sb: SupabaseClient,
  input: { orgId: string; entwurf: Entwurf; land: Land; branche: string | null; taetigkeit: string | null; generiertVon: 'ki' | 'manuell' },
  /** Feste Kennung des Entwurfs (lib/einmal.ts) */
  neueId: string = crypto.randomUUID(),
): Promise<string> {
  const { data, error } = await sb
    .from('assessment')
    .insert({
      id: neueId,
      org_id: input.orgId,
      titel: input.entwurf.titel,
      land: input.land,
      branche: input.branche,
      taetigkeit: input.taetigkeit,
      content: input.entwurf.content,
      generiert_von: input.generiertVon,
      version: 1,
    })
    .select('id')
    .single();
  if (error) fail('Speichern fehlgeschlagen', error);
  return (data as { id: string }).id;
}

/** Nur solange KEINE Selbsterklärung abgegeben ist — was erklärt wurde, bleibt so stehen. */
export async function updateAssessmentContent(sb: SupabaseClient, id: string, e: Entwurf): Promise<void> {
  const { data, error } = await sb
    .from('assessment')
    .update({ titel: e.titel, content: e.content, updated_at: new Date().toISOString() })
    .eq('id', id)
    .is('erklaert_am', null)
    .select('id');
  if (error) fail('Speichern fehlgeschlagen', error);
  if (!data?.length) {
    throw new Error('Die Änderung wurde nicht gespeichert: Für diese Beurteilung ist bereits eine Selbsterklärung abgegeben, oder sie existiert nicht mehr.');
  }
}

type DbError = { code?: string; message?: string };
const fehlendeSpalte = (e: DbError | null) => !!e && (e.code === 'PGRST204' || e.code === '42703');

/** Selbsterklärung (einmalig): Datum, Name, „vor Ort geprüft“. Ein zweiter Aufruf ändert nichts. */
export async function declareAssessment(sb: SupabaseClient, id: string, erklaertVon: string): Promise<void> {
  const now = new Date().toISOString();
  const base = { status: 'aktiv', erklaert_am: now, erklaert_von: erklaertVon, updated_at: now };
  const run = (patch: Record<string, unknown>) =>
    sb.from('assessment').update(patch).eq('id', id).is('erklaert_am', null).select('id');
  let { data, error } = await run({ ...base, vor_ort_geprueft_am: now });
  if (fehlendeSpalte(error)) ({ data, error } = await run(base));
  if (error) fail('Selbsterklärung fehlgeschlagen', error);
  if (data?.length) return;
  const { data: jetzt, error: e2 } = await sb.from('assessment').select('erklaert_am').eq('id', id).maybeSingle();
  if (e2) fail('Selbsterklärung fehlgeschlagen', e2);
  if (!(jetzt as { erklaert_am?: string | null } | null)?.erklaert_am) {
    throw new Error('Die Selbsterklärung wurde nicht gespeichert: Die Beurteilung existiert nicht mehr oder ist nicht zugänglich.');
  }
}

export async function setAssessmentStatus(sb: SupabaseClient, id: string, status: AssessmentStatus): Promise<void> {
  const { data, error } = await sb
    .from('assessment')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) fail('Status konnte nicht geändert werden', error);
  if (!data?.length) throw new Error('Die Beurteilung existiert nicht mehr oder ist nicht zugänglich.');
}

// ───────────────────────── Länder + Selbsterklärung ─────────────────────────

export const LAND_LABEL: Record<string, string> = { DE: 'Deutschland', AT: 'Österreich', CH: 'Schweiz' };

const AUFSICHTSSTELLE: Record<Land, string> = {
  DE: 'die Berufsgenossenschaft',
  AT: 'das Arbeitsinspektorat',
  CH: 'die Suva bzw. das kantonale Arbeitsinspektorat',
};
export const aufsichtsstelle = (land: string | null | undefined): string =>
  AUFSICHTSSTELLE[(land as Land) in AUFSICHTSSTELLE ? (land as Land) : 'DE'];

const LEGAL: Record<string, string> = {
  DE: 'Rechtsgrundlage: §§ 5, 6 ArbSchG — Beurteilung der Arbeitsbedingungen und Dokumentation der Ergebnisse und Maßnahmen.',
  AT: 'Rechtsgrundlage: §§ 4, 5 ASchG — Ermittlung und Beurteilung der Gefahren, Festlegung von Maßnahmen (Sicherheits- und Gesundheitsschutzdokumente).',
  CH: 'Rechtsgrundlage: Art. 11a ff. VUV i. V. m. EKAS-Richtlinie 6508 — Gefährdungsermittlung und Beizug von Spezialisten der Arbeitssicherheit nach Gefährdungslage.',
};

const RISIKO_FARBE: Record<RisikoStufe, string> = { niedrig: '#16a34a', mittel: '#d97706', hoch: '#dc2626' };

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

const zeit = (iso: string): string =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Druck-HTML der Selbsterklärung — gleicher Aufbau wie das PDF der App. */
export function selbsterklaerungHtml(a: Assessment, orgName: string): string {
  const erklaertAm = a.erklaert_am ?? new Date().toISOString();
  const erklaertVon = a.erklaert_von ?? '';
  const vorOrt = !!a.vor_ort_geprueft_am || !!a.erklaert_am;
  const ki = a.generiert_von === 'ki';
  const meta: Array<[string, string]> = [
    ['Betrieb', orgName],
    ['Land', a.land ? LAND_LABEL[a.land] ?? a.land : '—'],
    ...(a.branche ? ([['Branche', a.branche]] as Array<[string, string]>) : []),
    ...(a.taetigkeit ? ([['Tätigkeit/Bereich', a.taetigkeit]] as Array<[string, string]>) : []),
    ['Stand', zeit(erklaertAm)],
  ];
  const rows = safeGefaehrdungen(a.content)
    .map(
      (g, i) => `<tr><td class="num">${i + 1}</td><td>${esc(g.bereich)}</td><td>${esc(g.gefaehrdung)}</td>
        <td><span class="risk" style="background:${RISIKO_FARBE[g.risiko]}">${esc(g.risiko)}</span></td>
        <td><ul>${g.massnahmen.map((m) => `<li>${esc(m)}</li>`).join('')}</ul></td></tr>`,
    )
    .join('');
  const herkunft = vorOrt
    ? `${ki ? 'KI-gestützter Vorschlag, vor Ort geprüft und angepasst' : 'Vor Ort geprüft und angepasst'} durch ${erklaertVon}.`
    : 'Grundlage war ein KI-gestützter Vorschlag; für Inhalt, Vollständigkeit und die Prüfung vor Ort ist die erklärende Person verantwortlich.';
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Gefährdungsbeurteilung – ${esc(a.titel)}</title>
<style>@page{size:A4;margin:14mm}thead{display:table-header-group}tr{break-inside:avoid}*{box-sizing:border-box}
body{font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#11151c;margin:0}
h1{font-size:22px;margin:0 0 4px}.sub{color:#6b7280;font-size:13px;margin:0 0 14px}.legal{color:#6b7280;font-size:10px;margin:0 0 12px}
table.meta{width:100%;border-collapse:collapse;margin-bottom:22px}table.meta td{padding:8px;border-bottom:1.5px solid #B3BAC5;font-size:13px}
td.key{color:#6b7280;width:32%}h2{font-size:15px;margin:18px 0 8px}
table.hz{width:100%;border-collapse:collapse;font-size:12px}table.hz th{text-align:left;background:#f3f4f6;padding:8px;border:1.5px solid #B3BAC5}
table.hz td{padding:8px;border:1.5px solid #B3BAC5;vertical-align:top}td.num{text-align:center;color:#6b7280}ul{margin:0;padding-left:16px}
.risk{display:inline-block;color:#fff;border-radius:6px;padding:2px 8px;font-size:11px;font-weight:700;text-transform:capitalize;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.declaration{margin-top:28px;padding:16px;border:1.5px solid #B3BAC5;border-radius:8px;font-size:13px;line-height:1.6;break-inside:avoid}
.sign{margin-top:28px;font-size:13px}.sigline{margin-top:26px;border-top:1px solid #11151c;width:280px;padding-top:4px;color:#6b7280}
.footer{margin-top:32px;padding-top:14px;border-top:1.5px solid #B3BAC5;color:#6b7280;font-size:11px;line-height:1.5}</style></head><body>
<h1>Gefährdungsbeurteilung</h1><p class="sub">${esc(a.titel)}</p>
<p class="legal">${esc(LEGAL[a.land ?? 'DE'] ?? LEGAL.DE)}</p>
<table class="meta">${meta.map(([k, v]) => `<tr><td class="key">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
<h2>Ermittelte Gefährdungen &amp; Schutzmaßnahmen</h2>
<table class="hz"><thead><tr><th>#</th><th>Bereich</th><th>Gefährdung</th><th>Risiko</th><th>Maßnahmen</th></tr></thead><tbody>${rows}</tbody></table>
<div class="declaration"><strong>Selbsterklärung</strong><br>Hiermit erkläre ich, dass für den oben genannten Betrieb eine Gefährdungsbeurteilung
gemäß den gesetzlichen Vorgaben durchgeführt und dokumentiert wurde. Die festgelegten Schutzmaßnahmen werden umgesetzt und regelmäßig auf
Wirksamkeit überprüft.${vorOrt ? ' Die aufgeführten Gefährdungen und Maßnahmen wurden vor Ort geprüft und an den Betrieb angepasst.' : ''}
<div class="sign">${esc(orgName)} · ${esc(zeit(erklaertAm))}<div class="sigline">${esc(erklaertVon)} (verantwortliche Person)</div></div></div>
<div class="footer">${esc(herkunft)} Erstellt mit SchutzDex am ${esc(new Date().toLocaleDateString('de-DE'))}.</div>
</body></html>`;
}
