// Objektliste im Außendienst mit dem Team-Stand vom Server — wie die App (lib/teamStand.ts, PropertiesScreen), 19.12.2026
// (Alex: „alles wie in der Android-App“). Mit Server-Stand: „erledigt“ = dessen offen:false (Runde, Neuschnee …) mit Uhrzeit
// und Namen, „wieder fällig“, „gerade dort“, „Kein Einsatz angeordnet“ (Schalter „nur auf Anweisung“). Ohne Server-Stand
// (älterer Server): wie bisher die Einsätze seit Mitternacht. Ließ er sich nur nicht laden, geben die Aufrufer keine Einsätze mit. Noch wartende eigene Einsätze zählen immer als erledigt.
// „Meine / Alle“: nur wenn im Betrieb Zuständigkeiten vergeben sind und du für mindestens ein Objekt zuständig bist.
// Rein (ohne React) — Test tests/objekt-tour-browser.test.mjs [4].
import { kurzName, type TeamStand } from '../morgenDaten.ts';

export type ListenStatus = 'offen' | 'erledigt' | 'wieder' | 'ruhig';

export interface ListenInfo {
  status: ListenStatus;
  /** erledigt um (ISO) */
  at: string | null;
  /** erledigt von (Kurzname) — null = unbekannt oder du selbst */
  von: string | null;
  ich: boolean;
  /** Kollegen gerade dort (Kurznamen) */
  dort: string[];
}

export interface ListenObjekt {
  id: string;
  active: boolean;
  zustaendig?: string[] | null;
}

export interface ListenLage<P extends ListenObjekt> {
  /** zu zeigen und zu zählen (Meine/Alle angewendet, ohne „Kein Einsatz angeordnet“) */
  anzeigen: P[];
  /** ohne angeordneten Einsatz — weder offen noch erledigt, in keiner Objekt-Tour */
  ruhigListe: P[];
  /** erledigt → Zeitpunkt (für Haken, Sortierung, Zähler) */
  doneAt: Map<string, string>;
  info: Map<string, ListenInfo>;
  /** Ansicht „Meine“ möglich */
  meineDa: boolean;
  nurMeineAktiv: boolean;
  meineAnzahl: number;
  alleAnzahl: number;
  quelle: 'server' | 'einsaetze';
}

const gleicherTag = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export function listenLage<P extends ListenObjekt>(
  aktiveAlle: readonly P[],
  stand: TeamStand | null,
  ops: ReadonlyArray<{ property_id: string; started_at: string; canceled?: boolean }>,
  wartend: ReadonlyArray<{ property_id: string; started_at: string }>,
  userId: string | null | undefined,
  nurMeine: boolean,
  jetzt = new Date(),
  /** der Stand ließ sich seither nicht neu laden: neuere Einsätze zählen dazu */
  alt = false,
): ListenLage<P> {
  const aktive = aktiveAlle.filter((p) => p.active);
  const info = new Map<string, ListenInfo>();
  const doneAt = new Map<string, string>();
  if (stand) {
    const je = new Map(stand.o.map((o) => [o.id, o]));
    for (const p of aktive) {
      const s = je.get(p.id);
      const dort = (s?.d ?? []).map((d) => kurzName(d.n)).filter((n): n is string => !!n);
      if (s?.ruhig) {
        info.set(p.id, { status: 'ruhig', at: null, von: null, ich: false, dort });
      } else if (s && !s.offen) {
        const at = s.l?.s ?? null;
        if (at) doneAt.set(p.id, at);
        info.set(p.id, { status: 'erledigt', at, von: s.l && !s.l.ich ? kurzName(s.l.n) : null, ich: !!s.l?.ich, dort });
      } else {
        info.set(p.id, { status: s?.wieder ? 'wieder' : 'offen', at: null, von: null, ich: false, dort });
      }
    }
    // Alter Stand: Was der Server dort noch nicht kannte (neuer als sein letzter Einsatz am Objekt), ist seither erledigt.
    // Sonst bliebe die Objekt-Tour am eben dokumentierten Objekt stehen.
    for (const o of alt ? ops : []) {
      const t = new Date(o.started_at);
      const i = info.get(o.property_id);
      if (o.canceled || !i || i.status === 'ruhig' || Number.isNaN(t.getTime()) || !gleicherTag(t, jetzt)) continue;
      const bekannt = je.get(o.property_id)?.l?.s;
      if (bekannt && Date.parse(bekannt) >= t.getTime()) continue;
      if (i.at && Date.parse(i.at) >= t.getTime()) continue;
      doneAt.set(o.property_id, o.started_at);
      info.set(o.property_id, { ...i, status: 'erledigt', at: o.started_at, von: null, ich: false });
    }
  } else {
    for (const o of ops) {
      if (o.canceled) continue;
      const t = new Date(o.started_at);
      if (Number.isNaN(t.getTime()) || !gleicherTag(t, jetzt)) continue;
      const alt = doneAt.get(o.property_id);
      if (!alt || alt < o.started_at) doneAt.set(o.property_id, o.started_at);
    }
    for (const p of aktive) {
      const at = doneAt.get(p.id) ?? null;
      info.set(p.id, { status: at ? 'erledigt' : 'offen', at, von: null, ich: false, dort: [] });
    }
  }
  // Noch wartende eigene Einsätze (Funkloch) — am Server noch nicht da, hier schon erledigt
  for (const w of wartend) {
    const t = new Date(w.started_at);
    if (Number.isNaN(t.getTime()) || !gleicherTag(t, jetzt)) continue;
    const i = info.get(w.property_id);
    if (!i || i.status === 'ruhig') continue;
    if (i.status !== 'erledigt' || !i.at || i.at < w.started_at) {
      doneAt.set(w.property_id, w.started_at);
      info.set(w.property_id, { ...i, status: 'erledigt', at: w.started_at, von: null, ich: true });
    }
  }
  const meine = userId ? aktive.filter((p) => !!p.zustaendig?.includes(userId)) : [];
  const genutzt = aktive.some((p) => (p.zustaendig?.length ?? 0) > 0);
  const meineDa = genutzt && meine.length > 0;
  const nurMeineAktiv = meineDa && nurMeine;
  const basis = nurMeineAktiv ? meine : aktive;
  return {
    anzeigen: basis.filter((p) => info.get(p.id)?.status !== 'ruhig'),
    ruhigListe: basis.filter((p) => info.get(p.id)?.status === 'ruhig'),
    doneAt,
    info,
    meineDa,
    nurMeineAktiv,
    meineAnzahl: meine.filter((p) => info.get(p.id)?.status !== 'ruhig').length,
    alleAnzahl: aktive.filter((p) => info.get(p.id)?.status !== 'ruhig').length,
    quelle: stand ? 'server' : 'einsaetze',
  };
}

/** Sortierrang: offen/wieder fällig zuerst, dann erledigt */
export const listenRang = (i: ListenInfo | undefined): number => (i?.status === 'erledigt' ? 1 : i?.status === 'ruhig' ? 2 : 0);
