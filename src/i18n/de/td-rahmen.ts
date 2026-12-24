// Deutsche Texte des TourDex-Bereichs (Teil td-rahmen). Entstanden beim Umbau aus dem Stand 5455e15 (tools/i18n/umbau-td.mjs):
// Deutsch = der bisherige Wortlaut, Zeichen für Zeichen (Beweis: tests/i18n-td-deutsch-unveraendert.test.mjs). Seither von
// Hand gepflegt: neuer Text = neuer Schlüssel hier + Übersetzung in src/i18n/<sprache>/td-rahmen.json (tests/i18n-td.test.mjs).
import { registrieren } from '../index.ts';

registrieren({
  // src/lib/zuletztGeaendert.ts
  'rahmen.lib.zuletztGeaendert.geradeEben': 'gerade eben',
  'rahmen.lib.zuletztGeaendert.vorMin': 'vor {{min}} Min.',
  'rahmen.lib.zuletztGeaendert.vorStd': 'vor {{std}} Std.',
  'rahmen.lib.zuletztGeaendert.am': 'am {{toLocaleDateString}}',
  'rahmen.lib.zuletztGeaendert.ueberschreibtDieAppBeim': 'überschreibt die App beim Abgleich {{ganz}} — auch deine Änderung hier',
  'rahmen.lib.zuletztGeaendert.giltBeimAbgleichDer': 'gilt beim Abgleich der zuletzt gespeicherte Stand für {{ganz}}',
  'rahmen.lib.zuletztGeaendert.zuletztGeaendertInDer': 'Zuletzt geändert {{vorText}} (in der App oder hier). Bearbeitet jemand {{was}} gerade in der App, {{regel}}. Im Zweifel kurz abstimmen.',
  'rahmen.lib.zuletztGeaendert.wurdeInzwischenGeaendertVermutli': '{{was}} wurde inzwischen geändert ({{vorText}}) — vermutlich in der App. Trotzdem speichern? Die Felder dieses Dialogs ersetzen dann den neueren Stand; alles andere bleibt.',
  'rahmen.lib.zuletztGeaendert.nichtGespeichertSchliesseDen': 'Nicht gespeichert. Schließe den Dialog und öffne ihn neu, dann siehst du den neuen Stand.',
});
