import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownUp, FileDown, FileUp } from 'lucide-react';
import { useAppAuth } from '../../auth/AppAuthContext';
import {
  fetchOperationMeta,
  fetchProperties,
  type OpMeta,
} from '../api';
import { LoadGuard, StatusBadge, useAsync } from '../../components/ui';
import { fmtDateTime, todayLocalISO } from '../../lib/format';
import { ExcelButton } from '../../components/ExcelButton';
import { ExportNotice } from '../../lib/xlsx';
import { saveSheets } from '../exportActions';
import { propertySheets, exportZone } from '../exportLists';
import { lastOpByProperty } from '../labels';
import { PropertyDialog } from '../dialogs';
import { Modal } from '../../components/form';
import { useOrg } from '../../components/OrgContext';
import { FREE_PROPERTIES, PRO_HOW, PRO_MAILTO, PRO_UNKLAR, ProUnklarError, orgProFuerGrenze } from '../pro';
import type { DutyTimes, Property } from '../types';
import { TourReihenfolge } from '../GratisHinweise';
import { aufGratisAenderung } from '../gratisLage';
import { hatTourSpalte } from '../tour';
import { erstellePlanHtml } from '../akteDaten';
import { isOwnerOrAdmin } from '../../lib/orgApi';
import { openReportWindowAfter } from '../../lib/print';
import { $t, $tj } from '../../i18n/index.ts';
import '../../i18n/de/wd-pages.ts';

interface Data {
  properties: Property[];
  lastByProp: Map<string, OpMeta>;
}

export function Properties() {
  const { client } = useAppAuth();
  // Objekte anlegen/ändern darf am Server nur der Inhaber (property_insert/update) — sonst kämen nur Fehlermeldungen.
  const owner = useOrg().data?.role === 'owner';
  const [editing, setEditing] = useState<Property | 'new' | null>(null);
  const [gate, setGate] = useState<false | 'grenze' | 'unklar'>(false);
  const [tour, setTour] = useState(false);

  const state = useAsync<Data>(async () => {
    const [properties, meta] = await Promise.all([
      fetchProperties(client),
      fetchOperationMeta(client),
    ]);
    return { properties, lastByProp: lastOpByProperty(meta) };
  }, [client]);
  // Nach „Objekte wählen“ (Gratis nach Ablauf von Pro) sind Objekte stillgelegt → Liste auffrischen
  useEffect(() => aufGratisAenderung(state.refresh), [state.refresh]);
  // „Reihenfolge ändern“ nur, wenn die Datenbank die Spalte schon kennt (sonst gar nicht anbieten) und es etwas zu sortieren gibt
  const props = state.data?.properties ?? [];
  const tourMoeglich = owner && hatTourSpalte(props) && props.filter((p) => p.active).length >= 2;

  // Ohne Objekte gibt es keine Objektliste auszugeben. Der Plan bleibt: Er nennt auch die Strecken (Betriebe, die nur Straßen fahren)
  const leer = state.data?.properties.length === 0;

  const { data: org } = useOrg();
  /** Objektliste als Excel — frisch geladen, damit gerade Angelegtes dabei ist. */
  async function exportExcel() {
    if (!org) throw new Error($t('wd.pages.Properties.betriebNichtGeladen'));
    const properties = await fetchProperties(client);
    if (properties.length === 0) throw new ExportNotice($t('wd.pages.Properties.nochKeineObjekteAngelegt'));
    await saveSheets(`WinterDex_Objekte_${todayLocalISO()}`, $t('wd.pages.Properties.winterdexObjektliste'), propertySheets(org.org, properties), exportZone(org.org));
  }

  async function neuesObjekt() {
    // Gratis: 2 aktive Objekte (wie in der App); Pro laut Server. Unklar → letzter sicherer Stand,
    // sonst Hinweis „gleich nochmal“ (nicht mehr „im Zweifel erlaubt“). Der Dialog prüft beim Speichern erneut.
    const count = (state.data?.properties ?? []).filter((p) => p.active).length;
    if (count >= FREE_PROPERTIES) {
      const pro = await orgProFuerGrenze(client).catch((e) => (e instanceof ProUnklarError ? null : Promise.reject(e)));
      if (pro === null) return setGate('unklar');
      if (!pro) return setGate('grenze');
    }
    setEditing('new');
  }

  // Winterdienst-Plan (PDF): was hinterlegt ist, Stand heute — Inhaber und Verwalter (Team-Namen liest der Server nur für sie)
  const [planBusy, setPlanBusy] = useState(false);
  const [planFehler, setPlanFehler] = useState<string | null>(null);
  async function planErstellen() {
    if (!org) return;
    setPlanBusy(true);
    setPlanFehler(null);
    try {
      const ok = await openReportWindowAfter(() => erstellePlanHtml(client, org.org));
      if (!ok) setPlanFehler($t('wd.pages.Properties.derBrowserHatDas'));
    } catch (e) {
      setPlanFehler(e instanceof Error ? e.message : String(e));
    } finally {
      setPlanBusy(false);
    }
  }

  return (
    <>
      <div className="section-head">
        <h1 style={{ margin: 0 }}>{$t('wd.pages.Properties.objekte')}</h1>
        <div className="spacer" />
        {/* Knöpfe zusammen rechts (sonst verteilt section-head sie über die Breite) */}
        <div className="row kopf-knoepfe">
          {/* Objektliste für alle Rollen und gratis: die eigenen Daten gehören dem Betrieb */}
          {!leer && (
            <ExcelButton
              label={$t('wd.pages.Properties.objektliste')}
              onExport={exportExcel}
              title={$t('wd.pages.Properties.alleObjekteAlsExcel')}
            />
          )}
          {isOwnerOrAdmin(org?.role) && (
            <button
              className="btn ghost"
              disabled={planBusy}
              onClick={() => void planErstellen()}
              title={$t('wd.pages.Properties.objekteRaeumzeitenReihenfolgeZus')}
            >
              <FileDown className="i" aria-hidden /> {planBusy ? $t('wd.pages.Properties.planWirdErstellt') : $t('wd.pages.Properties.winterdienstPlanPdf')}
            </button>
          )}
          {tourMoeglich && (
            <button className="btn ghost" onClick={() => setTour(true)} title={$t('wd.pages.Properties.reihenfolgeDerTourFestlegen')}>
              <ArrowDownUp className="i" aria-hidden />{$t('wd.pages.Properties.reihenfolgeAendern')}
            </button>
          )}
          {owner && (
            <>
              <Link className="btn ghost" to="import" title={$t('wd.pages.Properties.objekteAusEinerExcel')}>
                <FileUp className="i" aria-hidden />{$t('wd.pages.Properties.objekteImportieren')}
              </Link>
              {/* leere Liste: der Knopf steht dort in der Karte, nicht doppelt */}
              {!leer && (
                <button className="btn" onClick={() => void neuesObjekt()}>
                  {$t('wd.pages.Properties.objektAnlegen')}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      <p className="muted" style={{ marginTop: -6 }}>
        {$t('wd.pages.Properties.alleLiegenschaftenMitPflichtzeit')}
        {!owner && $t('wd.pages.Properties.objekteAnlegenUndAendern')}
      </p>
      {planFehler && <div className="error-box">{planFehler}</div>}

      <LoadGuard state={state}>
        {({ properties, lastByProp }) =>
          properties.length === 0 ? (
            <div className="card empty">
              {$t('wd.pages.Properties.nochKeineObjekteAngelegt')}
              {owner && (
                <>
                  {$tj('wd.pages.Properties.duHastEineListe', { w: ' ' })}<Link to="import">{$t('wd.pages.Properties.objekteImportieren2')}</Link>
                  <div style={{ marginTop: 14 }}>
                    <button type="button" className="btn" onClick={() => void neuesObjekt()}>
                      {$t('wd.pages.Properties.objektAnlegen')}
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{$t('wd.pages.Properties.objekt')}</th>
                    <th>{$t('wd.pages.Properties.adresse')}</th>
                    <th>{$t('wd.pages.Properties.auftraggeber')}</th>
                    <th>{$t('wd.pages.Properties.pflichtzeiten')}</th>
                    <th>{$t('wd.pages.Properties.letzterEinsatz')}</th>
                    <th className="st">{$t('wd.pages.Properties.status')}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {properties.map((p) => {
                    const last = lastByProp.get(p.id);
                    return (
                      <tr key={p.id}>
                        <td>
                          <Link to={p.id}>{p.name}</Link>
                        </td>
                        <td className="wrap muted">{p.address}</td>
                        <td className="wrap muted">{p.customer_name ?? '—'}</td>
                        <td className="muted small">{dutyLabel(p.duty_times)}</td>
                        <td>
                          {/* wie die Übersicht: aktives Objekt ohne Einsatz = „noch nie“ (gelb), inaktives nur grau */}
                          {last ? (
                            fmtDateTime(last.started_at)
                          ) : p.active ? (
                            <span className="badge amber">{$t('wd.pages.Properties.nochNie')}</span>
                          ) : (
                            <span className="muted">{$t('wd.pages.Properties.nochNie')}</span>
                          )}
                        </td>
                        <td>
                          <StatusBadge active={p.active} />
                        </td>
                        <td>
                          {owner && (
                            <button className="btn ghost small" onClick={() => setEditing(p)}>
                              {$t('wd.pages.Properties.bearbeiten')}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        }
      </LoadGuard>

      {gate && (
        <Modal title={gate === 'unklar' ? $t('wd.pages.Properties.proStatusWirdGeprueft') : $t('wd.pages.Properties.mehrObjekteMitPro')} onClose={() => setGate(false)} dirty={false}>
          {gate === 'unklar' ? (
            <p>{PRO_UNKLAR}</p>
          ) : (
            <p>
              {$tj('wd.pages.Properties.imGratisPaketSind', { FREE_PROPERTIES })}{PRO_HOW}{' '}
              <a href={PRO_MAILTO}>{$t('wd.pages.Properties.eMailSchreiben')}</a>
            </p>
          )}
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="btn" onClick={() => setGate(false)}>
              {$t('wd.pages.Properties.verstanden')}
            </button>
          </div>
        </Modal>
      )}

      {tour && (
        <TourReihenfolge
          objekte={props}
          onClose={() => setTour(false)}
          onSaved={() => {
            setTour(false);
            state.reload();
          }}
        />
      )}

      {editing && (
        <PropertyDialog
          property={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            state.reload();
          }}
        />
      )}
    </>
  );
}

export function dutyLabel(d: DutyTimes | null | undefined): string {
  if (!d) return '—';
  // an allen Tagen dieselbe Zeit (Vorgabe in AT): einmal statt dreimal
  if (d.mo_fr && d.mo_fr === d.sa && d.sa === d.so) return $t('wd.pages.Properties.taeglich', { z: d.mo_fr });
  const parts: string[] = [];
  if (d.mo_fr) parts.push(`Mo–Fr ${d.mo_fr}`);
  if (d.sa) parts.push($t('wd.pages.Properties.sa', { sa: d.sa }));
  if (d.so) parts.push($t('wd.pages.Properties.so', { so: d.so }));
  return parts.length ? parts.join(' · ') : '—';
}
