// ERZEUGT aus der Rechtsdatei der Apps — nicht hier ändern. Dieselben Angaben wie LeiterDex/mobile/src/lib/rechtLaender.ts.
// Rechtssatz je Land in der Sprache des Landes, nie übersetzt; satz null = keiner belegt (dann der neutrale Satz).
// vorgabe = Prüfabstand, wo er von dem der App abweicht. DE, AT und CH stehen in types.ts und kommen hier nicht vor.
import type { RechtTabelle } from '../pruefen/abstand.ts';

export const RECHT: RechtTabelle = {
  BE: { satz: { nl: "Grondslag: Codex over het welzijn op het werk, boek IV, titel 2, art. IV.2-14 (controle van arbeidsmiddelen) en titel 5, art. IV.5-4 tot IV.5-6 (ladders).", fr: "Références : Code du bien-être au travail, livre IV, titre 2, art. IV.2-14 (vérification des équipements de travail) et titre 5, art. IV.5-4 à IV.5-6 (échelles)." }, kopf: { nl: " · Codex over het welzijn op het werk, boek IV", fr: " · Code du bien-être au travail, livre IV" } },
  BG: { satz: { bg: "Основание: Наредба № 7 от 23.09.1999 г., чл. 168а (проверки на работното оборудване) и чл. 199–199а (работа на височина, стълби)." }, kopf: " · Наредба № 7/1999, чл. 168а" },
  CZ: { satz: { cs: "Základ: nařízení vlády č. 378/2001 Sb., § 4 (kontrola zařízení), a nařízení vlády č. 362/2005 Sb., příloha, část III (používání žebříků)." }, kopf: " · NV č. 378/2001 Sb. · NV č. 362/2005 Sb." },
  DK: { satz: { da: "Grundlag: Bekendtgørelse nr. 428 af 5. april 2022 om anvendelse af tekniske hjælpemidler, §§ 23-27 (eftersyn) og §§ 107-113 (stiger)." }, kopf: " · Bekendtgørelse nr. 428/2022, §§ 23-27" },
  FI: { satz: { fi: "Peruste: Valtioneuvoston asetus työvälineiden turvallisesta käytöstä ja tarkastamisesta (403/2008), 5 §; rakennustyössä myös valtioneuvoston asetus rakennustyön turvallisuudesta (205/2009), 32 § (tikkaat)." }, kopf: " · VNa 403/2008, 5 §" },
  FR: { satz: { fr: "Références : Code du travail, art. L. 4321-1 (maintien en état des équipements de travail), art. R. 4323-81, R. 4323-82 et R. 4323-84 (échelles)." }, kopf: " · Code du travail, art. R. 4323-81" },
  GB: { satz: { en: "Basis (Great Britain): Work at Height Regulations 2005, regulation 12 (inspection of work equipment) and Schedule 6 (ladders)." }, kopf: " · Work at Height Regulations 2005" },
  HU: { satz: { hu: "Alap: 10/2016. (IV. 5.) NGM rendelet, 18. § (időszakos ellenőrző felülvizsgálat) és 58. § (létrák)." }, kopf: " · 10/2016. (IV. 5.) NGM rendelet" },
  IE: { satz: { en: "Basis: Safety, Health and Welfare at Work (General Application) Regulations 2007 (S.I. No. 299 of 2007), regulation 114 (ladders) and regulation 119 (inspection of work equipment)." }, kopf: " · S.I. No. 299 of 2007" },
  IT: { satz: { it: "Riferimenti: D.Lgs. 81/2008, art. 71 (controllo delle attrezzature di lavoro) e art. 113 (scale)." }, kopf: " · D.Lgs. 81/2008, artt. 71 e 113" },
  LI: { satz: { de: "Grundlage: Verordnung über die Sicherheit und den Gesundheitsschutz der Arbeitnehmer am Arbeitsplatz (LGBl. 1998 Nr. 111), Art. 45; bei Bauarbeiten Bauarbeitenverordnung (LGBl. 2023 Nr. 18), Art. 10 und 22." }, kopf: " · LGBl. 1998 Nr. 111" },
  LU: { satz: null, kopf: "" },
  NL: { satz: { nl: "Grondslag: Arbeidsomstandighedenbesluit, artikel 7.4a (keuringen) en de artikelen 7.23 en 7.23a (ladders en trappen)." }, kopf: " · Arbobesluit, artikel 7.4a" },
  NO: { satz: { nb: "Grunnlag: Forskrift om utførelse av arbeid (FOR-2011-12-06-1357), §§ 12-2, 12-3 og 12-8 (kontroll av arbeidsutstyr) og §§ 17-21 til 17-23 (stiger)." }, kopf: " · Forskrift om utførelse av arbeid, kapittel 12" },
  PL: { satz: { pl: "Podstawa: rozporządzenie Ministra Gospodarki z dnia 30 października 2002 r. w sprawie minimalnych wymagań dotyczących bezpieczeństwa i higieny pracy w zakresie użytkowania maszyn przez pracowników podczas pracy (Dz.U. 2002 nr 191 poz. 1596, z późn. zm.), §§ 26–28 (kontrola) i § 8b (drabiny)." }, kopf: " · Dz.U. 2002 nr 191 poz. 1596" },
  RO: { satz: { ro: "Temei: Hotărârea Guvernului nr. 1146/2006, art. 5 (verificarea echipamentelor de muncă)." }, kopf: " · HG nr. 1146/2006" },
  SE: { satz: { sv: "Grund: Arbetsmiljöverkets föreskrifter AFS 2023:11, 2 kap. 15–19 §§ (underhåll och kontroll av arbetsutrustning) och 7 kap. 13 § (stegar)." }, kopf: " · AFS 2023:11" },
};
