// Objekt im Detail: Stammdaten, Leistungen mit Turnus (anlegen, ändern, beenden — nie löschen), Soll/Ist dieser Monat,
// offene Mängel, letzte Einsätze. Ändern dürfen Inhaber und Verwalter (seit 12.12.2026, RLS prüft zusätzlich);
// der Auftraggeber-Link bleibt beim Inhaber.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { FormDialog, Modal, orNull, s, type FormValues } from '../../components/form';
import { neuerVersuch, versuchsFehler } from '../../lib/einmal';
import { LoadGuard, useAsync } from '../../components/ui';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { useOd } from '../context';
import { alsTurnus, heuteObjekt } from '../heute';
import { abfuhrTage, artVon, gebietVon, mitGebiet, rausstellenVon, terminEnde, umstellen, umstellungen, type Rausstellart, type TerminListe, type Umstellung } from '../abfuhrkalender';
import { tonnenTermine } from '../abfuhrPlan';
import { alsSpalten, alsTonnenleistung, festeTage, gemerktesRausstellen, istTonne, listeVon, rausstellenMerken, tageSetzen, terminVorrat, wannUmstellen } from '../festeTermine';
import { FeiertagFeld, gebietText, vorbeiText } from '../FeiertagAuswahl';
import type { Gebiet } from '../feiertage';
import { bekannteGebiete, feiertageMoeglich, gebietFuer, LEERE_WAHL, mitObjekten, type FeiertagWahl } from '../feiertagWahl';
import { linkWahl } from '../kalenderLink';
import { NaechsteTermine, TerminKalender, WannWahl } from '../TerminKalender';
import { AbfuhrEinlesen } from './AbfuhrEinlesen';
import { DayBadge, fmtDateTimeB, SollIstBadge } from '../parts';
import {
  abfuhrTagZu,
  addDays,
  CADENCE_LABELS,
  cadenceText,
  dayOf,
  firstOfMonth,
  datumsMuster,
  formatDay,
  formatTagKurz,
  INTERVALL_LABELS,
  INTERVALLE,
  isDue,
  isoDow,
  nextDue,
  parseDay,
  terminZusatz,
  todayBerlin,
  WEEKDAY_SHORT,
  type Cadence,
  type Day,
  type TurnusSpec,
} from '../turnus';
import { SERVICE_TEMPLATES, type OdProperty, type OdService, type PropertyInput, type ServiceInput } from '../types';
import type { OdData } from '../data';
import { objektGrenzeServer, objektGrenzeText } from '../grenze';
import { istGratisGrenze } from '../../lib/proStand';
import { adresseGeaendertMitPunkt, einsaetzeMitMangel, kartenpunktLeeren, nurMangel } from '../nachweisRegeln';
import { $t, $gebiet } from '../../i18n/index.ts';
import { betriebsLand, dexwareAngeboteSichtbar } from '../betrieb.ts';
import '../../i18n/de/od-pages.ts';

export function PropertyDetail() {
  const { id = '' } = useParams();
  const { data, role, base } = useOd();
  const today = todayBerlin();
  const [editing, setEditing] = useState(false);
  const [svcEdit, setSvcEdit] = useState<OdService | 'new' | null>(null);
  const [einlesen, setEinlesen] = useState(false);
  const [busy, setBusy] = useState(false);
  const state = useAsync(async () => {
    const [props, services, defects, ops, si, t] = await Promise.all([
      data.listProperties(),
      data.listServices(),
      data.listDefects(),
      data.listOperations({ from: addDays(today, -60), to: today, propertyId: id }),
      data.sollIst(id, firstOfMonth(today), today),
      data.todayOverview(today),
    ]);
    const festeTermine = await data.festeTermineMoeglich();
    const heute = t.find((x) => x.property_id === id);
    const letzte = new Map(si.map((r) => [r.service_id, r.last_done]));
    return {
      p: props.find((x) => x.id === id) ?? null,
      services: services.filter((x) => x.property_id === id),
      // was heute ansteht oder überfällig ist, je Leistung (wie auf „Heute“)
      aufgaben: new Map((heute ? heuteObjekt(heute, services, ops, today, addDays(today, -60), letzte).aufgaben : null)?.map((a) => [a.id, a])),
      defects: defects.filter((x) => x.property_id === id && x.status === 'open'),
      ops: ops.slice(0, 10),
      mitMangel: einsaetzeMitMangel(defects),
      /** Leistungen, die heute schon erledigt sind */
      heuteGetan: new Set(ops.filter((o) => !o.canceled && dayOf(o.started_at) === today).flatMap((o) => o.service_ids)),
      si: new Map(si.map((r) => [r.service_id, r])),
      status: heute?.status ?? 'none',
      festeTermine,
      /** alle Tonnen des Betriebs: zeigen, wann hier rausgestellt wird */
      tonnen: tonnenTermine(services),
    };
  }, [data, id, today]);
  const owner = role === 'owner';
  // Objekt bearbeiten, pausieren/aktivieren und Leistungen: Inhaber und Verwalter (NACHTRAG-VERWALTER-OBJEKTE-2026-12-12)
  const verwaltet = isOwnerOrAdmin(role);

  async function toggle(fn: () => Promise<void>, ask: string) {
    if (!window.confirm(ask)) return;
    setBusy(true);
    try {
      await fn();
      state.reload();
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <LoadGuard state={state}>
      {({ p, services, defects, ops, mitMangel, si, status, aufgaben, festeTermine, heuteGetan, tonnen }) =>
        !p ? (
          <div className="info-box">{$t('od.pages.PropertyDetail.objektNichtGefunden')}</div>
        ) : (
          <>
            <p className="small" style={{ marginTop: 0 }}>
              <Link to={`${base}/objekte`}>{$t('od.pages.PropertyDetail.objekte')}</Link>
            </p>
            <div className="section-head od-kopf">
              <h1 style={{ margin: 0 }}>{p.name}</h1>
              <div className="spacer" />
              {p.active ? <DayBadge status={status} /> : <span className="badge">{$t('od.pages.PropertyDetail.pausiert')}</span>}
            </div>
            <p className="muted" style={{ marginTop: -4 }}>
              {p.address || $t('od.pages.PropertyDetail.ohneAdresse')}
              {p.customer_name ? $t('od.pages.PropertyDetail.fuer', { customer_name: p.customer_name }) : ''}
            </p>
            {p.address && (p.lat == null || p.lng == null) && (
              <p className="small muted" style={{ marginTop: -6 }}>
                {$t('od.pages.PropertyDetail.nochKeinKartenpunktDie')}
              </p>
            )}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
              <Link className="btn small" to={`${base}/nachweis?objekt=${p.id}`}>
                {$t('od.pages.PropertyDetail.pdfNachweis')}
              </Link>
              <Link className="btn ghost small" to={`${base}/soll-ist?objekt=${p.id}`}>
                {$t('od.pages.PropertyDetail.sollIst')}
              </Link>
              {role !== 'worker' && dexwareAngeboteSichtbar() && (
                <Link className="btn ghost small" to={`${base}/jahresnachweis?objekt=${p.id}`} title={$t('od.pages.PropertyDetail.winterdienstAusWinterdexUnd')}>
                  {$t('od.pages.PropertyDetail.ganzjahresNachweis')}
                </Link>
              )}
              {owner && (
                <Link className="btn ghost small" to={`${base}/links?objekt=${p.id}`}>
                  {$t('od.pages.PropertyDetail.auftraggeberLink')}
                </Link>
              )}
              {verwaltet && (
                <>
                  <button className="btn ghost small" onClick={() => setEditing(true)}>
                    {$t('od.pages.PropertyDetail.objektBearbeiten')}
                  </button>
                  <button
                    className="btn ghost small"
                    disabled={busy}
                    onClick={() =>
                      void toggle(
                        async () => {
                          if (!p.active) await grenzePruefen(data, owner);
                          await mitGrenzText(data.setPropertyActive(p.id, !p.active), owner);
                        },
                        p.active ? $t('od.pages.PropertyDetail.objektPausierenEsErscheint') : $t('od.pages.PropertyDetail.objektWiederAktivieren'),
                      )
                    }
                  >
                    {p.active ? $t('od.pages.PropertyDetail.pausieren') : $t('od.pages.PropertyDetail.wiederAktivieren')}
                  </button>
                </>
              )}
            </div>

            <div className="section-head">
              <h2>{$t('od.pages.PropertyDetail.leistungenSollIst')}{monthName(today)}</h2>
              <div className="spacer" />
              {verwaltet && (
                <div className="row" style={{ gap: 8 }}>
                  {festeTermine && (
                    <button className="btn ghost small" onClick={() => setEinlesen(true)}>
                      {$t('od.pages.AbfuhrEinlesen.abfuhrkalenderEinlesen')}
                    </button>
                  )}
                  <button className="btn small" onClick={() => setSvcEdit('new')}>
                    {$t('od.pages.PropertyDetail.leistung')}
                  </button>
                </div>
              )}
            </div>
            {services.length === 0 ? (
              <div className="card empty">{$t('od.pages.PropertyDetail.nochKeineLeistungenOhne')}</div>
            ) : (
              <div className="table-wrap">
                <table className="od-ops od-mit-text">
                  <thead>
                    <tr>
                      <th>{$t('od.pages.PropertyDetail.leistung2')}</th>
                      <th>{$t('od.pages.PropertyDetail.turnus')}</th>
                      <th>{$t('od.pages.PropertyDetail.naechsterTermin')}</th>
                      <th>{$t('od.pages.PropertyDetail.sollIst')}</th>
                      {verwaltet && <th></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {[...services]
                      .sort((a, b) => Number(b.active) - Number(a.active) || a.sort - b.sort)
                      .map((sv) => {
                        const spec = alsTurnus(sv);
                        const nd = sv.active ? nextDue(spec, today) : null;
                        const r = si.get(sv.id);
                        const a = aufgaben.get(sv.id);
                        return (
                          <tr key={sv.id} className={sv.active ? undefined : 'od-ended'}>
                            <td className="wrap">
                              <b>{sv.name}</b>
                              {!sv.active && <div className="muted small">{sv.end_on ? $t('od.pages.PropertyDetail.beendetAm', { tag: formatDay(sv.end_on) }) : $t('od.pages.PropertyDetail.beendet')}</div>}
                            </td>
                            <td className="wrap muted">
                              {cadenceText(spec)}
                              {sv.active && spec.cadence === 'dates' && <div className={terminEnde({ ...spec, active: true }, today) === null ? 'small' : 'od-heute-abfuhr'}>{vorratText(spec, today)}</div>}
                            </td>
                            <td className={`muted${nd ? '' : ' od-leer'}`} data-l={$t('od.pages.PropertyDetail.naechsterTermin')}>
                              {nd ? formatDay(nd) : '—'}
                              {nd && abfuhrTagZu(spec, nd) !== nd && <div className="small">{terminZusatz(abfuhrTagZu(spec, nd), nd, istTonne(sv))}</div>}
                              {a?.art === 'open' && a.abfuhr && nd !== today && (
                                <div className="od-heute-abfuhr">{terminZusatz(a.abfuhr, today, istTonne(sv))}</div>
                              )}
                              {a?.art === 'overdue' && <div className="od-seit">{$t('od.pages.Overview.ueberfaelligSeit', { tag: formatTagKurz(a.seit ?? '') })}</div>}
                            </td>
                            <td className={r ? undefined : 'od-leer'} data-l={$t('od.pages.PropertyDetail.sollIst')}>
                              {r ? <SollIstBadge soll={r.soll} ist={r.ist} /> : '—'}
                            </td>
                            {verwaltet && (
                              <td className="od-actions">
                                {sv.active ? (
                                  <>
                                    <button className="btn ghost small" onClick={() => setSvcEdit(sv)}>
                                      {$t('od.pages.PropertyDetail.aendern')}
                                    </button>
                                    <button
                                      className="btn ghost small"
                                      disabled={busy}
                                      onClick={() =>
                                        void toggle(
                                          () => data.setServiceActive(sv.id, false),
                                          $t('od.pages.PropertyDetail.beendenAbHeuteNicht', { name: sv.name }),
                                        )
                                      }
                                    >
                                      {$t('od.pages.PropertyDetail.beenden')}
                                    </button>
                                  </>
                                ) : sv.replaced_by ? (
                                  <span className="muted small">{$t('od.pages.PropertyDetail.ersetzt')}</span>
                                ) : (
                                  <button className="btn ghost small" disabled={busy} onClick={() => void toggle(() => data.setServiceActive(sv.id, true), $t('od.pages.PropertyDetail.wiederAufnehmen2', { name: sv.name }))}>
                                    {$t('od.pages.PropertyDetail.wiederAufnehmen')}
                                  </button>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="od-two">
              <div>
                <div className="section-head">
                  <h2>{$t('od.pages.PropertyDetail.offeneMaengel')}</h2>
                  <Link className="small" to={`${base}/maengel?objekt=${p.id}`}>
                    {$t('od.pages.PropertyDetail.alle')}
                  </Link>
                </div>
                {defects.length === 0 ? (
                  <div className="card empty">{$t('od.pages.PropertyDetail.keineOffenenMaengel')}</div>
                ) : (
                  <div className="card">
                    {defects.map((d) => (
                      <div key={d.id} className="od-line">
                        <b>{d.text}</b>
                        <div className="muted small">
                          {fmtDateTimeB(d.created_at)} · {d.reporter_name ?? '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <div className="section-head">
                  <h2>{$t('od.pages.PropertyDetail.objektdaten')}</h2>
                </div>
                <div className="card od-facts">
                  <Fact k={$t('od.pages.PropertyDetail.auftraggeber')} v={p.customer_name} />
                  <Fact k={$t('od.pages.PropertyDetail.kontakt')} v={p.customer_contact} />
                  <Fact k={$t('od.pages.PropertyDetail.ansprechpartnerVorOrt')} v={p.contact_person} />
                  <Fact k={$t('od.pages.PropertyDetail.notiz')} v={p.notes} />
                </div>
              </div>
            </div>

            <div className="section-head">
              <h2>{$t('od.pages.PropertyDetail.letzteEinsaetze')}</h2>
              <Link className="small" to={`${base}/einsaetze?objekt=${p.id}`}>
                {$t('od.pages.PropertyDetail.alle')}
              </Link>
            </div>
            {ops.length === 0 ? (
              <div className="card empty">{$t('od.pages.PropertyDetail.inDenLetzten60')}</div>
            ) : (
              <div className="table-wrap">
                <table className="od-ops">
                  <tbody>
                    {ops.map((o) => (
                      <tr key={o.id} className={o.canceled ? 'od-canceled' : undefined}>
                        <td>{fmtDateTimeB(o.started_at)}</td>
                        <td className="wrap">{o.canceled ? <span className="badge red">{$t('od.pages.PropertyDetail.storniert')}</span> : o.services.map((x) => x.name).join(' · ') || $t(nurMangel(o, mitMangel) ? 'od.report.mangelGemeldet' : 'od.pages.PropertyDetail.kontrolleVorOrt')}</td>
                        <td className="muted">{o.performer_name ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {editing && <PropertyDialog property={p} onClose={() => setEditing(false)} onSaved={state.reload} />}
            {einlesen && (
              <AbfuhrEinlesen
                propertyId={p.id}
                onClose={() => setEinlesen(false)}
                onSaved={state.reload}
              />
            )}
            {svcEdit && (
              <ServiceDialog
                propertyId={p.id}
                service={typeof svcEdit === 'string' ? null : svcEdit}
                heuteErledigt={typeof svcEdit !== 'string' && heuteGetan.has(svcEdit.id)}
                // Tonnen mit festen Terminen gibt es mehrmals (Restmüll, Papier …)
                existing={services.filter((x) => x.active && x.cadence !== 'dates').map((x) => x.template_key ?? '')}
                festeTermine={festeTermine}
                tonnenImBetrieb={tonnen}
                leistungen={services}
                onClose={() => setSvcEdit(null)}
                onSaved={state.reload}
              />
            )}
          </>
        )
      }
    </LoadGuard>
  );
}

const monthName = (d: string) => new Date(`${d.slice(0, 7)}-15T12:00:00Z`).toLocaleDateString($gebiet('de-DE'), { month: 'long', timeZone: 'Europe/Berlin' });

function Fact({ k, v }: { k: string; v: string | null }) {
  return (
    <div className="od-fact">
      <span className="muted small">{k}</span>
      <span>{v || '—'}</span>
    </div>
  );
}

/**
 * Gratis-Grenze vor einem weiteren aktiven Objekt (neu anlegen oder wieder aktivieren) — wie propertyGate der App.
 * inhaber = false (Verwalter): Hinweis „Pro bucht der Inhaber des Betriebs.“ statt des Kaufwegs.
 */
async function grenzePruefen(data: OdData, inhaber: boolean, eigeneId?: string): Promise<void> {
  const [props, pro] = await Promise.all([data.listProperties(), data.proStatus()]);
  // eigene (schon beim ersten Versuch angekommene) Kennung nie mitzählen
  const text = objektGrenzeText(pro, props.filter((p) => p.active && p.id !== eigeneId).length, inhaber);
  if (text) throw new Error(text);
}

/** Lehnt der Server wegen der Gratis-Grenze ab (NACHTRAG-GRATIS-GRENZE-2026-11-25, z. B. zweiter Tab): derselbe Hinweis. */
async function mitGrenzText<T>(arbeit: Promise<T>, inhaber: boolean): Promise<T> {
  try {
    return await arbeit;
  } catch (e) {
    if (istGratisGrenze(e)) throw new Error(objektGrenzeServer(inhaber));
    throw e;
  }
}

/** Objekt anlegen/bearbeiten (Inhaber und Verwalter) */
export function PropertyDialog({ property, onClose, onSaved }: { property?: OdProperty; onClose: () => void; onSaved: () => void }) {
  const { data, role } = useOd();
  const inhaber = role === 'owner';
  // neues Objekt: Kennung EINMAL je Dialog (nicht je Speicherversuch) — Wiederholen nach verlorener Antwort legt nichts
  // doppelt an und scheitert nicht fälschlich an der Gratis-Grenze (Tagescheck WinterDex 26.11.2026, Regel 1)
  const [neuId] = useState(() => crypto.randomUUID());
  // Vergleich beim Speichern: der Stand beim Öffnen, dahinter alles, was schon hinausging, ohne dass eine Antwort kam
  const staende = useRef<PropertyInput[]>(property ? [property] : []);
  async function onSave(v: FormValues) {
    if (!property) await grenzePruefen(data, inhaber, neuId);
    const seit = staende.current.slice();
    const eingabe: PropertyInput = {
      id: property?.id,
      neu_id: property ? undefined : neuId,
      name: s(v.name),
      address: s(v.address),
      customer_name: orNull(v.customer_name),
      customer_contact: orNull(v.customer_contact),
      contact_person: orNull(v.contact_person),
      notes: orNull(v.notes),
      kartenpunkt_leeren: kartenpunktLeeren(property, s(v.address), v.kartenpunkt_neu === true),
    };
    if (property) staende.current.push(eingabe);
    await mitGrenzText(data.saveProperty(eingabe, seit), inhaber);
    onSaved();
  }
  // Adresse geändert, Objekt hat schon einen Kartenpunkt → wie in der App fragen (vorgewählt: neu bestimmen)
  const mitPunkt = property?.lat != null && property?.lng != null;
  return (
    <FormDialog
      title={property ? $t('od.pages.PropertyDetail.objektBearbeiten') : $t('od.pages.PropertyDetail.objektAnlegen')}
      submitLabel={$t('od.pages.PropertyDetail.speichern')}
      onClose={onClose}
      onSave={onSave}
      fields={[
        { key: 'name', label: $t('od.pages.PropertyDetail.name'), required: true, placeholder: $t('od.pages.PropertyDetail.zBWegLindenstrasse') },
        { key: 'address', label: $t('od.pages.PropertyDetail.adresse'), placeholder: $t('od.pages.PropertyDetail.strassePlzOrt') },
        ...(mitPunkt
          ? [
              {
                key: 'kartenpunkt_neu',
                label: $t('od.pages.PropertyDetail.kartenpunktNeuAusDer'),
                kind: 'checkbox' as const,
                hint: $t('od.pages.PropertyDetail.dieObjektdexAppSetzt'),
                showIf: (cur: FormValues) => adresseGeaendertMitPunkt(property, typeof cur.address === 'string' ? cur.address : ''),
              },
            ]
          : []),
        { key: 'customer_name', label: $t('od.pages.PropertyDetail.auftraggeberHausverwaltung') },
        { key: 'customer_contact', label: $t('od.pages.PropertyDetail.kontaktAuftraggeber'), placeholder: $t('od.pages.PropertyDetail.telefonOderEMail') },
        { key: 'contact_person', label: $t('od.pages.PropertyDetail.ansprechpartnerVorOrt') },
        { key: 'notes', label: $t('od.pages.PropertyDetail.notiz'), kind: 'textarea' },
      ]}
      initial={{
        name: property?.name ?? '',
        address: property?.address ?? '',
        ...(mitPunkt ? { kartenpunkt_neu: true } : {}),
        customer_name: property?.customer_name ?? '',
        customer_contact: property?.customer_contact ?? '',
        contact_person: property?.contact_person ?? '',
        notes: property?.notes ?? '',
      }}
    />
  );
}

/** „noch 24, letzter am 28.12.2027“ — damit auffällt, wenn der Plan ausläuft */
function vorratText(spec: TurnusSpec, heute: Day): string {
  const v = terminVorrat(spec, heute);
  return v.letzter ? $t('od.turnus.nochTermine', { n: v.n, tag: formatDay(v.letzter) }) : $t('od.turnus.keineTermineMehr');
}

/** Leistung anlegen/ändern: Vorlage, Name, Turnus mit Wochentagen/Monatstag, gilt ab — mit Vorschau der nächsten Termine. */
function ServiceDialog({
  propertyId,
  service,
  existing,
  festeTermine,
  tonnenImBetrieb,
  leistungen,
  heuteErledigt,
  onClose,
  onSaved,
}: {
  propertyId: string;
  service: OdService | null;
  /** heute schon gemacht: dann bleibt auch der heutige Termin, wie er ist */
  heuteErledigt: boolean;
  /** Die Datenbank kennt feste Termine (Abfuhrkalender) */
  festeTermine: boolean;
  /** Termine aller laufenden Tonnen des Betriebs */
  tonnenImBetrieb: TerminListe[];
  /** alle Leistungen des Objekts, auch beendete */
  leistungen: readonly OdService[];
  existing: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { data } = useOd();
  const today = todayBerlin();
  const [template, setTemplate] = useState<string>(service?.template_key ?? '');
  const [name, setName] = useState(service?.name ?? '');
  const [cadence, setCadence] = useState<Cadence>(service?.cadence ?? 'weekly');
  const [weekdays, setWeekdays] = useState<number[]>(service?.weekdays ?? [1]);
  const [monthDay, setMonthDay] = useState<number>(service?.month_day ?? 1);
  const [monthInterval, setMonthInterval] = useState<number>(service?.month_interval ?? 1);
  const alteListe = useMemo(() => listeVon(service), [service]);
  const fest = useMemo(() => festeTage(alteListe, today, heuteErledigt), [alteListe, today, heuteErledigt]);
  const [liste, setListe] = useState(alteListe);
  /** im Kalender stehen die Abfuhrtage aus dem Plan */
  const tage = useMemo(() => abfuhrTage(liste), [liste]);
  // Feiertage dieses Objekts: Eine andere Wahl gilt nur hier und wird erst mit „Speichern“ gemerkt. undefined = lädt noch
  const land = betriebsLand() ?? '';
  const [ausKonto, setAusKonto] = useState<FeiertagWahl | null | undefined>(undefined);
  useEffect(() => {
    let da = true;
    void data.feiertageLesen().then((w) => da && setAusKonto(w));
    return () => {
      da = false;
    };
  }, [data]);
  const feier = ausKonto ?? LEERE_WAHL;
  // Wahl gerade nicht ladbar: keine Auswahl anbieten
  const feiertageDa = !!ausKonto && feiertageMoeglich(land, feier);
  const [gebietNeu, setGebietNeu] = useState<Gebiet | null>(null);
  const gebietAlt = gebietFuer(feier, propertyId);
  const gebiet = gebietNeu ?? gebietAlt;
  /** Termine, bei denen der neue Tag schon vorbei wäre: Sie bleiben, das wird gesagt */
  const [vorbei, setVorbei] = useState<Umstellung[]>([]);
  // Termine aus einem Kalender-Link (App): Sieht man ihnen die Wahl nicht an, gilt die am Link vermerkte. undefined = lädt noch
  const [amLink, setAmLink] = useState<{ raus: Rausstellart | null } | null | undefined>(service?.cadence === 'dates' ? undefined : null);
  useEffect(() => {
    if (service?.cadence !== 'dates') return;
    let da = true;
    void data.kalenderLinks().then((l) => da && setAmLink(l?.length ? linkWahl(l, leistungen.map((s) => ({ ...alsTonnenleistung(s), replacedBy: s.replaced_by })), service.id) : null));
    return () => {
      da = false;
    };
  }, [data, service, leistungen]);
  // Tonne ohne Montagsabfuhr: „am Tag davor“ und „am letzten Arbeitstag davor“ sind gleich — dann gilt, was im Betrieb üblich ist
  const wannTonne = (l: TerminListe) => artVon(rausstellenVon(l, today, tonnenImBetrieb, gemerktesRausstellen(), gebietAlt));
  const tonne = istTonne({ template_key: template || null, name });
  const [tonneBeimOeffnen] = useState(tonne);
  const [wannNeu, setWann] = useState<Rausstellart | null>(null);
  const wann = wannNeu ?? (amLink ? artVon(rausstellenVon(alteListe, today, [], amLink.raus, gebietAlt)) : tonneBeimOeffnen ? wannTonne(alteListe) : artVon(rausstellenVon(alteListe, today, [], 'tag', gebietAlt)));
  const regel = mitGebiet(wann, gebiet);
  /** an den Terminen etwas geändert? Nur dann gehen sie beim Speichern mit. */
  const [termineNeu, setTermineNeu] = useState(service?.cadence !== 'dates');
  const termineSetzen = (l: TerminListe) => {
    setListe(l);
    setTermineNeu(true);
  };
  /** Andere Feiertage: nur neu rechnen, was die App gerechnet hat. Von Hand Verschobenes bleibt. */
  const gebietWaehlen = (g: Gebiet) => {
    if (g === gebiet) return;
    setGebietNeu(g);
    const u = umstellungen(liste, g, today, heuteErledigt, [gebiet, ...bekannteGebiete(feier)]);
    if (u.tage.length) termineSetzen(umstellen(liste, u.tage));
    setVorbei(u.vorbei);
  };
  const [start, setStart] = useState(formatDay(service?.start_on ?? today));
  const [notes, setNotes] = useState(service?.notes ?? '');
  const [versuch] = useState(neuerVersuch);
  // Vergleich beim Speichern: der Stand beim Öffnen, dahinter alles, was schon hinausging, ohne dass eine Antwort kam
  const staende = useRef<ServiceInput[]>(service ? [service] : []);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const startDay = parseDay(start);

  const preview = useMemo(() => {
    if (cadence === 'on_demand' || !startDay) return [];
    const spec = { cadence, weekdays, monthDay, monthInterval, startOn: startDay, endOn: null, dueDates: liste.dueDates };
    const out: string[] = [];
    const jahre = cadence === 'monthly' && monthInterval > 1;
    for (let i = 0; i < (jahre ? 800 : 400) && out.length < (jahre ? 3 : 5); i++) {
      const d = addDays(today, i);
      if (isDue(spec, d)) out.push(`${WEEKDAY_SHORT[isoDow(d)]} ${jahre ? formatDay(d) : formatTagKurz(d)}`);
    }
    return out;
  }, [cadence, weekdays, monthDay, monthInterval, startDay, today, liste]);
  const spec: TurnusSpec = { cadence, weekdays, monthDay, monthInterval, startOn: startDay ?? today, dueDates: liste.dueDates, dueUntil: liste.dueUntil };
  /** Rausstellen vor der Abfuhr: beide Tage zeigen, dann lässt es sich mit dem Plan vergleichen */
  const mitVorlauf = cadence === 'dates' && (wann !== 'tag' || liste.dueUntil.some((u, i) => u >= today && u !== liste.dueDates[i]));

  function pickTemplate(key: string) {
    setTemplate(key);
    const t = SERVICE_TEMPLATES.find((x) => x.key === key);
    if (!t) return;
    setName(t.name);
    setCadence(t.cadence);
    if (t.weekdays.length) setWeekdays(t.weekdays);
    if (t.monthDay) setMonthDay(t.monthDay);
    // Tonnen stehen meist schon am Tag vor der Abfuhr draußen; alles andere ist am Tag selbst zu tun
    if (!tage.length) setWann(key === 'bins' ? wannTonne(alteListe) : 'tag');
  }

  async function save() {
    setErr(null);
    if (!name.trim()) return setErr($t('od.pages.PropertyDetail.bitteEinenNamenEingeben'));
    if (!startDay) return setErr($t('od.pages.PropertyDetail.giltAbBitteAls', { muster: datumsMuster() }));
    if ((cadence === 'weekly' || cadence === 'biweekly') && weekdays.length === 0) return setErr($t('od.pages.PropertyDetail.bitteMindestensEinenWochentag'));
    if (cadence === 'monthly' && (monthDay < 1 || monthDay > 31)) return setErr($t('od.pages.PropertyDetail.monatstagBitteZwischen1'));
    if (cadence === 'dates' && tage.length === 0) return setErr($t('od.pages.TerminKalender.bitteTagAuswaehlen'));
    // Anderer Rhythmus: Die künftigen Abfuhrtermine wären weg — nie still
    const weg = service?.cadence === 'dates' && cadence !== 'dates' ? terminVorrat(alsTurnus(service), today).n : 0;
    if (weg && !window.confirm($t('od.pages.TerminKalender.termineFallenWeg', { name: service!.name, n: weg }))) return;
    setBusy(true);
    try {
      // Die Feiertage zuerst ins Konto: Ohne sie hielte die App die neuen Tage später für von Hand verschoben
      if (cadence === 'dates' && wann === 'arbeitstag' && gebietNeu !== null) await data.feiertageAendern((w) => mitObjekten(w, [propertyId], gebietNeu));
      const seit = staende.current.slice();
      const eingabe: ServiceInput = {
        id: service?.id,
        property_id: propertyId,
        template_key: template || null,
        name: name.trim(),
        cadence,
        weekdays: [...weekdays].sort((a, b) => a - b),
        month_day: cadence === 'monthly' ? monthDay : null,
        month_interval: cadence === 'monthly' && (monthInterval > 1 || service?.month_interval != null) ? monthInterval : undefined,
        start_on: startDay,
        notes: notes.trim() || null,
        // Termine nur mitschicken, wenn hier geändert — sonst bleibt, was inzwischen in der App dazukam. null = keine festen Termine mehr
        ...(cadence === 'dates' ? (termineNeu ? alsSpalten(liste) : {}) : service?.cadence === 'dates' ? { due_dates: null, due_until: null } : {}),
      };
      if (service) staende.current.push(eingabe);
      await data.saveService(eingabe, versuch, seit);
      if (cadence === 'dates' && tonne && termineNeu) rausstellenMerken(wann);
      // Auch wenn sich dadurch kein Termin geändert hat: Genau dann sieht man die Wahl den Terminen nicht an
      if (cadence === 'dates' && service && wannNeu !== null) await data.rausstellenNachziehen([service.id], wannNeu);
      onSaved();
      onClose();
    } catch (e) {
      setErr(versuchsFehler(e, versuch, $t('od.pages.PropertyDetail.speichern')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={service ? $t('od.pages.PropertyDetail.leistungAendern') : $t('od.pages.PropertyDetail.leistungAnlegen')} onClose={onClose}>
      {!service && (
        <div className="od-chips" style={{ marginBottom: 12 }}>
          {SERVICE_TEMPLATES.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`od-chip ${template === t.key ? 'on' : ''}`}
              disabled={existing.includes(t.key) && t.key !== 'other' && t.key !== 'special'}
              onClick={() => pickTemplate(t.key)}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      <label className="field">
        {$t('od.pages.PropertyDetail.leistung2')}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={$t('od.pages.PropertyDetail.zBTreppenhausreinigung')} maxLength={80} />
      </label>
      <div className="field">
        {$t('od.pages.PropertyDetail.wieOft')}
        <div className="od-chips">
          {(Object.keys(CADENCE_LABELS) as Cadence[]).filter((c) => c !== 'dates' || festeTermine || service?.cadence === 'dates').map((c) => (
            <button key={c} type="button" className={`od-chip ${cadence === c ? 'on' : ''}`} onClick={() => setCadence(c)}>
              {CADENCE_LABELS[c]}
            </button>
          ))}
        </div>
      </div>
      {(cadence === 'weekly' || cadence === 'biweekly') && (
        <div className="field">
          {$t('od.pages.PropertyDetail.anWelchenTagen')}
          <div className="od-chips">
            {[1, 2, 3, 4, 5, 6, 7].map((d) => (
              <button
                key={d}
                type="button"
                className={`od-chip od-day ${weekdays.includes(d) ? 'on' : ''}`}
                onClick={() => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))}
              >
                {WEEKDAY_SHORT[d]}
              </button>
            ))}
            <button type="button" className="od-chip" onClick={() => setWeekdays([1, 2, 3, 4, 5])}>
              {$t('od.pages.PropertyDetail.moFr')}
            </button>
          </div>
        </div>
      )}
      {cadence === 'monthly' && (
        <div className="field">
          {$t('od.pages.PropertyDetail.amWievielten')}
          <div className="od-chips">
            {[1, 15].map((d) => (
              <button key={d} type="button" className={`od-chip ${monthDay === d ? 'on' : ''}`} onClick={() => setMonthDay(d)}>
                {d}.
              </button>
            ))}
            <button type="button" className={`od-chip ${monthDay === 31 ? 'on' : ''}`} onClick={() => setMonthDay(31)}>
              {$t('od.pages.PropertyDetail.monatsletzter')}
            </button>
            <input
              type="number"
              min={1}
              max={31}
              value={monthDay}
              onChange={(e) => setMonthDay(Math.max(1, Math.min(31, Number(e.target.value) || 1)))}
              style={{ width: 80 }}
              aria-label={$t('od.pages.PropertyDetail.monatstag')}
            />
          </div>
        </div>
      )}
      {cadence === 'monthly' && (
        <div className="field">
          {$t('od.pages.PropertyDetail.wieOftImJahr')}
          <div className="od-chips">
            {INTERVALLE.map((n) => (
              <button key={n} type="button" className={`od-chip ${monthInterval === n ? 'on' : ''}`} onClick={() => setMonthInterval(n)}>
                {INTERVALL_LABELS[n]}
              </button>
            ))}
          </div>
        </div>
      )}
      {cadence === 'dates' && ausKonto === undefined && (
        <div className="empty">
          <span className="spinner" />
        </div>
      )}
      {cadence === 'dates' && ausKonto !== undefined && amLink !== undefined && (
        <>
          <TerminKalender
            tage={tage}
            fest={fest}
            heute={today}
            onChange={(neu) => termineSetzen(tageSetzen(liste, neu, regel, today, heuteErledigt))}
          />
          <WannWahl
            titel={$t('od.pages.TerminKalender.wannZuTun')}
            amTag={$t('od.pages.TerminKalender.amTagSelbst')}
            hinweis={$t(gebietVon(regel) ? 'od.pages.Feiertage.hinweisForm' : wann === 'arbeitstag' && feiertageDa ? 'od.pages.Feiertage.hinweisNur' : 'od.pages.TerminKalender.arbeitstageHier')}
            tonnen={tonne}
            wert={wann}
            feiertage={
              feiertageDa && (
                <>
                  <FeiertagFeld gebiete={[gebiet]} land={land} disabled={busy} onChange={gebietWaehlen} />
                  {gebietNeu !== null && gebietNeu !== feier.g && (
                    <div className="od-hinweis">{feier.g === null ? $t('od.pages.Feiertage.vorgabe') : $t('od.pages.Feiertage.nurHier', { gebiet: gebietText(feier.g) })}</div>
                  )}
                  {vorbei.length > 0 && (
                    <div className="info-box od-andere-tage" role="status">
                      {vorbei.map((x) => (
                        <p key={x.abfuhr}>{vorbeiText({ ...x, name: name.trim() })}</p>
                      ))}
                    </div>
                  )}
                </>
              )
            }
            onChange={(w) => {
              if (w === wann) return;
              setWann(w);
              setVorbei([]);
              termineSetzen(wannUmstellen(liste, mitGebiet(w, gebiet), today, heuteErledigt));
            }}
          />
          {mitVorlauf && <NaechsteTermine liste={liste} tonnen={tonne} heute={today} heuteErledigt={heuteErledigt} onChange={termineSetzen} />}
        </>
      )}
      <div className="od-preview">
        <b>{cadenceText({ cadence, weekdays, monthDay, monthInterval, startOn: startDay ?? undefined })}</b>
        {!mitVorlauf && <div className="muted small">{cadence === 'on_demand' ? $t('od.pages.PropertyDetail.nieFaelligZaehltNur') : preview.length ? $t('od.pages.PropertyDetail.naechsteTermine', { join: preview.join(', ') }) : $t('od.pages.PropertyDetail.keinTerminInSicht')}</div>}
        {cadence === 'dates' && preview.length > 0 && <div className="muted small">{vorratText(spec, today)}</div>}
      </div>
      <div className="row">
        <label className="field" style={{ flex: '1 0 132px' }}>
          {$t('od.pages.PropertyDetail.giltAb')}
          <input value={start} onChange={(e) => setStart(e.target.value)} placeholder={datumsMuster()} />
        </label>
        <label className="field" style={{ flex: 2 }}>
          {$t('od.pages.PropertyDetail.notiz')}
          <input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
      {err && <div className="error-box">{err}</div>}
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn ghost" onClick={onClose}>
          {$t('od.pages.PropertyDetail.abbrechen')}
        </button>
        <button className="btn" disabled={busy} onClick={() => void save()}>
          {busy ? $t('od.pages.PropertyDetail.speichern2') : $t('od.pages.PropertyDetail.speichern')}
        </button>
      </div>
      <p className="muted small" style={{ marginTop: 8 }}>
        {$t('od.pages.PropertyDetail.sollIstZaehltAb')}
        {service ? $t('od.pages.PropertyDetail.einGeaenderterTurnusGilt') : ''}
      </p>
    </Modal>
  );
}

