import { Link, useLocation } from 'react-router-dom';
import { ClipboardCheck, Monitor } from 'lucide-react';
import { useAppAuth } from '../auth/AppAuthContext';
import { VOR_ORT_PATH } from './Scope';
import { $t } from '../i18n/index.ts';
import '../i18n/de/kd-rahmen.ts';

/**
 * Umschalter oben rechts: vom Dashboard (Büro, großer Bildschirm) in die Handy-Ansicht „Vor Ort“
 * (Prüfung dokumentieren) und zurück. Gleiche Optik wie „Außendienst“ bei WinterDex.
 * @param hint Kurztext beim Überfahren, wenn die App vor Ort etwas anderes tut als prüfen (SchutzDex: unterweisen).
 */
export function VorOrtSwitch({ hint }: { hint?: string } = {}) {
  const { app } = useAppAuth();
  const { pathname } = useLocation();
  const field = pathname.startsWith(`/app/${app.id}/${VOR_ORT_PATH}`);
  return field ? (
    <Link className="btn ghost small" to={`/app/${app.id}`} title={$t('rahmen.pruefen.ModeSwitch.zurueckZumDashboardBuero')}>
      <Monitor className="i" aria-hidden />{$t('rahmen.pruefen.ModeSwitch.dashboard')}
    </Link>
  ) : (
    <Link className="btn small mode-field" to={`/app/${app.id}/${VOR_ORT_PATH}`} title={hint ?? $t('rahmen.pruefen.ModeSwitch.handyAnsichtPruefungVor')}>
      <ClipboardCheck className="i" aria-hidden />{$t('rahmen.pruefen.ModeSwitch.vorOrt')}
    </Link>
  );
}
