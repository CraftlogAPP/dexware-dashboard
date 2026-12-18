// Seiten mit Hinweisen auf andere Dexware-Apps — „Dein Dankeschön“ (Gutschein) und „Nach dem Winter“ (ObjektDex) — nur
// für Betriebe in DE/AT/CH/LI in deutscher Oberfläche (dexwareAngeboteSichtbar, wetterFaehig.ts wie die App; die anderen
// Apps gibt es nur auf Deutsch). Ohne Menüeintrag war die Seite über die Adresse noch erreichbar: jetzt Umleitung auf die
// Übersicht (17.12.2026). Deutsche Oberfläche in DE/AT/CH/LI oder ohne Land: wie bisher.
import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useOrg } from '../components/OrgContext';
import { dexwareAngeboteSichtbar } from './wetterFaehig';

export function NurAngebote({ zu, children }: { zu: string; children: ReactNode }) {
  const { data } = useOrg();
  if (!dexwareAngeboteSichtbar(data?.org.land ?? null)) return <Navigate to={zu} replace />;
  return <>{children}</>;
}
