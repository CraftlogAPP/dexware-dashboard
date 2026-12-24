// „Weiter offen aus früherer Zeit“ im Prüfbericht (24.12.2026): Der Bericht im Browser nahm nur Mängel, die IM Zeitraum
// gemeldet wurden. Ein älterer, noch offener Mangel stand nirgends, und die Überschrift konnte trotzdem „alle behoben“ sagen.
// Der Bericht der Apps zeigt ihn im „Bestand auf einen Blick“. Geladen wird je App in api.ts (fetchWeiterOffen); ein Fehler
// dort bricht den Bericht ab. Fehlt die Angabe, behauptet der Bericht nichts. Getestet in tests/pruefen-weiter-offen.test.mjs.

type Mangel = { id: string; created_at: string };
type Pruefung = { id: string; started_at: string; ohneEintrag?: true };

export interface WeiterOffen<D = unknown, P = unknown> {
  /** Offene Mängel, die vor dem Zeitraum gemeldet wurden, älteste zuerst */
  maengel: D[];
  /** Prüfungen vor dem Zeitraum, bei denen etwas auf „Mangel“ stand, ohne dass einer erfasst wurde (ohneEintrag.ts) */
  pruefungen: P[];
  /** Erst nach dem Zeitraum dazugekommen und offen: steht nicht im Bericht, „alle behoben“ gilt damit aber nicht */
  danach: number;
}

/** `offene` = alle offenen Mängel des Orts, `pruefungen` = die Prüfungen des Orts mit Kennzeichen `ohneEintrag`; Grenzen wie im Bericht. */
export function weiterOffen<D extends Mangel, P extends Pruefung>(offene: readonly D[], pruefungen: readonly P[], from: Date, to: Date): WeiterOffen<D, P> {
  const ende = new Date(to);
  ende.setHours(23, 59, 59, 999);
  const [ab, bis] = [from.getTime(), ende.getTime()];
  const ohne = pruefungen.filter((p) => p.ohneEintrag);
  const [gemeldet, geprueft] = [(d: D) => Date.parse(d.created_at), (p: P) => Date.parse(p.started_at)];
  return {
    maengel: offene.filter((d) => gemeldet(d) < ab).sort((a, b) => gemeldet(a) - gemeldet(b) || a.id.localeCompare(b.id)),
    pruefungen: ohne.filter((p) => geprueft(p) < ab).sort((a, b) => geprueft(a) - geprueft(b) || a.id.localeCompare(b.id)),
    danach: offene.filter((d) => gemeldet(d) > bis).length + ohne.filter((p) => geprueft(p) > bis).length,
  };
}

/** Darf „alle behoben“ dastehen? Nur wenn bekannt ist, dass auch außerhalb des Zeitraums nichts offen ist. */
export const sonstNichtsOffen = (w: WeiterOffen | undefined): boolean => !!w && w.maengel.length + w.pruefungen.length + w.danach === 0;

/** Abschnitt unter der Mängel-Tabelle, leer, wenn nichts Älteres offen ist. Alle Bausteine kommen fertig maskiert. */
export function weiterOffenHtml<D, P extends Pruefung>(
  w: WeiterOffen<D, P> | undefined,
  b: {
    /** Tabellenkopf wie bei „Mängel im Zeitraum“ (fünf Spalten) */
    kopf: string;
    zeile: (mangel: D) => string;
    /** Name des geprüften Teils; null = ausgemustert, wird nicht mehr geprüft */
    teil: (pruefung: P) => string | null;
    datum: (iso: string) => string;
    /** altePruefungText der App */
    satz: string;
  },
): string {
  const zeilen = (w?.maengel ?? []).map(b.zeile);
  for (const p of w?.pruefungen ?? []) {
    const teil = b.teil(p);
    if (teil !== null) zeilen.push(`<tr>
    <td>${b.datum(p.started_at)}</td>
    <td><div class="open">${b.satz}</div></td>
    <td>${teil}</td>
    <td>—</td>
    <td>—</td>
  </tr>`);
  }
  return zeilen.length > 0
    ? `<h2>Weiter offen aus früherer Zeit (${zeilen.length})</h2>
  <div class="meta">Vor dem Zeitraum gemeldet und beim Erstellen dieses Berichts noch nicht behoben.</div>
  <table>
    ${b.kopf}
    <tbody>${zeilen.join('')}</tbody>
  </table>`
    : '';
}
