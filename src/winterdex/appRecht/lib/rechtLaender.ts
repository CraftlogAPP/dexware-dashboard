// Rechtstexte je Land bzw. Region für den Kopf der Nachweise (Mehrsprachigkeit, 16.12.2026) — NUR DATEN.
//
// Quelle: Recherche „Räum- und Streupflicht je Land“ vom 16.12.2026, Tabelle „Texte für den Prüfbericht“. Die Texte sind
// WÖRTLICH übernommen (nicht umformulieren). Gegenlesen durch Muttersprachler (Phase 2) ändert nur diese Datei.
//  - de = deutsche Vorlage aus der Quelle; weitere Sprachen nur, wo die Quelle einen Text in dieser Sprache nennt.
//  - Normnamen und Paragrafen bleiben im Original.
//  - Was in der Quelle als ungeprüft oder unsicher markiert ist, steht hier NICHT — dann gilt der neutrale Satz.
//    Sperre: scripts/i18n-pruefen.js lehnt diese Marker in dieser Datei ab.
//  - DE/AT/CH: Ihre deutschen (und englischen) Texte bleiben zeichengleich im Wörterbuch (recht.basis.DE/AT/CH) — hier
//    nur die Angaben, die es dort nicht gibt (PDF-Sprachen, Schweiz auf Französisch/Italienisch für Phase 2).
//  - Elsass-Mosel (FR-AM): Die Quelle sagt „L2542-3 und L2542-4 statt L2212-2“ — genau diese Ersetzung, sonst wie FR.
//  - Tschechien: Standard ist der Text für private Flächen; der Text für Straßen/Gehwege (CZ-STRASSE) gilt für
//    Straßeneigentümer bzw. deren Auftragnehmer und ist erst mit einer Einstellung des Betriebs wählbar (Phase 2).
// Auswahl und Rückfälle: lib/recht.ts (rechtText).

export type Nachweis = 'empfohlen' | 'vorgeschrieben';

export interface RechtEintrag {
  /** PDF-Sprachen laut Quelle (ISO 639-1), erste = Hauptsprache; daraus die Berichtssprache des Betriebs */
  pdfSprachen: string[];
  /** Nachweis laut Quelle — im PDF steht nie „vorgeschrieben“ (Regel 1 der Quelle), Angabe für Ratgeber/Phase 2 */
  nachweis: Nachweis;
  /** Nichts Belegtes: der neutrale Satz (bzw. ein eigener neutraler Text in `text`) */
  neutral?: boolean;
  /** Rechtstext je Sprache */
  text?: Readonly<Record<string, string>>;
}

/**
 * Neutraler Satz (Regel 2 der Quelle): unbekanntes Land, unsichere Lage, nichts Belegtes. de/en/fr/it aus der Quelle; die
 * übrigen Sprachen (Phase 2) sind Übersetzungen des englischen Satzes durch die Übersetzer (Quelle: „neutralen Satz
 * übersetzen“) — enthalten keine Norm, gehören aber in die Muttersprachler-Durchsicht.
 */
export const NEUTRAL: Readonly<Record<string, string>> = {
  de: 'Nachweis über durchgeführte Räum- und Streumaßnahmen. Maßgeblich sind die örtlichen Vorschriften.',
  en: 'Record of snow clearing and gritting carried out. Local regulations apply.',
  // Amerikanisches Englisch (17.12.2026, team-lead): „gritting“ ist britisch — gleiche Aussage, US-Wortwahl. Gilt für
  // Nachweise in der Variante en-US (i18n sprachTag); en-GB bleibt der Satz der Quelle.
  'en-US': 'Record of snow removal and de-icing carried out. Local regulations apply.',
  fr: "Relevé des opérations de déneigement et de salage effectuées. La réglementation locale s'applique.",
  it: 'Registro degli interventi di sgombero neve e salatura eseguiti. Si applicano le norme locali.',
  cs: 'Záznam o provedeném odklízení sněhu a posypu. Platí místní předpisy.',
  da: 'Dokumentation for udført snerydning og glatførebekæmpelse. De lokale regler er gældende.',
  hu: 'Igazolás az elvégzett hóeltakarítási és síkosságmentesítési munkákról. A helyi előírások az irányadók.',
  nl: 'Verslag van uitgevoerde sneeuwruim- en strooiwerkzaamheden. De plaatselijke voorschriften zijn van toepassing.',
  nb: 'Dokumentasjon av utført brøyting og strøing. Lokale forskrifter gjelder.',
  pl: 'Raport z wykonanego odśnieżania i posypywania. Obowiązują przepisy lokalne.',
  ro: 'Evidența lucrărilor de deszăpezire și de împrăștiere a materialului antiderapant efectuate. Se aplică reglementările locale.',
  fi: 'Raportti suoritetuista auraus- ja liukkaudentorjuntatoimenpiteistä. Ratkaisevia ovat paikalliset määräykset.',
  sv: 'Rapport över utförd snöröjning och halkbekämpning. Lokala föreskrifter gäller.',
  bg: 'Протокол за извършено почистване на сняг и посипване. Прилагат се местните разпоредби.',
};

const E = 'empfohlen' as const;

export const RECHT: Readonly<Record<string, RechtEintrag>> = {
  // --- DACH: Texte im Wörterbuch (unverändert) -------------------------------------------------------------------------
  DE: { pdfSprachen: ['de'], nachweis: E },
  AT: { pdfSprachen: ['de'], nachweis: E },
  CH: {
    pdfSprachen: ['de', 'fr', 'it'],
    nachweis: E,
    text: {
      fr: 'Base : responsabilité du propriétaire d\'ouvrage (art. 58 CO) ainsi que les prescriptions cantonales et communales.',
      it: 'Base: responsabilità del proprietario dell\'opera (art. 58 CO) e prescrizioni cantonali e comunali.',
    },
  },
  // --- drin ------------------------------------------------------------------------------------------------------------
  LI: {
    pdfSprachen: ['de'],
    nachweis: E,
    neutral: true,
    text: { de: 'Nachweis über durchgeführte Räum- und Streumaßnahmen. Maßgeblich sind die örtlichen Vorschriften der Gemeinde.' },
  },
  LU: {
    pdfSprachen: ['de', 'fr'],
    nachweis: E,
    text: {
      de: 'Grundlage: Polizeiverordnung der Gemeinde sowie Art. 1382–1384 Code civil.',
      fr: 'Base : règlement de police de la commune et articles 1382 à 1384 du Code civil.',
    },
  },
  FI: {
    pdfSprachen: ['fi', 'sv'],
    nachweis: E,
    text: {
      de: 'Grundlage: Gesetz über die Instandhaltung und Reinigung von Straßen und bestimmten öffentlichen Flächen (669/1978), § 4, sowie die Vorschriften der Gemeinde.',
      fi: 'Peruste: laki katujen ja eräiden yleisten alueiden kunnossa- ja puhtaanapidosta (669/1978), 4 §, sekä kunnan määräykset.',
    },
  },
  SE: {
    pdfSprachen: ['sv'],
    nachweis: E,
    text: {
      de: 'Grundlage: lokale Vorschriften der Gemeinde nach Lag (1998:814) § 3; Schnee und Eis auf Dächern: Ordningslag (1993:1617) 3 kap. 3 §.',
      sv: 'Grund: kommunens lokala föreskrifter enligt lagen (1998:814) med särskilda bestämmelser om gaturenhållning och skyltning, 3 §; snö och is på tak: ordningslagen (1993:1617) 3 kap. 3 §.',
    },
  },
  NO: {
    pdfSprachen: ['nb'],
    nachweis: E,
    text: {
      de: 'Grundlage: Polizeivorschrift der Gemeinde (politivedtekt) nach Politiloven § 14.',
      nb: 'Grunnlag: kommunens politivedtekt, jf. politiloven § 14.',
    },
  },
  DK: {
    pdfSprachen: ['da'],
    nachweis: E,
    text: {
      de: 'Grundlage: Vejloven (LBK nr. 435/2024) §§ 63–64 und das Winterregulativ der Gemeinde.',
      da: 'Grundlag: vejloven (LBK nr. 435 af 2024) §§ 63–64 og kommunens vinterregulativ.',
    },
  },
  PL: {
    pdfSprachen: ['pl'],
    nachweis: E,
    // Achtung: ändern, falls das Verfassungsgericht (K 6/26) Art. 5 Abs. 1 Pkt. 4 aufhebt (vor der Saison 2027/28 prüfen)
    text: {
      de: 'Grundlage: Art. 5 Abs. 1 Pkt. 4 Gesetz über die Aufrechterhaltung von Sauberkeit und Ordnung in den Gemeinden sowie Art. 415 und 429 Zivilgesetzbuch.',
      pl: 'Podstawa: art. 5 ust. 1 pkt 4 ustawy o utrzymaniu czystości i porządku w gminach oraz art. 415 i 429 Kodeksu cywilnego.',
    },
  },
  HU: {
    pdfSprachen: ['hu'],
    nachweis: E,
    text: {
      de: 'Grundlage: Verordnung der Gemeinde sowie § 6:519 Bürgerliches Gesetzbuch (Ptk.).',
      hu: 'Alap: az önkormányzat rendelete, valamint a Polgári Törvénykönyvről szóló 2013. évi V. törvény 6:519. §-a.',
    },
  },
  CZ: {
    pdfSprachen: ['cs'],
    nachweis: E,
    text: {
      de: 'Grundlage: § 2900 Gesetz Nr. 89/2012 Sb. (Bürgerliches Gesetzbuch).',
      cs: 'Podklad: § 2900 zákona č. 89/2012 Sb., občanský zákoník.',
    },
  },
  'CZ-STRASSE': {
    pdfSprachen: ['cs'],
    nachweis: 'vorgeschrieben',
    text: {
      de: 'Grundlage: § 27 Gesetz Nr. 13/1997 Sb. über Straßen und § 41 Verordnung Nr. 104/1997 Sb. (Winterdienst).',
      cs: 'Podklad: § 27 zákona č. 13/1997 Sb., o pozemních komunikacích, a § 41 vyhlášky č. 104/1997 Sb.',
    },
  },
  RO: { pdfSprachen: ['ro'], nachweis: E, neutral: true },
  BG: { pdfSprachen: ['bg'], nachweis: E, neutral: true },
  IT: {
    pdfSprachen: ['it'],
    nachweis: E,
    text: {
      de: 'Grundlage: Regolamento di polizia urbana der Gemeinde sowie Art. 2043 und 2051 Codice civile.',
      it: 'Riferimento: regolamento di polizia urbana del Comune e artt. 2043 e 2051 del Codice civile.',
    },
  },
  'IT-BZ': {
    pdfSprachen: ['de', 'it'],
    nachweis: E,
    text: {
      de: 'Grundlage: Polizeiordnung der Gemeinde sowie Art. 2043 und 2051 Zivilgesetzbuch (Codice civile).',
      it: 'Riferimento: regolamento di polizia urbana del Comune e artt. 2043 e 2051 del Codice civile.',
    },
  },
  FR: {
    pdfSprachen: ['fr'],
    nachweis: E,
    text: {
      de: 'Grundlage: Anordnung des Bürgermeisters (Art. L2212-2 CGCT) sowie Art. 1240–1242 Code civil.',
      fr: 'Base : arrêté municipal (article L2212-2 du CGCT) et articles 1240 à 1242 du Code civil.',
    },
  },
  'FR-AM': {
    pdfSprachen: ['fr'],
    nachweis: E,
    text: {
      de: 'Grundlage: Anordnung des Bürgermeisters (Art. L2542-3 und L2542-4 CGCT) sowie Art. 1240–1242 Code civil.',
      fr: 'Base : arrêté municipal (articles L2542-3 et L2542-4 du CGCT) et articles 1240 à 1242 du Code civil.',
    },
  },
  BE: {
    pdfSprachen: ['fr', 'nl'],
    nachweis: E,
    text: {
      de: 'Grundlage: Polizeiverordnung der Gemeinde sowie Art. 6.5 und 6.16 Zivilgesetzbuch (Buch 6).',
      fr: 'Base : règlement de police de la commune et articles 6.5 et 6.16 du Code civil (livre 6).',
      nl: 'Grondslag: politiereglement van de gemeente en artikelen 6.5 en 6.16 van het Burgerlijk Wetboek (boek 6).',
    },
  },
  GB: {
    pdfSprachen: ['en'],
    nachweis: E,
    text: {
      de: "Grundlage: Occupiers' Liability Act 1957 (Sorgfaltspflicht) und Workplace Regulations 1992 reg. 12.",
      en: "Basis: Occupiers' Liability Act 1957 (common duty of care) and Workplace (Health, Safety and Welfare) Regulations 1992, reg. 12. Record of gritting and snow clearing carried out.",
    },
  },
  'GB-SCT': { pdfSprachen: ['en'], nachweis: E, neutral: true },
  'GB-NIR': { pdfSprachen: ['en'], nachweis: E, neutral: true },
  IE: {
    pdfSprachen: ['en'],
    nachweis: E,
    text: {
      de: "Grundlage: Occupiers' Liability Act 1995 (Sorgfaltspflicht).",
      en: "Basis: Occupiers' Liability Act 1995 (duty of care). Record of gritting and snow clearing carried out.",
    },
  },
  US: {
    pdfSprachen: ['en'],
    nachweis: E,
    text: {
      de: 'Grundlage: örtliche Räumvorschrift (City Code) und die Sorgfaltspflicht von Eigentümer bzw. Räumfirma.',
      en: "Basis: local snow and ice removal ordinance and the owner's or contractor's duty of reasonable care. Record of snow and ice control carried out, with times and weather data.",
    },
  },
  /** Kanada außer Ontario und Québec („übrige Provinzen“) — auch, wenn die Provinz nicht sicher bekannt ist */
  CA: {
    pdfSprachen: ['en', 'fr'],
    nachweis: E,
    text: {
      de: 'Grundlage: örtliche Satzung (by-law).',
      en: 'Basis: applicable municipal by-law. Record of snow and ice control carried out.',
    },
  },
  'CA-ON': {
    pdfSprachen: ['en', 'fr'],
    nachweis: E,
    text: {
      de: "Grundlage: Occupiers' Liability Act (Ontario), s. 6.1 (Anzeige binnen 60 Tagen bei Schnee- und Eisunfällen), und die örtliche Satzung (by-law).",
      en: "Basis: Occupiers' Liability Act (Ontario), s. 6.1 (60-day notice for snow and ice claims) and the municipal by-law. Record of snow and ice control carried out.",
    },
  },
  'CA-QC': {
    pdfSprachen: ['fr'],
    nachweis: E,
    text: {
      de: 'Grundlage: örtliche Vorschrift der Gemeinde.',
      fr: 'Fondement : règlement municipal applicable. Registre des opérations de déneigement et de déglaçage effectuées.',
    },
  },
  // --- raus (nur, falls ein Betrieb dort trotzdem Objekte hat): neutral, PDF Englisch ------------------------------------
  EE: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  LV: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  LT: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  NL: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  HR: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  SI: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  SK: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  IS: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  JP: { pdfSprachen: ['en'], nachweis: E, neutral: true },
  KR: { pdfSprachen: ['en'], nachweis: E, neutral: true },
};
