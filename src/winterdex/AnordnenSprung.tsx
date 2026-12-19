// Wege zum Formular „Einsatz anordnen“ (EinsatzSteuerung.tsx, <details id={ANORDNEN_ID}>) — eine Quelle, kein zweites Formular:
//  · AnordnenSprung: Knopf neben „Heute kein Einsatz nötig“ in der Übersicht (Alex 19.12.2026: „den Einsatz-anordnen-Knopf
//    finde ich am Dashboard nicht“) — öffnet das Formular und scrollt hin; nur, wenn es auf der Seite ist (es lädt nach).
//  · AnordnenObjekt: auf der Objektseite neben „Heute an diesem Objekt kein Einsatz nötig“ (Alex 19.12.2026 „bau beide“) —
//    springt zur Übersicht (Dashboard) bzw. Objektliste (Außendienst) mit ?anordnen=<Objekt>, dort ist nur dieses Objekt gewählt.
//  · anordnenVorbereiten: Glätte-Vorschlag (GlaetteVorschlag.tsx) — öffnet das Formular mit „alle Objekte“ und der Uhrzeit aus
//    den Wetterdaten. Abschicken muss die Leitung immer selbst.
// Das Formular übernimmt die Vorwahl mit useAnordnenVorwahl.
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { beginnVorschlaege } from './einsatzDaten';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const ANORDNEN_ID = 'wd-einsatz-anordnen';
const EREIGNIS = 'wd-anordnen-vorbereiten';

export interface Vorwahl {
  /** nur dieses Objekt (sonst alle aktiven) */
  objektId?: string | null;
  /** gewünschter Beginn (ms); null/fehlt = jetzt */
  ab?: number | null;
}
type Zeit = { label: string; ab: number | null };

/** Index des Beginns im Auswahlfeld: der späteste Vorschlag, der nicht nach `ab` liegt (sonst „Jetzt“) */
export function zeitIndexFuer(zeiten: ReadonlyArray<Zeit>, ab: number | null | undefined): number {
  if (ab == null) return 0;
  let idx = 0;
  zeiten.forEach((z, i) => {
    if (z.ab != null && z.ab <= ab) idx = i;
  });
  return idx;
}

/** Formular mit Vorwahl öffnen (gleiche Seite) */
export function anordnenVorbereiten(v: Vorwahl) {
  window.dispatchEvent(new CustomEvent<Vorwahl>(EREIGNIS, { detail: v }));
}

function zumFormular() {
  window.setTimeout(() => document.getElementById(ANORDNEN_ID)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
}

/**
 * Im Formular: Vorwahl aus ?anordnen=<Objekt> (Objektseite) oder aus anordnenVorbereiten übernehmen. Ist das Formular zu,
 * öffnet es sich — die Uhrzeit setzt dann onToggle über index(); ist es offen, sofort über zeit().
 */
export function useAnordnenVorwahl(o: {
  objekte: ReadonlyArray<{ id: string }>;
  offen: boolean;
  tz: string;
  auswahl: (objektId: string | null) => void;
  oeffnen: () => void;
  zeit: (zeiten: Zeit[], idx: number) => void;
}): { index: (zeiten: ReadonlyArray<Zeit>) => number } {
  const [sp, setSp] = useSearchParams();
  const aktuell = useRef(o);
  aktuell.current = o;
  const offenBei = useRef<number | null | undefined>(undefined);
  const uebernehmen = useRef((v: Vorwahl) => {
    const x = aktuell.current;
    x.auswahl(v.objektId ?? null);
    if (x.offen) {
      const z = beginnVorschlaege(Date.now(), x.tz);
      x.zeit(z, zeitIndexFuer(z, v.ab));
    } else {
      offenBei.current = v.ab ?? null;
      x.oeffnen();
    }
    zumFormular();
  });
  const param = sp.get('anordnen');
  const ids = o.objekte.map((x) => x.id).join(',');
  useEffect(() => {
    if (!param) return;
    if (ids.split(',').includes(param)) uebernehmen.current({ objektId: param });
    const n = new URLSearchParams(sp);
    n.delete('anordnen');
    setSp(n, { replace: true });
  }, [param, ids, sp, setSp]);
  useEffect(() => {
    const h = (e: Event) => uebernehmen.current((e as CustomEvent<Vorwahl>).detail ?? {});
    window.addEventListener(EREIGNIS, h);
    return () => window.removeEventListener(EREIGNIS, h);
  }, []);
  return {
    index: (zeiten) => {
      const ab = offenBei.current;
      offenBei.current = undefined;
      return ab === undefined ? 0 : zeitIndexFuer(zeiten, ab);
    },
  };
}

export function AnordnenSprung() {
  const [da, setDa] = useState(false);
  useEffect(() => {
    const pruefe = () => !!document.getElementById(ANORDNEN_ID);
    if (pruefe()) return setDa(true);
    const mo = new MutationObserver(() => {
      if (pruefe()) {
        setDa(true);
        mo.disconnect();
      }
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  if (!da) return null;
  return (
    <button
      type="button"
      className="btn"
      onClick={() => {
        const d = document.getElementById(ANORDNEN_ID) as HTMLDetailsElement | null;
        if (!d) return;
        if (!d.open) d.open = true; // löst onToggle aus → frische Uhrzeit-Vorschläge
        d.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }}
    >
      <Megaphone className="i" aria-hidden />
      {$t('wd.EinsatzSteuerung.einsatzAnordnen')}
    </button>
  );
}

/** Objektseite: zur Übersicht (Dashboard) bzw. Objektliste (Außendienst) mit nur diesem Objekt gewählt */
export function AnordnenObjekt({ objektId }: { objektId: string }) {
  const { pathname } = useLocation();
  const i = pathname.lastIndexOf('/objekte/');
  if (i < 0) return null;
  return (
    <Link className="btn" to={`${pathname.slice(0, i)}?anordnen=${encodeURIComponent(objektId)}`}>
      <Megaphone className="i" aria-hidden />
      {$t('wd.EinsatzSteuerung.einsatzAnordnen')}
    </Link>
  );
}
