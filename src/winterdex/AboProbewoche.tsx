// Probewoche auf der Abo-Seite (26.12.2026): Im Browser (Paddle) beginnt das Abo sofort. Die 7 Tage gratis gibt es nur in der
// Android-App (Play-Angebot probe7d an den Jahrestarifen von Pro, Team und Team XL, alle Länder, nur wer in WinterDex noch nie
// ein Abo hatte). Wer hier kaufen will, soll das vorher wissen. Wortlaut wie auf dexware.app/winterdex/ (Preise).
// Ändert sich das Angebot bei Google Play, hier und auf der Webseite mitziehen.
import { $t } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

export default function AboProbewoche() {
  return <div className="info-box">{$t('wd.AboProbewoche.text')}</div>;
}
