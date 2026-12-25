// Rechnung aus dem Leistungsnachweis (Pro, Inhaber/Verwalter) — wie in der App (RechnungScreen): Zeitraum kommt vom
// PDF-Nachweis → Positionen aus den Einsätzen vorausgefüllt → Preise/Empfänger prüfen, ggf. Material/Anfahrt dazu →
// „Rechnung erstellen“ → Druckfenster („Als PDF speichern“). Nummer, Speicherung, Pro- und Rollenprüfung macht der Server.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Check, FileDown, Lock, Receipt, Trash2 } from 'lucide-react';
import { openReportWindow, openReportWindowAfter, pdfSaveHint } from '../../lib/print';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { istGratisGrenze } from '../../lib/proStand';
import { useOd } from '../context';
import { einsaetzeMitMangel, nurMangel, vorabAngehakt } from '../nachweisRegeln';
import { einsatzInfo, hintVon } from '../rechnungDaten';
import { dochGespeichert, einmalErstellen, rechnungenImZeitraum } from '../rechnung/einmal';
import {
  anlageAus,
  ARBEITSKOSTEN_TEXT,
  ART_TEXT,
  centAlsEingabe,
  centAusText,
  dauerText,
  einrichtungMitStandard,
  geld,
  LAND,
  landOf,
  mengeAusText,
  minutenZwischen,
  OBJEKT_SCHLUESSEL,
  positionenVorschlagen,
  rechnungBauen,
  rechnungPruefen,
  schonAbgerechnet,
  tagText,
  zeitraumText,
  type AbrechnungsZeile,
  type Einrichtung,
  type Empfaenger,
  type GespeicherteRechnung,
  type LeistungInfo,
  type Modus,
  type PositionEntwurf,
  type PositionsArt,
  type PreisArt,
  type PreisListe,
  type PreisRegel,
  type RechnungZeile,
} from '../rechnung/kern';
import { rechnungHtml } from '../rechnung/vorlage';
import type { OdOperation, OdProperty, OdService } from '../types';
import { todayBerlin } from '../turnus';

interface Extra {
  key: string;
  /** Material, Anfahrt, Sonstiges, Nachlass */
  titel: string;
  text: string;
  menge: string;
  einheit: string;
  preis: string;
  art: PositionsArt;
  /** Nachlass: Betrag positiv eingeben, wird abgezogen */
  abzug?: boolean;
}
const SCHRITTE = ['Angaben prüfen', 'Nummer vergeben und speichern', 'PDF öffnen'];
const ARTEN: { art: PreisArt; label: string }[] = [
  { art: 'stunde', label: 'Stundensatz' },
  { art: 'einsatz', label: 'Je Einsatz' },
  { art: 'monat', label: 'Monatspauschale' },
  { art: 'keine', label: 'Nicht abrechnen' },
];
const preisEinheit = (art: PreisArt) => (art === 'stunde' ? 'je Stunde' : art === 'einsatz' ? 'je Einsatz' : art === 'monat' ? 'je Monat' : '');
const TAG = /^\d{4}-\d{2}-\d{2}$/;

interface Geladen {
  e: Einrichtung;
  property: OdProperty | undefined;
  services: OdService[];
  ops: OdOperation[];
  /** Einsätze, zu denen ein Mangel gemeldet ist; null = die Mängel ließen sich nicht laden */
  mitMangel: ReadonlySet<string> | null;
  liste: RechnungZeile[];
  pro: boolean | null;
}

export function RechnungSeite() {
  const { data, role, base, rechnung: api } = useOd();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const propertyId = params.get('objekt') ?? '';
  const von = params.get('von') ?? '';
  const bis = params.get('bis') ?? '';
  const gueltig = !!propertyId && TAG.test(von) && TAG.test(bis) && von <= bis;
  const zurueck = `${base}/nachweis${propertyId ? `?objekt=${propertyId}` : ''}`;

  const [g, setG] = useState<Geladen | null>(null);
  const [ladeFehler, setLadeFehler] = useState<unknown>(null);
  const [empf, setEmpf] = useState<Empfaenger>({ name: '', anschrift: '', uid: '', privat: false });
  const [preise, setPreise] = useState<PreisListe>({ objekt: { art: 'stunde', cent: 0 }, leistungen: {} });
  const [preisText, setPreisText] = useState<Record<string, string>>({});
  const [modus, setModus] = useState<Modus>('je_leistung');
  /** Selbst gesetzte oder entfernte Haken. Ohne eigene Wahl gilt vorabAngehakt, auch nach dem Neuladen. */
  const [wahl, setWahl] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [extras, setExtras] = useState<Extra[]>([]);
  const [bemerkung, setBemerkung] = useState('');
  const [zeigeEinsaetze, setZeigeEinsaetze] = useState(false);
  const [tick, setTick] = useState(0);
  /** Beim letzten Mal kam keine Antwort, die Rechnung ist aber gespeichert: ihre Kennung */
  const [dochId, setDochId] = useState<string | null>(null);
  const vorbelegt = useRef(false);

  useEffect(() => {
    if (!api || !gueltig || !isOwnerOrAdmin(role)) return;
    let alive = true;
    (async () => {
      try {
        const e = await api.einrichtung();
        if (!e.eingerichtet) {
          nav(`${base}/rechnungen/firmendaten?weiter=${encodeURIComponent(params.toString())}`, { replace: true });
          return;
        }
        const [props, services, ops, obj, liste, pro, defects] = await Promise.all([
          data.listProperties(),
          data.listServices(),
          data.listOperations({ from: von, to: bis, propertyId }),
          api.objekt(propertyId),
          api.liste(propertyId),
          data.proStatus().catch(() => null),
          data.listDefects().catch(() => null),
        ]);
        // Nur beim Öffnen: Mitten im Bearbeiten wäre die Kennung sonst weg
        const doch = !alive || vorbelegt.current ? null : await dochGespeichert(api.kennungen, propertyId, liste);
        if (doch) setDochId(doch.id); // auch wenn inzwischen neu geladen wird: Ein zweites Mal wird nicht mehr gefunden
        if (!alive) return;
        setG({ e, property: props.find((p) => p.id === propertyId), services: services.filter((s) => s.property_id === propertyId), ops, mitMangel: defects && einsaetzeMitMangel(defects), liste, pro });
        if (!vorbelegt.current) {
          vorbelegt.current = true;
          setEmpf(obj.empfaenger);
          setPreise(obj.preise?.objekt || Object.keys(obj.preise?.leistungen ?? {}).length ? obj.preise : { objekt: { art: 'stunde', cent: 0 }, leistungen: {} });
          setModus(obj.modus === 'je_einsatz' ? 'je_einsatz' : 'je_leistung');
        }
        setLadeFehler(null);
      } catch (err) {
        if (alive) setLadeFehler(err);
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, data, gueltig, role, propertyId, von, bis, tick, nav, base, params]);

  // Zurück in diesem Tab: Inzwischen kann in einem anderen Tab oder am Handy eine Rechnung entstanden sein. Nur die Liste wird
  // aufgefrischt, Getipptes bleibt stehen.
  useEffect(() => {
    if (!api || !gueltig || !isOwnerOrAdmin(role)) return;
    let alive = true;
    const zurueckImTab = () => {
      if (document.visibilityState !== 'visible') return;
      api.liste(propertyId).then(
        (liste) => alive && setG((x) => x && { ...x, liste }),
        () => {}, // ohne Netz bleibt die Liste, wie sie ist
      );
    };
    document.addEventListener('visibilitychange', zurueckImTab);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', zurueckImTab);
    };
  }, [api, gueltig, role, propertyId]);

  // ---------------------------------------------------------------- Vorschlag + Vorschau (rein rechnerisch, wie die App)
  const e = g?.e ?? null;
  const land = landOf(e?.land);
  const einr = useMemo(() => einrichtungMitStandard(e), [e]);
  const ops = useMemo(() => g?.ops ?? [], [g]);
  const storniert = ops.filter((o) => o.canceled).length;
  const mitMangel = g?.mitMangel ?? null;
  const infos = useMemo(
    () => ops.filter((o) => !o.canceled).map((o) => ({ ...einsatzInfo(o), mangel: !!mitMangel && nurMangel(o, mitMangel) })).sort((a, b) => (a.beginn < b.beginn ? -1 : 1)),
    [ops, mitMangel],
  );
  const abgerechnet = useMemo(() => schonAbgerechnet(g?.liste ?? []), [g]);
  const dochDa = g?.liste.find((r) => r.id === dochId && !r.storniert_durch);
  const schonDa = useMemo(() => rechnungenImZeitraum(g?.liste ?? [], von, bis).filter((r) => r.id !== dochId), [g, von, bis, dochId]);
  const offen = useMemo(() => infos.filter((i) => !abgerechnet.has(i.id)), [infos, abgerechnet]);
  const nichtVorab = useMemo(() => new Set(ops.filter((o) => !vorabAngehakt(o, mitMangel)).map((o) => o.id)), [ops, mitMangel]);
  const angehakt = useCallback((id: string) => wahl.get(id) ?? !nichtVorab.has(id), [wahl, nichtVorab]);
  const gewaehlt = useMemo(() => offen.filter((i) => angehakt(i.id)), [offen, angehakt]);
  const nurMangelOffen = offen.filter((i) => i.mangel && !angehakt(i.id)).length;
  const ungeprueft = mitMangel ? 0 : offen.filter((i) => nichtVorab.has(i.id) && !angehakt(i.id)).length;
  const leistungen: LeistungInfo[] = useMemo(() => (g?.services ?? []).map((x) => ({ id: x.id, name: x.name, ersetztDurch: x.replaced_by ?? null })), [g]);
  const vorschlag = useMemo(
    () => positionenVorschlagen({ einsaetze: gewaehlt, leistungen, preise, modus, rundungMin: einr.rundung_min, von, bis }),
    [gewaehlt, leistungen, preise, modus, einr.rundung_min, von, bis],
  );
  const extraPositionen: PositionEntwurf[] = useMemo(
    () =>
      extras
        .map((x) => ({ x, menge: mengeAusText(x.menge), cent: centAusText(x.preis) }))
        .filter(({ x, menge, cent }) => x.text.trim() && menge != null && cent != null)
        .map(({ x, menge, cent }) => ({
          text: x.text.trim(),
          detail: '',
          menge: menge!,
          einheit: x.einheit.trim() || 'pauschal',
          einzelpreis_cent: x.abzug ? -cent! : cent!,
          art: x.art,
        })),
    [extras],
  );
  const extrasUnvollstaendig = extras.length - extraPositionen.length;
  const positionen = useMemo(() => [...vorschlag.positionen, ...extraPositionen], [vorschlag.positionen, extraPositionen]);
  const daten = useMemo(
    () =>
      rechnungBauen({
        land,
        einrichtung: einr,
        empfaenger: empf,
        objekt: { name: g?.property?.name ?? '', anschrift: g?.property?.address ?? '' },
        positionen,
        von,
        bis,
        datum: todayBerlin(),
        nummer: '',
        bemerkung,
        anlage: anlageAus(infos, vorschlag.einsatzIds, einr.rundung_min),
      }),
    [land, einr, empf, g, positionen, von, bis, bemerkung, infos, vorschlag.einsatzIds],
  );
  const pruefung = useMemo(() => rechnungPruefen(daten), [daten]);
  const firmendatenFehlen = pruefung.fehler.some((f) => /Firmen|deines Betriebs|Steuernummer|MWST-Nummer|UID-Nummer|IBAN/.test(f));

  // ---------------------------------------------------------------- Preise ändern
  const nameVon = (id: string) => g?.services.find((x) => x.id === id)?.name ?? '';
  const setzeRegel = (z: AbrechnungsZeile, regel: PreisRegel | null) => {
    setPreise((p) => {
      if (z.schluessel === OBJEKT_SCHLUESSEL) return { ...p, objekt: regel ?? { art: 'stunde', cent: 0 } };
      const l = { ...p.leistungen };
      // „wie Objekt“: auch Einträge der Vorgängerin/gleichnamigen Leistung entfernen (sonst greift deren Preis weiter)
      const n = z.name.trim().toLowerCase();
      for (const k of Object.keys(l)) if (k === z.schluessel || nameVon(k).trim().toLowerCase() === n) delete l[k];
      if (regel) l[z.schluessel] = regel;
      return { ...p, leistungen: l };
    });
  };
  const preisAendern = (z: AbrechnungsZeile, text: string) => {
    setPreisText((t) => ({ ...t, [z.schluessel]: text }));
    const cent = centAusText(text);
    if (cent != null) setzeRegel(z, { art: z.regel.art, cent });
  };
  const extraNeu = (x: Omit<Extra, 'key'>) => setExtras((l) => [...l, { ...x, key: `${Date.now()}-${l.length}` }]);
  const extraAendern = (key: string, teil: Partial<Extra>) => setExtras((l) => l.map((y) => (y.key === key ? { ...y, ...teil } : y)));

  // ---------------------------------------------------------------- Erstellen
  const [fragen, setFragen] = useState(false);
  const [schritt, setSchritt] = useState(-1);
  const [fehler, setFehler] = useState<{ text: string; abo?: boolean } | null>(null);
  const [fertig, setFertig] = useState<GespeicherteRechnung | null>(null);
  const [blockiert, setBlockiert] = useState(false);
  const busy = useRef(false);

  async function erstellen() {
    if (!api || busy.current) return;
    busy.current = true;
    setFragen(false);
    setFehler(null);
    setBlockiert(false);
    setSchritt(0);
    const box: { r: GespeicherteRechnung | null } = { r: null };
    const bauen = async () => {
      // Empfänger + Preise fürs nächste Mal merken (scheitert das, geht die Rechnung trotzdem)
      await api.objektSpeichern(propertyId, empf, preise, modus).catch(() => {});
      setSchritt(1);
      const anfrage = { property_id: propertyId, leistung_von: von, leistung_bis: bis, empfaenger: empf, positionen, einsatz_ids: vorschlag.einsatzIds, bemerkung };
      box.r = await einmalErstellen(api, anfrage, daten, api.kennungen, () => crypto.randomUUID());
      setSchritt(2);
      return rechnungHtml(box.r.daten, { pruefcode: box.r.pruefcode });
    };
    try {
      // Druckfenster sofort im Klick öffnen (sonst blockt der Browser es), die Rechnung kommt nach
      const fenster = await openReportWindowAfter(bauen);
      if (!fenster) {
        await bauen();
        setBlockiert(true);
      }
      setFertig(box.r);
    } catch (err) {
      if (box.r) {
        setFertig(box.r); // gespeichert — nur das Fenster ging nicht
        setBlockiert(true);
      } else {
        const h = hintVon(err);
        const text = err instanceof Error ? err.message : String(err);
        if (istGratisGrenze(err)) setFehler({ text: 'Rechnungen erstellen gehört zu ObjektDex Pro.', abo: true });
        else if (h === 'rechnung_einrichtung') nav(`${base}/rechnungen/firmendaten?weiter=${encodeURIComponent(params.toString())}`);
        else {
          setFehler({ text: h === 'rechnung_doppelt' ? `Schon abgerechnet: ${text}` : text });
          if (h === 'rechnung_doppelt' || h === 'rechnung_schon' || h === 'rechnung_eingabe') setTick((t) => t + 1);
        }
      }
    } finally {
      busy.current = false;
      setSchritt(-1);
    }
  }

  // ---------------------------------------------------------------- Anzeige
  if (!isOwnerOrAdmin(role)) return <div className="info-box">Rechnungen erstellen nur Inhaber und Verwalter des Betriebs.</div>;
  if (!api) return <div className="info-box">Rechnungen sind hier nicht verfügbar.</div>;
  if (!gueltig) {
    return (
      <div className="info-box">
        Rechnungen entstehen aus dem PDF-Nachweis: Objekt und Zeitraum wählen, dann „Als Rechnung abrechnen“. <Link to={zurueck}>Zum PDF-Nachweis</Link>
      </div>
    );
  }
  if (ladeFehler && !g) {
    const h = hintVon(ladeFehler);
    return (
      <div className={h === 'rechnung_rolle' || h === 'rechnung_fehlt' ? 'info-box' : 'error-box'}>
        {ladeFehler instanceof Error ? ladeFehler.message : String(ladeFehler)}{' '}
        {h !== 'rechnung_rolle' && h !== 'rechnung_fehlt' && (
          <button className="btn ghost small" onClick={() => setTick((t) => t + 1)}>
            Erneut versuchen
          </button>
        )}
      </div>
    );
  }
  if (!g || !e) {
    return (
      <div className="empty">
        <span className="spinner" />
      </div>
    );
  }

  if (fertig) {
    const d = fertig.daten;
    return (
      <div className="od-re-fertig">
        <div className="od-re-haken" aria-hidden>
          <Check size={40} />
        </div>
        <h1>Rechnung {fertig.nummer} ist erstellt</h1>
        <div className="od-re-betrag">{geld(d.summen.brutto_cent, d.waehrung)}</div>
        <p className="muted">
          an {d.empfaenger.name}
          {d.zahlungsziel_tage > 0 ? ` · zahlbar bis ${tagText(d.faellig_am)}` : ''}
        </p>
        {blockiert && <div className="info-box">Der Browser hat das Druckfenster blockiert — die Rechnung ist trotzdem gespeichert. Hier öffnen:</div>}
        <div className="od-re-knoepfe">
          <button
            className="btn"
            onClick={() => {
              if (!openReportWindow(rechnungHtml(d, { pruefcode: fertig.pruefcode }))) setBlockiert(true);
            }}
          >
            <FileDown className="i" aria-hidden /> PDF öffnen
          </button>
          <Link className="btn ghost" to={`${base}/rechnungen?objekt=${propertyId}`}>
            Alle Rechnungen
          </Link>
          <Link className="btn ghost" to={zurueck}>
            Fertig
          </Link>
        </div>
        <p className="small muted">{pdfSaveHint()}</p>
        <p className="small muted">Gespeichert und jederzeit unter „Rechnungen“ abrufbar. Bitte vor dem Versand prüfen. Keine Steuerberatung.</p>
      </div>
    );
  }

  const w = daten.waehrung;
  const regeln = LAND[land];
  // DE § 35a: Positionen als Arbeitskosten oder Material/Sonstiges kennzeichnen (Firmendaten: „Ausweisen“)
  const kennzeichnen = land === 'DE' && einr.arbeitskosten;
  const kannErstellen = pruefung.fehler.length === 0 && extrasUnvollstaendig === 0 && schritt < 0 && positionen.length > 0;
  const proNein = g.pro === false;

  return (
    <>
      <h1>Rechnung · {g.property?.name ?? 'Objekt'}</h1>
      <p className="muted" style={{ marginTop: -6 }}>
        Leistungszeitraum {zeitraumText(von, bis)} · <Link to={zurueck}>Zeitraum ändern</Link> · <Link to={`${base}/rechnungen?objekt=${propertyId}`}>Erstellte Rechnungen</Link>
      </p>
      {!api.speichertEcht && <div className="info-box">Beispieldaten: Du siehst eine Vorschau. Gespeichert wird nichts.</div>}
      {dochDa && (
        <div className="info-box">
          Trotz Abbruch gespeichert: Rechnung {dochDa.nummer} vom {tagText(dochDa.datum)} über {geld(dochDa.brutto_cent, dochDa.waehrung)}, Leistungszeitraum{' '}
          {zeitraumText(dochDa.leistung_von, dochDa.leistung_bis)}. <Link to={`${base}/rechnungen?objekt=${propertyId}`}>Ansehen</Link>
        </div>
      )}
      {schonDa.length > 0 && (
        <div className="info-box">
          {schonDa.length === 1
            ? `Für diesen Zeitraum gibt es schon die Rechnung ${schonDa[0].nummer} vom ${tagText(schonDa[0].datum)} über ${geld(schonDa[0].brutto_cent, schonDa[0].waehrung)}.`
            : `Für diesen Zeitraum gibt es schon ${schonDa.length} Rechnungen: ${schonDa.slice(0, 3).map((r) => r.nummer).join(', ')}${schonDa.length > 3 ? ' …' : ''}.`}{' '}
          <Link to={`${base}/rechnungen?objekt=${propertyId}`}>Ansehen</Link>
        </div>
      )}
      {api.speichertEcht && proNein && (
        <div className="info-box">
          Rechnungen erstellen gehört zu ObjektDex Pro — die Vorschau kannst du dir schon ansehen. <Link to={`${base}/abo`}>Zu Pro</Link>
        </div>
      )}

      <div className="od-re-raster">
        <div>
          {/* ---------------- Empfänger */}
          <section className="card od-re-karte">
            <h2>Rechnung an</h2>
            <label className="field">
              Name
              <input value={empf.name} onChange={(ev) => setEmpf((x) => ({ ...x, name: ev.target.value }))} placeholder="z. B. Hausverwaltung Sonnig GmbH" maxLength={160} />
            </label>
            <label className="field">
              Anschrift (Straße, PLZ Ort)
              <textarea
                value={empf.anschrift}
                onChange={(ev) => setEmpf((x) => ({ ...x, anschrift: ev.target.value }))}
                placeholder={'Marienplatz 1\n80331 München'}
                rows={3}
                maxLength={300}
              />
              <span className="field-hint">{g.property?.customer_contact ? `Kontakt laut Objekt: ${g.property.customer_contact}` : 'Wird für dieses Objekt gemerkt.'}</span>
            </label>
            {land === 'DE' && (
              <>
                <div className="od-chips">
                  <button type="button" className={`od-chip ${!empf.privat ? 'on' : ''}`} onClick={() => setEmpf((x) => ({ ...x, privat: false }))}>
                    Unternehmen
                  </button>
                  <button type="button" className={`od-chip ${empf.privat ? 'on' : ''}`} onClick={() => setEmpf((x) => ({ ...x, privat: true }))}>
                    Privatperson / WEG ohne Unternehmereigenschaft
                  </button>
                </div>
                {empf.privat && !einr.kleinunternehmer && (
                  <p className="small muted">Auf die Rechnung kommt der Hinweis zur zweijährigen Aufbewahrungspflicht des Empfängers (§ 14b UStG).</p>
                )}
              </>
            )}
            <label className="field">
              {regeln.uidLabel} des Empfängers (optional)
              <input value={empf.uid} onChange={(ev) => setEmpf((x) => ({ ...x, uid: ev.target.value }))} maxLength={40} placeholder="nur bei Firmenkunden, wenn gewünscht" />
            </label>
          </section>

          {/* ---------------- Preise */}
          <section className="card od-re-karte">
            <h2>Preise</h2>
            {vorschlag.zeilen.map((z) => {
              const istObjekt = z.schluessel === OBJEKT_SCHLUESSEL;
              const wieObjekt = !istObjekt && !z.eigene;
              const text = preisText[z.schluessel] ?? (z.regel.cent > 0 ? centAlsEingabe(z.regel.cent) : '');
              const textFalsch = !!text.trim() && centAusText(text) == null;
              return (
                <div key={z.schluessel} className="od-line">
                  <b>{istObjekt ? 'Objekt' : z.name}</b>
                  <div className="small muted">
                    {istObjekt
                      ? 'Gilt für alle Leistungen ohne eigenen Preis (und Kontrollen ohne Leistung)'
                      : `${z.einsaetze} ${z.einsaetze === 1 ? 'Einsatz' : 'Einsätze'}${z.minuten ? ` · ${dauerText(z.minuten)}` : ''}`}
                  </div>
                  <div className="od-chips">
                    {!istObjekt && (
                      <button type="button" className={`od-chip ${wieObjekt ? 'on' : ''}`} onClick={() => setzeRegel(z, null)}>
                        Wie Objekt
                      </button>
                    )}
                    {ARTEN.map((a) => (
                      <button
                        key={a.art}
                        type="button"
                        className={`od-chip ${!wieObjekt && z.regel.art === a.art ? 'on' : ''}`}
                        onClick={() => setzeRegel(z, { art: a.art, cent: wieObjekt ? 0 : z.regel.cent })}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  {!wieObjekt && z.regel.art !== 'keine' && (
                    <label className="field od-re-preis">
                      Preis {preisEinheit(z.regel.art)} (netto, {w === 'CHF' ? 'CHF' : '€'})
                      <input value={text} onChange={(ev) => preisAendern(z, ev.target.value)} inputMode="decimal" placeholder="0,00" maxLength={12} aria-invalid={textFalsch} />
                    </label>
                  )}
                  {textFalsch && <div className="error-box">Betrag prüfen, z. B. 38,50</div>}
                </div>
              );
            })}
            <div className="od-chips" style={{ marginTop: 14 }}>
              <button type="button" className={`od-chip ${modus === 'je_leistung' ? 'on' : ''}`} onClick={() => setModus('je_leistung')}>
                Je Leistung zusammengefasst
              </button>
              <button type="button" className={`od-chip ${modus === 'je_einsatz' ? 'on' : ''}`} onClick={() => setModus('je_einsatz')}>
                Je Einsatz einzeln
              </button>
            </div>
          </section>

          {/* ---------------- Einsätze */}
          <section className="card od-re-karte">
            <h2>Einsätze im Zeitraum</h2>
            <p className="small muted" style={{ marginTop: 0 }}>
              {vorschlag.einsatzIds.length} von {infos.length - nurMangelOffen} {infos.length - nurMangelOffen === 1 ? 'Einsatz' : 'Einsätzen'} abgerechnet — sie kommen als Anlage „Leistungsnachweis“ in dasselbe PDF.{' '}
              {infos.length > 0 && (
                <button type="button" className="btn ghost small" onClick={() => setZeigeEinsaetze((x) => !x)}>
                  {zeigeEinsaetze ? 'Ausblenden' : 'Prüfen und abwählen'}
                </button>
              )}
            </p>
            {zeigeEinsaetze && (
              <div className="od-re-einsaetze">
                {infos.map((i) => {
                  const schon = abgerechnet.get(i.id);
                  const an = !schon && angehakt(i.id);
                  const min = minutenZwischen(i.beginn, i.ende);
                  return (
                    <label key={i.id} className={`od-re-einsatz${an ? '' : ' aus'}`}>
                      {schon ? (
                        <Lock size={16} aria-label="schon abgerechnet" />
                      ) : (
                        <input
                          type="checkbox"
                          checked={an}
                          onChange={() => setWahl((m) => new Map(m).set(i.id, !an))}
                        />
                      )}
                      <span>
                        <b>
                          {tagText(i.tag)} · {i.von}
                          {i.bis && i.bis !== i.von ? `–${i.bis}` : ''} · {min ? dauerText(min) : '–'}
                        </b>
                        <span className="small muted">
                          {' '}
                          {schon ? `schon in Rechnung ${schon}` : i.leistungen.map((l) => l.name).join(', ') || (i.mangel ? 'Mangel gemeldet' : mitMangel ? 'Kontrolle vor Ort' : 'Ohne Leistung')}
                          {i.person ? ` · ${i.person}` : ''}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
            {infos.length === 0 && <p className="small muted">Keine Einsätze in diesem Zeitraum.</p>}
            {nurMangelOffen > 0 && (
              <p className="small muted">
                {nurMangelOffen === 1 ? '1 Eintrag meldet nur einen Mangel und wird nicht abgerechnet.' : `${nurMangelOffen} Einträge melden nur einen Mangel und werden nicht abgerechnet.`}{' '}
                {zeigeEinsaetze ? 'Zum Abrechnen oben anhaken.' : 'Zum Abrechnen oben auf „Prüfen und abwählen“ klicken und anhaken.'}
              </p>
            )}
            {ungeprueft > 0 && (
              <div className="info-box">
                Die gemeldeten Mängel ließen sich nicht laden. {ungeprueft === 1 ? 'Ein Eintrag ohne Leistung ist' : `${ungeprueft} Einträge ohne Leistung sind`} deshalb nicht angehakt.{' '}
                {zeigeEinsaetze ? 'Bitte oben prüfen oder neu laden.' : 'Bitte oben auf „Prüfen und abwählen“ klicken oder neu laden.'}{' '}
                <button type="button" className="btn ghost small" onClick={() => setTick((t) => t + 1)}>
                  Neu laden
                </button>
              </div>
            )}
            {storniert > 0 && (
              <p className="small muted">
                {storniert} {storniert === 1 ? 'stornierter Einsatz wird' : 'stornierte Einsätze werden'} nie abgerechnet.
              </p>
            )}
            {abgerechnet.size > 0 && offen.length < infos.length && (
              <p className="small muted">Schon abgerechnete Einsätze sind gesperrt (keine Doppelabrechnung). Nach einem Storno sind sie wieder frei.</p>
            )}
          </section>

          <section className="card od-re-karte">
            <label className="field" style={{ marginBottom: 0 }}>
              Bemerkung auf der Rechnung (optional)
              <textarea value={bemerkung} onChange={(ev) => setBemerkung(ev.target.value)} rows={2} maxLength={1000} placeholder="z. B. Vertrags- oder Bestellnummer" />
            </label>
          </section>
        </div>

        <div>
          {/* ---------------- Positionen + Summe */}
          <section className="card od-re-karte od-re-kleben">
            <h2>Positionen ({daten.positionen.length})</h2>
            {daten.positionen.length === 0 && <p className="small muted">Noch keine Position — Preise links eintragen oder unten eine Position hinzufügen.</p>}
            {daten.positionen.map((p, i) => (
              <div key={i} className="od-re-pos">
                <div>
                  <b>{p.text}</b>
                  <div className="small muted">
                    {String(p.menge).replace('.', ',')} {p.einheit} × {geld(p.einzelpreis_cent, w)}
                    {kennzeichnen ? ` · ${ART_TEXT[p.art]}` : ''}
                  </div>
                  {p.detail && <div className="small muted">{p.detail}</div>}
                </div>
                <b className={p.einzelpreis_cent === 0 ? 'od-re-null' : ''}>{geld(p.betrag_cent, w)}</b>
              </div>
            ))}

            {extras.map((x) => (
              <div key={x.key} className="od-re-extra">
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <b>{x.titel}</b>
                  <button type="button" className="btn ghost small od-danger" onClick={() => setExtras((l) => l.filter((y) => y.key !== x.key))} aria-label="Position entfernen">
                    <Trash2 className="i" aria-hidden />
                  </button>
                </div>
                <label className="field">
                  Bezeichnung
                  <input value={x.text} onChange={(ev) => extraAendern(x.key, { text: ev.target.value })} maxLength={300} />
                </label>
                <div className="od-re-dreier">
                  <label className="field">
                    Menge
                    <input value={x.menge} onChange={(ev) => extraAendern(x.key, { menge: ev.target.value })} inputMode="decimal" maxLength={8} />
                  </label>
                  <label className="field">
                    Einheit
                    <input value={x.einheit} onChange={(ev) => extraAendern(x.key, { einheit: ev.target.value })} maxLength={20} />
                  </label>
                  <label className="field">
                    {x.abzug ? 'Abzug netto' : 'Einzelpreis netto'}
                    <input value={x.preis} onChange={(ev) => extraAendern(x.key, { preis: ev.target.value })} inputMode="decimal" placeholder="0,00" maxLength={12} />
                  </label>
                </div>
                {kennzeichnen && (
                  <div className="od-chips">
                    {(['arbeit', 'material'] as const).map((a) => (
                      <button key={a} type="button" className={`od-chip ${x.art === a ? 'on' : ''}`} onClick={() => extraAendern(x.key, { art: a })}>
                        {ART_TEXT[a]}
                      </button>
                    ))}
                  </div>
                )}
                {x.text.trim() && (mengeAusText(x.menge) == null || centAusText(x.preis) == null) && (
                  <div className="error-box">Menge (z. B. 2 oder 1,5) und Preis (z. B. 12,95) prüfen.</div>
                )}
              </div>
            ))}
            <div className="od-chips">
              <button type="button" className="od-chip" onClick={() => extraNeu({ titel: 'Material', text: '', menge: '1', einheit: 'Stück', preis: '', art: 'material' })}>
                + Material
              </button>
              <button type="button" className="od-chip" onClick={() => extraNeu({ titel: 'Anfahrt', text: 'Anfahrtspauschale', menge: '1', einheit: 'pauschal', preis: '', art: 'arbeit' })}>
                + Anfahrt
              </button>
              <button type="button" className="od-chip" onClick={() => extraNeu({ titel: 'Sonstiges', text: '', menge: '1', einheit: 'pauschal', preis: '', art: 'material' })}>
                + Sonstiges
              </button>
              <button type="button" className="od-chip" onClick={() => extraNeu({ titel: 'Nachlass', text: 'Nachlass', menge: '1', einheit: 'pauschal', preis: '', art: 'arbeit', abzug: true })}>
                − Nachlass
              </button>
            </div>

            <div className="od-re-summe">
              {!daten.kleinunternehmer && (
                <>
                  <div>
                    <span>Nettobetrag</span>
                    <span>{geld(daten.summen.netto_cent, w)}</span>
                  </div>
                  <div>
                    <span>
                      zzgl. {String(daten.steuersatz_bp / 100).replace('.', ',')} % {regeln.steuerKurz}
                    </span>
                    <span>{geld(daten.summen.steuer_cent, w)}</span>
                  </div>
                </>
              )}
              <div className="gross">
                <span>{daten.kleinunternehmer ? 'Rechnungsbetrag' : 'Rechnungsbetrag (brutto)'}</span>
                <span>{geld(daten.summen.brutto_cent, w)}</span>
              </div>
              {daten.arbeitskosten_cent != null && (
                <div className="od-re-darin">
                  <span>{ARBEITSKOSTEN_TEXT}:</span>
                  <span>{geld(daten.arbeitskosten_cent, w)}</span>
                </div>
              )}
              {daten.kleinunternehmer && regeln.kleinText && <div className="small muted">{regeln.kleinText}</div>}
            </div>

            {pruefung.fehler.map((f) => (
              <div key={f} className="error-box">
                {f}
              </div>
            ))}
            {extrasUnvollstaendig > 0 && <div className="error-box">Eine hinzugefügte Position ist unvollständig (Bezeichnung, Menge, Preis).</div>}
            {firmendatenFehlen && (
              <p className="small">
                <Link to={`${base}/rechnungen/firmendaten?weiter=${encodeURIComponent(params.toString())}`}>Firmendaten ergänzen</Link>
              </p>
            )}
            {vorschlag.ohnePreis.length > 0 && <div className="od-re-warn">Noch ohne Preis: {vorschlag.ohnePreis.join(', ')} — links unter „Preise“ eintragen.</div>}
            {vorschlag.kurz.length > 0 && <div className="od-re-warn">Sehr kurze Einsätze (unter 5 Min.): {vorschlag.kurz.join('; ')} — bitte prüfen.</div>}
            {pruefung.hinweise
              .filter((h) => !/keinen Preis/.test(h))
              .map((h) => (
                <div key={h} className="od-re-warn">
                  {h}
                </div>
              ))}
            {fehler && (
              <div className="error-box">
                {fehler.text} {fehler.abo && <Link to={`${base}/abo`}>Zu Pro</Link>}
              </div>
            )}
            <p className="small muted">Bitte vor dem Versand prüfen. Keine Steuerberatung.</p>

            <div className="od-re-knoepfe">
              <button
                type="button"
                className="btn ghost"
                disabled={positionen.length === 0}
                onClick={() => {
                  if (!openReportWindow(rechnungHtml(daten, { vorschau: true }))) setFehler({ text: 'Der Browser hat das Vorschau-Fenster blockiert. Bitte Pop-ups für diese Seite erlauben.' });
                }}
              >
                Vorschau ansehen
              </button>
              {api.speichertEcht && (
                <button
                  type="button"
                  className="btn"
                  disabled={!kannErstellen}
                  onClick={() => (proNein ? setFehler({ text: 'Rechnungen erstellen gehört zu ObjektDex Pro.', abo: true }) : setFragen(true))}
                >
                  <Receipt className="i" aria-hidden /> Rechnung erstellen
                </button>
              )}
            </div>
            {api.speichertEcht && (
              <p className="small muted">
                {kannErstellen ? `${geld(daten.summen.brutto_cent, w)} · Nr. ${e.naechste_nummer}` : positionen.length === 0 ? 'Erst eine Position mit Preis anlegen.' : 'Erst die rot markierten Punkte ergänzen.'}
              </p>
            )}
          </section>
        </div>
      </div>

      {fragen && (
        <div className="modal-backdrop" onMouseDown={(ev) => ev.target === ev.currentTarget && setFragen(false)}>
          <div className="modal-card" role="dialog" aria-modal="true" aria-labelledby="od-re-frage">
            <h2 id="od-re-frage">Rechnung erstellen?</h2>
            <p>
              Die Rechnung über <b>{geld(daten.summen.brutto_cent, w)}</b> bekommt die Nummer <b>{e.naechste_nummer}</b> und ist danach unveränderlich — korrigieren geht nur per
              Storno.
            </p>
            <p className="small muted">Danach öffnet sich das Druckfenster. {pdfSaveHint()}</p>
            <div className="od-re-knoepfe">
              <button type="button" className="btn" autoFocus onClick={() => void erstellen()}>
                Ja, Rechnung erstellen
              </button>
              <button type="button" className="btn ghost" onClick={() => setFragen(false)}>
                Abbrechen
              </button>
            </div>
          </div>
        </div>
      )}

      {schritt >= 0 && (
        <div className="modal-backdrop">
          <div className="modal-card" role="status" aria-live="polite">
            <h2>Rechnung wird erstellt …</h2>
            <div className="od-progress" style={{ margin: '12px 0' }}>
              <span style={{ width: `${Math.round(((schritt + 0.5) / SCHRITTE.length) * 100)}%` }} />
            </div>
            {SCHRITTE.map((t, i) => (
              <div key={t} className={`od-re-schritt${i < schritt ? ' ok' : i === schritt ? ' jetzt' : ''}`}>
                {i < schritt ? <Check size={16} aria-hidden /> : <span className="punkt" aria-hidden />} {t}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
