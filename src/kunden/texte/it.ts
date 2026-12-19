// Italienisch (it) — Texte der Kunden-Seiten /nachweis und /abmelden. Schlüssel und Platzhalter wie Englisch in
// ../kundenTexte.ts.
// Wetter-Quellenvermerke im Wortlaut der WinterDex-App. Keine Rechtsaussagen und keine Werbeversprechen.

import type { KundenTexte, WetterVermerke } from '../kundenTexte';

export const texte: KundenTexte = {
  'nachweis.titel': 'Registro del servizio invernale',
  'nachweis.titelObjekt': 'Registro del servizio invernale – {{objekt}}',
  'nachweis.laden': 'Caricamento dei registri …',
  'nachweis.flaechen': 'Superfici: {{flaechen}}',
  'nachweis.zeitraumAria': 'Periodo',
  'nachweis.pdf': 'Salva come PDF',
  'nachweis.von': 'dal',
  'nachweis.bis': 'al',
  'nachweis.anzeigen': 'Mostra',
  'nachweis.zahl.einsatz': 'intervento',
  'nachweis.zahl.einsaetze': 'interventi',
  'nachweis.zahl.tag': 'giorno con intervento',
  'nachweis.zahl.tage': 'giorni con interventi',
  'nachweis.zahl.vonGesamt': '{{n}} su {{gesamt}}',
  'nachweis.zahl.vorOrt': 'confermati sul posto via GPS',
  'nachweis.zahl.letzter': 'ultimo intervento',
  'nachweis.zeitraum': 'Periodo: {{von}} – {{bis}}',
  'nachweis.zeitraum.storniert1': 'più {{n}} voce annullata (contrassegnata)',
  'nachweis.zeitraum.storniertN': 'più {{n}} voci annullate (contrassegnate)',
  'nachweis.zeitraum.laedt': 'caricamento …',
  'nachweis.gekuerzt':
    'Vengono mostrati i 1.000 interventi più recenti di questo periodo — per quelli precedenti, La preghiamo di scegliere un periodo più breve.',
  'nachweis.fotosGekuerzt':
    'Le foto degli interventi precedenti di questo periodo non sono incluse qui (al massimo 300 foto per richiesta) — La preghiamo di scegliere un periodo più breve.',
  'nachweis.leer': 'Nel periodo selezionato non sono documentati interventi.',
  'nachweis.fotoDialog': 'Foto',
  'nachweis.fotoGross': 'Foto dell’intervento',

  'zeitraum.saison': 'Stagione {{saison}}',
  'zeitraum.eigen': 'Periodo personalizzato',

  'einsatz.storniert': 'Annullato — ritirato dall’azienda, non conta come intervento',
  'einsatz.nachgetragen': 'Registrato a posteriori',
  'einsatz.fotoAria': 'Mostra la foto {{n}} a grandezza intera',
  'einsatz.fotoAlt': 'Foto {{n}} dell’intervento',
  'einsatz.weitereFoto1': '{{n}} altra foto è conservata presso l’azienda',
  'einsatz.weitereFotoN': '{{n}} altre foto sono conservate presso l’azienda',
  'einsatz.pruefcode': 'Codice di verifica {{code}}',
  'einsatz.eingang': 'Ricezione server {{zeit}}',

  'massnahme.cleared': 'Sgombero',
  'massnahme.gritted': 'Spargimento',
  'massnahme.cleared_gritted': 'Sgombero + spargimento',
  'massnahme.checked_no_action': 'Controllo — nessun intervento necessario',

  'gps.vor_ort': 'Confermato sul posto via GPS',
  'gps.gps': 'Timbro GPS presente, non confermato presso l’immobile',
  'gps.ohne': 'Senza timbro GPS',

  'streumittel.Splitt': 'Graniglia',
  'streumittel.Salz': 'Sale',
  'streumittel.Sole': 'Salamoia',
  'streumittel.Granulat': 'Granulato',
  'streumittel.Sonstiges': 'Altro',

  'wetter.schneefall': 'Nevicata {{wert}}',
  'wetter.niederschlag': 'Precipitazioni {{wert}}',
  'wetter.wind': 'Vento {{wert}}',

  'zeit.alleOrtszeit': 'Tutti gli orari in ora locale{{land}} ({{zone}}{{versatz}})',
  'zeit.alleUtc': 'Tutti gli orari in UTC',

  'pdf.ios':
    'Per salvare in PDF: nella finestra di stampa tocchi in alto l’icona di condivisione → «Salva su File» (oppure lo invii direttamente via e-mail/WhatsApp).',
  'pdf.android': 'Per salvare in PDF: nella finestra di stampa scelga in alto come stampante «Salva come PDF».',
  'pdf.sonst': 'Nella finestra di stampa scelga «Salva come PDF».',

  'fuss.titel': 'Registro degli interventi documentati.',
  'fuss.text':
    'Le informazioni provengono dalla documentazione degli interventi di {{betrieb}}. Alla ricezione il server registra l’ora di ricezione e il confronto del timbro GPS con la posizione dell’immobile; ogni voce riporta un codice di verifica e in seguito non può più essere modificata — le voci annullate restano visibili e contrassegnate. Le condizioni meteo sono state acquisite automaticamente al momento dell’intervento.',
  'fuss.ohneGps': 'Le coordinate GPS non sono mostrate qui.',
  'fuss.ohneGpsNamen': 'Le coordinate GPS e i nomi dei collaboratori non sono mostrati qui.',
  'fuss.stand': 'Aggiornato al: {{zeit}}',
  'fuss.gueltigBis': 'Questo link è valido fino al {{tag}}.',
  'fuss.marke': 'Registro creato con {{winterdex}} – l’app per il servizio invernale · winterdex.dexware.app',
  'fuss.mehr': 'Altre app per la gestione degli immobili e i controlli obbligatori:',
  'fuss.datenschutz': 'Privacy',
  'fuss.impressum': 'Note legali',

  'ruht.titel': 'Registri in pausa',
  'ruht.text': 'Al momento i registri online per {{objekt}} non sono attivati.',
  'ruht.objektLeer': 'questo immobile',
  'ruht.kontakt': 'Per i registri, La preghiamo di contattare direttamente {{betrieb}}.',
  'ruht.betriebLeer': 'la Sua azienda di servizio invernale',
  'ungueltig.titel': 'Questo link non è valido',
  'ungueltig.text':
    'Il link potrebbe essere stato revocato dall’azienda di servizio invernale, essere scaduto o essere stato copiato in modo incompleto.',
  'ungueltig.tipp': 'La preghiamo di chiedere all’azienda un link aggiornato.',
  'keinLink.titel': 'Link incompleto',
  'keinLink.text':
    'La preghiamo di aprire il link completo dal messaggio della Sua azienda di servizio invernale — termina con una lunga sequenza di caratteri dopo «#».',
  'gedrosselt.titel': 'Attenda un momento',
  'gedrosselt.text1': 'Da questa connessione sono arrivate moltissime richieste in poco tempo. Riprovi tra circa {{n}} minuto.',
  'gedrosselt.textN': 'Da questa connessione sono arrivate moltissime richieste in poco tempo. Riprovi tra circa {{n}} minuti.',
  'fehler.titel': 'Momentaneamente non disponibile',
  'fehler.text': 'Al momento non è possibile caricare i registri. Riprovi tra qualche minuto.',
  'fehler.knopf': 'Riprova',

  'abm.seitenTitel': 'Annullare l’iscrizione alle e-mail con i registri',
  'abm.keinLink.titel': 'Link incompleto',
  'abm.keinLink.text': 'La preghiamo di aprire il link di annullamento completo dall’e-mail (in fondo all’e-mail con il registro).',
  'abm.start.titel': 'Annullare l’iscrizione alle e-mail con i registri',
  'abm.start.text':
    'Dopo ogni giorno con un intervento di servizio invernale riceve automaticamente un registro via e-mail. Non desidera più ricevere queste e-mail?',
  'abm.knopf': 'Annulla iscrizione',
  'abm.moment': 'Un momento …',
  'abm.ab.titel': 'Iscrizione annullata',
  'abm.ab.text': 'Non riceverà più e-mail con i registri{{vonBetrieb}}{{anAdresse}}. I registri stessi restano salvati presso l’azienda.',
  'abm.vonBetrieb': ' da parte di {{betrieb}}',
  'abm.anAdresse': ' (all’indirizzo {{email}})',
  'abm.wieder': 'Riattiva l’iscrizione',
  'abm.aktiv.titel': 'Iscrizione riattivata',
  'abm.aktiv.text': 'Riceverà di nuovo le e-mail con i registri{{vonBetrieb}} – un’e-mail dopo ogni giorno con un intervento.',
  'abm.gesperrt.titel': 'Niente più e-mail con i registri',
  'abm.gesperrt.text':
    'A questo indirizzo non vengono più inviate e-mail con i registri{{vonBetrieb}}. Per domande, La preghiamo di rivolgersi direttamente all’azienda.',
  'abm.ungueltig.titel': 'Questo link non è valido',
  'abm.ungueltig.text': 'Il link di annullamento è incompleto o non è più attivo.',
  'abm.fehler.titel': 'Al momento non è possibile',
  'abm.fehler.text': 'Riprovi tra qualche minuto.',
  'abm.zurueck': 'Indietro',
  'abm.fuss': 'Registro creato con WinterDex',
  'abm.od.start.text': 'Riceve automaticamente via e-mail il registro dei servizi di un immobile. Non desidera più ricevere queste e-mail?',
  'abm.od.aktiv.text': 'Riceverà di nuovo le e-mail con i registri{{vonBetrieb}}.',
  'abm.od.fuss': 'Registro dei servizi creato con ObjektDex',
};

export const wetterVermerke: WetterVermerke = {
  geosphere: 'Fonte dati: GeoSphere Austria – data.hub.geosphere.at (CC BY 4.0)',
  dwd: 'Base dati: Deutscher Wetterdienst, elaborazioni proprie (CC BY 4.0)',
  meteoschweiz: 'Fonte: MeteoSvizzera (CC BY 4.0)',
  'open-meteo': 'Dati meteo: Open-Meteo.com (CC BY 4.0)',
  nichtBeteiligt: 'Elaborato da WinterDex; gli enti citati non sono coinvolti.',
};
