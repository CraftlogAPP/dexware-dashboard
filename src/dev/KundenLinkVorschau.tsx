// Nur Entwicklung: /vorschau?app=winterdex&seite=kunden-link[&zustand=aktiv|neu|gratis|ruht|freischaltung][&teil=liste]
// Karte „Kunden-Link“ der Objekt-Seite und die Übersicht „Kunden-Links“ mit Beispieldaten (erfundener Betrieb, kein Server,
// kein Login). Knöpfe arbeiten auf einem Zustand im Speicher (erstellen, einstellen, neu, widerrufen).
import { useMemo, type CSSProperties } from 'react';
import { APPS } from '../apps/registry';
import { KundenLinkKarteInhalt } from '../winterdex/KundenLinkKarte';
import { KundenLinksInhalt } from '../winterdex/pages/KundenLinks';
import { KundenLinkFehler, TEXT_FREISCHALTUNG, TEXT_PRO, type KundenLink, type KundenLinkApi, type KundenLinkZeile } from '../winterdex/kundenLink';

const OBJEKT = { id: 'p1', name: 'WEG Lindenweg 4', customer_contact: 'verwaltung@hv-beispiel.example' };

function demoApi(zustand: string): KundenLinkApi {
  const pro = zustand !== 'gratis' && zustand !== 'ruht';
  let link: KundenLink | null =
    zustand === 'neu' || zustand === 'gratis'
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
  return {
    pro: () => warte(pro),
    stand: async () => (pruefen(), warte(link)),
    erzeugen: async (_id, neu) => {
      pruefen();
      if (!pro) throw new KundenLinkFehler('pro', TEXT_PRO);
      if (link && !neu) return warte(link);
      link = { propertyId: 'p1', token: (neu ? 'Nn' : 'Ab') + 'q7Rt2Ws9Xy4Zb6Cd8Ef1Gh3Jk5Lm0Pp', namen: link?.namen ?? 'aus', gueltigBis: link?.gueltigBis ?? null, erstelltAt: new Date().toISOString(), abrufe: 0, zuletztAbgerufenAt: null, abgelaufen: false };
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
    liste: async () => (pruefen(), warte([...(link ? [{ ...link, objekt: OBJEKT.name, adresse: 'Lindenweg 4, 1234 Musterhausen', objektAktiv: true }] : []), ...andere])),
  };
}

export function KundenLinkVorschau({ params }: { params: URLSearchParams }) {
  const app = APPS.find((a) => a.id === 'winterdex')!;
  const style = { '--accent': app.theme.accent, '--on-accent': app.theme.onAccent, '--bg': app.theme.bg } as CSSProperties;
  const zustand = params.get('zustand') ?? 'aktiv';
  const api = useMemo(() => demoApi(zustand), [zustand]);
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
            <p className="muted">Lindenweg 4, 1234 Musterhausen</p>
            <p className="small muted">… Auftraggeber, Pflichtzeiten, Flächen, Standort wie bisher …</p>
            <KundenLinkKarteInhalt property={OBJEKT} betrieb="Muster Hausbetreuung GmbH" api={api} />
            <p className="small muted">… Einsatz-Historie wie bisher …</p>
          </>
        )}
      </main>
    </div>
    </div>
  );
}
