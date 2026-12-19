// Knopf „Einsatz anordnen“ direkt neben „Heute kein Einsatz nötig“ (Alex 19.12.2026: „den Einsatz-anordnen-Knopf finde ich
// am Dashboard nicht, der sollte in der Übersicht bei ‚kein Einsatz nötig‘ sein“). Öffnet das Formular der Einsatz-Steuerung
// (EinsatzSteuerung.tsx, <details id={ANORDNEN_ID}>) und scrollt hin — eine Quelle, kein zweites Formular. Erscheint nur, wenn
// das Formular auf der Seite ist (Inhaber/Verwalter, Server mit Einsatz-Steuerung); es lädt nach, daher der Beobachter.
import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export const ANORDNEN_ID = 'wd-einsatz-anordnen';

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
