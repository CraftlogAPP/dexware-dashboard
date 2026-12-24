// Werte aus Formularfeldern (components/form.tsx reicht sie weiter): reine Rechnung, auch in Tests und ohne React ladbar.

/** Getrimmter String ('' wenn leer/kein String). */
export function s(v: string | boolean | undefined): string {
  return typeof v === 'string' ? v.trim() : '';
}

/** Getrimmter String oder null, wenn leer. */
export function orNull(v: string | boolean | undefined): string | null {
  const t = s(v);
  return t ? t : null;
}

/** Zahl (Komma erlaubt) oder null, wenn leer/ungültig. */
export function num(v: string | boolean | undefined): number | null {
  const t = s(v).replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** datetime-local-Wert → ISO-String (oder null). */
export function isoFromLocal(v: string | boolean | undefined): string | null {
  const t = s(v);
  if (!t) return null;
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO-Timestamp → Wert fürs datetime-local-Feld (lokale Zeit, Minutengenau). */
export function localFromIso(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Auswahlfeld: braucht es den allgemeinen leeren Eintrag „—“? Ja bei jedem freiwilligen Feld, außer es bringt selbst einen
 * leeren Eintrag mit (z. B. „— kein Status —“, „— unbekannt —“). So lässt sich eine Angabe immer wieder entfernen, und es
 * stehen nie zwei leere Einträge untereinander. Test: tests/form-auswahl.test.mjs.
 */
export const brauchtLeerEintrag = (def: { required?: boolean; options?: readonly { value: string }[] }): boolean =>
  !def.required && !(def.options ?? []).some((o) => o.value === '');
