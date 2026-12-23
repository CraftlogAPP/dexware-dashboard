// ERZEUGT aus der Rechtsdatei der Apps — nicht hier ändern. Dieselben Angaben wie GeruestDex/mobile/src/lib/rechtLaender.ts.
// Rechtssatz je Land in der Sprache des Landes, nie übersetzt; satz null = keiner belegt (dann der neutrale Satz).
// vorgabe = Prüfabstand, wo er von dem der App abweicht. DE, AT und CH stehen in types.ts und kommen hier nicht vor.
import type { RechtTabelle } from '../pruefen/abstand.ts';

export const RECHT: RechtTabelle = {
  BE: { satz: { nl: "Grondslag: Codex over het welzijn op het werk, boek IV, titel 5, art. IV.5-7 en IV.5-13 (bevoegde persoon en controle van de steiger).", fr: "Références : Code du bien-être au travail, livre IV, titre 5, art. IV.5-7 et IV.5-13 (personne compétente et contrôle de l’échafaudage)." }, kopf: { nl: " · Codex over het welzijn op het werk, boek IV, titel 5", fr: " · Code du bien-être au travail, livre IV, titre 5" } },
  BG: { satz: { bg: "Основание: Наредба № 2 от 22 март 2004 г. за минималните изисквания за здравословни и безопасни условия на труд при извършване на строителни и монтажни работи, чл. 88 (състояние на скелетата)." }, kopf: " · Наредба № 2/2004, чл. 88" },
  CZ: { satz: { cs: "Základ: nařízení vlády č. 362/2005 Sb., příloha, část VII, body 5 a 6 (dočasné stavební konstrukce)." }, kopf: " · NV č. 362/2005 Sb., příloha, část VII" },
  DK: { satz: { da: "Grundlag: Bekendtgørelse nr. 428 af 5. april 2022 om anvendelse af tekniske hjælpemidler, §§ 23-27 (eftersyn)." }, kopf: " · Bekendtgørelse nr. 428/2022, §§ 23-27" },
  FI: { satz: { fi: "Peruste: Valtioneuvoston asetus rakennustyön turvallisuudesta (205/2009), 15 ja 16 § sekä liite 4 (telineiden tarkastukset)." }, kopf: " · VNa 205/2009, 15 ja 16 §", vorgabe: { expert: { tage: 7, pflicht: true } } },
  FR: { satz: { fr: "Références : arrêté du 21 décembre 2004 (vérification des échafaudages), art. 4 à 6." }, kopf: " · Arrêté du 21 décembre 2004" },
  GB: { satz: { en: "Basis (Great Britain): Work at Height Regulations 2005, regulation 12 (inspection of work equipment) and Schedule 7 (particulars to be included in a report of inspection)." }, kopf: " · Work at Height Regulations 2005, regulation 12", vorgabe: { expert: { tage: 7, pflicht: true } } },
  HU: { satz: { hu: "Alap: 4/2002. (II. 20.) SzCsM–EüM együttes rendelet, 4. számú melléklet, 6.13. pont (az állványok használatbavétel előtti vizsgálata)." }, kopf: " · 4/2002. (II. 20.) SzCsM–EüM együttes rendelet" },
  IE: { satz: { en: "Basis: Safety, Health and Welfare at Work (General Application) Regulations 2007 (S.I. No. 299 of 2007), regulation 119 (inspection of work equipment) and Schedule 5 (particulars to be included in a report of inspection)." }, kopf: " · S.I. No. 299 of 2007, regulation 119", vorgabe: { expert: { tage: 7, pflicht: true } } },
  IT: { satz: { it: "Riferimenti: D.Lgs. 81/2008, art. 137 (manutenzione e revisione) e allegato XIX (verifiche di sicurezza dei ponteggi metallici fissi)." }, kopf: " · D.Lgs. 81/2008, art. 137 e allegato XIX" },
  LI: { satz: { de: "Grundlage: Bauarbeitenverordnung (BauAV, LGBl. 2023 Nr. 18), Art. 63 (Sichtkontrolle und Unterhalt)." }, kopf: " · BauAV, Art. 63" },
  LU: { satz: null, kopf: "" },
  NL: { satz: { nl: "Grondslag: Arbeidsomstandighedenbesluit, artikel 7.34, eerste lid (controle van steigers)." }, kopf: " · Arbobesluit, artikel 7.34" },
  NO: { satz: { nb: "Grunnlag: Forskrift om utførelse av arbeid (FOR-2011-12-06-1357), §§ 17-9, 17-10 og 17-11 (kontroll, rapport og skilting av stillas)." }, kopf: " · Forskrift om utførelse av arbeid, kapittel 17", hinweis: { nb: "Denne rapporten dokumenterer virksomhetens egen kontroll. For hengestillas og klatrestillas for høyder over 3 meter erstatter den ikke kontrollen som en sakkyndig virksomhet skal utføre (forskrift om utførelse av arbeid, §§ 13-1 til 13-3)." } },
  PL: { satz: { pl: "Podstawa: rozporządzenie Ministra Infrastruktury z dnia 6 lutego 2003 r. w sprawie bezpieczeństwa i higieny pracy podczas wykonywania robót budowlanych (Dz.U. 2003 nr 47 poz. 401), §§ 110 i 127 (odbiór i sprawdzanie rusztowań)." }, kopf: " · Dz.U. 2003 nr 47 poz. 401, §§ 110 i 127" },
  RO: { satz: { ro: "Temei: Hotărârea Guvernului nr. 300/2006, anexa nr. 4, partea B, secțiunea a 2-a, pct. 6.3 (controlul schelelor)." }, kopf: " · HG nr. 300/2006, anexa nr. 4" },
  SE: { satz: { sv: "Grund: Arbetsmiljöverkets föreskrifter AFS 2023:11, 8 kap. 32, 33 och 37 §§ (kontroll av ställningar)." }, kopf: " · AFS 2023:11, 8 kap." },
};
