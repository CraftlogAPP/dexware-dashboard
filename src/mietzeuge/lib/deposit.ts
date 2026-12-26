// KOPIE aus Mietzeuge/mobile/src/lib/deposit.ts (Stand 26.12.2026, Mietzeuge 77c331e) — gleiche Regeln/Texte wie die App, nur dort ändern und hierher kopieren.
// Mietzeuge — Kaution: Länderregeln (Richtwerte, keine Rechtsberatung), Zeitplan nach dem Auszug, Status.
// Quellen (Stand 11/2026):
//  DE: § 551 BGB (höchstens 3 Nettokaltmieten, Zahlung in 3 Raten möglich, getrennt + verzinst anzulegen).
//      Rückzahlungsfrist steht NICHT im Gesetz: nach Rechtsprechung „angemessene Prüffrist“ — oft 3 bis 6 Monate, im
//      Einzelfall länger; Einbehalt für Nebenkosten nur, wenn eine Nachzahlung zu erwarten ist (Rechts-Check 09.12. M8).
//  AT: § 16b MRG nur im Anwendungsbereich des MRG (nicht z. B. für Ein- und Zweifamilienhäuser): Kaution fruchtbringend
//      anzulegen, nach Ende des Mietverhältnisses „unverzüglich“ samt Zinsen zurückzustellen, soweit nicht berechtigt
//      zur Tilgung von Forderungen verwendet. Höhe gesetzlich nicht begrenzt; üblich 3, zulässig bis 6 Bruttomonatsmieten.
//  CH: Art. 257e OR: Geld/Wertpapiere auf Sperrkonto auf den Namen des Mieters, höchstens 3 Monatszinse (Wohnräume);
//      macht der Vermieter innert 1 Jahr nach Mietende keinen Anspruch rechtlich geltend, kann der Mieter die
//      Rückerstattung von der Bank verlangen. Bürgschaft/Kautionsversicherung fallen nicht unter die Sperrkonto-Regel.
//  Alle anderen Länder: kein Höchstbetrag, keine Frist, kein Paragraf — nur der neutrale Satz und zwei Erinnerungen zum
//      Nachfragen. Nie „überfällig“, denn eine Frist kennt die App dort nicht (24.12.2026).
//  Zeitplan: gerechnet ab dem eingetragenen Auszug — das Mietende laut Vertrag kann später liegen (kein eigenes Feld).
import type { DepositKind, Flat, Land, Protocol } from '../types';
import { hatLandesrecht } from './landRegeln';
import { addMonths, daysUntil, fmtDay, localDay, type Tone } from './util'; // (type-Import: Web-Build mit verbatimModuleSyntax)

export interface DepositRule {
  max: string;
  returns: string;
  /** Erinnerungen nach dem Auszug (Monate, Text) */
  steps: { months: number; title: string; text: string }[];
  source: string;
}

export function depositRule(land: Land, kind?: DepositKind | null): DepositRule {
  if (!hatLandesrecht(land)) {
    return {
      max: 'Wie hoch die Kaution sein darf, steht im Mietvertrag und in den örtlichen Vorschriften.',
      returns: 'Wann die Kaution zurückgezahlt wird, richtet sich nach dem Mietvertrag und den örtlichen Vorschriften.',
      steps: [
        { months: 1, title: 'Kaution nachfragen', text: 'Ein Monat seit Auszug: freundlich nach der Rückzahlung fragen.' },
        { months: 3, title: 'Noch einmal nachfragen', text: 'Drei Monate seit Auszug: schriftlich nachfragen, wie es mit der Kaution aussieht.' },
      ],
      source: 'Maßgeblich sind der Mietvertrag und die örtlichen Vorschriften',
    };
  }
  if (land === 'AT') {
    return {
      max: 'Gesetzlich nicht begrenzt; üblich sind drei, zulässig bis zu sechs Bruttomonatsmieten.',
      returns: 'Nach dem Ende des Mietverhältnisses ist die Kaution samt Zinsen zurückzugeben, soweit keine berechtigten Forderungen bestehen — im Anwendungsbereich des Mietrechtsgesetzes unverzüglich (gilt z. B. nicht für Ein- und Zweifamilienhäuser; dann zählt der Mietvertrag).',
      steps: [
        { months: 1, title: 'Kaution nachfragen', text: 'Ein Monat seit Auszug: freundlich nach der Rückzahlung fragen.' },
        { months: 2, title: 'Kaution schriftlich zurückfordern', text: 'Zwei Monate seit Auszug: schriftlich mit Frist zurückfordern. Bei Streit hilft die Schlichtungsstelle bzw. Mieterberatung.' },
      ],
      source: '§ 16b MRG, soweit das MRG gilt (Richtwert, keine Rechtsberatung)',
    };
  }
  if (land === 'CH' && (kind === 'guarantee' || kind === 'insurance')) {
    // Art. 257e Abs. 1/3 OR (Sperrkonto, Jahresfrist) gilt nur für Geld und Wertpapiere
    return {
      max: 'Höchstens drei Monatsmieten.',
      returns: 'Bei Bürgschaft oder Kautionsversicherung gilt die Sperrkonto-Regel nicht (sie betrifft Geld und Wertpapiere). Nach dem Mietende bittest du den Vermieter, die Bürgschaft freizugeben; was sonst gilt, steht in deinem Vertrag mit Bank bzw. Versicherung.',
      steps: [
        { months: 1, title: 'Freigabe der Bürgschaft erfragen', text: 'Ein Monat seit Auszug: Vermieter um die Freigabe der Bürgschaft bzw. Kautionsversicherung bitten.' },
        { months: 12, title: 'Freigabe schriftlich verlangen', text: 'Ein Jahr seit Auszug: Ist die Bürgschaft noch nicht freigegeben, schriftlich mit Frist verlangen und bei Bank bzw. Versicherung nachfragen, was gilt. Bei Streit hilft die Schlichtungsbehörde.' },
      ],
      source: 'Mietvertrag, Bürgschafts- bzw. Versicherungsvertrag (Richtwert, keine Rechtsberatung)',
    };
  }
  if (land === 'CH') {
    return {
      max: 'Höchstens drei Monatsmieten; die Kaution muss auf einem Sperrkonto auf deinen Namen liegen.',
      returns: 'Die Bank zahlt mit Zustimmung beider aus. Macht der Vermieter innert eines Jahres nach Mietende keinen Anspruch geltend, kannst du die Auszahlung direkt bei der Bank verlangen.',
      steps: [
        { months: 1, title: 'Freigabe der Kaution erfragen', text: 'Ein Monat seit Auszug: Vermieter um die Freigabe des Sperrkontos bitten.' },
        { months: 12, title: 'Auszahlung bei der Bank verlangen', text: 'Ein Jahr nach Mietende: Ohne rechtliche Geltendmachung des Vermieters kannst du die Kaution bei der Bank verlangen. Gerechnet ab deinem Auszug — endet das Mietverhältnis laut Vertrag später, zählt das spätere Datum.' },
      ],
      source: 'Art. 257e OR (Richtwert, keine Rechtsberatung)',
    };
  }
  return {
    max: 'Höchstens drei Nettokaltmieten, zahlbar in drei Raten.',
    returns: 'Eine feste gesetzliche Frist gibt es nicht. Nach der Rechtsprechung darf der Vermieter nach dem Ende des Mietverhältnisses angemessen prüfen, ob noch Forderungen bestehen — oft 3 bis 6 Monate, im Einzelfall länger. Einen Teil darf er nur einbehalten, wenn eine Nebenkosten-Nachzahlung zu erwarten ist.',
    steps: [
      { months: 3, title: 'Kaution nachfragen', text: 'Drei Monate seit Auszug: Rückzahlung bzw. Abrechnung erfragen.' },
      { months: 6, title: 'Kaution schriftlich zurückfordern', text: 'Sechs Monate seit Auszug: schriftlich mit Frist zurückfordern; für einen offenen Nebenkosten-Rest nur einen angemessenen Einbehalt akzeptieren.' },
    ],
    source: '§ 551 BGB + Rechtsprechung (Richtwert, keine Rechtsberatung)',
  };
}

export type DepositState = 'none' | 'running' | 'date_missing' | 'waiting' | 'due' | 'overdue' | 'returned';

export interface DepositStatus {
  state: DepositState;
  tone: Tone;
  title: string;
  text: string;
  /** offener Betrag (Kaution − zurückgezahlt) */
  open: number | null;
  next?: { day: string; title: string; text: string; days: number | null } | null;
  timeline: { day: string; title: string; text: string; done: boolean }[];
}

/**
 * Tag des abgeschlossenen Auszugsprotokolls (das neueste). Ohne eingetragenen Auszug ist er der Vorschlag für das Datum, still
 * eingesetzt wird er nie: Protokoll und Auszug können an verschiedenen Tagen sein.
 */
export const auszugLautProtokoll = (protocols: Protocol[]): string | null =>
  protocols.filter((p) => p.kind === 'move_out' && p.status !== 'draft').map((p) => p.date).sort().pop() ?? null;

/** `laut`: auszugLautProtokoll() der Wohnung. Damit heißt es ohne Auszugsdatum nicht mehr „Alles gut“ (Fund 24.12.2026). */
export function depositStatus(f: Flat, land: Land, now = new Date(), laut: string | null = null): DepositStatus {
  const amount = f.deposit_amount ?? null;
  const back = f.deposit_returned_amount ?? null;
  const open = amount !== null ? Math.max(0, amount - (back ?? 0)) : null;
  const rule = depositRule(land, f.deposit_kind);
  if (!amount || f.deposit_kind === 'none') {
    return { state: 'none', tone: 'muted', title: 'Keine Kaution hinterlegt', text: 'Trag Betrag und Art ein — dann behältst du die Rückzahlung im Blick.', open: null, timeline: [] };
  }
  if (f.deposit_returned_on && (open ?? 0) <= 0) {
    return { state: 'returned', tone: 'green', title: 'Kaution zurück', text: 'Die Kaution wurde vollständig zurückgezahlt.', open: 0, timeline: [] };
  }
  if (!f.move_out && laut) {
    return {
      state: 'date_missing',
      tone: 'amber',
      title: 'Auszugsdatum fehlt',
      text: `Dein Auszugsprotokoll vom ${fmtDay(laut)} ist abgeschlossen. Trag ein, wann du ausgezogen bist. Dann erinnert dich Mietzeuge an die Rückzahlung der Kaution.`,
      open,
      timeline: [],
    };
  }
  // Auszug noch nicht eingetragen oder erst geplant → die Kaution „läuft“ noch, es gibt nichts zurückzufordern
  if (!f.move_out || f.move_out > localDay(now)) {
    // Geplanter Auszug: Zeitplan schon mitgeben, damit die Erinnerungen auch kommen, wenn die App danach zu bleibt
    const planned = f.move_out ? rule.steps.map((s) => ({ day: addMonths(f.move_out as string, s.months), title: s.title, text: s.text, done: false })) : [];
    return { state: 'running', tone: 'green', title: 'Kaution hinterlegt', text: 'Alles gut — zur Rückzahlung wird es beim Auszug spannend. Dokumentiere jetzt den Zustand.', open, timeline: planned };
  }
  const today = localDay(now);
  const timeline = rule.steps.map((s) => {
    const day = addMonths(f.move_out as string, s.months);
    return { day, title: s.title, text: s.text, done: day <= today };
  });
  const upcoming = timeline.find((t) => !t.done) ?? null;
  const last = timeline[timeline.length - 1];
  const overdue = last && last.day <= today && hatLandesrecht(land); // ohne bekannte Frist nie „überfällig“
  const next = upcoming ? { ...upcoming, days: daysUntil(upcoming.day, now) } : null;
  if (overdue) {
    return {
      state: 'overdue',
      tone: 'red',
      title: back ? 'Kaution nur teilweise zurück' : 'Kaution überfällig',
      text: 'Der übliche Zeitraum ist vorbei. Jetzt schriftlich mit Frist zurückfordern — Mietzeuge schreibt den Brief mit deinen Protokollen als Beleg.',
      open,
      next: null,
      timeline,
    };
  }
  const anyDone = timeline.some((t) => t.done);
  return {
    state: anyDone ? 'due' : 'waiting',
    tone: anyDone ? 'amber' : 'green',
    title: anyDone ? 'Jetzt nachfragen' : 'Warten auf Rückzahlung',
    text: rule.returns,
    open,
    next,
    timeline,
  };
}
