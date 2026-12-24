// Gerätelisten in anderen Sprachen einlesen (PrüfDex und die acht Prüf-Apps): Spaltennamen, Auswahl-Werte und Antworten in 13
// Sprachen → deutsch. Die Wörter je App sind die der Apps selbst (Formulare, Listen, Auswahl), dazu übliche Spaltennamen aus
// Gerätelisten. Benutzt wird die Datei nur von importSprachen.ts; deutsche Listen laufen daran vorbei wie bisher.
// Regel für neue Wörter: nur, was als Überschrift eindeutig ist. Test: tests/import-sprachen.test.mjs.

/** Übliche Spaltennamen → deutsche Überschrift (jede App ordnet sie dann selbst einem Feld zu) */
export const UEBLICHE_KOEPFE: Readonly<Record<string, readonly string[]>> = {
  Bezeichnung: [
    'Beteckning', 'Referentie', 'Designation', 'Item name', 'Désignation', 'Libellé', 'Denominazione', 'Designazione', 'Benaming', 'Aanduiding', 'Betegnelse', 'Benämning', 'Nimike',
    'Oznaczenie', 'Označení', 'Megnevezés', 'Denumire', 'Наименование', 'Означение',
  ],
  Name: ['Naam', 'Navn', 'Namn', 'Nimi', 'Nome', 'Név', 'Nume', 'Jméno', 'Име', 'Item', 'Article', 'Articolo'],
  Nummer: ['Number', 'Numéro', 'Numero', 'Numer', 'Číslo', 'Număr', 'Номер'],
  Hersteller: [
    'Manufacturer', 'Producer', 'Make', 'Brand', 'Fabricant', 'Constructeur', 'Marque', 'Produttore', 'Costruttore', 'Fabbricante', 'Marca', 'Fabrikant', 'Merk', 'Producent', 'Mærke',
    'Tillverkare', 'Märke', 'Produsent', 'Merke', 'Valmistaja', 'Merkki', 'Marka', 'Výrobce', 'Značka', 'Gyártó', 'Márka', 'Producător', 'Fabricant', 'Marcă', 'Производител', 'Марка',
  ],
  Typ: ['Type', 'Tipo', 'Soort', 'Sort', 'Tyyppi', 'Rodzaj', 'Druh', 'Típus', 'Fajta', 'Tip', 'Тип', 'Вид'],
  Kategorie: ['Category', 'Catégorie', 'Categoria', 'Categorie', 'Kategori', 'Kategoria', 'Kategória', 'Категория', 'Luokka'],
  Modell: ['Model', 'Modèle', 'Modello', 'Malli', 'Модел'],
  Material: ['Matériau', 'Matière', 'Materiale', 'Materiaal', 'Materiaali', 'Materiał', 'Materiál', 'Anyag', 'Материал'],
  Farbe: ['Colour', 'Color', 'Couleur', 'Colore', 'Kleur', 'Farve', 'Färg', 'Farge', 'Väri', 'Kolor', 'Barva', 'Szín', 'Culoare', 'Цвят'],
  Baujahr: [
    'Anno di produzione', 'Year of manufacture', 'Year built', 'Build year', 'Manufacturing year', 'Year', 'Année de fabrication', 'Année de construction', 'Année', 'Anno di costruzione',
    'Anno di fabbricazione', 'Anno', 'Bouwjaar', 'Fabricagejaar', 'Jaar', 'Produktionsår', 'Fremstillingsår', 'Byggeår', 'Årgang', 'År', 'Tillverkningsår', 'Byggår', 'Produksjonsår',
    'Valmistusvuosi', 'Vuosimalli', 'Vuosi', 'Rok produkcji', 'Rok budowy', 'Rok', 'Rok výroby', 'Gyártási év', 'Gyártás éve', 'Évjárat', 'Anul fabricației', 'An de fabricație',
    'An fabricație', 'Anul', 'Година на производство', 'Година',
  ],
  Seriennummer: [
    'Serial number', 'Serial no', 'Serial', 'Numéro de série', 'N° de série', 'No de série', 'Numero di serie', 'N. di serie', 'Matricola', 'Serienummer', 'Serienr', 'Sarjanumero',
    'Numer seryjny', 'Nr seryjny', 'Numer fabryczny', 'Nr fabryczny', 'Sériové číslo', 'Výrobní číslo', 'Gyári szám', 'Sorozatszám', 'Gyártási szám', 'Număr de serie', 'Nr. de serie',
    'Număr serie', 'Сериен номер', 'Сериен №', 'Фабричен номер',
  ],
  Inventarnummer: [
    'Inventory number', 'Inventory no', 'Asset number', 'Asset ID', 'Asset tag', 'Numéro d’inventaire', 'N° d’inventaire', 'Numero di inventario', 'Numero inventario', 'Inventarisnummer',
    'Inventarienummer', 'Inventaarionumero', 'Numer inwentarzowy', 'Nr inwentarzowy', 'Inventární číslo', 'Leltári szám', 'Număr de inventar', 'Nr. de inventar', 'Număr inventar',
    'Инвентарен номер', 'Инв. номер', 'Инв. №',
  ],
  Standort: [
    'Site', 'Site name', 'Location', 'Place', 'Emplacement', 'Lieu', 'Nom du site', 'Sede', 'Ubicazione', 'Luogo', 'Posizione', 'Locatie', 'Plaats', 'Standplaats', 'Vestiging', 'Placering',
    'Lokation', 'Sted', 'Lokalitet', 'Plats', 'Anläggning', 'Plassering', 'Lokasjon', 'Anlegg', 'Sijainti', 'Paikka', 'Kohde', 'Toimipaikka', 'Miejsce', 'Lokalizacja', 'Obiekt', 'Zakład',
    'Umístění', 'Místo', 'Lokalita', 'Provozovna', 'Telephely', 'Hely', 'Helyszín', 'Locație', 'Amplasament', 'Loc', 'Punct de lucru', 'Местоположение', 'Място', 'Обект', 'Локация',
  ],
  Raum: ['Room', 'Pièce', 'Local', 'Stanza', 'Locale', 'Ruimte', 'Rum', 'Rom', 'Huone', 'Pomieszczenie', 'Místnost', 'Helyiség', 'Încăpere', 'Cameră', 'Помещение', 'Стая'],
  Notizen: [
    'Note', 'Remark', 'Comment', 'Commentaire', 'Commentaires', 'Observations', 'Osservazioni', 'Annotazioni', 'Commenti', 'Notities', 'Opmerking', 'Noter', 'Bemærkning', 'Kommentarer',
    'Anteckningar', 'Anmärkning', 'Notater', 'Merknad', 'Huomautus', 'Huomiot', 'Muistiinpanot', 'Komentarz', 'Komentarze', 'Notatki', 'Uwaga', 'Poznámky', 'Megjegyzések', 'Jegyzetek',
    'Mențiuni', 'Note și observații', 'Забележка', 'Забележки', 'Коментар',
  ],
  'Letzte Prüfung': [
    'Last inspection date', 'Last test', 'Last examination', 'Last thorough examination', 'Last inspection', 'Last check', 'Last inspected', 'Last tested', 'Inspection date',
    'Date of inspection', 'Dernier contrôle', 'Dernière vérification', 'Dernière inspection', 'Date du dernier contrôle', 'Date de contrôle', 'Date du contrôle', 'Ultima verifica',
    'Ultimo controllo', 'Ultima ispezione', 'Data ultima verifica', 'Data verifica', 'Data della verifica', 'Laatste keuring', 'Laatste inspectie', 'Laatste controle', 'Keuringsdatum',
    'Inspectiedatum', 'Seneste eftersyn', 'Sidste eftersyn', 'Seneste kontrol', 'Eftersynsdato', 'Dato for eftersyn', 'Senaste kontroll', 'Senaste besiktning', 'Kontrolldatum',
    'Siste kontroll', 'Kontrolldato', 'Viimeisin tarkastus', 'Edellinen tarkastus', 'Viimeinen tarkastus', 'Tarkastuspäivä', 'Ostatnia kontrola', 'Ostatni przegląd', 'Data kontroli',
    'Data ostatniej kontroli', 'Poslední kontrola', 'Poslední revize', 'Datum kontroly', 'Utolsó ellenőrzés', 'Utolsó felülvizsgálat', 'Ellenőrzés dátuma', 'Ultima verificare',
    'Ultima inspecție', 'Data verificării', 'Последна проверка', 'Последен преглед', 'Дата на проверка', 'Дата на проверката',
  ],
  'Nächste Prüfung': [
    'Next test', 'Next test due', 'Next inspection date', 'Next inspection', 'Next check', 'Next due', 'Due date', 'Prochain contrôle', 'Prochaine vérification', 'Échéance',
    'Prossima verifica', 'Prossimo controllo', 'Scadenza', 'Volgende keuring', 'Volgende inspectie', 'Vervaldatum', 'Næste eftersyn', 'Nästa kontroll', 'Neste kontroll', 'Seuraava tarkastus',
    'Następna kontrola', 'Następny przegląd', 'Příští kontrola', 'Následující kontrola', 'Příští revize', 'Következő ellenőrzés', 'Următoarea verificare', 'Scadență', 'Следваща проверка',
  ],
  Ergebnis: ['Result', 'Résultat', 'Esito', 'Risultato', 'Resultaat', 'Resultat', 'Tulos', 'Wynik', 'Výsledek', 'Eredmény', 'Rezultat', 'Резултат'],
  Kunde: [
    'Asiakkaan nimi', 'Customer name', 'Client name', 'Nom du client', 'Nome cliente', 'Klantnaam', 'Kundenavn', 'Kundnamn', 'Nazwa klienta', 'Jméno zákazníka', 'Zákazník', 'Ügyfél neve',
    'Nume client',
  ],
  Schutzklasse: [
    'Classe', 'Klasse', 'Klass', 'Klasa', 'Třída', 'Clasa', 'Protection class', 'Class', 'Appliance class', 'Classe de protection', 'Classe d’isolation', 'Classe di protezione',
    'Classe di isolamento', 'Beschermingsklasse', 'Beskyttelsesklasse', 'Skyddsklass', 'Suojausluokka', 'Klasa ochronności', 'Klasa ochrony', 'Třída ochrany', 'Érintésvédelmi osztály',
    'Clasa de protecție', 'Клас на защита',
  ],
  'Prüfintervall': [
    'Retest period', 'Test interval', 'Inspection interval', 'Interval', 'Intervalle', 'Périodicité', 'Intervallo', 'Periodicità', 'Keuringsinterval', 'Kontrolinterval', 'Kontrollintervall',
    'Tarkastusväli', 'Väli', 'Odstęp', 'Okres kontroli', 'Lhůta', 'Interval kontrol', 'Időköz', 'Gyakoriság', 'Periodicitate', 'Интервал', 'Периодичност',
  ],
  Mitarbeiter: [
    'Bruker', 'Bruger', 'Gebruiker', 'Employee', 'Wearer', 'Employé', 'Porteur', 'Dipendente', 'Medewerker', 'Drager', 'Medarbejder', 'Medarbetare', 'Anställd', 'Ansatt', 'Työntekijä',
    'Käyttäjä', 'Pracownik', 'Użytkownik', 'Zaměstnanec', 'Uživatel', 'Dolgozó', 'Munkavállaló', 'Angajat', 'Utilizator', 'Служител', 'Потребител',
  ],
  Herstellungsdatum: [
    'Date of manufacture', 'Manufacturing date', 'Production date', 'Date de fabrication', 'Data di fabbricazione', 'Data di produzione', 'Productiedatum', 'Fabricagedatum', 'Produktionsdato',
    'Fremstillingsdato', 'Tillverkningsdatum', 'Produksjonsdato', 'Valmistuspäivä', 'Valmistuspäivämäärä', 'Data produkcji', 'Datum výroby', 'Gyártás dátuma', 'Gyártási idő',
    'Data fabricației', 'Дата на производство',
  ],
  Betreiber: ['Operator', 'Exploitant', 'Gestore', 'Operatør', 'Operatör', 'Haltija', 'Provozovatel', 'Üzemeltető', 'Оператор'],
  Kontakt: ['Contact', 'Contact person', 'Contatto', 'Yhteystieto', 'Kapcsolat', 'Контакт'],
  Status: ['Stato', 'Statut', 'Stan', 'Stav', 'Állapot', 'Stare', 'Състояние', 'Статус'],
  'Länge': ['Length', 'Longueur', 'Lunghezza', 'Lengte', 'Længde', 'Längd', 'Lengde', 'Pituus', 'Długość', 'Délka', 'Hosszúság', 'Hossz', 'Lungime', 'Дължина'],
  'Tragfähigkeit': [
    'WLL', 'Load capacity', 'Lifting capacity', 'CMU', 'Capacité', 'Portata', 'Capaciteit', 'Hijsvermogen', 'Løfteevne', 'Bæreevne', 'Maxlast', 'Løftekapasitet', 'Nostokyky', 'Kantavuus',
    'Udźwig', 'Nośnost', 'Teherbírás', 'Sarcină maximă', 'Capacitate', 'Товароносимост',
  ],
  Lager: ['Warehouse', 'Depot', 'Dépôt', 'Entrepôt', 'Magasin', 'Magazzino', 'Deposito', 'Magazijn', 'Magazin', 'Varasto', 'Magazyn', 'Sklad', 'Raktár', 'Depozit', 'Склад'],
  Lagerort: ['Warehouse', 'Depot', 'Dépôt', 'Entrepôt', 'Magasin', 'Magazzino', 'Deposito', 'Magazijn', 'Magazin', 'Varasto', 'Magazyn', 'Sklad', 'Raktár', 'Depozit', 'Склад'],
  Baustelle: [
    'Construction site', 'Building site', 'Project', 'Chantier', 'Cantiere', 'Bouwplaats', 'Werf', 'Byggeplads', 'Byggarbetsplats', 'Byggplats', 'Byggeplass', 'Työmaa', 'Budowa', 'Plac budowy',
    'Stavba', 'Staveniště', 'Építkezés', 'Építési terület', 'Șantier', 'Строителен обект', 'Строеж',
  ],
  Spielplatz: [
    'Playground', 'Play area', 'Aire de jeux', 'Aire de jeu', 'Area giochi', 'Parco giochi', 'Speelplaats', 'Speeltuin', 'Speelterrein', 'Legeplads', 'Lekplats', 'Lekeplass', 'Leikkipaikka',
    'Leikkikenttä', 'Plac zabaw', 'Hřiště', 'Dětské hřiště', 'Játszótér', 'Loc de joacă', 'Teren de joacă', 'Детска площадка', 'Площадка',
  ],
  Objekt: [
    'Property', 'Building', 'Bâtiment', 'Immeuble', 'Edificio', 'Immobile', 'Gebouw', 'Pand', 'Ejendom', 'Bygning', 'Fastighet', 'Byggnad', 'Eiendom', 'Kiinteistö', 'Rakennus', 'Budynek',
    'Nieruchomość', 'Budova', 'Épület', 'Ingatlan', 'Clădire', 'Imobil', 'Сграда', 'Имот',
  ],
  Standortadresse: ['Address', 'Site address', 'Street address', 'Adresse', 'Adresse du site', 'Indirizzo', 'Adres', 'Adress', 'Osoite', 'Katuosoite', 'Adresa', 'Cím', 'Adresă', 'Адрес'],
  Auftraggeber: [
    'Client', 'Customer', 'Maître d’ouvrage', 'Donneur d’ordre', 'Committente', 'Cliente', 'Opdrachtgever', 'Klant', 'Bygherre', 'Kunde', 'Byggherre', 'Beställare', 'Kund', 'Oppdragsgiver',
    'Tilaaja', 'Asiakas', 'Inwestor', 'Zleceniodawca', 'Klient', 'Investor', 'Objednatel', 'Zákazník', 'Megrendelő', 'Építtető', 'Ügyfél', 'Beneficiar', 'Client', 'Възложител', 'Клиент',
  ],
  'Eigentümer': ['Owner', 'Propriétaire', 'Proprietario', 'Eigenaar', 'Ejer', 'Ägare', 'Eier', 'Omistaja', 'Właściciel', 'Vlastník', 'Tulajdonos', 'Proprietar', 'Собственик'],
  Ansprechpartner: [
    'Contact name', 'Phone', 'Telephone', 'Personne de contact', 'Interlocuteur', 'Téléphone', 'Referente', 'Persona di contatto', 'Telefono', 'Contactpersoon', 'Telefoon', 'Kontaktperson',
    'Yhteyshenkilö', 'Puhelin', 'Osoba kontaktowa', 'Kontaktní osoba', 'Kapcsolattartó', 'Persoană de contact', 'Лице за контакт', 'Телефон',
  ],
  'Gerät': [
    'Device', 'Equipment', 'Equipment name', 'Device name', 'Appareil', 'Équipement', 'Matériel', 'Apparecchio', 'Apparecchiatura', 'Attrezzatura', 'Apparaat', 'Toestel', 'Apparat', 'Udstyr',
    'Utrustning', 'Utstyr', 'Laite', 'Laitteen nimi', 'Urządzenie', 'Sprzęt', 'Zařízení', 'Spotřebič', 'Eszköz', 'Készülék', 'Aparat', 'Echipament', 'Уред', 'Оборудване',
  ],
  'Gerätetyp': [
    'Device type', 'Equipment type', 'Type d’appareil', 'Tipo di apparecchio', 'Soort apparaat', 'Type apparaat', 'Apparattype', 'Apparattyp', 'Utstyrstype', 'Laitetyyppi', 'Typ urządzenia',
    'Rodzaj urządzenia', 'Typ zařízení', 'Druh zařízení', 'Készüléktípus', 'Tip aparat', 'Tipul aparatului', 'Вид уред', 'Тип на уреда',
  ],
  'QR-Code': [
    'QR code', 'Code QR', 'Codice QR', 'QR-kode', 'QR-kod', 'QR-koodi', 'Kod QR', 'QR kód', 'Cod QR', 'QR код', 'Label', 'Étiquette', 'Etichetta', 'Etikett', 'Etykieta', 'Štítek', 'Címke',
    'Etichetă', 'Етикет',
  ],
  Abteilung: ['Department', 'Département', 'Reparto', 'Afdeling', 'Avdelning', 'Avdeling', 'Osasto', 'Dział', 'Oddělení', 'Osztály', 'Departament', 'Secție', 'Отдел'],
  'Gerätenummer': [
    'Device number', 'Equipment number', 'Device ID', 'Equipment ID', 'Numéro d’appareil', 'Numero apparecchio', 'Apparaatnummer', 'Apparatnummer', 'Laitenumero', 'Numer urządzenia',
    'Číslo zařízení', 'Készülékszám', 'Număr aparat', 'Номер на уреда',
  ],
  'Ausrüstungsart': [
    'Utstyrstype', 'Udstyrstype', 'Utrustningstyp', 'Famille d’équipement', 'PPE type', 'Type d’EPI', 'Tipo di DPI', 'Soort PBM', 'PBM-type', 'Type værnemiddel', 'Typ av skydd',
    'Type verneutstyr', 'Varustetyyppi', 'Rodzaj ŚOI', 'Druh OOPP', 'Védőeszköz fajtája', 'Tip EIP', 'Вид ЛПС',
  ],
  'Erste Benutzung': [
    'First use', 'Date of first use', 'In service since', 'Première utilisation', 'Mise en service', 'Primo utilizzo', 'Prima messa in uso', 'Messa in servizio', 'Eerste gebruik',
    'Ingebruikname', 'Første brug', 'Taget i brug', 'Ibrugtagning', 'Första användning', 'Tagen i bruk', 'Första användningsdag', 'Første bruk', 'Tatt i bruk', 'Ensimmäinen käyttö',
    'Käyttöönotto', 'Käyttöönottopäivä', 'Pierwsze użycie', 'Data pierwszego użycia', 'Oddanie do użytku', 'První použití', 'Uvedení do provozu', 'Datum prvního použití', 'Első használat',
    'Üzembe helyezés', 'Prima utilizare', 'Punere în funcțiune', 'Първа употреба', 'Въвеждане в експлоатация',
  ],
  Lebensdauer: [
    'Service life', 'Max. service life', 'Lifespan', 'Service life (years)', 'Durée de vie', 'Durée de vie max.', 'Durata di vita', 'Vita utile', 'Levensduur', 'Max. levensduur',
    'Gebruiksduur', 'Levetid', 'Maks. levetid', 'Livslängd', 'Max. livslängd', 'Käyttöikä', 'Enimmäiskäyttöikä', 'Okres użytkowania', 'Żywotność', 'Životnost', 'Max. životnost', 'Élettartam',
    'Max. élettartam', 'Durată de viață', 'Durata de viață', 'Срок на годност', 'Срок на експлоатация',
  ],
  Leiterart: [
    'Ladder type', 'Type of ladder', 'Type d’échelle', 'Tipo di scala', 'Type ladder', 'Soort ladder', 'Laddertype', 'Stigetype', 'Stegtyp', 'Typ av stege', 'Tikastyyppi', 'Tikkaiden tyyppi',
    'Rodzaj drabiny', 'Typ drabiny', 'Druh žebříku', 'Typ žebříku', 'Létra típusa', 'Létratípus', 'Tip scară', 'Tipul scării', 'Вид стълба', 'Тип стълба',
  ],
  Anschaffungsjahr: [
    'Year purchased', 'Year of purchase', 'Purchase year', 'Année d’achat', 'Année d’acquisition', 'Anno di acquisto', 'Anno d’acquisto', 'Aankoopjaar', 'Aanschafjaar', 'Indkøbsår',
    'Anskaffelsesår', 'Inköpsår', 'Anskaffningsår', 'Innkjøpsår', 'Hankintavuosi', 'Ostovuosi', 'Rok zakupu', 'Rok pořízení', 'Rok nákupu', 'Beszerzés éve', 'Vásárlás éve', 'Anul achiziției',
    'An achiziție', 'Година на покупка', 'Година на закупуване',
  ],
  'Arbeitshöhe': [
    'Working height', 'Height', 'Hauteur de travail', 'Hauteur', 'Altezza di lavoro', 'Altezza', 'Werkhoogte', 'Hoogte', 'Arbejdshøjde', 'Højde', 'Arbetshöjd', 'Höjd', 'Arbeidshøyde', 'Høyde',
    'Työskentelykorkeus', 'Korkeus', 'Wysokość robocza', 'Wysokość', 'Pracovní výška', 'Výška', 'Munkamagasság', 'Magasság', 'Înălțime de lucru', 'Înălțime', 'Работна височина', 'Височина',
  ],
  Sprossen: [
    'Ilość szczebli', 'Ilość stopni', 'Rungs', 'Steps', 'Number of rungs', 'Number of steps', 'No. of rungs', 'Échelons', 'Marches', 'Nombre d’échelons', 'Nombre de marches', 'Pioli',
    'Gradini', 'Numero di pioli', 'Numero di gradini', 'Sporten', 'Treden', 'Aantal sporten', 'Aantal treden', 'Trin', 'Antal trin', 'Antal sprosser', 'Steg', 'Stegpinnar', 'Antal steg',
    'Antal stegpinnar', 'Trinn', 'Antall trinn', 'Puolat', 'Askelmat', 'Askelmien määrä', 'Puolien määrä', 'Szczeble', 'Stopnie', 'Liczba szczebli', 'Liczba stopni', 'Příčky', 'Stupně',
    'Počet příček', 'Počet stupňů', 'Fokok', 'Fokok száma', 'Trepte', 'Număr de trepte', 'Număr trepte', 'Стъпала', 'Брой стъпала',
  ],
  Regalzeile: [
    'Rack row', 'Racking row', 'Rack', 'Aisle', 'Rayonnage', 'Rangée', 'Rangée de rayonnage', 'Allée', 'Scaffalatura', 'Fila di scaffalature', 'Fila', 'Stellingrij', 'Stelling', 'Rij',
    'Reolrække', 'Reol', 'Ställagerad', 'Ställage', 'Pallställ', 'Reolrekke', 'Hyllyrivi', 'Hylly', 'Kuormalavahylly', 'Rząd regałów', 'Regał', 'Řada regálů', 'Regál', 'Állványsor', 'Polcsor',
    'Állvány', 'Rând de rafturi', 'Raft', 'Rând', 'Ред стелажи', 'Стелаж',
  ],
  Regalart: [
    'Rack type', 'Racking type', 'Type de rayonnage', 'Tipo di scaffalatura', 'Type stelling', 'Soort stelling', 'Reoltype', 'Ställagetyp', 'Typ av ställage', 'Hyllytyyppi', 'Rodzaj regału',
    'Typ regału', 'Typ regálu', 'Druh regálu', 'Állványtípus', 'Tip raft', 'Tipul raftului', 'Вид стелаж', 'Тип стелаж',
  ],
  Aufstelljahr: [
    'Year of installation', 'Installation year', 'Year installed', 'Année d’installation', 'Année de montage', 'Anno di installazione', 'Anno di montaggio', 'Jaar van plaatsing',
    'Installatiejaar', 'Plaatsingsjaar', 'Installationsår', 'Opstillingsår', 'Uppställningsår', 'Installasjonsår', 'Monteringsår', 'Asennusvuosi', 'Rok montażu', 'Rok instalacji',
    'Rok instalace', 'Rok montáže', 'Telepítés éve', 'Felállítás éve', 'Anul instalării', 'An instalare', 'Година на монтаж',
  ],
  Fachlast: [
    'Max. load per level', 'Charge max. par niveau', 'Max. belasting per niveau', 'Shelf load', 'Level load', 'Beam load', 'Load per level', 'Charge par niveau', 'Charge par lisse',
    'Portata per livello', 'Portata per ripiano', 'Legbordbelasting', 'Belasting per niveau', 'Draagvermogen per niveau', 'Hyldelast', 'Last pr. niveau', 'Hyllplanslast', 'Fackbelastning',
    'Last per plan', 'Hyllelast', 'Last per nivå', 'Hyllytason kuorma', 'Tasokuorma', 'Obciążenie półki', 'Nośność półki', 'Zatížení police', 'Nosnost police', 'Nosnost buňky', 'Polcterhelés',
    'Polc teherbírása', 'Sarcină pe raft', 'Sarcină pe nivel', 'Товар на рафт', 'Товар на ниво',
  ],
  Feldlast: [
    'Max. load per bay', 'Charge max. par travée', 'Max. belasting per veld', 'Bay load', 'Load per bay', 'Charge par travée', 'Portata per campata', 'Veldbelasting', 'Belasting per veld',
    'Draagvermogen per veld', 'Sektionslast', 'Faglast', 'Fagbelastning', 'Fackets totallast', 'Sektionsbelastning', 'Seksjonslast', 'Pilarivälin kuorma', 'Obciążenie pola', 'Nośność pola',
    'Obciążenie kolumny', 'Zatížení pole', 'Nosnost pole', 'Mezőterhelés', 'Sarcină pe câmp', 'Sarcină pe travee', 'Товар на поле', 'Товар на секция',
  ],
  'Gerüst': ['Scaffold', 'Scaffolding', 'Échafaudage', 'Ponteggio', 'Steiger', 'Stillads', 'Ställning', 'Byggställning', 'Stillas', 'Teline', 'Rusztowanie', 'Lešení', 'Állványzat', 'Schelă', 'Скеле'],
  'Gerüstart': [
    'Scaffold type', 'Type d’échafaudage', 'Tipo di ponteggio', 'Type steiger', 'Steigertype', 'Soort steiger', 'Stilladstype', 'Ställningstyp', 'Typ av ställning', 'Stillastype',
    'Telinetyyppi', 'Rodzaj rusztowania', 'Typ rusztowania', 'Druh lešení', 'Typ lešení', 'Állványzat típusa', 'Tip schelă', 'Tipul schelei', 'Вид скеле', 'Тип скеле',
  ],
  'Gerüstsystem': [
    'Scaffold system', 'Scaffolding system', 'System', 'Système d’échafaudage', 'Système', 'Sistema di ponteggio', 'Sistema', 'Steigersysteem', 'Systeem', 'Stilladssystem', 'Ställningssystem',
    'Stillassystem', 'Telinejärjestelmä', 'Järjestelmä', 'System rusztowania', 'Systém lešení', 'Systém', 'Állványrendszer', 'Rendszer', 'Sistem de schelă', 'Sistem', 'Система скеле',
    'Система',
  ],
  Ersteller: [
    'Erected by', 'Scaffolding contractor', 'Scaffolder', 'Monté par', 'Échafaudeur', 'Entreprise de montage', 'Montato da', 'Impresa di montaggio', 'Opgebouwd door', 'Steigerbouwer',
    'Opstillet af', 'Stilladsfirma', 'Stilladsopstiller', 'Uppförd av', 'Ställningsbyggare', 'Montert av', 'Stillasbygger', 'Pystyttäjä', 'Telineasentaja', 'Pystyttänyt', 'Wykonawca montażu',
    'Zmontowane przez', 'Firma rusztowaniowa', 'Postavil', 'Montážní firma', 'Építette', 'Állványépítő', 'Montat de', 'Firma de montaj', 'Монтирано от', 'Изпълнител',
  ],
  Aufbaudatum: [
    'Date erected', 'Erection date', 'Erected on', 'Date de montage', 'Monté le', 'Data di montaggio', 'Montato il', 'Opbouwdatum', 'Datum opbouw', 'Opgebouwd op', 'Opstillet den',
    'Opstillingsdato', 'Uppförd den', 'Monteringsdatum', 'Monteringsdato', 'Montert dato', 'Pystytyspäivä', 'Pystytetty', 'Data montażu', 'Datum montáže', 'Datum postavení',
    'Felállítás dátuma', 'Építés dátuma', 'Data montării', 'Data montajului', 'Дата на монтаж',
  ],
  Lastklasse: [
    'Load class', 'Classe de charge', 'Classe di carico', 'Belastingklasse', 'Belastingsklasse', 'Lastklasse', 'Lastklass', 'Kuormaluokka', 'Klasa obciążenia', 'Klasa nośności',
    'Třída zatížení', 'Terhelési osztály', 'Clasă de încărcare', 'Clasa de încărcare', 'Клас на натоварване',
  ],
  Breitenklasse: [
    'Width class', 'Width', 'Classe de largeur', 'Largeur', 'Classe di larghezza', 'Larghezza', 'Breedteklasse', 'Breedte', 'Breddeklasse', 'Bredde', 'Breddklass', 'Bredd', 'Leveysluokka',
    'Leveys', 'Klasa szerokości', 'Szerokość', 'Třída šířky', 'Šířka', 'Szélességi osztály', 'Szélesség', 'Clasă de lățime', 'Clasa de lățime', 'Lățime', 'Клас на широчина', 'Широчина',
  ],
  Torart: [
    'Door type', 'Gate type', 'Type of door', 'Type de porte', 'Type de portail', 'Tipo di porta', 'Tipo di portone', 'Tipo di cancello', 'Type deur', 'Soort deur', 'Type poort', 'Deurtype',
    'Porttype', 'Porttyp', 'Typ av port', 'Ovityyppi', 'Oven tyyppi', 'Porttityyppi', 'Rodzaj bramy', 'Typ bramy', 'Druh vrat', 'Typ vrat', 'Kapu típusa', 'Kaputípus', 'Tip ușă', 'Tip poartă',
    'Tipul porții', 'Вид врата', 'Тип врата',
  ],
  Antrieb: [
    'Drive', 'Drive type', 'Operation', 'Entraînement', 'Motorisation', 'Azionamento', 'Aandrijving', 'Bediening', 'Drivkraft', 'Drev', 'Betjening', 'Drivning', 'Drift', 'Manövrering',
    'Käyttötapa', 'Käyttölaite', 'Napęd', 'Rodzaj napędu', 'Pohon', 'Meghajtás', 'Hajtás', 'Acționare', 'Задвижване',
  ],
  'Maße': ['Dimensions', 'Size', 'Dimensioni', 'Misure', 'Afmetingen', 'Maten', 'Mål', 'Dimensioner', 'Mått', 'Mitat', 'Koko', 'Wymiary', 'Rozměry', 'Méretek', 'Méret', 'Dimensiuni', 'Размери'],
  Teileart: [
    'Sling type', 'Type of sling', 'Lifting accessory', 'Type d’élingue', 'Tipo di imbracatura', 'Type hijsmiddel', 'Soort hijsmiddel', 'Løftegrejstype', 'Typ av lyftredskap', 'Lyftredskap',
    'Type løfteredskap', 'Nostoapuvälineen tyyppi', 'Rodzaj zawiesia', 'Typ zawiesia', 'Druh vázacího prostředku', 'Teherfelvevő eszköz típusa', 'Tip dispozitiv de ridicare', 'Вид сапан',
  ],
  Nenndicke: [
    'Nominal size', 'Nominal thickness', 'Chain size', 'Rope diameter', 'Diameter', 'Diamètre', 'Diamètre nominal', 'Diametro', 'Diametro nominale', 'Nominale dikte', 'Kabeldiameter',
    'Nominel tykkelse', 'Nominell tjocklek', 'Nominell tykkelse', 'Tykkelse', 'Tjocklek', 'Nimellispaksuus', 'Halkaisija', 'Grubość nominalna', 'Średnica', 'Jmenovitá tloušťka', 'Průměr',
    'Névleges vastagság', 'Átmérő', 'Grosime nominală', 'Diametru', 'Номинална дебелина', 'Диаметър',
  ],
  Seilart: ['Rope type', 'Type de câble', 'Tipo di fune', 'Type kabel', 'Kabeltype', 'Wiretype', 'Lintyp', 'Köysityyppi', 'Rodzaj liny', 'Typ lana', 'Druh lana', 'Kötéltípus', 'Tip cablu', 'Вид въже'],
  'Löschmittel': [
    'Extinguishing agent', 'Agent', 'Extinguisher type', 'Agent extincteur', 'Type d’extincteur', 'Agente estinguente', 'Estinguente', 'Tipo di estintore', 'Blusmiddel', 'Blusstof',
    'Type blusser', 'Slukningsmiddel', 'Slukkemiddel', 'Slukkertype', 'Släckmedel', 'Typ av släckare', 'Slokkemiddel', 'Slokkemiddeltype', 'Sammutusaine', 'Sammute', 'Sammutintyyppi',
    'Środek gaśniczy', 'Rodzaj gaśnicy', 'Typ gaśnicy', 'Hasivo', 'Hasicí látka', 'Typ hasicího přístroje', 'Druh hasicího přístroje', 'Oltóanyag', 'Oltóanyag típusa', 'Agent de stingere',
    'Substanță de stingere', 'Tip stingător', 'Гасително вещество', 'Пожарогасително вещество', 'Вид пожарогасител',
  ],
  'Füllmenge': [
    'Mängd', 'Mængde', 'Mengde', 'Carica (kg)', 'Quantity', 'Filling weight', 'Fill quantity', 'Charge (kg)', 'Contents', 'Quantité', 'Capacité (kg)', 'Contenuto', 'Quantità', 'Vulgewicht',
    'Vulling', 'Inhoud', 'Fyldning', 'Fyldmængde', 'Indhold', 'Fyllnadsmängd', 'Fyllning', 'Innehåll', 'Fyllmengde', 'Innhold', 'Täyttömäärä', 'Määrä', 'Ilość środka', 'Napełnienie',
    'Zawartość', 'Množství hasiva', 'Náplň', 'Töltet', 'Töltőtömeg', 'Töltet tömege', 'Cantitate', 'Încărcătură', 'Количество', 'Заряд',
  ],
  'Löscheinheiten': [
    'Effektivitetsklass', 'Fire rating', 'Extinguishing units', 'Rating', 'Unités d’extinction', 'Unità estinguenti', 'Bluseenheden', 'Slukningsenheder', 'Släckenheter', 'Slokkeenheter',
    'Sammutusyksiköt', 'Jednostki gaśnicze', 'Hasicí jednotky', 'Oltóanyagegység', 'Unități de stingere', 'Гасителни единици',
  ],
  'Spielgerät': [
    'Play equipment', 'Playground equipment', 'Équipement de jeu', 'Jeu', 'Gioco', 'Attrezzatura ludica', 'Attrezzatura da gioco', 'Speeltoestel', 'Legeredskab', 'Lekredskap', 'Lekeapparat',
    'Leikkiväline', 'Urządzenie zabawowe', 'Herní prvek', 'Játszótéri eszköz', 'Játszóeszköz', 'Echipament de joacă', 'Съоръжение за игра', 'Съоръжение',
  ],
};

/**
 * Je App: Feld des Imports → Überschriften, die nur dort (oder dort anders) gelten. „feld?“: mehrdeutiges Wort — gehört erst zu
 * diesem Feld, wenn das andere schon eine Spalte hat (weak des Felds; FeuerDex: „Type“ neben „Extinguishing agent“ = Bauart).
 */
export const KOEPFE_JE_APP: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  gurtdex: {
    retired: [
      'Deactivated', 'Désactivé', 'Disattivata', 'Gedeactiveerd', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Passivoitu', 'Nieaktywne', 'Neaktivní', 'Inaktív', 'Dezactivată', 'Деактивиран',
      'Retired', 'Mis au rebut', 'Dismesso', 'Afgevoerd', 'Kasseret', 'Kasserad', 'Kassert', 'Hylätty', 'Wycofany', 'Vyřazeno', 'Kiselejtezve', 'Casat', 'Бракуван',
    ],
    site: ['Sites', 'Sedi', 'Locaties', 'Steder', 'Platser', 'Kohteet', 'Miejsca', 'Místa', 'Helyszínek', 'Locații', 'Обекти'],
    name: [
      'PPE item', 'EPI', 'DPI', 'PBM-artikel', 'Fallskyddsartikel', 'Artikkel', 'Putoamissuojain', 'Sprzęt ŚOI', 'Prostředek OOPP', 'Védőeszköz', 'Articol EIP', 'Артикул ЛПС', 'Name / number',
      'Désignation / numéro', 'Nome / numero', 'Naam / nummer', 'Betegnelse / nummer', 'Beteckning / nummer', 'Nimi / numero', 'Nazwa / numer', 'Název / číslo', 'Megnevezés / szám',
      'Denumire / număr', 'Наименование / номер', 'PPE items', 'PBM-artikelen', 'artikler', 'fallskyddsartiklar', 'putoamissuojaimet', 'sztuki sprzętu ŚOI', 'prostředky OOPP', 'articole EIP',
      'артикули ЛПС',
    ],
    category: [
      'Type of equipment', 'Type d’équipement', 'Tipo di dispositivo', 'Soort uitrusting', 'Typ av utrustning', 'Type utstyr', 'Rodzaj sprzętu', 'Druh prostředku', 'Eszközfajta',
      'Tipul echipamentului', 'Вид екипировка',
    ],
    first_use_date: [
      'First use (optional)', 'Première utilisation (facultatif)', 'Primo utilizzo (facoltativo)', 'Eerste gebruik (optioneel)', 'Første brug (valgfrit)', 'Första användning (valfritt)',
      'Første gangs bruk (valgfritt)', 'Ensimmäinen käyttö (valinnainen)', 'Pierwsze użycie (opcjonalnie)', 'První použití (nepovinné)', 'Első használat (nem kötelező)',
      'Prima utilizare (opțional)', 'Първа употреба (по желание)',
    ],
    wearer_name: [
      'User', 'Utilisateur', 'Utilizzatore', 'Bruges af', 'Användare', 'Brukes av', 'Viselő', 'Purtător', 'Ползвател', 'Team member', 'Membre', 'Collaboratore', 'Medarbeider', 'Člen týmu',
      'Munkatárs',
    ],
    manufacture_date: ['Gyártási dátum'],
    max_life_years: ['Срок на използване'],
    lastInspection: ['Seneste inspektion', 'Senaste inspektion'],
    model: ['Dispositivo', 'Varuste', 'Prostředek', 'Articol', 'Артикул'],
  },
  leiterdex: {
    site: ['Sites', 'Sedi', 'Locaties', 'Steder', 'Platser', 'Kohteet', 'Miejsca', 'Místa', 'Helyszínek', 'Locații', 'Обекти', 'luoghi', 'obiekty'],
    retired: [
      'Retired', 'Mise au rebut', 'Dismessa', 'Afgevoerd', 'Kasseret', 'Kasserad', 'Kassert', 'Hylätty', 'Wycofana', 'Vyřazený', 'Kiselejtezve', 'Scoasă din uz', 'Бракувана', 'Out of service',
      'Hors service', 'Fuori servizio', 'Buiten gebruik', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Pois käytöstä', 'Nieczynne', 'Mimo provoz', 'Üzemen kívül', 'Dezactivată', 'Неактивен',
    ],
    name: [
      'Ladder', 'Échelle', 'Scala', 'Stige', 'Stege', 'Tikkaat', 'Drabina', 'Žebřík', 'Létra', 'Scară', 'Стълба', 'Ladders', 'Échelles', 'Scale', 'Stiger', 'Stegar', 'Drabiny', 'Žebříky',
      'Létrák', 'Scări', 'Стълби', 'Ladder / step', 'Échelle / marchepied', 'Scala / sgabello', 'Ladder / opstapje', 'Stige / trinskammel', 'Stege / trappall', 'Stige / trinnkrakk',
      'Tikkaat / porrasjakkara', 'Drabina / podest', 'Žebřík / schůdky', 'Létra / fellépő', 'Scară / scăriță', 'Стълба / стълбичка',
    ],
    length_m: ['Length (m)', 'Longueur (m)', 'Lunghezza (m)', 'Lengte (m)', 'Længde (m)', 'Längd (m)', 'Lengde (m)', 'Pituus (m)', 'Długość (m)', 'Délka (m)', 'Hossz (m)', 'Lungime (m)', 'Дължина (м)'],
    purchase_year: [
      'Year of purchase/manufacture', 'Année d’achat/de fabrication', 'Anno di acquisto/di costruzione', 'Aanschaf-/bouwjaar', 'Købs-/produktionsår', 'Inköps-/tillverkningsår',
      'Kjøps-/produksjonsår', 'Hankinta-/valmistusvuosi', 'Rok zakupu/produkcji', 'Rok pořízení/výroby', 'Beszerzés/gyártás éve', 'Anul achiziției/fabricației',
      'Година на закупуване/производство',
    ],
    rung_count: [
      'Number of rungs/treads', 'Nombre de barreaux/marches', 'Numero di pioli/gradini', 'Aantal sporten/treden', 'Antal stegpinnar/steg', 'Puolien/askelmien määrä', 'Liczba szczebli/stopni',
      'Počet příčlí/stupňů', 'Fokok/lépcsőfokok száma', 'Numărul de trepte', 'Брой напречници/стъпала', 'Barreaux', 'Příčle', 'Напречници', 'Rungs / treads', 'Barreaux / marches',
      'Pioli / gradini', 'Sporten / treden', 'Stegpinnar / steg', 'Puolat / askelmat', 'Szczeble / stopnie', 'Příčle / stupně', 'Fokok / lépcsőfokok', 'Напречници / стъпала',
    ],
    category: ['Létra fajtája'],
    lastInspection: ['Senaste inspektion'],
  },
  regaldex: {
    siteOperator: [
      'Beheerder', 'Driftsansvarlig', 'Förvaltare', 'Ylläpitäjä', 'Zarządca', 'Administrator', 'Стопанин', 'Operator / client', 'Exploitant / client', 'Gestore / committente',
      'Beheerder / opdrachtgever', 'Driftsansvarlig / opdragsgiver', 'Förvaltare / uppdragsgivare', 'Driftsansvarlig / oppdragsgiver', 'Ylläpitäjä / tilaaja', 'Zarządca / zleceniodawca',
      'Provozovatel / zadavatel', 'Üzemeltető / megrendelő', 'Administrator / beneficiar', 'Стопанин / възложител',
    ],
    retired: [
      'Out of service', 'Hors service', 'Fuori servizio', 'Buiten gebruik', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Pois käytöstä', 'Nieczynny', 'Mimo provoz', 'Üzemen kívül', 'Dezactivat',
      'Неактивна',
    ],
    site: ['Warehouses', 'Entrepôts', 'Magazzini', 'Magazijnen', 'Lagre', 'Varastot', 'Magazyny', 'Sklady', 'Raktárak', 'Depozite', 'Складове', 'varastoa'],
    category: ['Type of racking', 'Állvány típusa'],
    bay_load_kg: [
      'Load per level (kg)', 'Charge par niveau (kg)', 'Portata per livello (kg)', 'Vakbelasting (kg)', 'Last pr. hylde (kg)', 'Last per hyllplan (kg)', 'Last per hylle (kg)',
      'Hyllytason kuorma (kg)', 'Nośność półki (kg)', 'Nosnost buňky (kg)', 'Rekeszterhelés (kg)', 'Sarcină pe nivel (kg)', 'Носимоспособност на клетка (kg)',
    ],
    field_load_kg: [
      'Load per bay (kg)', 'Charge par travée (kg)', 'Portata per campata (kg)', 'Veldbelasting (kg)', 'Last pr. fag (kg)', 'Last per sektion (kg)', 'Last per seksjon (kg)',
      'Hyllyvälin kuorma (kg)', 'Nośność pola (kg)', 'Nosnost pole (kg)', 'Mezőterhelés (kg)', 'Sarcină pe travee (kg)', 'Носимоспособност на секция (kg)',
    ],
    name: ['Reolrad', 'scaffale'],
    siteStatus: ['Tila'],
    notes: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
  },
  geruestdex: {
    load_class: [
      'Load class (EN 12811-1)', 'Classe de charge (EN 12811-1)', 'Classe di carico (EN 12811-1)', 'Belastingsklasse (EN 12811-1)', 'Kuormaluokka (EN 12811-1)', 'Klasa obciążenia (EN 12811-1)',
      'Třída zatížení (EN 12811-1)', 'Terhelési osztály (EN 12811-1)', 'Clasa de încărcare (EN 12811-1)', 'Клас на натоварване (EN 12811-1)',
    ],
    erected_by: [
      'Erected by (scaffolding company)', 'Monté par (entreprise d’échafaudage)', 'Montato da (impresa di ponteggi)', 'Opgebouwd door (steigerbedrijf)', 'Opstillet af (stilladsfirma)',
      'Byggd av (ställningsföretag)', 'Montert av (stillasfirma)', 'Pystyttäjä (telineyritys)', 'Wykonawca (firma rusztowaniowa)', 'Postavila (lešenářská firma)', 'Építette (állványépítő cég)',
      'Montată de (firma de schele)', 'Монтирано от (фирма за скелета)',
    ],
    erected_at: ['Byggdatum'],
    retired: ['Dismantled', 'Démonté', 'Smontato', 'Gedemonteerd', 'Nedtaget', 'Demonterad', 'Demontert', 'Purettu', 'Zdemontowane', 'Demontováno', 'Lebontva', 'Demontată', 'Демонтирано'],
    siteOperator: [
      'Operator / client', 'Exploitant / client', 'Gestore / committente', 'Beheerder / opdrachtgever', 'Driftsansvarlig / opdragsgiver', 'Förvaltare / uppdragsgivare',
      'Driftsansvarlig / oppdragsgiver', 'Ylläpitäjä / tilaaja', 'Zarządca / zleceniodawca', 'Provozovatel / zadavatel', 'Üzemeltető / megrendelő', 'Administrator / beneficiar',
      'Стопанин / възложител',
    ],
    site: ['Sites', 'Chantiers', 'Cantieri', 'Bouwplaatsen', 'Byggepladser', 'Byggplatser', 'Byggeplasser', 'Työmaat', 'Budowy', 'Stavby', 'Építkezések', 'Șantiere', 'Обекти'],
    manufacturer: ['Systemowy', 'Системна'],
    name: ['Állvány', 'scaffolds', 'échafaudages', 'ponteggi', 'steigers', 'stilladser', 'ställningar', 'stillaser', 'telineet', 'rusztowania', 'állványok', 'schele', 'скелета'],
    siteStatus: ['Tila'],
    notes: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
  },
  toredex: {
    retired: [
      'Out of service', 'Hors service', 'Fuori servizio', 'Buiten gebruik', 'Taget ud af brug', 'Tagen ur bruk', 'Tatt ut av bruk', 'Poistettu käytöstä', 'Wycofana z użytku', 'Mimo provoz',
      'Üzemen kívül', 'Scoasă din uz', 'Изведена от употреба', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Pois käytöstä', 'Nieczynne', 'Dezactivată', 'Неактивно', 'Ude af drift', 'Ur drift',
      'Ute av drift', 'Wyłączona z użycia', 'Scos din funcțiune', 'Извън употреба',
    ],
    dimensions: [
      'Size W × H (m)', 'Dimensions L × H (m)', 'Misure L × A (m)', 'Maat B × H (m)', 'Mål B × H (m)', 'Mått B × H (m)', 'Mitat L × K (m)', 'Wymiary szer. × wys. (m)', 'Rozměry š × v (m)',
      'Méret sz × m (m)', 'Dimensiuni L × Î (m)', 'Размери Ш × В (m)',
    ],
    serial_no: [
      'Serial/ID number', 'Numéro de série/d’identification', 'Numero di serie/identificativo', 'Serie-/identificatienummer', 'Serie-/identifikationsnummer', 'Serie-/identifikasjonsnummer',
      'Sarja-/tunnistenumero', 'Numer seryjny/identyfikacyjny', 'Výrobní/identifikační číslo', 'Sorozat-/azonosítószám', 'Număr de serie/de identificare', 'Сериен/идентификационен номер',
    ],
    name: ['Door', 'Porte', 'Porta', 'Deur', 'Port', 'Ovi', 'Brama', 'Vrata', 'Kapu', 'Ușă', 'Врата', 'Doors', 'Portes', 'Deuren', 'Portar', 'Porter', 'Ovet', 'Bramy', 'Kapuk', 'Uși', 'Врати'],
    site: ['Sites', 'Sedi', 'Locaties', 'Steder', 'Platser', 'Kohteet', 'Miejsca', 'Místa', 'Helyszínek', 'Locații', 'Обекти'],
    category: ['Type port', 'Tipul ușii'],
    drive_type: ['Manœuvre', 'Működtetés'],
    lastInspection: ['Senaste inspektion'],
  },
  hebedex: {
    retired: [
      'Retired', 'Mis au rebut', 'Dismesso', 'Afgevoerd', 'Kasseret', 'Kasserat', 'Kassert', 'Poistettu käytöstä', 'Wycofany', 'Vyřazeno', 'Kiselejtezve', 'Casată', 'Бракувано', 'Deactivated',
      'Désactivé', 'Disattivata', 'Gedeactiveerd', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Passivoitu', 'Nieaktywne', 'Neaktivní', 'Inaktív', 'Dezactivată', 'Деактивиран', 'au rebut',
      'wycofane',
    ],
    name: [
      'Pièce', 'Accessorio', 'Middel', 'Del', 'Redskap', 'Väline', 'Osprzęt', 'Kus', 'Piesă', 'Средство', 'Szám', 'items', 'pièces', 'accessori', 'middelen', 'dele', 'deler', 'välineet',
      'sztuki osprzętu', 'kusy', 'piese', 'средства',
    ],
    wll: [
      'Lashing capacity', 'Capacité d’arrimage', 'Capacità di ancoraggio', 'Sjorcapaciteit', 'Surringskapacitet', 'Surrningskapacitet', 'Surrekapasitet', 'Sidontakapasiteetti',
      'Zdolność mocowania', 'Upínací kapacita', 'Rögzítőerő', 'Capacitate de ancorare', 'Сила на укрепване', 'Capacité de charge', 'Werklast', 'Tilladt last', 'Tillatt last', 'Sallittu kuorma',
    ],
    length_m: [
      'Working length (m)', 'Longueur utile (m)', 'Lunghezza utile (m)', 'Werklengte (m)', 'Nyttelængde (m)', 'Arbetslängd (m)', 'Nyttelengde (m)', 'Hyötypituus (m)', 'Długość robocza (m)',
      'Užitná délka (m)', 'Hasznos hossz (m)', 'Lungime utilă (m)', 'Работна дължина (m)',
    ],
    lastInspection: ['Seneste inspektion', 'Senaste inspektion'],
    site: ['sites', 'sedi', 'locaties', 'steder', 'platser', 'kohteet', 'miejsca', 'místa', 'helyszínek', 'locații', 'обекти'],
    notes: [
      'Nota', 'Notitie', 'Anteckning', 'Notat', 'Muistiinpano', 'Notatka', 'Jegyzet', 'Бележка', 'Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb',
      'Altele', 'Друго',
    ],
  },
  feuerdex: {
    site: ['Sites', 'Sedi', 'Locaties', 'Steder', 'Platser', 'Kohteet', 'Miejsca', 'Místa', 'Helyszínek', 'Locații', 'Обекти'],
    retired: [
      'Retired', 'Mis au rebut', 'Dismesso', 'Afgevoerd', 'Kasseret', 'Kasserad', 'Kassert', 'Hylätty', 'Wycofana', 'Vyřazeno', 'Kiselejtezve', 'Casat', 'Бракуван', 'Deactivated', 'Désactivé',
      'Disattivata', 'Gedeactiveerd', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Passivoitu', 'Nieaktywne', 'Neaktivní', 'Inaktív', 'Dezactivată', 'Деактивиран', 'Out of service',
      'Hors service', 'Fuori servizio', 'Buiten gebruik', 'Ude af drift', 'Ur drift', 'Ute av drift', 'Pois käytöstä', 'Wyłączona z użycia', 'Mimo provoz', 'Üzemen kívül', 'Scos din funcțiune',
      'Извън употреба',
    ],
    name: [
      'Fire extinguisher', 'Extincteur', 'Estintore', 'Brandblusser', 'Brandslukker', 'Brandsläckare', 'Brannslukker', 'Käsisammutin', 'Gaśnica', 'Hasicí přístroj', 'Tűzoltó készülék',
      'Stingător', 'Пожарогасител', 'fire extinguishers', 'extincteurs', 'estintori', 'brandblussers', 'brandslukkere', 'brannslukkere', 'käsisammuttimet', 'gaśnice', 'hasicí přístroje',
      'stingătoare', 'пожарогасители',
    ],
    'build_type?': ['Type', 'Tipo', 'Soort', 'Tyyppi', 'Rodzaj', 'Druh', 'Fajta', 'Tip', 'Вид'],
    rating_le: [
      'Extinguishing units (LE)', 'Unités d’extinction (LE)', 'Unità estinguenti (LE)', 'Bluseenheden (LE)', 'Slukningsenheder (LE)', 'Släckenheter (LE)', 'Slokkeenheter (LE)',
      'Sammutusyksiköt (LE)', 'Jednostki gaśnicze (LE)', 'Hasicí jednotky (LE)', 'Oltóanyagegység (LE)', 'Unități de stingere (LE)',
    ],
    filling_kg: ['Carica', 'Fylling'],
    lastInspection: ['Seneste inspektion', 'Senaste inspektion'],
  },
  spieldex: {
    siteOperator: [
      'Beheerder', 'Driftsansvarlig', 'Förvaltare', 'Ylläpitäjä', 'Zarządca', 'Administrator', 'Стопанин', 'Operator / client', 'Exploitant / client', 'Gestore / committente',
      'Beheerder / opdrachtgever', 'Driftsansvarlig / opdragsgiver', 'Förvaltare / uppdragsgivare', 'Driftsansvarlig / oppdragsgiver', 'Ylläpitäjä / tilaaja', 'Zarządca / zleceniodawca',
      'Provozovatel / zadavatel', 'Üzemeltető / megrendelő', 'Administrator / beneficiar', 'Стопанин / възложител',
    ],
    retired: [
      'Removed', 'Démonté', 'Smontata', 'Verwijderd', 'Nedtaget', 'Demonterat', 'Demontert', 'Purettu', 'Zdemontowane', 'Demontován', 'Leszerelve', 'Demontat', 'Демонтирано', 'Out of service',
      'Hors service', 'Fuori servizio', 'Buiten gebruik', 'Deaktiveret', 'Inaktiverad', 'Deaktivert', 'Pois käytöstä', 'Nieczynny', 'Mimo provoz', 'Üzemen kívül', 'Dezactivat', 'Неактивна',
    ],
    site: ['Playgrounds', 'Aires de jeux', 'Parchi gioco', 'Speeltuinen', 'Legepladser', 'Lekplatser', 'Lekeplasser', 'Leikkipaikat', 'Place zabaw', 'Játszóterek', 'Locuri de joacă', 'Площадки'],
    lastInspection: ['Seneste inspektion', 'Senaste inspektion'],
    siteStatus: ['Tila'],
    notes: [
      'Nota', 'Notitie', 'Anteckning', 'Notat', 'Muistiinpano', 'Notatka', 'Jegyzet', 'Бележка', 'Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb',
      'Altele', 'Друго',
    ],
  },
  pruefdex: {
    name: [
      'Appliance', 'Enhet', 'Appliance name', 'Nom de l’appareil', 'Nome dell’apparecchio', 'Naam van het apparaat', 'Apparatets navn', 'Apparatens namn', 'Navn på enheten', 'Nazwa urządzenia',
      'Název spotřebiče', 'Készülék neve', 'Numele aparatului', 'Име на уреда',
    ],
    customer: ['customers', 'clients', 'clienti', 'klanten', 'asiakkaat', 'klienci', 'zákazníci', 'ügyfelek', 'клиенти', 'Nome del cliente', 'Numele clientului', 'Име на клиента', 'Navn på kunden'],
    nextDue: [
      'due', 'à faire', 'da fare', 'te doen', 'forfalder', 'att göra', 'forfaller', 'tekemättä', 'do wykonania', 'k provedení', 'esedékes', 'de făcut', 'предстои', 'Inspection due',
      'Contrôle à faire', 'Verifica in scadenza', 'Keuring aan de beurt', 'Tid til eftersyn', 'Dags för kontroll', 'Tid for kontroll', 'Tarkastus tehtävä', 'Termin kontroli', 'Termín kontroly',
      'Esedékes ellenőrzés', 'Verificare scadentă', 'Време за проверка',
    ],
    retired: [
      'Retired', 'Mise au rebut', 'Dismessa', 'Afgevoerd', 'Kasseret', 'Kasserad', 'Kassert', 'Hylätty', 'Wycofana', 'Vyřazený', 'Kiselejtezve', 'Scoasă din uz', 'Бракувана', 'au rebut',
      'dismesso', 'poistettu käytöstä', 'wycofane', 'vyřazeno', 'kivonva', 'scos din uz', 'бракуван', 'Tila',
    ],
    interval_months: [
      'Eftersynsinterval', 'Odstęp między kontrolami', 'Ellenőrzési időköz', 'Interval de verificare', 'Интервал на проверките', 'Interval (months)', 'Interval (maanden)', 'Interval (måneder)',
      'Väli (kuukautta)', 'Odstęp (miesiące)', 'Interval (měsíce)', 'Időköz (hónap)', 'Интервал (месеци)',
    ],
    qr_code: [
      'Appliance ID / QR code', 'ID / code QR de l’appareil', 'ID / codice QR dell’apparecchio', 'Apparaat-ID / QR-code', 'Apparat-ID / QR-kode', 'Apparat-ID / QR-kod', 'Enhets-ID / QR-kode',
      'Laitetunnus / QR-koodi', 'ID / kod QR urządzenia', 'ID / kód QR spotřebiče', 'Készülékazonosító / QR-kód', 'ID / cod QR al aparatului', 'ID / QR код на уреда', 'Appliance ID',
      'ID d’appareil', 'ID apparecchio', 'Apparaat-ID', 'Apparat-ID', 'Enhets-ID', 'Laitetunnus', 'ID urządzenia', 'ID spotřebiče', 'Készülékazonosító', 'ID aparat', 'ID на уреда',
    ],
    device_type: ['Type / model', 'Type / modèle', 'Tipo / modello', 'Type / modell', 'Tyyppi / malli', 'Typ / model', 'Típus / modell', 'Tip / model', 'Тип / модел'],
  },
};

/** Je App: Auswahlfeld → deutscher Wert → wie er in den anderen Sprachen heißt */
export const WERTE_JE_APP: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>>> = {
  gurtdex: {
    category: {
      'Auffanggurt (EN 361)': [
        'Full-body harness (EN 361)', 'Harnais antichute (EN 361)', 'Imbracatura anticaduta (EN 361)', 'Harnasgordel (EN 361)', 'Helkropssele (EN 361)', 'Helkroppssele (EN 361)',
        'Kokovaljaat (EN 361)', 'Szelki bezpieczeństwa (EN 361)', 'Zachycovací postroj (EN 361)', 'Teljes testheveder (EN 361)', 'Centură complexă / ham complet (EN 361)',
        'Предпазен колан за цялото тяло (EN 361)',
      ],
      'Halte-/Sitzgurt (EN 358/813)': [
        'Work positioning belt / sit harness (EN 358/813)', 'Ceinture de maintien / ceinture à cuissardes (EN 358/813)', 'Cintura di posizionamento / con cosciali (EN 358/813)',
        'Positionerings-/zitgordel (EN 358/813)', 'Støttebælte / siddesele (EN 358/813)', 'Stödbälte / sittsele (EN 358/813)', 'Støttebelte / sittesele (EN 358/813)',
        'Tukivyö / lantiovaljaat (EN 358/813)', 'Pas do pracy w podparciu / uprząż biodrowa (EN 358/813)', 'Polohovací pás / sedací postroj (EN 358/813)',
        'Munkahelyzet-beállító öv / beülőheveder (EN 358/813)', 'Centură de poziționare / centură scaun (EN 358/813)', 'Колан за позициониране / предпазен колан за седнало положение (EN 358/813)',
      ],
      'Verbindungsmittel mit Falldämpfer (EN 354/355)': [
        'Lanyard with energy absorber (EN 354/355)', 'Longe avec absorbeur d’énergie (EN 354/355)', 'Cordino con assorbitore di energia (EN 354/355)', 'Vanglijn met valdemper (EN 354/355)',
        'Line med falddæmper (EN 354/355)', 'Kopplingslina med falldämpare (EN 354/355)', 'Koblingsline med falldemper (EN 354/355)', 'Liitosköysi nykäyksenvaimentimella (EN 354/355)',
        'Linka bezpieczeństwa z amortyzatorem (EN 354/355)', 'Spojovací prostředek s tlumičem pádu (EN 354/355)', 'Rögzítőkötél energiaelnyelővel (EN 354/355)',
        'Mijloc de legătură cu absorbitor de energie (EN 354/355)', 'Предпазно въже с поглъщател на енергия (EN 354/355)',
      ],
      'Höhensicherungsgerät (EN 360)': [
        'Retractable fall arrester (EN 360)', 'Antichute à rappel automatique (EN 360)', 'Dispositivo anticaduta retrattile (EN 360)', 'Valstopapparaat (EN 360)', 'Faldblok (EN 360)',
        'Fallskyddsblock (EN 360)', 'Fallblokk (EN 360)', 'Kelautuva tarrain (EN 360)', 'Urządzenie samohamowne (EN 360)', 'Zatahovací zachycovač pádu (EN 360)',
        'Visszahúzható lezuhanásgátló (EN 360)', 'Opritor de cădere retractabil (EN 360)', 'Спирачно устройство срещу падане от прибиращ се тип (EN 360)',
      ],
      'Mitlaufendes Auffanggerät (EN 353)': [
        'Guided type fall arrester (EN 353)', 'Antichute mobile (EN 353)', 'Dispositivo anticaduta di tipo guidato (EN 353)', 'Meelopende valbeveiliger (EN 353)',
        'Glidesystem til faldsikring (EN 353)', 'Glidlås på förankringslina (EN 353)', 'Glidelås for fallsikring (EN 353)', 'Liukutarrain (EN 353)', 'Urządzenie samozaciskowe (EN 353)',
        'Pohyblivý zachycovač pádu (EN 353)', 'Vezérelt típusú lezuhanásgátló (EN 353)', 'Opritor de cădere cu alunecare (EN 353)', 'Спирачно устройство срещу падане с водач (EN 353)',
      ],
      'Karabiner / Verbindungselement (EN 362)': [
        'Karabiner / connector (EN 362)', 'Mousqueton / connecteur (EN 362)', 'Moschettone / connettore (EN 362)', 'Karabijnhaak / koppeling (EN 362)', 'Karabinhage / forbindelsesled (EN 362)',
        'Karbinhake / kopplingsanordning (EN 362)', 'Karabinkrok / koblingsstykke (EN 362)', 'Sulkurengas / liitoselin (EN 362)', 'Zatrzaśnik / łącznik (EN 362)', 'Karabina / spojka (EN 362)',
        'Karabiner / csatlakozó (EN 362)', 'Carabinieră / conector (EN 362)', 'Карабинер / съединител (EN 362)',
      ],
      'Kernmantelseil (EN 1891)': [
        'Kernmantel rope (EN 1891)', 'Corde semi-statique (EN 1891)', 'Corda semistatica (EN 1891)', 'Kernmanteltouw (EN 1891)', 'Kernmantelreb (EN 1891)', 'Kärnmantelrep (EN 1891)',
        'Kjernemanteltau (EN 1891)', 'Ydinköysi (EN 1891)', 'Lina rdzeniowa w oplocie (EN 1891)', 'Lano s opláštěným jádrem (EN 1891)', 'Körszövött kötél (EN 1891)',
        'Coardă cu miez și manta (EN 1891)', 'Въже със сърцевина и оплетка (EN 1891)',
      ],
      'Bandschlinge / Anschlagmittel (EN 566/795 B)': [
        'Webbing sling / anchor device (EN 566/795 B)', 'Anneau de sangle / dispositif d’ancrage (EN 566/795 B)', 'Anello di fettuccia / dispositivo di ancoraggio (EN 566/795 B)',
        'Bandslinge / verankeringsvoorziening (EN 566/795 B)', 'Båndslynge / forankringsudstyr (EN 566/795 B)', 'Bandslinga / förankringsanordning (EN 566/795 B)',
        'Båndslynge / forankringsutstyr (EN 566/795 B)', 'Nauhalenkki / kiinnityslaite (EN 566/795 B)', 'Pętla z taśmy / urządzenie kotwiczące (EN 566/795 B)',
        'Smyčka / kotvicí zařízení (EN 566/795 B)', 'Hevederhurok / kikötőeszköz (EN 566/795 B)', 'Buclă din chingă / dispozitiv de ancorare (EN 566/795 B)',
        'Лентова примка / осигурително устройство (EN 566/795 B)',
      ],
      'Schutzhelm mit Kinnriemen (EN 397/12492)': [
        'Safety helmet with chin strap (EN 397/12492)', 'Casque avec jugulaire (EN 397/12492)', 'Casco con sottogola (EN 397/12492)', 'Veiligheidshelm met kinband (EN 397/12492)',
        'Sikkerhedshjelm med hagerem (EN 397/12492)', 'Skyddshjälm med hakrem (EN 397/12492)', 'Vernehjelm med hakerem (EN 397/12492)', 'Suojakypärä leukahihnalla (EN 397/12492)',
        'Kask ochronny z paskiem podbródkowym (EN 397/12492)', 'Ochranná přilba s podbradním páskem (EN 397/12492)', 'Védősisak állszíjjal (EN 397/12492)',
        'Cască de protecție cu curea de bărbie (EN 397/12492)', 'Предпазна каска с подбрадник (EN 397/12492)',
      ],
      'Rettungs-/Abseilgerät (EN 341/1496)': [
        'Rescue / descender device (EN 341/1496)', 'Dispositif de sauvetage / descendeur (EN 341/1496)', 'Dispositivo di salvataggio / discensore (EN 341/1496)',
        'Reddings-/afdaalapparaat (EN 341/1496)', 'Rednings-/nedfiringsudstyr (EN 341/1496)', 'Räddnings- / nedfirningsdon (EN 341/1496)', 'Rednings-/nedfiringsutstyr (EN 341/1496)',
        'Pelastus-/laskeutumislaite (EN 341/1496)', 'Urządzenie ratownicze / do opuszczania (EN 341/1496)', 'Záchranné / slaňovací zařízení (EN 341/1496)', 'Mentő-/ereszkedőeszköz (EN 341/1496)',
        'Dispozitiv de salvare / coborâre (EN 341/1496)', 'Устройство за спасяване / спускане (EN 341/1496)',
      ],
      'Sonstige PSAgA': [
        'Other fall protection PPE', 'Autre EPI antichute', 'Altro DPI anticaduta', 'Overige valbeveiliging', 'Andet faldsikringsudstyr', 'Annat fallskydd', 'Annet fallsikringsutstyr',
        'Muu putoamissuojain', 'Inny sprzęt chroniący przed upadkiem', 'Jiné prostředky proti pádu', 'Egyéb zuhanás elleni védőeszköz', 'Alt EIP împotriva căderii', 'Други ЛПС срещу падане',
      ],
    },
  },
  leiterdex: {
    category: {
      Anlegeleiter: [
        'Leaning ladder', 'Échelle simple', 'Scala in appoggio', 'Enkele ladder', 'Enkeltstige', 'Anliggande stege', 'Anleggsstige', 'Nojatikkaat', 'Drabina przystawna', 'Opěrný žebřík',
        'Támasztólétra', 'Scară simplă', 'Опорна стълба',
      ],
      Schiebeleiter: [
        'Extension ladder', 'Échelle coulissante', 'Scala a sfilo', 'Schuifladder', 'Skydestige', 'Utskjutsstege', 'Skyvestige', 'Jatkotikkaat', 'Drabina wysuwana', 'Výsuvný žebřík',
        'Kihúzható létra', 'Scară extensibilă', 'Разтегателна стълба',
      ],
      Seilzugleiter: [
        'Rope-operated ladder', 'Échelle coulissante à corde', 'Scala a sfilo con fune', 'Optrekladder', 'Skydestige med tov', 'Utskjutsstege med lina', 'Skyvestige med tau',
        'Köysivetoiset jatkotikkaat', 'Drabina wysuwana z liną', 'Výsuvný žebřík s lanem', 'Köteles kihúzható létra', 'Scară extensibilă cu frânghie', 'Разтегателна стълба с въже',
      ],
      Stehleiter: [
        'Stepladder', 'Escabeau', 'Scala doppia', 'Trapladder', 'Trappestige', 'Trappstege', 'Gardintrapp', 'A-tikkaat', 'Drabina rozstawna', 'Dvojitý žebřík', 'Állólétra', 'Scară dublă',
        'Двойна стълба',
      ],
      'Mehrzweck-/Gelenkleiter': [
        'Multi-purpose/hinged ladder', 'Échelle transformable/articulée', 'Scala multiuso/articolata', 'Reform-/vouwladder', 'Kombi-/ledstige', 'Kombi-/ledstege', 'Kombi-/leddstige',
        'Monitoimi-/niveltikkaat', 'Drabina wielofunkcyjna/przegubowa', 'Víceúčelový/kloubový žebřík', 'Többcélú/csuklós létra', 'Scară multifuncțională/articulată',
        'Многофункционална/шарнирна стълба',
      ],
      Teleskopleiter: [
        'Telescopic ladder', 'Échelle télescopique', 'Scala telescopica', 'Telescoopladder', 'Teleskopstige', 'Teleskopstege', 'Teleskooppitikkaat', 'Drabina teleskopowa', 'Teleskopický žebřík',
        'Teleszkópos létra', 'Scară telescopică', 'Телескопична стълба',
      ],
      Podestleiter: [
        'Platform ladder', 'Échelle à plateforme', 'Scala con piattaforma', 'Bordestrap', 'Platformstige', 'Plattformsstege', 'Plattformstige', 'Tasotikkaat', 'Drabina z platformą',
        'Žebřík s plošinou', 'Dobogós létra', 'Scară cu platformă', 'Стълба с платформа',
      ],
      Tritt: ['Step stool', 'Marchepied', 'Sgabello a gradini', 'Opstapje', 'Trinskammel', 'Trappall', 'Trinnkrakk', 'Porrasjakkara', 'Podest', 'Schůdky', 'Fellépő', 'Scăriță', 'Стълбичка'],
      Sonstige: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
    },
    material: {
      Aluminium: ['Alluminio', 'Alumiini', 'Hliník', 'Aluminiu', 'Алуминий'],
      Holz: ['Wood', 'Bois', 'Legno', 'Hout', 'Træ', 'Trä', 'Tre', 'Puu', 'Drewno', 'Dřevo', 'Fa', 'Lemn', 'Дърво'],
      'GFK/Kunststoff': [
        'Fibreglass/plastic', 'Fibre de verre/plastique', 'Vetroresina/plastica', 'GVK/kunststof', 'Glasfiber/plast', 'Glassfiber/plast', 'Lasikuitu/muovi', 'Włókno szklane/tworzywo',
        'Laminát/plast', 'Üvegszál/műanyag', 'Fibră de sticlă/plastic', 'Стъклопласт/пластмаса',
      ],
      Stahl: ['Steel', 'Acier', 'Acciaio', 'Staal', 'Stål', 'Teräs', 'Ocel', 'Acél', 'Oțel', 'Стомана'],
    },
  },
  geruestdex: {
    category: {
      'Fassadengerüst': [
        'Façade scaffold', 'Échafaudage de façade', 'Ponteggio di facciata', 'Gevelsteiger', 'Facadestillads', 'Fasadställning', 'Fasadestillas', 'Julkisivuteline', 'Rusztowanie elewacyjne',
        'Fasádní lešení', 'Homlokzati állvány', 'Schelă de fațadă', 'Фасадно скеле',
      ],
      'Fahrgerüst (Rollgerüst)': [
        'Mobile scaffold tower', 'Échafaudage roulant', 'Trabattello', 'Rolsteiger', 'Rullestillads', 'Rullställning', 'Rullestillas', 'Siirrettävä teline', 'Rusztowanie przejezdne',
        'Pojízdné lešení', 'Gördülő állvány', 'Schelă mobilă', 'Подвижно скеле',
      ],
      'Raumgerüst': [
        'Birdcage scaffold', 'Échafaudage tridimensionnel', 'Ponteggio multidirezionale', 'Ruimtesteiger', 'Rumstillads', 'Rumsställning', 'Romstillas', 'Tilateline', 'Rusztowanie przestrzenne',
        'Prostorové lešení', 'Térállvány', 'Schelă spațială', 'Пространствено скеле',
      ],
      'Schutzgerüst / Fanggerüst': [
        'Protection scaffold / catch scaffold', 'Échafaudage de protection / de recueil', 'Ponteggio di protezione / di raccolta', 'Beschermsteiger / vangsteiger',
        'Beskyttelsesstillads / opfangningsstillads', 'Skyddsställning / uppfångningsställning', 'Vernestillas / fangstillas', 'Suojateline / putoamissuojateline',
        'Rusztowanie ochronne / wychwytujące', 'Ochranné / záchytné lešení', 'Védőállvány / felfogóállvány', 'Schelă de protecție / de reținere', 'Предпазно / улавящо скеле',
      ],
      'Dachfanggerüst': [
        'Roof edge protection scaffold', 'Échafaudage de protection de toiture', 'Ponteggio di protezione per tetti', 'Dakvangsteiger', 'Tagsikringsstillads', 'Takskyddsställning',
        'Taksikringsstillas', 'Katon suojateline', 'Rusztowanie zabezpieczające dach', 'Záchytné lešení střechy', 'Tetőperemvédő állvány', 'Schelă de protecție pentru acoperiș',
        'Предпазно скеле за покрив',
      ],
      'Hängegerüst': [
        'Suspended scaffold', 'Échafaudage suspendu', 'Ponteggio sospeso', 'Hangsteiger', 'Hængestillads', 'Hängställning', 'Hengestillas', 'Riipputeline', 'Rusztowanie wiszące', 'Zavěšené lešení',
        'Függőállvány', 'Schelă suspendată', 'Висящо скеле',
      ],
      'Traggerüst': [
        'Shoring (falsework)', 'Étaiement', 'Puntellazione', 'Ondersteuningssteiger', 'Understøtningsstillads', 'Stödställning', 'Støttestillas', 'Tukiteline', 'Rusztowanie podporowe',
        'Podpěrné lešení', 'Alátámasztó állvány', 'Schelă de susținere', 'Носещо скеле',
      ],
      'Bockgerüst': [
        'Trestle scaffold', 'Échafaudage sur tréteaux', 'Ponte su cavalletti', 'Schraagsteiger', 'Bukkestillads', 'Bockställning', 'Bukkestillas', 'Pukkiteline', 'Rusztowanie na kozłach',
        'Kozové lešení', 'Bakállvány', 'Schelă pe capre', 'Скеле на магарета',
      ],
      Sonstiges: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
    },
  },
  toredex: {
    category: {
      Sectionaltor: [
        'Sectional door', 'Porte sectionnelle', 'Portone sezionale', 'Overheaddeur', 'Ledhejseport', 'Takskjutport', 'Leddport', 'Nosto-ovi', 'Brama segmentowa', 'Sekční vrata', 'Szekcionált kapu',
        'Ușă secțională', 'Секционна врата',
      ],
      'Rolltor / Rollgitter': [
        'Roller shutter / roller grille', 'Rideau / grille à enroulement', 'Serranda / griglia avvolgibile', 'Roldeur / rolhek', 'Rulleport / rullegitter', 'Rullport / rullgaller',
        'Rullaovi / rullakalteri', 'Brama roletowa / krata rolowana', 'Rolovací vrata / mříž', 'Redőnykapu / rácsos redőnykapu', 'Ușă rulou / grilaj rulou', 'Ролетна врата / решетка',
      ],
      Schiebetor: [
        'Sliding gate', 'Portail coulissant', 'Cancello scorrevole', 'Schuifpoort', 'Skydeport', 'Skjutgrind', 'Skyveport', 'Liukuportti', 'Brama przesuwna', 'Posuvná brána', 'Tolókapu',
        'Poartă culisantă', 'Плъзгащ портал',
      ],
      'Drehflügeltor': [
        'Swing gate', 'Portail battant', 'Cancello a battente', 'Draaipoort', 'Fløjport', 'Slaggrind', 'Slagport', 'Kääntöportti', 'Brama skrzydłowa', 'Křídlová brána', 'Szárnyas kapu',
        'Poartă batantă', 'Еднокрил / двукрил портал',
      ],
      Falttor: ['Folding door', 'Porte pliante', 'Portone a libro', 'Vouwdeur', 'Foldeport', 'Vikport', 'Taiteovi', 'Brama składana', 'Skládací vrata', 'Harmonikakapu', 'Ușă pliantă', 'Сгъваема врата'],
      Kipptor: [
        'Up-and-over door', 'Porte basculante', 'Basculante', 'Kanteldeur', 'Vippeport', 'Vipport', 'Kippiovi', 'Brama uchylna', 'Výklopná vrata', 'Billenőkapu', 'Ușă basculantă',
        'Повдигаща се врата',
      ],
      Schnelllauftor: [
        'High-speed door', 'Porte rapide', 'Porta rapida', 'Snelloopdeur', 'Hurtigport', 'Snabbrullport', 'Pikaovi', 'Brama szybkobieżna', 'Rychloběžná vrata', 'Gyorskapu', 'Ușă rapidă',
        'Бързодействаща врата',
      ],
      Schranke: ['Barrier', 'Barrière', 'Sbarra', 'Slagboom', 'Bom', 'Puomi', 'Szlaban', 'Závora', 'Sorompó', 'Barieră', 'Бариера'],
      'Karusselltür / Automatiktür': [
        'Revolving / automatic door', 'Porte tambour / automatique', 'Porta girevole / automatica', 'Draaideur / automatische deur', 'Karruseldør / automatisk dør',
        'Karuselldörr / automatisk dörr', 'Karuselldør / automatisk dør', 'Pyöröovi / automaattiovi', 'Drzwi obrotowe / automatyczne', 'Otočné / automatické dveře', 'Forgó-/automata ajtó',
        'Ușă rotativă / automată', 'Въртяща се / автоматична врата',
      ],
      Sonstige: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
    },
    drive_type: {
      'Kraftbetätigt': ['Powered', 'Motorisée', 'Motorizzato', 'Aangedreven', 'Motordrevet', 'Motordriven', 'Moottorikäyttöinen', 'Silnikowy', 'Motorový', 'Motoros', 'Motorizată', 'С мотор'],
      'Handbetätigt': ['Manual', 'Manuelle', 'Manuale', 'Handbediend', 'Manuel', 'Manuell', 'Käsikäyttöinen', 'Ręczny', 'Ruční', 'Kézi', 'Manuală', 'Ръчно'],
      Unbekannt: ['Unknown', 'Inconnue', 'Sconosciuto', 'Onbekend', 'Ukendt', 'Okänd', 'Ukjent', 'Tuntematon', 'Nieznany', 'Neznámý', 'Ismeretlen', 'Necunoscută', 'Неизвестно'],
    },
  },
  hebedex: {
    kind: {
      Rundstahlkette: [
        'Round link chain', 'Élingue chaîne', 'Catena di sollevamento', 'Hijsketting', 'Løftekæde', 'Lyftkätting', 'Løftekjetting', 'Nostoketju', 'Zawiesie łańcuchowe', 'Vázací řetěz', 'Emelőlánc',
        'Lanț de ridicare', 'Верижен сапан',
      ],
      Hebeband: [
        'Webbing sling', 'Élingue sangle', 'Fascia di sollevamento', 'Hijsband', 'Båndstrop', 'Bandstropp', 'Nostovyö', 'Zawiesie pasowe', 'Zvedací popruh', 'Emelőheveder', 'Chingă de ridicare',
        'Лентов сапан',
      ],
      Rundschlinge: ['Roundsling', 'Élingue ronde', 'Braca ad anello', 'Rondstrop', 'Rundsling', 'Päällysteraksi', 'Zawiesie wężowe', 'Kruhová smyčka', 'Körkötél', 'Chingă circulară', 'Кръгъл сапан'],
      Drahtseil: [
        'Wire rope', 'Câble en acier', 'Fune metallica', 'Staalkabel', 'Stålwire', 'Stållina', 'Ståltau', 'Teräsköysi', 'Lina stalowa', 'Ocelové lano', 'Drótkötél', 'Cablu de oțel',
        'Стоманено въже',
      ],
      'Schäkel': ['Shackle', 'Manille', 'Grillo', 'Sluiting', 'Sjækkel', 'Schackel', 'Sjakkel', 'Sakkeli', 'Szekla', 'Třmen', 'Sekli', 'Cheie de tachelaj', 'Шегел'],
      'Lasthaken / Wirbel': [
        'Load hook / swivel', 'Crochet de levage / émerillon', 'Gancio di sollevamento / snodo girevole', 'Lasthaak / wartel', 'Løftekrog / svirvel', 'Lastkrok / svivel', 'Løftekrok / svivel',
        'Kuormakoukku / leikari', 'Hak / krętlik', 'Hák / obrtlík', 'Teherhorog / forgószem', 'Cârlig de sarcină / vârtej', 'Товарна кука / вирбел',
      ],
      'Traverse / Lastaufnahmemittel': [
        'Lifting beam / lifting device', 'Palonnier / accessoire de levage', 'Bilancino / accessorio di sollevamento', 'Hijsjuk / hijsgereedschap', 'Løfteåg / løftetilbehør',
        'Lyftok / lastbärande redskap', 'Løfteåk / løftetilbehør', 'Nostopalkki / taakan tartuntaväline', 'Trawersa / osprzęt do podnoszenia', 'Traverza / prostředek pro uchopení břemen',
        'Himba / teherfelvevő eszköz', 'Traversă / dispozitiv de prindere a sarcinii', 'Траверса / товарозахващащо средство',
      ],
      Hebeklemme: [
        'Lifting clamp', 'Pince de levage', 'Pinza di sollevamento', 'Hijsklem', 'Løfteklo', 'Lyftklämma', 'Løfteklemme', 'Nostotarrain', 'Uchwyt do podnoszenia', 'Zvedací svěrka', 'Emelőcsipesz',
        'Clemă de ridicare', 'Захват за повдигане',
      ],
      'Kettenzug / Hebezeug': [
        'Chain hoist / hoist', 'Palan à chaîne / appareil de levage', 'Paranco a catena / apparecchio di sollevamento', 'Kettingtakel / hijswerktuig', 'Kædetalje / hejseværk',
        'Kättingtelfer / lyftdon', 'Kjettingtalje / løfteinnretning', 'Ketjutalja / nostolaite', 'Wciągnik łańcuchowy / inny wciągnik', 'Řetězový kladkostroj / zdvihadlo',
        'Láncos emelő / emelőgép', 'Palan cu lanț / mecanism de ridicare', 'Верижен телфер / подемен механизъм',
      ],
      Zurrgurt: [
        'Lashing strap', 'Sangle d’arrimage', 'Cinghia di ancoraggio', 'Spanband', 'Surringsbånd', 'Spännband', 'Surrestropp', 'Sidontaliina', 'Pas mocujący', 'Upínací popruh',
        'Rakományrögzítő heveder', 'Chingă de ancorare', 'Укрепващ колан',
      ],
      Zurrkette: [
        'Lashing chain', 'Chaîne d’arrimage', 'Catena di ancoraggio', 'Sjorketting', 'Surringskæde', 'Surrningskätting', 'Surrekjetting', 'Sidontaketju', 'Łańcuch mocujący', 'Upínací řetěz',
        'Rakományrögzítő lánc', 'Lanț de ancorare', 'Укрепваща верига',
      ],
      Sonstiges: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
    },
    rope_kind: {
      Litzenseil: [
        'Stranded rope', 'Câble à torons', 'Fune a trefoli', 'Strengenkabel', 'Almindelig stålwire (dugter)', 'Kardelslagen lina', 'Vanlig ståltau (kordeler)', 'Säieköysi', 'Lina splotkowa',
        'Pramenné lano', 'Pászmás drótkötél', 'Cablu din toroane', 'Въже от струкове',
      ],
      Kabelschlagseil: [
        'Cable-laid rope', 'Câble grelin', 'Fune torticcia', 'Kabelslagkabel', 'Kabelslået wire', 'Kabelslagen lina', 'Kabelslått ståltau', 'Kaapelipunottu köysi', 'Lina kablowa (trójzwita)',
        'Kabelově vinuté lano', 'Kábelverésű drótkötél', 'Cablu compus din mai multe cabluri', 'Въже, усукано от няколко въжета',
      ],
    },
    color: {
      violett: ['violet', 'viola', 'fiolett', 'violetti', 'fioletowy', 'fialová', 'lila', 'виолетов'],
      'grün': ['green', 'vert', 'verde', 'groen', 'grøn', 'grön', 'grønn', 'vihreä', 'zielony', 'zelená', 'zöld', 'зелен'],
      gelb: ['yellow', 'jaune', 'giallo', 'geel', 'gul', 'keltainen', 'żółty', 'žlutá', 'sárga', 'galben', 'жълт'],
      grau: ['grey', 'gris', 'grigio', 'grijs', 'grå', 'harmaa', 'szary', 'šedá', 'szürke', 'gri', 'сив'],
      rot: ['red', 'rouge', 'rosso', 'rood', 'rød', 'röd', 'punainen', 'czerwony', 'červená', 'piros', 'roșu', 'червен'],
      braun: ['brown', 'marron', 'marrone', 'bruin', 'brun', 'ruskea', 'brązowy', 'hnědá', 'barna', 'maro', 'кафяв'],
      blau: ['blue', 'bleu', 'blu', 'blauw', 'blå', 'sininen', 'niebieski', 'modrá', 'kék', 'albastru', 'син'],
      orange: ['arancione', 'oranje', 'oransje', 'oranssi', 'pomarańczowy', 'oranžová', 'narancs', 'portocaliu', 'оранжев'],
    },
  },
  feuerdex: {
    category: {
      'Pulver (ABC)': ['Powder (ABC)', 'Poudre (ABC)', 'Polvere (ABC)', 'Poeder (ABC)', 'Jauhe (ABC)', 'Proszek (ABC)', 'Prášek (ABC)', 'Por (ABC)', 'Pulbere (ABC)', 'Прах (ABC)'],
      'Pulver (BC)': ['Powder (BC)', 'Poudre (BC)', 'Polvere (BC)', 'Poeder (BC)', 'Jauhe (BC)', 'Proszek (BC)', 'Prášek (BC)', 'Por (BC)', 'Pulbere (BC)', 'Прах (BC)'],
      'Metallbrand-Pulver (D)': [
        'Metal fire powder (D)', 'Poudre pour feux de métaux (D)', 'Polvere per metalli (D)', 'Poeder voor metaalbranden (D)', 'Pulver til metalbrande (D)', 'Pulver för metallbrand (D)',
        'Pulver for metallbrann (D)', 'Metallipalojauhe (D)', 'Proszek do metali (D)', 'Prášek na hořící kovy (D)', 'Fémtűzoltó por (D)', 'Pulbere pentru metale (D)', 'Прах за метали (D)',
      ],
      Schaum: ['Foam', 'Mousse', 'Schiuma', 'Schuim', 'Skum', 'Vaahto', 'Piana', 'Pěna', 'Hab', 'Spumă', 'Пяна'],
      Wasser: ['Water', 'Eau', 'Acqua', 'Vand', 'Vatten', 'Vann', 'Vesi', 'Woda', 'Voda', 'Víz', 'Apă', 'Вода'],
      'CO₂ (Kohlendioxid)': [
        'CO₂ (carbon dioxide)', 'CO₂ (dioxyde de carbone)', 'CO₂ (anidride carbonica)', 'CO₂ (kooldioxide)', 'CO₂ (kuldioxid)', 'CO₂ (koldioxid)', 'CO₂ (karbondioksid)', 'CO₂ (hiilidioksidi)',
        'CO₂ (dwutlenek węgla)', 'CO₂ (oxid uhličitý)', 'CO₂ (szén-dioxid)', 'CO₂ (dioxid de carbon)', 'CO₂ (въглероден диоксид)',
      ],
      'Fettbrand (F)': [
        'Cooking oil (F)', 'Huile de cuisson (F)', 'Oli da cucina (F)', 'Vetbrand (F)', 'Fedtbrand (F)', 'Matfettsbrand (F)', 'Fettbrann (F)', 'Rasvapalo (F)', 'Do tłuszczów (F)', 'Na tuky (F)',
        'Zsírtűz (F)', 'Grăsimi (F)', 'Мазнини (F)',
      ],
      Sonstige: ['Other', 'Autre', 'Altro', 'Overig', 'Andet', 'Övrigt', 'Annet', 'Muu', 'Inne', 'Jiné', 'Egyéb', 'Altele', 'Друго'],
    },
    build_type: {
      'Aufladelöscher': [
        'Cartridge-operated extinguisher', 'Extincteur à pression auxiliaire', 'Estintore a pressione ausiliaria', 'Patroonblusser', 'Patronslukker', 'Patronsläckare', 'Patruunasammutin',
        'Gaśnica z nabojem gazowym', 'Přístroj s tlakovou patronou', 'Hajtógázpalackos készülék', 'Stingător cu cartuș de gaz', 'Пожарогасител с газова бутилка',
      ],
      'Dauerdrucklöscher': [
        'Stored-pressure extinguisher', 'Extincteur à pression permanente', 'Estintore a pressione permanente', 'Blusser onder permanente druk', 'Slukker under konstant tryk',
        'Tryckladdad släckare', 'Slukker med konstant trykk', 'Jatkuvapaineinen sammutin', 'Gaśnica pod stałym ciśnieniem', 'Přístroj pod stálým tlakem', 'Állandó nyomású készülék',
        'Stingător sub presiune permanentă', 'Пожарогасител под постоянно налягане',
      ],
      Unbekannt: ['Unknown', 'Inconnu', 'Sconosciuto', 'Onbekend', 'Ukendt', 'Okänd', 'Ukjent', 'Tuntematon', 'Nieznane', 'Neznámé', 'Ismeretlen', 'Necunoscut', 'Неизвестно'],
    },
  },
};

/** Spalte „ausgesondert / außer Betrieb“: ja, nein und die Wörter dafür */
export const JA: readonly string[] = ['yes', 'y', 'oui', 'sì', 'si', 'ja', 'kyllä', 'k', 'joo', 'tak', 'ano', 'igen', 'da', 'да', 'vrai', 'vero', 'true', 'waar', 'sant', 'tosi', 'prawda', 'pravda', 'igaz', 'adevărat', 'истина'];
export const NEIN: readonly string[] = ['no', 'non', 'nee', 'nej', 'nei', 'ei', 'nie', 'ne', 'nem', 'nu', 'не', 'faux', 'falso', 'onwaar', 'falskt', 'epätosi', 'fałsz', 'nepravda', 'hamis', 'fals', 'лъжа'];
export const AUSGESONDERT: readonly string[] = [
  'retired', 'scrapped', 'disposed', 'withdrawn', 'out of service', 'decommissioned', 'hors service', 'réformé', 'mis au rebut', 'retiré', 'fuori servizio', 'dismesso', 'dismessa',
  'rottamato', 'buiten gebruik', 'afgekeurd', 'afgevoerd', 'udgået', 'ude af drift', 'kasseret', 'skrottet', 'kasserad', 'ur bruk', 'utrangerad', 'skrotad', 'kassert', 'utrangert',
  'ute av drift', 'skrotet', 'poistettu', 'poistettu käytöstä', 'käytöstä poistettu', 'romutettu', 'wycofany', 'wycofana', 'wycofane', 'wycofany z użytku', 'złomowany', 'vyřazeno', 'vyřazen',
  'vyřazená', 'mimo provoz', 'selejtezve', 'selejt', 'kivonva', 'leselejtezve', 'scos din uz', 'casat', 'casată', 'retras', 'бракуван', 'бракувана', 'изведен от употреба',
  'изведена от употреба', 'извън употреба',
];

/** Spalte „Status“ eines Orts */
export const ORT_AKTIV: readonly string[] = [
  'active', 'in service', 'in use', 'open', 'ongoing', 'actif', 'en service', 'en cours', 'attivo', 'attiva', 'in servizio', 'actief', 'in gebruik', 'aktivt', 'i drift', 'i bruk',
  'aktiivinen', 'käytössä', 'aktywny', 'aktywna', 'aktywne', 'w użyciu', 'aktivní', 'v provozu', 'aktív', 'használatban', 'activ', 'activă', 'în uz', 'активен', 'активна', 'активно',
  'в употреба',
];
export const ORT_PAUSIERT: readonly string[] = [
  'paused', 'inactive', 'completed', 'finished', 'closed', 'en pause', 'inactif', 'terminé', 'fermé', 'in pausa', 'inattivo', 'inattiva', 'terminato', 'chiuso', 'gepauzeerd', 'inactief',
  'afgerond', 'gesloten', 'på pause', 'sat på pause', 'inaktivt', 'afsluttet', 'lukket', 'pausad', 'pausat', 'avslutad', 'avslutat', 'stängd', 'avsluttet', 'stengt', 'satt på pause',
  'tauolla', 'keskeytetty', 'ei käytössä', 'päättynyt', 'suljettu', 'wstrzymany', 'wstrzymana', 'nieaktywny', 'nieaktywna', 'zakończony', 'zakończona', 'zamknięty', 'zamknięta',
  'pozastaveno', 'neaktivní', 'ukončeno', 'uzavřeno', 'szünetel', 'szüneteltetve', 'inaktív', 'befejezett', 'lezárva', 'în pauză', 'inactiv', 'inactivă', 'încheiat', 'închis', 'спрян',
  'на пауза', 'неактивен', 'неактивна', 'завършен', 'затворен',
];
