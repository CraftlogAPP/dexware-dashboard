// Deutsche Texte aus Einrichtung im Browser und Umschalter „Vor Ort“ (gemeinsame Bausteine, übersetzt seit dem KfzDex-Bereich,
// 24.12.2026). Neuer Text = neuer Schlüssel hier + Übersetzung in src/i18n/<sprache>/kd-rahmen.json (tests/i18n-kd.test.mjs).
import { registrieren } from '../index.ts';

registrieren({
  // src/components/WebOnboarding.tsx
  'rahmen.components.WebOnboarding.keineVerbindungZumServer': 'Keine Verbindung zum Server. Bitte Internet prüfen und erneut versuchen.',
  'rahmen.components.WebOnboarding.bitteAusfuellen': 'Bitte ausfüllen: {{replace}}.',
  'rahmen.components.WebOnboarding.betriebKonnteNichtAngelegt': 'Betrieb konnte nicht angelegt werden: {{m}}',
  'rahmen.components.WebOnboarding.bitteDenCodeEingeben': 'Bitte den Code eingeben.',
  'rahmen.components.WebOnboarding.beitrittFehlgeschlagen': 'Beitritt fehlgeschlagen: {{m}}',
  'rahmen.components.WebOnboarding.willkommenBei': 'Willkommen bei ',
  'rahmen.components.WebOnboarding.angemeldetAls': 'Angemeldet als ',
  'rahmen.components.WebOnboarding.nochEinSchritt': '. Noch ein Schritt:{{w}}',
  'rahmen.components.WebOnboarding.deinKonto': 'dein Konto',
  'rahmen.components.WebOnboarding.betriebAnlegenOderDem': 'Betrieb anlegen oder dem Team deines Betriebs beitreten.',
  'rahmen.components.WebOnboarding.betriebAnlegen': 'Betrieb anlegen.',
  'rahmen.components.WebOnboarding.art': 'Art',
  'rahmen.components.WebOnboarding.land': 'Land',
  'rahmen.components.WebOnboarding.wirdAngelegt': 'Wird angelegt …',
  'rahmen.components.WebOnboarding.wirdGeprueft': 'Wird geprüft …',
  'rahmen.components.WebOnboarding.landNichtGespeichert': 'Dein Betrieb ist angelegt. Nur das Land konnte nicht gespeichert werden. Bitte drücke den Knopf noch einmal. Klappt es wieder nicht, stell das Land später in der App unter „Einstellungen“ ein.',
  // src/pruefen/ModeSwitch.tsx
  'rahmen.pruefen.ModeSwitch.dashboard': ' Dashboard',
  'rahmen.pruefen.ModeSwitch.zurueckZumDashboardBuero': 'Zurück zum Dashboard (Büro)',
  'rahmen.pruefen.ModeSwitch.vorOrt': ' Vor Ort',
  'rahmen.pruefen.ModeSwitch.handyAnsichtPruefungVor': 'Handy-Ansicht: Prüfung vor Ort dokumentieren',
});
