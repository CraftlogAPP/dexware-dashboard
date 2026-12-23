// ERZEUGT aus der Rechtsdatei der Apps — nicht hier ändern. Dieselben Angaben wie RegalDex/mobile/src/lib/rechtLaender.ts.
// Rechtssatz je Land in der Sprache des Landes, nie übersetzt; satz null = keiner belegt (dann der neutrale Satz).
// vorgabe = Prüfabstand, wo er von dem der App abweicht. DE, AT und CH stehen in types.ts und kommen hier nicht vor.
import type { RechtTabelle } from '../pruefen/abstand.ts';

export const RECHT: RechtTabelle = {
  BE: { satz: { nl: "Grondslag: Codex over het welzijn op het werk, boek IV, titel 2, art. IV.2-14 (controle van arbeidsmiddelen), en NBN EN 15635.", fr: "Références : Code du bien-être au travail, livre IV, titre 2, art. IV.2-14 (vérification des équipements de travail), et NBN EN 15635." }, kopf: { nl: " · Codex over het welzijn op het werk, boek IV · NBN EN 15635", fr: " · Code du bien-être au travail, livre IV · NBN EN 15635" } },
  BG: { satz: { bg: "Основание: Наредба № 12 от 30 декември 2005 г. за осигуряване на здравословни и безопасни условия на труд при извършване на товарно-разтоварни работи, приложение № 1 към чл. 12, т. 1, точки 23 и 24 (досие и проверки на стелажите)." }, kopf: " · Наредба № 12/2005, приложение № 1", hinweis: { bg: "Стелажът се проверява и след удар от работно оборудване, а задължително и след пожар, наводнение или друго бедствие (Наредба № 12/2005, приложение № 1, точки 24.2 и 24.4)." }, vorgabe: { visual: { tage: 7, pflicht: true }, expert: { monate: 6, pflicht: true } } },
  CZ: { satz: { cs: "Základ: nařízení vlády č. 378/2001 Sb., § 4 (kontrola zařízení), nařízení vlády č. 101/2005 Sb., příloha, bod 10.2 (regály), a ČSN EN 15635." }, kopf: " · NV č. 378/2001 Sb. · NV č. 101/2005 Sb." },
  DK: { satz: { da: "Grundlag: Bekendtgørelse nr. 428 af 5. april 2022 om anvendelse af tekniske hjælpemidler, §§ 23-27 (eftersyn)." }, kopf: " · Bekendtgørelse nr. 428/2022, §§ 23-27" },
  FI: { satz: { fi: "Peruste: Valtioneuvoston asetus työvälineiden turvallisesta käytöstä ja tarkastamisesta (403/2008), 5 §, sekä SFS-EN 15635." }, kopf: " · VNa 403/2008, 5 § · SFS-EN 15635" },
  FR: { satz: { fr: "Références : Code du travail, art. L. 4321-1 et R. 4321-1 (équipements de travail), et norme NF EN 15635." }, kopf: " · Code du travail, art. L. 4321-1 · NF EN 15635" },
  GB: { satz: { en: "Basis (Great Britain): Provision and Use of Work Equipment Regulations 1998, regulation 6 (inspection), and HSE guidance HSG76 (Warehousing and storage)." }, kopf: " · PUWER 1998 · HSG76" },
  HU: { satz: { hu: "Alap: 10/2016. (IV. 5.) NGM rendelet, 18. § (időszakos ellenőrző felülvizsgálat), és MSZ EN 15635." }, kopf: " · 10/2016. (IV. 5.) NGM rendelet · MSZ EN 15635" },
  IE: { satz: { en: "Basis: Safety, Health and Welfare at Work (General Application) Regulations 2007 (S.I. No. 299 of 2007), regulation 30 (inspection of work equipment)." }, kopf: " · S.I. No. 299 of 2007" },
  IT: { satz: { it: "Riferimenti: D.Lgs. 81/2008, art. 64, comma 1, lett. c) (regolare manutenzione tecnica di luoghi di lavoro, impianti e dispositivi), e UNI EN 15635." }, kopf: " · D.Lgs. 81/2008, art. 64 · UNI EN 15635" },
  LI: { satz: { de: "Grundlage: Verordnung über die Sicherheit und den Gesundheitsschutz der Arbeitnehmer am Arbeitsplatz (LGBl. 1998 Nr. 111), Art. 45 (technische Einrichtungen) und Art. 68 (Transport und Lagerung), i. V. m. EN 15635." }, kopf: " · LGBl. 1998 Nr. 111 · EN 15635" },
  LU: { satz: null, kopf: "" },
  NL: { satz: { nl: "Grondslag: Arbeidsomstandighedenbesluit, artikel 7.4a (keuringen), en NEN-EN 15635." }, kopf: " · Arbobesluit, artikel 7.4a · NEN-EN 15635" },
  NO: { satz: { nb: "Grunnlag: Forskrift om utførelse av arbeid (FOR-2011-12-06-1357), §§ 12-3 og 12-5 (kontroll, vedlikehold og tiltak ved feil), og NS-EN 15635." }, kopf: " · Forskrift om utførelse av arbeid, kapittel 12 · NS-EN 15635" },
  PL: { satz: { pl: "Podstawa: rozporządzenie Ministra Pracy i Polityki Socjalnej z dnia 26 września 1997 r. w sprawie ogólnych przepisów bezpieczeństwa i higieny pracy (Dz.U. 2003 nr 169 poz. 1650, z późn. zm.), §§ 68–70 (magazynowanie i regały), oraz PN-EN 15635." }, kopf: " · Dz.U. 2003 nr 169 poz. 1650 · PN-EN 15635" },
  RO: { satz: { ro: "Temei: Hotărârea Guvernului nr. 1146/2006, art. 5 (verificarea echipamentelor de muncă), și SR EN 15635." }, kopf: " · HG nr. 1146/2006 · SR EN 15635" },
  SE: { satz: { sv: "Grund: Arbetsmiljöverkets föreskrifter AFS 2023:11, 2 kap. 15–19 §§ (underhåll och kontroll av arbetsutrustning), och AFS 2023:12, 3 kap. 29–31 §§ (ställage), samt SS-EN 15635." }, kopf: " · AFS 2023:11 · AFS 2023:12 · SS-EN 15635" },
};
