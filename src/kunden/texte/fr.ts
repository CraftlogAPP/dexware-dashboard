// Französisch (fr) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Relevé de service hivernal',
  'nachweis.titelObjekt': 'Relevé de service hivernal – {{objekt}}',
  'nachweis.laden': 'Chargement des justificatifs …',
  'nachweis.flaechen': 'Surfaces : {{flaechen}}',
  'nachweis.zeitraumAria': 'Période',
  'nachweis.pdf': 'Enregistrer en PDF',
  'nachweis.von': 'du',
  'nachweis.bis': 'au',
  'nachweis.anzeigen': 'Afficher',
  'nachweis.zahl.einsatz': 'intervention',
  'nachweis.zahl.einsaetze': 'interventions',
  'nachweis.zahl.tag': 'jour avec intervention',
  'nachweis.zahl.tage': 'jours avec intervention',
  'nachweis.zahl.vonGesamt': '{{n}} sur {{gesamt}}',
  'nachweis.zahl.vorOrt': 'confirmées sur place par GPS',
  'nachweis.zahl.letzter': 'dernière intervention',
  'nachweis.zeitraum': 'Période : {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': '+ {{n}} entrée annulée (signalée)',
  'nachweis.zeitraum.storniertN': '+ {{n}} entrées annulées (signalées)',
  'nachweis.zeitraum.laedt': 'chargement …',
  'nachweis.gekuerzt':
    'Seules les 1 000 interventions les plus récentes de cette période sont affichées — pour les plus anciennes, veuillez choisir une période plus courte.',
  'nachweis.fotosGekuerzt':
    'Les photos des interventions plus anciennes de cette période ne figurent pas ici (300 photos au maximum par consultation) — veuillez choisir une période plus courte.',
  'nachweis.leer': 'Aucune intervention n’est documentée pour la période choisie.',
  'nachweis.fotoDialog': 'Photo',
  'nachweis.fotoGross': 'Photo de l’intervention',

  'zeitraum.saison': 'Saison {{saison}}',
  'zeitraum.eigen': 'Période personnalisée',

  'einsatz.storniert': 'Annulée — retirée par l’entreprise, ne compte pas comme intervention',
  'einsatz.nachgetragen': 'Saisie a posteriori',
  'einsatz.fotoAria': 'Afficher la photo {{n}} en grand',
  'einsatz.fotoAlt': 'Photo {{n}} de l’intervention',
  'einsatz.weitereFoto1': '{{n}} autre photo est disponible auprès de l’entreprise',
  'einsatz.weitereFotoN': '{{n}} autres photos sont disponibles auprès de l’entreprise',
  'einsatz.pruefcode': 'Code de vérification {{code}}',
  'einsatz.eingang': 'Réception serveur {{zeit}}',

  'massnahme.cleared': 'Déneigé',
  'massnahme.gritted': 'Traité',
  'massnahme.cleared_gritted': 'Déneigé + traité',
  'massnahme.checked_no_action': 'Contrôlé — aucune mesure nécessaire',

  'gps.vor_ort': 'Confirmé sur place par GPS',
  'gps.gps': 'Tampon GPS présent, non confirmé sur le site',
  'gps.ohne': 'Sans tampon GPS',

  'streumittel.Splitt': 'Gravillons',
  'streumittel.Salz': 'Sel',
  'streumittel.Sole': 'Saumure',
  'streumittel.Granulat': 'Granulés',
  'streumittel.Sonstiges': 'Autre',

  'wetter.schneefall': 'Chute de neige {{wert}}',
  'wetter.niederschlag': 'Précipitations {{wert}}',
  'wetter.wind': 'Vent {{wert}}',

  'zeit.alleOrtszeit': 'Heures indiquées en heure locale{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Heures indiquées en UTC',

  'pdf.ios':
    'Pour enregistrer en PDF : dans la fenêtre d’impression, touchez l’icône de partage en haut → « Enregistrer dans Fichiers » (ou envoyez-le directement par e-mail/WhatsApp).',
  'pdf.android':
    'Pour enregistrer en PDF : dans la boîte de dialogue d’impression, choisissez « Enregistrer au format PDF » comme imprimante, en haut.',
  'pdf.sonst': 'Dans la boîte de dialogue d’impression, choisissez « Enregistrer au format PDF ».',

  'fuss.titel': 'Relevé des interventions documentées.',
  'fuss.text':
    'Les informations proviennent de la documentation des interventions de {{betrieb}}. À la réception, le serveur consigne l’heure de réception et la comparaison du tampon GPS avec la position du site ; chaque entrée porte un code de vérification et ne peut plus être modifiée ensuite — les entrées annulées restent visibles et signalées. Les conditions météo ont été récupérées automatiquement au moment de l’intervention.',
  'fuss.ohneGps': 'Les coordonnées GPS ne sont pas affichées ici.',
  'fuss.ohneGpsNamen': 'Les coordonnées GPS et les noms des membres de l’équipe ne sont pas affichés ici.',
  'fuss.stand': 'État : {{zeit}}',
  'fuss.gueltigBis': 'Ce lien est valable jusqu’au {{tag}}.',
  'fuss.marke': 'Relevé créé avec {{winterdex}} – l’application pour le service hivernal · winterdex.dexware.app',
  'fuss.mehr': 'Autres applications pour l’entretien des sites et les obligations de contrôle :',
  'fuss.datenschutz': 'Confidentialité',
  'fuss.impressum': 'Mentions légales',

  'ruht.titel': 'Les justificatifs sont actuellement suspendus',
  'ruht.text': 'Les justificatifs en ligne pour {{objekt}} ne sont pas activés pour le moment.',
  'ruht.objektLeer': 'ce site',
  'ruht.kontakt': 'Pour obtenir des justificatifs, veuillez vous adresser directement à {{betrieb}}.',
  'ruht.betriebLeer': 'votre entreprise de service hivernal',
  'ungueltig.titel': 'Ce lien n’est pas valide',
  'ungueltig.text': 'Le lien a peut-être été retiré par l’entreprise de service hivernal, a expiré ou a été copié de manière incomplète.',
  'ungueltig.tipp': 'Veuillez demander un lien à jour à l’entreprise.',
  'keinLink.titel': 'Lien incomplet',
  'keinLink.text':
    'Veuillez ouvrir le lien complet figurant dans le message de votre entreprise de service hivernal — il se termine par une longue suite de caractères après « # ».',
  'gedrosselt.titel': 'Veuillez patienter un instant',
  'gedrosselt.text1':
    'Cette connexion a envoyé un très grand nombre de requêtes en peu de temps. Veuillez réessayer dans environ {{n}} minute.',
  'gedrosselt.textN':
    'Cette connexion a envoyé un très grand nombre de requêtes en peu de temps. Veuillez réessayer dans environ {{n}} minutes.',
  'fehler.titel': 'Momentanément indisponible',
  'fehler.text': 'Les justificatifs ne peuvent pas être chargés pour le moment. Veuillez réessayer dans quelques minutes.',
  'fehler.knopf': 'Réessayer',

  'abm.seitenTitel': 'Se désabonner des e-mails de justificatifs',
  'abm.keinLink.titel': 'Lien incomplet',
  'abm.keinLink.text': 'Veuillez ouvrir le lien de désabonnement complet depuis l’e-mail (tout en bas de l’e-mail de justificatif).',
  'abm.start.titel': 'Se désabonner des e-mails de justificatifs',
  'abm.start.text':
    'Après chaque jour avec une intervention de service hivernal, vous recevez automatiquement un justificatif par e-mail. Vous ne souhaitez plus recevoir ces e-mails ?',
  'abm.knopf': 'Se désabonner',
  'abm.moment': 'Un instant …',
  'abm.ab.titel': 'Désabonnement effectué',
  'abm.ab.text':
    'Vous ne recevrez plus d’e-mails de justificatifs{{vonBetrieb}}{{anAdresse}}. Les justificatifs eux-mêmes restent enregistrés auprès de l’entreprise.',
  'abm.vonBetrieb': ' de {{betrieb}}',
  'abm.anAdresse': ' (à {{email}})',
  'abm.wieder': 'Se réabonner',
  'abm.aktiv.titel': 'Réabonnement effectué',
  'abm.aktiv.text': 'Vous recevrez de nouveau les e-mails de justificatifs{{vonBetrieb}} – un e-mail après chaque jour avec intervention.',
  'abm.gesperrt.titel': 'Plus d’e-mails de justificatifs',
  'abm.gesperrt.text':
    'Plus aucun e-mail de justificatif{{vonBetrieb}} n’est envoyé à cette adresse. Pour toute question, veuillez vous adresser directement à l’entreprise.',
  'abm.ungueltig.titel': 'Ce lien n’est pas valide',
  'abm.ungueltig.text': 'Le lien de désabonnement est incomplet ou n’est plus actif.',
  'abm.fehler.titel': 'Impossible pour le moment',
  'abm.fehler.text': 'Veuillez réessayer dans quelques minutes.',
  'abm.zurueck': 'Retour',
  'abm.fuss': 'Justificatif créé avec WinterDex',
  'abm.od.start.text': 'Vous recevez automatiquement par e-mail le relevé des prestations d’un site. Vous ne souhaitez plus recevoir ces e-mails ?',
  'abm.od.aktiv.text': 'Vous recevrez de nouveau les e-mails de justificatifs{{vonBetrieb}}.',
  'abm.od.fuss': 'Relevé des prestations créé avec ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Source des données : GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Données sources : Deutscher Wetterdienst, calculs propres (CC BY 4.0)',
  meteoschweiz: 'Source : MétéoSuisse (CC BY 4.0)',
  'open-meteo': 'Données météo : Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Analysé par WinterDex ; les organismes cités n’y sont pas associés.',
};
