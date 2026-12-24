// Auftraggeber-Links pausieren 3 Tage nach dem Ende von Pro. Der Server sagt dem Inhaber, welche und ab wann
// (auftraggeber_link_pause, NACHTRAG-LINK-PAUSE-HINWEIS-2026-12-24). Nur Imports ohne weitere Abhängigkeiten (Node-testbar).

export interface LinkPause {
  id: string;
  /** Zeitpunkt, ab dem der Link pausiert; bei pausiert = false liegt er in der Zukunft */
  ab: string;
  pausiert: boolean;
}

/** Antwort des Servers. Was nicht passt, fällt weg: lieber kein Hinweis als ein falscher. */
export function lesePausen(antwort: unknown): LinkPause[] {
  if (!Array.isArray(antwort)) return [];
  return antwort.flatMap((x: Partial<LinkPause> | null) =>
    typeof x?.id === 'string' && typeof x.ab === 'string' && !Number.isNaN(Date.parse(x.ab)) && typeof x.pausiert === 'boolean' ? [{ id: x.id, ab: x.ab, pausiert: x.pausiert }] : [],
  );
}

/** Ein Satz für alle Links: Pausiert schon einer, zählt der früheste davon, sonst der früheste, der noch läuft. null = kein Hinweis. */
export function pauseHinweis(pausen: readonly LinkPause[]): LinkPause | null {
  const schon = pausen.filter((p) => p.pausiert);
  const [erster] = [...(schon.length ? schon : pausen)].sort((a, b) => Date.parse(a.ab) - Date.parse(b.ab));
  return erster ?? null;
}
