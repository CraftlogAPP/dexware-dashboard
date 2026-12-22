/**
 * Womit beginnt die Anmeldeseite? „?konto=neu“ in der Adresse → „Konto anlegen“ (neue Leute von den Startseiten lasen sonst
 * zuerst „Melde dich mit deinem bestehenden Konto an“, der Weg zum Registrieren lag am Handy unter dem ersten Bildschirm).
 * Wer gerade aus der Bestätigungs-Mail zurückkommt, hat schon ein Konto → Anmeldung.
 */
export function startModus(suche: string, ausBestaetigung: boolean): 'login' | 'signup' {
  if (ausBestaetigung) return 'login';
  return new URLSearchParams(suche).get('konto') === 'neu' ? 'signup' : 'login';
}
