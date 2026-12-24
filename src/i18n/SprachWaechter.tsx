// Sprache beim Wechsel innerhalb der Seite (Mehrsprachigkeit, 16.12.2026) — eingesetzt von tools/i18n/umbau.mjs.
// Die Sprache steht pro Seitenaufruf fest (index.html). Führt ein Link innerhalb des Dashboards in den WinterDex-Bereich
// oder aus ihm hinaus und gehört dort eine andere Sprache hin, lädt die Seite einmal neu.
// Keine Schleife: Verglichen wird mit der Sprache, die index.html beim Laden WOLLTE (window.__dexwareSpracheGewollt) —
// fehlt das Wörterbuch (offline), bleibt es bei Deutsch ohne neues Laden. Ohne diese Angabe passiert nichts.
// Kam die Sprache aus einem Link („?l=hu“), gilt sie in diesem Tab weiter (linkGemerkt), auch wenn „?l=“ nicht mehr dasteht.
// Für deutsche Nutzer ändert sich nichts: gewollt ist überall Deutsch, also wird nie neu geladen.
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { linkGemerkt, SPRACH_SPEICHER, spracheErmitteln } from './wahl.ts';

function gespeichert(): string | null {
  try {
    return localStorage.getItem(SPRACH_SPEICHER);
  } catch {
    return null;
  }
}

function zone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export function SprachWaechter() {
  const { pathname, search } = useLocation();
  useEffect(() => {
    const g = (globalThis as { __dexwareSpracheGewollt?: unknown }).__dexwareSpracheGewollt;
    if (typeof g !== 'string') return; // ohne Entscheidung aus index.html (Tests, alter Stand im Speicher): nichts tun
    const gewollt = g;
    const browser = navigator.languages?.length ? navigator.languages : [navigator.language ?? ''];
    const soll = spracheErmitteln({ pfad: pathname, suche: search, link: linkGemerkt(), gespeichert: gespeichert(), browser, zone: zone() });
    if (soll !== gewollt) location.reload();
  }, [pathname, search]);
  return null;
}
