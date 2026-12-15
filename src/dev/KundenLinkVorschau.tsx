// Nur Entwicklung: /vorschau?app=winterdex&seite=kunden-link[&zustand=aktiv|neu|gratis|ruht|freischaltung][&teil=liste]
//   [&bericht=aus|aktiv|ruecklauf|ruecklauf3|abgemeldet|ohne-link|freischaltung|fehler]
// Karte „Kunden-Link“ der Objekt-Seite (mit „Nachweis automatisch per Mail“) und die Übersicht „Kunden-Links“ mit
// Beispieldaten (erfundener Betrieb, kein Server, kein Login). Knöpfe arbeiten auf einem Zustand im Speicher (erstellen,
// einstellen, neu, widerrufen; Mail ein/aus, Adresse, erneut versuchen, Antworten an) — mit den Regeln des Servers.
import { useMemo, type CSSProperties } from 'react';
import { APPS } from '../apps/registry';
import { KundenLinkKarteInhalt } from '../winterdex/KundenLinkKarte';
import { KundenLinksInhalt } from '../winterdex/pages/KundenLinks';
import { KundenLinkFehler, TEXT_FREISCHALTUNG, TEXT_PRO, type KundenLink, type KundenLinkApi, type KundenLinkZeile } from '../winterdex/kundenLink';
import {
  BerichtFehler,
  MAX_RUECKLAUF,
  TEXT_ADRESSE,
  TEXT_BERICHT_FREISCHALTUNG,
  TEXT_BERICHT_PRO,
  adresseNormal,
  type BerichtApi,
  type BerichtStand,
  type VorschauEinsatz,
} from '../winterdex/auftraggeberBericht';

const OBJEKT = { id: 'p1', name: 'WEG Lindenweg 4', address: 'Lindenweg 4, 1234 Musterhausen', customer_contact: 'verwaltung@hv-beispiel.example' };

/** Einsätze des Beispiel-Objekts (Wiener Zeit): Mo 14.12. zwei Einsätze + ein stornierter, So 13.12. einer. */
const EINSAETZE: VorschauEinsatz[] = [
  {
    id: 'o1',
    started_at: '2026-12-14T04:12:00Z',
    ended_at: '2026-12-14T04:38:00Z',
    action: 'cleared_gritted',
    grit_material: 'Splitt',
    grit_amount: 'ca. 15 kg',
    lat: 48.2,
    gps_accuracy_m: 8,
    distance_m: 12,
    canceled: false,
    weather: { temp_c: -3.1, snowfall_cm: 2 },
    entry_hash: '7c2e91ab40d35f6e8812',
    received_at: '2026-12-14T04:39:10Z',
    ausfuehrung: 'hand',
    zustand: 'schnee',
  },
  {
    id: 'o2',
    started_at: '2026-12-14T15:40:00Z',
    ended_at: '2026-12-14T15:55:00Z',
    action: 'gritted',
    grit_material: 'Salz',
    grit_amount: null,
    lat: null,
    gps_accuracy_m: null,
    canceled: false,
    weather: null,
    nachgetragen: true,
    received_at: '2026-12-14T19:20:00Z',
  },
  { id: 'o3', started_at: '2026-12-14T20:05:00Z', ended_at: null, action: 'cleared', grit_material: null, grit_amount: null, lat: 48.2, gps_accuracy_m: 9, canceled: true, weather: null },
  { id: 'o4', started_at: '2026-12-13T05:30:00Z', ended_at: '2026-12-13T05:50:00Z', action: 'checked_no_action', grit_material: null, grit_amount: null, lat: 48.2, gps_accuracy_m: 6, distance_m: 30, canceled: false, weather: null },
];

function demo(zustand: string, bericht: string): { api: KundenLinkApi; bApi: BerichtApi } {
  const pro = zustand !== 'gratis' && zustand !== 'ruht';
  let link: KundenLink | null =
    zustand === 'neu' || zustand === 'gratis' || bericht === 'ohne-link'
      ? null
      : {
          propertyId: 'p1',
          token: 'Ab3dEf6hIj9kLm2nOp5qRs8tUv1wXy4z',
          namen: 'aus',
          gueltigBis: '2027-04-30',
          erstelltAt: '2026-11-20T08:00:00Z',
          abrufe: 7,
          zuletztAbgerufenAt: '2026-12-02T07:41:00Z',
          abgelaufen: false,
        };
  const andere: KundenLinkZeile[] = [
    { propertyId: 'p2', token: 'Zz9yXx8wVv7uTt6sRr5qQq4pPp3oOo2n', namen: 'kuerzel', gueltigBis: null, erstelltAt: '2026-11-25T08:00:00Z', abrufe: 0, zuletztAbgerufenAt: null, abgelaufen: false, objekt: 'Gemeindeamt Hauptplatz', adresse: 'Hauptplatz 1, 1234 Musterhausen', objektAktiv: true },
    { propertyId: 'p3', token: 'Mm1nNn2bBb3vVv4cCc5xXx6zZz7aAa8s', namen: 'aus', gueltigBis: '2026-12-31', erstelltAt: '2026-11-28T08:00:00Z', abrufe: 2, zuletztAbgerufenAt: '2026-11-30T16:05:00Z', abgelaufen: false, objekt: 'Billa-Parkplatz Wiener Straße', adresse: 'Wiener Straße 12, 1234 Musterhausen', objektAktiv: true },
  ];
  const warte = <T,>(x: T) => new Promise<T>((r) => setTimeout(() => r(x), 150));
  const pruefen = () => {
    if (zustand === 'freischaltung') throw new KundenLinkFehler('freischaltung', TEXT_FREISCHALTUNG);
  };
  const neuerLink = (neu: boolean): KundenLink => ({
    propertyId: 'p1',
    token: (neu ? 'Nn' : 'Ab') + 'q7Rt2Ws9Xy4Zb6Cd8Ef1Gh3Jk5Lm0Pp',
    namen: link?.namen ?? 'aus',
    gueltigBis: link?.gueltigBis ?? null,
    erstelltAt: new Date().toISOString(),
    abrufe: 0,
    zuletztAbgerufenAt: null,
    abgelaufen: false,
  });
  const api: KundenLinkApi = {
    pro: () => warte(pro),
    stand: async () => (pruefen(), warte(link)),
    erzeugen: async (_id, neu) => {
      pruefen();
      if (!pro) throw new KundenLinkFehler('pro', TEXT_PRO);
      if (link && !neu) return warte(link);
      link = neuerLink(neu);
      return warte(link);
    },
    einstellen: async (_id, namen, gueltigBis) => {
      if (!link) throw new KundenLinkFehler('fehlt', 'Für dieses Objekt gibt es keinen aktiven Kunden-Link.');
      link = { ...link, namen, gueltigBis };
      return warte(link);
    },
    widerrufen: async () => {
      const war = !!link;
      link = null;
      return warte(war);
    },
    liste: async () => (pruefen(), warte([...(link ? [{ ...link, objekt: OBJEKT.name, adresse: OBJEKT.address, objektAktiv: true }] : []), ...andere])),
  };

  // „Nachweis automatisch per Mail“ — Stand im Speicher, Regeln wie auftraggeber_bericht_setzen
  const an = bericht !== 'aus' && bericht !== 'freischaltung' && bericht !== 'fehler';
  let s: Omit<BerichtStand, 'link' | 'linkAbgelaufen'> = {
    email: an ? 'verwaltung@hv-beispiel.example' : null,
    an,
    ab: an ? '2026-12-01T09:00:00Z' : null,
    status: !an ? null : bericht === 'ruecklauf' || bericht === 'ruecklauf3' ? 'ruecklauf' : bericht === 'abgemeldet' ? 'abgemeldet' : 'aktiv',
    statusAt: null,
    ruecklaufN: bericht === 'ruecklauf3' ? MAX_RUECKLAUF : bericht === 'ruecklauf' ? 1 : 0,
    letzteMailAt: an ? '2026-12-14T17:02:00Z' : null,
    mails: an ? 12 : 0,
    weitereObjekte: an ? 1 : 0,
    vorschlag: OBJEKT.customer_contact,
    auftraggeber: 'Hausverwaltung Beispiel GmbH',
    antwortAn: 'buero@muster-hausbetreuung.example',
    antwortAnEigen: false,
  };
  const voll = (): BerichtStand => ({ ...s, link: !!link, linkAbgelaufen: link?.abgelaufen ?? false });
  const fehler = (art: ConstructorParameters<typeof BerichtFehler>[0], text: string) => new BerichtFehler(art, text);
  const bApi: BerichtApi = {
    stand: async () => {
      await warte(null);
      if (bericht === 'freischaltung') throw fehler('freischaltung', TEXT_BERICHT_FREISCHALTUNG);
      if (bericht === 'fehler') throw new Error('Failed to fetch');
      return voll();
    },
    setzen: async (_id, email, ein, erneut) => {
      await warte(null);
      const a = adresseNormal(email);
      if (!ein && !a) return (s = { ...s, an: false }), voll();
      if (!a) throw fehler('adresse', TEXT_ADRESSE);
      if (ein) {
        if (!pro) throw fehler('pro', TEXT_BERICHT_PRO);
        if (!link) link = neuerLink(false);
        if (a === s.email || erneut) {
          if (s.status === 'abgemeldet' || s.status === 'beschwerde')
            throw fehler('abgemeldet', 'Diese Adresse hat die Nachweis-Mails abbestellt. Wieder anmelden kann sich nur der Empfänger selbst (Link in der letzten Mail).');
          if (s.status === 'ruecklauf' && (erneut || a !== s.email)) {
            if (s.ruecklaufN >= MAX_RUECKLAUF) throw fehler('ruecklauf', 'An diese Adresse konnte schon mehrmals nicht zugestellt werden. Bitte eine andere Adresse eintragen.');
            s = { ...s, status: 'aktiv' };
          }
        }
      }
      if (a !== s.email) s = { ...s, email: a, status: 'aktiv', ruecklaufN: 0, mails: 0, letzteMailAt: null };
      s = { ...s, an: ein, status: s.status ?? 'aktiv' };
      return voll();
    },
    antwortAn: async (_id, antwortAn) => {
      await warte(null);
      const a = adresseNormal(antwortAn);
      s = { ...s, antwortAn: a ?? 'buero@muster-hausbetreuung.example', antwortAnEigen: !!a };
      return voll();
    },
    fotos: async (ids) => warte(Object.fromEntries(ids.map((id) => [id, id === 'o1' ? 2 : 0]))),
  };
  return { api, bApi };
}

export function KundenLinkVorschau({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as CSSProperties;
  const zustand = params.get('zustand') ?? 'aktiv';
  const bericht = params.get('bericht') ?? 'aus';
  const { api, bApi } = useMemo(() => demo(zustand, bericht), [zustand, bericht]);
  return (
    <div data-theme={params.get('hell') === '1' ? 'light' : undefined}>
    <div className="app-scope" style={style}>
      <main className="app-main" style={{ maxWidth: 980, margin: '0 auto' }}>
        {params.get('teil') === 'liste' ? (
          <KundenLinksInhalt darf api={api} />
        ) : (
          <>
            <p className="small muted" style={{ marginBottom: 4 }}>← Alle Objekte</p>
            <h1 style={{ marginBottom: 0 }}>{OBJEKT.name}</h1>
            <p className="muted">{OBJEKT.address}</p>
            <p className="small muted">… Auftraggeber, Pflichtzeiten, Flächen, Standort wie bisher …</p>
            <KundenLinkKarteInhalt
              property={OBJEKT}
              betrieb="Muster Hausbetreuung GmbH"
              api={api}
              bericht={{ api: bApi, ops: params.get('einsaetze') === '0' ? [] : EINSAETZE, zone: 'Europe/Vienna' }}
            />
            <p className="small muted">… Einsatz-Historie wie bisher …</p>
          </>
        )}
      </main>
    </div>
    </div>
  );
}
