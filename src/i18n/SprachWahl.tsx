// Sprachwahl im Kopf des WinterDex-Bereichs (Mehrsprachigkeit, 16.12.2026; seit 21.12.2026 auch ObjektDex) — eingesetzt von tools/i18n/umbau.mjs
// (tools/i18n/zusaetze.json), damit der Rückbau-Beweis sie wieder herausnehmen kann.
//
// Für deutsche Nutzer bleibt der Kopf, wie er war: Die Auswahl erscheint nur, wenn schon eine andere Sprache läuft oder der
// Browser eine andere Sprache als Deutsch angibt. Wer nur Deutsch eingestellt hat, sieht nichts Neues.
// Außerdem: Sprache des App-Kontos (user_metadata.sprache, schreibt die WinterDex-App) übernehmen, solange im Dashboard
// nichts selbst gewählt wurde.
import { useEffect } from 'react';
import { Languages } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAppAuth } from '../auth/AppAuthContext';
import { kontoSprache, sprache, spracheWaehlen, SPRACHEN, SPRACHNAME, type Sprache } from './index.ts';

const imWinterdex = (pfad: string) => /^\/app\/(winterdex|objektdex)(\/|$)/.test(pfad);

/** Gibt der Browser eine andere Sprache als Deutsch an? */
function fremdeBrowserSprache(): boolean {
  if (typeof navigator === 'undefined') return false;
  const liste = navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
  return liste.some((l) => !!l && !/^de(-|$)/i.test(l));
}

export function SprachWahl() {
  const { pathname } = useLocation();
  const { session } = useAppAuth();
  const meta = (session?.user.user_metadata as { sprache?: unknown } | undefined)?.sprache;
  const wd = imWinterdex(pathname);
  useEffect(() => {
    if (wd) kontoSprache(meta);
  }, [wd, meta]);
  if (!wd) return null;
  const jetzt = sprache();
  if (jetzt === 'de' && !fremdeBrowserSprache()) return null;
  // Am Handy nur das Symbol (index.css „.sprach-wahl-huelle“): mit dem ganzen Wort ragte die Kopfzeile 43 px aus dem Bild
  return (
    <span className="sprach-wahl-huelle">
    <Languages className="i" aria-hidden />
    <select
      className="sprach-wahl"
      aria-label="Sprache · Language"
      value={jetzt}
      onChange={(e) => spracheWaehlen(e.target.value as Sprache)}
    >
      {SPRACHEN.map((s) => (
        <option key={s} value={s}>
          {SPRACHNAME[s]}
        </option>
      ))}
    </select>
    </span>
  );
}
