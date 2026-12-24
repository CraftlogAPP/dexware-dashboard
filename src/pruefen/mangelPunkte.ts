// Punkte der Prüfung, die auf „Mangel“ stehen, ohne dass dazu ein Mangel erfasst ist (24.12.2026). Bis dahin speicherte
// „Trotzdem speichern“ nur die Prüfung: Das Teil galt als frisch geprüft und war überall grün, auch im Prüfbericht.
// GLEICHE Datei in allen Prüf-Apps (Prüfskript: scripts/test-mangel-trotzdem.js).

/**
 * Punkte auf „Mangel“, die noch nicht beschrieben sind. Bei „Trotzdem speichern“ trägt die App sie selbst als offene Mängel ein.
 * Ein Mangel gehört zu dem Punkt, dessen Namen er trägt, sonst zu dem, aus dem er entstanden ist (`punkt`, Titel geändert).
 * Frei eingetippte Mängel gehören zu keinem. Reichen sie für alle übrigen Punkte, ist nichts offen. Sonst fragt die App nach allen
 * übrigen, denn sie weiß nicht, welcher schon beschrieben ist.
 */
export function punkteOhneMangel<T extends { id: string; label: string }>(
  punkte: readonly T[],
  checklist: Readonly<Record<string, string | undefined>>,
  erfasst: readonly { title: string; punkt?: string }[]
): T[] {
  const zu = erfasst.map((m) => punkte.find((p) => p.label === m.title.trim())?.id ?? m.punkt);
  const uebrig = punkte.filter((p) => checklist[p.id] === 'defect' && !zu.includes(p.id));
  return zu.filter((id) => !id).length >= uebrig.length ? [] : uebrig;
}

interface Pruefung {
  id: string;
  type: string;
  startedAt: string;
  canceled: boolean;
  checklist?: Readonly<Record<string, string | undefined>>;
}

/**
 * Teile mit einer ALTEN Prüfung dieser Sorte: ein Punkt auf „Mangel“, aber zu dieser Prüfung wurde nie ein Mangel gespeichert.
 * `maengel` muss auch die behobenen enthalten, sonst wäre ein längst behobener wieder offen. Eine neuere gültige Prüfung
 * derselben Art hebt es auf, ebenso die gründlichste Art (`gruendlich`): sonst bliebe das Teil für immer gelb.
 */
export function teileOhneErfasstenMangel<P extends Pruefung>(
  pruefungen: readonly P[],
  maengel: readonly { inspectionId?: string }[],
  teil: (p: P) => string,
  gruendlich: string
): Set<string> {
  const erfasst = new Set(maengel.map((m) => m.inspectionId));
  const gueltig = pruefungen.filter((p) => !p.canceled);
  const teile = new Set<string>();
  for (const p of gueltig) {
    if (erfasst.has(p.id) || !Object.values(p.checklist ?? {}).includes('defect')) continue;
    const wann = Date.parse(p.startedAt);
    const ueberholt = gueltig.some(
      (n) => teil(n) === teil(p) && (n.type === p.type || n.type === gruendlich) && Date.parse(n.startedAt) > wann
    );
    if (!ueberholt) teile.add(teil(p));
  }
  return teile;
}
