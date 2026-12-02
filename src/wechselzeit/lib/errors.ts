// KOPIE aus Wechselplan/mobile/src/lib/errors.ts (Stand 02.12.2026, Wechselplan feat/pro-neu 933ab6d) — gleiche Fehlerkennungen wie der Server.
// Fehler verständlich auf Deutsch. Server (schema.sql) und lokale Regeln (rules.ts) melden dieselben Kennungen.
const TEXTE: [RegExp, string][] = [
  [/only the other parent can answer/i, 'Antworten kann nur der andere Elternteil.'],
  [/only the other parent can decide/i, 'Bestätigen oder ablehnen kann nur der andere Elternteil.'],
  [/only the requester/i, 'Zurückziehen kann nur, wer die Anfrage gestellt hat.'],
  [/only the receiving parent/i, 'Den Ausgleich bestätigt, wer das Geld bekommt.'],
  [/only the creator/i, 'Löschen kann nur, wer den Eintrag angelegt hat.'],
  [/request not open/i, 'Diese Anfrage ist schon beantwortet.'],
  [/request not found/i, 'Diese Anfrage gibt es nicht mehr.'],
  [/expense not open/i, 'Diese Ausgabe ist schon entschieden.'],
  [/expense not confirmed/i, 'Die Ausgabe muss zuerst bestätigt werden.'],
  [/expense not found/i, 'Diese Ausgabe gibt es nicht mehr.'],
  [/reason required/i, 'Bitte kurz einen Grund angeben.'],
  [/pattern start must be in the future/i, 'Ein neues Muster kann frühestens ab morgen gelten.'],
  [/bad pattern/i, 'Das Muster ist unvollständig.'],
  [/bad holiday/i, 'Bitte einen gültigen Zeitraum wählen.'],
  [/bad swap/i, 'Bitte mindestens einen Tag wählen.'],
  [/alone: change the plan directly/i, 'Du nutzt Wechselzeit gerade allein — Änderungen gelten sofort.'],
  [/plan change needs consent/i, 'Zu zweit ändert sich der Plan nur mit Zustimmung — bitte als Anfrage senden.'],
  [/pro required: photos/i, 'Fotos in Nachrichten gehören zu Familie Pro.'],
  [/pro required: more children/i, 'Mehrere Kinder gehören zu Familie Pro.'],
  [/pro required: expenses \(monthly limit/i, 'Diesen Monat sind die Gratis-Ausgaben schon erfasst. Weitere Ausgaben gehören zu Familie Pro.'],
  [/pro required: expenses/i, 'Ausgaben gehören zu Familie Pro.'],
  [/pro required: calendar/i, 'Plan und Termine im Handy-Kalender gehören zu Familie Pro.'],
  [/pro required: viewers/i, 'Lesezugang für Bezugspersonen gehört zu Familie Pro.'],
  [/pro required/i, 'Das gehört zu Familie Pro.'],
  [/calendar off/i, 'Das Kalender-Abo ist gerade ausgeschaltet. Bitte später noch einmal versuchen.'],
  [/viewers off/i, 'Lesezugang für Bezugspersonen ist gerade ausgeschaltet. Bitte später noch einmal versuchen.'],
  [/viewers full/i, 'Mehr Bezugspersonen gehen nicht — offene Einladungen zählen mit. Ziehe eine Einladung zurück oder entferne jemanden.'],
  [/not a parent/i, 'Das können nur die Eltern.'],
  [/family full/i, 'Diese Familie hat schon zwei Eltern.'],
  [/too many attempts/i, 'Zu viele falsche Codes. Bitte in einer Stunde noch einmal versuchen.'],
  [/invalid or expired code/i, 'Der Code stimmt nicht oder ist abgelaufen. Bitte um einen neuen Code bitten.'],
  [/already member/i, 'Dein Konto gehört schon zu einer Familie.'],
  [/not a member/i, 'Du bist nicht Mitglied dieser Familie.'],
  [/message empty/i, 'Die Nachricht ist leer.'],
  [/too many photos/i, 'Höchstens 4 Fotos je Nachricht.'],
  [/title missing|name missing/i, 'Bitte einen Namen bzw. Titel eingeben.'],
  [/time missing/i, 'Bitte Datum und Uhrzeit angeben.'],
  [/bad amount/i, 'Bitte einen gültigen Betrag eingeben.'],
  [/last child/i, 'Mindestens ein Kind bleibt in der Familie.'],
  [/event deleted/i, 'Dieser Termin wurde entfernt.'],
  [/child not in family/i, 'Dieses Kind gehört nicht zur Familie.'],
  [/not signed in/i, 'Bitte melde dich an.'],
  [/network|failed to fetch|timeout|Zeitüberschreitung/i, 'Keine Verbindung. Bitte Internet prüfen und erneut versuchen.'],
];

export function errorText(e: unknown, fallback = 'Das hat nicht geklappt.'): string {
  const msg = String((e as { message?: string })?.message ?? e ?? '');
  for (const [re, text] of TEXTE) if (re.test(msg)) return text;
  return msg && msg.length < 160 ? msg : fallback;
}
