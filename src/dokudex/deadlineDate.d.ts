// Typen zu deadlineDate.js — die Datei ist eine UNVERÄNDERTE Kopie aus der DokuDex-App
// (DokuDex/src/services/deadlineDate.js). So zeigt das Dashboard dieselben „nächsten Fristen“ wie die Startseite der App
// (HomeScreen: erkanntes Datum ab heute, früheste zuerst) statt jedes Dokument mit irgendeiner, auch längst abgelaufenen
// Frist. Änderungen nur in der App machen und hierher kopieren; tests/dokudex-fristen.test.mjs prüft die Gleichheit.

export function parseDeadlineDate(
  text: string,
  opts?: { ref?: Date; aiDate?: string | null },
): { date: Date | null; guessedYear?: boolean };
export function formatDay(date: Date, language?: string): string;
export function daysUntilDeadline(date: Date, at?: Date): number;
export function describeDeadlines(
  analysis: { deadlines?: unknown; deadlineDates?: unknown } | null | undefined,
  ref?: Date,
): { text: string; date: Date | null; guessedYear?: boolean }[];
