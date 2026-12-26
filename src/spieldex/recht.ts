// ERZEUGT aus der Rechtsdatei der Apps — nicht hier ändern. Dieselben Angaben wie SpielDex/mobile/src/lib/rechtLaender.ts.
// Rechtssatz je Land in der Sprache des Landes, nie übersetzt; satz null = keiner belegt (dann der neutrale Satz).
// hinweis = pdf.recht.eigeneKontrolle der App: In Polen, Ungarn und Bulgarien muss zusätzlich eine zugelassene Stelle oder
// Person prüfen (dort AMTLICHE_PRUEFUNG in pdf/report.ts). DE, AT und CH stehen in types.ts und kommen hier nicht vor.
import type { RechtTabelle } from '../pruefen/abstand.ts';

export const RECHT: RechtTabelle = {
  BE: { satz: { nl: "Grondslag: koninklijk besluit van 28 maart 2001 betreffende de uitbating van speelterreinen, artikel 5 (inspectie- en onderhoudsschema).", fr: "Référence : arrêté royal du 28 mars 2001 relatif à l'exploitation des aires de jeux, article 5 (schéma d'inspection et d'entretien)." }, kopf: { nl: " · KB 28.03.2001", fr: " · AR 28.03.2001" } },
  BG: { satz: { bg: "Основание: Наредба № 1 от 12 януари 2009 г. за условията и реда за устройството и безопасността на площадките за игра, чл. 67, чл. 68, ал. 3 и чл. 69 (план, периодичен контрол и доклади на стопанина)." }, kopf: " · Наредба № 1/2009", hinweis: { bg: "Този протокол документира собствената проверка. Той не замества предписаната проверка от оправомощен за това орган или лице." } },
  CZ: { satz: { cs: "Základ: občanský zákoník (zákon č. 89/2012 Sb.), § 2900 (předcházení újmě), a ČSN EN 1176." }, kopf: " · ČSN EN 1176" },
  DK: { satz: { da: "Grundlag: Bygningsreglementet (BR18), kapitel 16, §§ 358 og 367 (drift, kontrol og vedligehold af legepladser), og DS/EN 1176-7." }, kopf: " · BR18 · DS/EN 1176-7" },
  FI: { satz: { fi: "Peruste: Laki kulutuspalvelujen turvallisuudesta (185/2025), 6 ja 8 § (riskien arviointi ja turvallisuuden seuranta), sekä SFS-EN 1176." }, kopf: " · Laki 185/2025 · SFS-EN 1176" },
  FR: { satz: { fr: "Référence : décret n° 96-1136 du 18 décembre 1996 fixant les prescriptions de sécurité relatives aux aires collectives de jeux, annexe (entretien et maintenance)." }, kopf: " · Décret n° 96-1136" },
  GB: { satz: { en: "Basis (Great Britain): Health and Safety at Work etc. Act 1974, section 3 (duties to persons other than employees). Reference standard: EN 1176-7 (inspection and maintenance of playground equipment)." }, kopf: " · EN 1176-7" },
  HU: { satz: { hu: "Alap: 78/2003. (XI. 27.) GKM rendelet a játszótéri eszközök biztonságosságáról, 2. § 18. pont és 7. § (1) bekezdés (az üzemeltető általi rendszeres ellenőrzés és karbantartás)." }, kopf: " · EN 1176-7", hinweis: { hu: "Ez a jegyzőkönyv a saját ellenőrzést rögzíti. Nem helyettesíti az erre feljogosított szervezet vagy személy által végzett előírt vizsgálatot." } },
  IE: { satz: { en: "Basis: Occupiers' Liability Act 1995, section 3 (common duty of care). Reference standard: EN 1176-7 (inspection and maintenance of playground equipment)." }, kopf: " · EN 1176-7" },
  IT: { satz: { it: "Riferimenti: art. 2051 del Codice civile (danno cagionato da cosa in custodia) e norma UNI EN 1176-7 (ispezione e manutenzione delle attrezzature per aree da gioco)." }, kopf: " · UNI EN 1176-7" },
  LI: { satz: { de: "Grundlage: Haftung des Besitzers eines Werkes (§ 1319 ABGB) i. V. m. EN 1176-7 (Inspektion und Wartung von Spielplatzgeräten)." }, kopf: " · EN 1176-7" },
  LU: { satz: null, kopf: "" },
  NL: { satz: { nl: "Grondslag: Warenwetbesluit attractie- en speeltoestellen 2023, artikel 19 (inspectie, onderhoud en actueel dossier)." }, kopf: " · WAS 2023" },
  NO: { satz: { nb: "Grunnlag: Forskrift om sikkerhet ved lekeplassutstyr (FOR-1996-07-19-703), § 16 (ettersyn og vedlikehold)." }, kopf: " · FOR-1996-07-19-703" },
  PL: { satz: { pl: "Podstawa: norma PN-EN 1176-7 (wytyczne dotyczące montażu, kontroli, konserwacji i eksploatacji wyposażenia placów zabaw)." }, kopf: " · PN-EN 1176-7", hinweis: { pl: "Ten protokół dokumentuje kontrolę własną. Nie zastępuje wymaganej kontroli przez uprawnioną do tego jednostkę lub osobę." } },
  RO: { satz: { ro: "Temei: Hotărârea Guvernului nr. 435/2010 privind regimul de introducere pe piață și de exploatare a echipamentelor pentru agrement, art. 8 (revizii, reparații și întreținere)." }, kopf: " · HG 435/2010" },
  SE: { satz: { sv: "Grund: Plan- och bygglagen (2010:900), 8 kap. 15 och 16 §§ (underhåll av lekplatser), och SS-EN 1176-7." }, kopf: " · PBL 8 kap. · SS-EN 1176-7" },
};
