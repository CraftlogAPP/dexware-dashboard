// ERZEUGT aus der Rechtsdatei der Apps — nicht hier ändern. Dieselben Angaben wie PruefDex/mobile/src/lib/rechtLaender.ts.
// Rechtssatz je Land in der Sprache des Landes, nie übersetzt; satz null = keiner belegt (dann der neutrale Satz).
// vorgabe = Prüfabstand, wo er von dem der App abweicht. DE, AT und CH stehen in types.ts und kommen hier nicht vor.
import type { RechtTabelle } from '../pruefen/abstand.ts';

export const RECHT: RechtTabelle = {
  BE: { satz: { nl: "Grondslag: Codex over het welzijn op het werk, boek IV, titel 2, art. IV.2-14 (controle van arbeidsmiddelen).", fr: "Référence : Code du bien-être au travail, livre IV, titre 2, art. IV.2-14 (vérification des équipements de travail)." }, kopf: { nl: " · Codex over het welzijn op het werk, boek IV", fr: " · Code du bien-être au travail, livre IV" } },
  BG: { satz: { bg: "Основание: Наредба № 7 от 23.09.1999 г., чл. 168а (проверки на работното оборудване)." }, kopf: " · Наредба № 7/1999, чл. 168а" },
  CZ: { satz: { cs: "Základ: nařízení vlády č. 378/2001 Sb., § 4 (kontrola zařízení)." }, kopf: " · NV č. 378/2001 Sb.", vorgabe: { geraet: { monate: 12, pflicht: true } } },
  DK: { satz: { da: "Grundlag: Bekendtgørelse nr. 428 af 5. april 2022 om anvendelse af tekniske hjælpemidler, §§ 23-27 (eftersyn)." }, kopf: " · Bekendtgørelse nr. 428/2022, §§ 23-27", vorgabe: { geraet: { monate: 12, pflicht: true } } },
  FI: { satz: { fi: "Peruste: Valtioneuvoston asetus työvälineiden turvallisesta käytöstä ja tarkastamisesta (403/2008), 5 §." }, kopf: " · VNa 403/2008, 5 §" },
  FR: { satz: { fr: "Référence : Code du travail, art. L. 4321-1 (maintien en état des équipements de travail)." }, kopf: " · Code du travail, art. L. 4321-1", vorgabe: { geraet: { monate: 12, pflicht: false } } },
  GB: { satz: { en: "Basis (Great Britain): Electricity at Work Regulations 1989, regulation 4 (maintenance of electrical systems) and Provision and Use of Work Equipment Regulations 1998, regulation 6 (inspection)." }, kopf: " · Electricity at Work Regulations 1989" },
  HU: { satz: { hu: "Alap: 10/2016. (IV. 5.) NGM rendelet, 19. § (villamos berendezések ellenőrző felülvizsgálata)." }, kopf: " · 10/2016. (IV. 5.) NGM rendelet", vorgabe: { geraet: { monate: 12, pflicht: true } } },
  IE: { satz: { en: "Basis: Safety, Health and Welfare at Work (General Application) Regulations 2007 (S.I. No. 299 of 2007), regulation 81 (portable equipment)." }, kopf: " · S.I. No. 299 of 2007" },
  IT: { satz: { it: "Riferimenti: D.Lgs. 81/2008, art. 71 (controllo delle attrezzature di lavoro) e art. 80 (rischi di natura elettrica)." }, kopf: " · D.Lgs. 81/2008, artt. 71 e 80" },
  LI: { satz: { de: "Grundlage: Verordnung über die Sicherheit und den Gesundheitsschutz der Arbeitnehmer am Arbeitsplatz (LGBl. 1998 Nr. 111), Art. 45." }, kopf: " · LGBl. 1998 Nr. 111" },
  LU: { satz: null, kopf: "" },
  NL: { satz: { nl: "Grondslag: Arbeidsomstandighedenbesluit, artikel 7.4a (keuringen)." }, kopf: " · Arbobesluit, artikel 7.4a", vorgabe: { geraet: { monate: 12, pflicht: false } } },
  NO: { satz: { nb: "Grunnlag: Forskrift om utførelse av arbeid (FOR-2011-12-06-1357), §§ 12-2, 12-3 og 12-8 (kontroll av arbeidsutstyr)." }, kopf: " · Forskrift om utførelse av arbeid, kapittel 12" },
  PL: { satz: { pl: "Podstawa: rozporządzenie Ministra Gospodarki z dnia 30 października 2002 r. w sprawie minimalnych wymagań dotyczących bezpieczeństwa i higieny pracy w zakresie użytkowania maszyn przez pracowników podczas pracy (Dz.U. 2002 nr 191 poz. 1596, z późn. zm.), §§ 26–28 (kontrola)." }, kopf: " · Dz.U. 2002 nr 191 poz. 1596" },
  RO: { satz: { ro: "Temei: Hotărârea Guvernului nr. 1146/2006, art. 5 (verificarea echipamentelor de muncă)." }, kopf: " · HG nr. 1146/2006" },
  SE: { satz: { sv: "Grund: Arbetsmiljöverkets föreskrifter AFS 2023:11, 2 kap. 15–19 §§ (underhåll och kontroll av arbetsutrustning), och Elsäkerhetsverkets föreskrifter ELSÄK-FS 2022:3 (innehavarens kontroll)." }, kopf: " · AFS 2023:11 · ELSÄK-FS 2022:3" },
};
