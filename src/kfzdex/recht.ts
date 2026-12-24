// Rechtsbezug in KfzDex — Wortlaut wie in der App (KfzDex/src/lib/quellen.ts, screens/UvvCheckScreen.tsx). KfzDex hat keine
// Länderwahl: DGUV Vorschrift 70 und § 21 StVG gelten nur in Deutschland. Deshalb steht im Dashboard nie „DGUV Vorschrift 70“
// ohne den Zusatz „(Deutschland)“ oder den Satz zum Geltungsbereich. Test: tests/kfzdex-recht.test.mjs.

/** Kurz, hinter einer Frist */
import { $t, $modulText } from '../i18n/index.ts';
import '../i18n/de/kd.ts';

const $UVV_GRUNDLAGE = () => $t('kd.recht.dguvVorschrift70Deutschland');
export let UVV_GRUNDLAGE = $UVV_GRUNDLAGE();
$modulText(() => (UVV_GRUNDLAGE = $UVV_GRUNDLAGE()));

/** Geltungsbereich — steht in der App bei der Prüfung und in den Einstellungen */
const $LAENDER_HINWEIS = () => $t('kd.recht.fuerBetriebeInDeutschland');
export let LAENDER_HINWEIS = $LAENDER_HINWEIS();
$modulText(() => (LAENDER_HINWEIS = $LAENDER_HINWEIS()));

/** Über der Checkliste der UVV-Prüfung */
const $CHECKLISTE_HINWEIS = () => $t('kd.recht.checklisteAngelehntAnDguv', { LAENDER_HINWEIS });
export let CHECKLISTE_HINWEIS = $CHECKLISTE_HINWEIS();
$modulText(() => (CHECKLISTE_HINWEIS = $CHECKLISTE_HINWEIS()));
