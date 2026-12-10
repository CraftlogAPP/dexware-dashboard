// Einmaliger Hinweis „Neu: Einsatz-Wecker und „Wecken bei““ (10.12.2026) auf der Übersicht — nur Inhaber/Verwalter (nur
// sie ordnen Einsätze an und stellen „Wecken bei“ ein). Merker je Konto in diesem Browser (mitteilungenDaten.ts:
// neuWeckerFaellig/neuWeckerMerken), schon beim Zeigen gesetzt — EINMAL heißt einmal. Gleiche Optik wie der Hinweis
// „Neu: Heute Nacht und Mitteilungen“ (MitteilungsCenter.tsx).
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAppAuthOptional } from '../auth/AppAuthContext';
import { useOrgOptional } from '../components/OrgContext';
import { neuWeckerFaellig, neuWeckerMerken } from './mitteilungenDaten';
import { EINFUEHRUNG_URL } from './hilfeLinks';
import { WECK_TITEL } from './weckEmpfindlichkeit';

export function NeuWeckerHinweisKarte({ team, onZu }: { team: string; onZu: () => void }) {
  const titelId = useId();
  return (
    <section className="card mt-neu-hinweis" aria-labelledby={titelId}>
      <h2 id={titelId}>
        <Sparkles className="i" aria-hidden /> Neu: Einsatz-Wecker und „{WECK_TITEL}“
      </h2>
      <ul className="neu-wecker-liste">
        <li>
          <b>Einsatz anordnen</b> (oben in der Einsatz-Steuerung): Unter „Handy klingelt“ wählst du sofort, zur Einsatzzeit
          oder gar nicht. Zur Einsatzzeit kommt erst eine stille Info, dann klingelt das Handy wie ein Wecker – auf Wunsch
          nur bei bestimmten Mitarbeitern.
        </li>
        <li>
          <b>{WECK_TITEL}</b> (Seite Team, Karte „Wetter-Guide“ – in der App unter Einstellungen → Mitteilungen einstellen):
          Inhaber und Verwalter legen für den ganzen Betrieb fest, wann die Glätte-Frühwarnung nachts weckt; die
          Mitarbeiter sehen die Wahl nur. Empfohlen ist „Automatisch“ – geweckt wird nur bei klarer Lage, Reif und
          unsichere Lagen kommen still. Im Zweifel weckt WinterDex nicht – die Leitung kann jederzeit selbst alle wecken
          (Einsatz anordnen).
        </li>
      </ul>
      <div className="mt-neu-knoepfe">
        <button type="button" className="btn" onClick={onZu}>
          Alles klar
        </button>
        <Link className="btn ghost" to={team}>
          Zu „{WECK_TITEL}“
        </Link>
        <a className="btn ghost" href={EINFUEHRUNG_URL} target="_blank" rel="noopener noreferrer">
          Einführung (PDF)
        </a>
      </div>
    </section>
  );
}

export function NeuWeckerHinweis({ team }: { team: string }) {
  const uid = useAppAuthOptional()?.session?.user.id ?? null;
  const angelegt = useOrgOptional()?.data?.org.created_at ?? null;
  // beim ersten Zeichnen entscheiden (kein Flackern, kein zweiter Hinweis im selben Besuch)
  const [stand, setStand] = useState<'offen' | 'zu'>(() => (neuWeckerFaellig(uid, angelegt, Date.now()) ? 'offen' : 'zu'));
  useEffect(() => {
    if (stand === 'offen') neuWeckerMerken(uid);
  }, [stand, uid]);
  if (stand !== 'offen') return null;
  return <NeuWeckerHinweisKarte team={team} onZu={() => setStand('zu')} />;
}
