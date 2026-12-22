// Karte „Kunden-Link“ auf der Objekt-Seite: Link für den Auftraggeber erzeugen, kopieren, per E-Mail senden, einstellen
// (Mitarbeiternamen, gültig bis), neu erzeugen, widerrufen. Nur Inhaber und Verwalter (Mitarbeiter sehen die Karte nicht;
// der Server lehnt sie ohnehin ab). Erzeugen nur mit Pro (Server prüft; Gratis sieht die Karte mit Hinweis).
// Logik + Texte: kundenLink.ts (wortgleich mit der App). Übersicht aller Links: pages/KundenLinks.tsx.
// Darunter (seit 15.12.2026): „Nachweis automatisch per Mail“ (AuftraggeberBerichtTeil.tsx) — dieselbe Einstellung wie in
// der App, damit das Büro sie ohne App-Bau nutzen kann.

import { berichtsSpracheVon, imBericht, type BerichtsBetrieb } from '../i18n/bericht.ts';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Link2, Mail, RefreshCw, XCircle } from 'lucide-react';
import { useAppAuth } from '../auth/AppAuthContext';
import { useOrg } from '../components/OrgContext';
import { useAsync } from '../components/ui';
import { fetchOrgPro } from './pro';
import type { Property } from './types';
import { AuftraggeberBerichtTeil } from './AuftraggeberBerichtTeil';
import { berichtApi, type BerichtApi, type VorschauEinsatz } from './auftraggeberBericht';
import { betriebsZone } from './nachweisZeit';
import {
  NAMEN_TEXT,
  KundenLinkFehler,
  abrufText,
  datumText,
  kundenLinkApi,
  kundenLinkKurz,
  kundenLinkMailto,
  kundenLinkUrl,
  kopieren,
  saisonEnde,
  type KundenLink,
  type KundenLinkApi,
  type KundenLinkNamen,
} from './kundenLink';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function KundenLinkKarte({ property, ops }: { property: Property; ops?: readonly VorschauEinsatz[] }) {
  const { client } = useAppAuth();
  const org = useOrg().data;
  const darf = org?.role === 'owner' || org?.role === 'admin';
  const api = useMemo<KundenLinkApi>(() => ({ ...kundenLinkApi(client), pro: () => fetchOrgPro(client) }), [client]);
  const bApi = useMemo(() => berichtApi(client), [client]);
  if (!darf) return null;
  return <KundenLinkKarteInhalt property={property} betrieb={org?.org.name ?? ''} betriebOrg={org?.org ?? null} api={api} bericht={{ api: bApi, ops, zone: betriebsZone(org?.org) }} />;
}

/** Inhalt ohne Anmeldung/Betrieb aus dem Kontext — auch für die Vorschau mit Beispieldaten (src/dev/KundenLinkVorschau.tsx). */
export function KundenLinkKarteInhalt({
  property,
  betrieb,
  betriebOrg = null,
  api,
  bericht,
}: {
  property: Pick<Property, 'id' | 'name' | 'customer_contact'> & { address?: string | null };
  betrieb: string;
  /** Land/Berichtssprache des Betriebs: Begleittext in dieser Sprache (ohne: Deutsch wie bisher) */
  betriebOrg?: BerichtsBetrieb | null;
  api: KundenLinkApi;
  /** „Nachweis automatisch per Mail“ (Server-Aufrufe, Einsätze für die Vorschau, Zeitzone des Betriebs) */
  bericht?: { api: BerichtApi; ops?: readonly VorschauEinsatz[]; zone: string };
}) {
  const state = useAsync<{ link: KundenLink | null; pro: boolean; fehler: KundenLinkFehler | null }>(async () => {
    const pro = await api.pro().catch(() => true);
    try {
      return { link: await api.stand(property.id), pro, fehler: null };
    } catch (e) {
      return { link: null, pro, fehler: e instanceof KundenLinkFehler ? e : new KundenLinkFehler('sonst', String(e)) };
    }
  }, [api, property.id]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [form, setForm] = useState<{ namen: KundenLinkNamen; bis: string } | null>(null);

  const link = state.data?.link ?? null;
  const pro = state.data?.pro ?? true;
  const ladeFehler = state.data?.fehler ?? null;

  const tun = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ tone: 'info', text });
      state.reload();
    } catch (e) {
      setMsg({ tone: e instanceof KundenLinkFehler && e.art === 'pro' ? 'info' : 'error', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const kopiereLink = async (l: KundenLink) =>
    setMsg((await kopieren(kundenLinkUrl(l.token))) ? { tone: 'info', text: $t('wd.KundenLinkKarte.linkKopiertJetztZ') } : { tone: 'error', text: $t('wd.KundenLinkKarte.kopierenGingNichtBitte') });

  const an = property.customer_contact && EMAIL.test(property.customer_contact.trim()) ? property.customer_contact.trim() : '';

  return (
    <div className="card" style={{ margin: '16px 0' }} data-kunden-link>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div className="karten-kopf">
          <Link2 className="i" aria-hidden />{$t('wd.KundenLinkKarte.kundenLinkFuerDen')}
        </div>
        {!pro && <span className="badge amber">{$t('wd.KundenLinkKarte.pro')}</span>}
      </div>
      <p className="muted small" style={{ margin: '6px 0 10px' }}>
        {$t('wd.KundenLinkKarte.deinAuftraggeberZB')}
      </p>

      {state.loading && !state.data ? (
        <div className="muted small">{$t('wd.KundenLinkKarte.wirdGeladen')}</div>
      ) : ladeFehler?.art === 'freischaltung' ? (
        <div className="info-box">{ladeFehler.message}</div>
      ) : ladeFehler ? (
        <div className="error-box">{ladeFehler.message}</div>
      ) : !link ? (
        pro ? (
          <button className="btn small" disabled={busy} onClick={() => void tun(async () => (await api.erzeugen(property.id, false), $t('wd.KundenLinkKarte.kundenLinkErstellt')))}>
            <Link2 className="i" aria-hidden />{$t('wd.KundenLinkKarte.kundenLinkErstellen')}
          </button>
        ) : (
          <div className="info-box">
            {$t('wd.KundenLinkKarte.denKundenLinkGibt')}<Link to="../abo">{$t('wd.KundenLinkKarte.zuPro')}</Link>
          </div>
        )
      ) : (
        <>
          <div className="row" style={{ gap: 8 }}>
            <code className="mono small" title={$t('wd.KundenLinkKarte.derVollstaendigeLinkWird')}>{kundenLinkKurz(link.token)}</code>
            {link.abgelaufen ? <span className="badge red">{$t('wd.KundenLinkKarte.abgelaufen')}</span> : !pro ? <span className="badge amber">{$t('wd.KundenLinkKarte.ruhtOhnePro')}</span> : <span className="badge green">{$t('wd.KundenLinkKarte.aktiv')}</span>}
          </div>
          <div className="muted small" style={{ margin: '4px 0 10px' }}>
            {$tj('wd.KundenLinkKarte.mitarbeiternamen', { abrufText: abrufText(link), w: NAMEN_TEXT[link.namen] })}{link.gueltigBis ? $t('wd.KundenLinkKarte.gueltigBis', { datumText: datumText(link.gueltigBis) }) : $t('wd.KundenLinkKarte.ohneAblauf')}
          </div>
          {!pro && (
            <div className="info-box" style={{ marginBottom: 10 }}>
              {$t('wd.KundenLinkKarte.ohneProSiehtDein')}<Link to="../abo">{$t('wd.KundenLinkKarte.proVerlaengern')}</Link>
            </div>
          )}
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" disabled={busy} onClick={() => void kopiereLink(link)}>
              <Copy className="i" aria-hidden />{$t('wd.KundenLinkKarte.linkKopieren')}
            </button>
            <a className="btn ghost small" href={imBericht(betriebOrg, () => kundenLinkMailto(property.name, betrieb, link.token, an))}>
              <Mail className="i" aria-hidden />{$t('wd.KundenLinkKarte.perEMailSenden')}
            </a>
            <a className="btn ghost small" href={kundenLinkUrl(link.token)} target="_blank" rel="noopener noreferrer" title={$t('wd.KundenLinkKarte.oeffnetDieSeiteSo')}>
              <ExternalLink className="i" aria-hidden />{$t('wd.KundenLinkKarte.vorschau')}
            </a>
            <button className="btn ghost small" disabled={busy} onClick={() => setForm(form ? null : { namen: link.namen, bis: link.gueltigBis ?? '' })}>
              {$t('wd.KundenLinkKarte.einstellungen')}
            </button>
          </div>
          {form && (
            <form
              className="row"
              style={{ gap: 12, marginTop: 12, alignItems: 'flex-end' }}
              onSubmit={(ev) => {
                ev.preventDefault();
                void tun(async () => (await api.einstellen(property.id, form.namen, form.bis || null), setForm(null), $t('wd.KundenLinkKarte.gespeichert')));
              }}
            >
              <label className="field" style={{ margin: 0, minWidth: 180 }}>
                {$t('wd.KundenLinkKarte.mitarbeiternamenZeigen')}
                <select value={form.namen} onChange={(ev) => setForm({ ...form, namen: ev.target.value as KundenLinkNamen })}>
                  {(Object.keys(NAMEN_TEXT) as KundenLinkNamen[]).map((k) => (
                    <option key={k} value={k}>
                      {NAMEN_TEXT[k]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field" style={{ margin: 0, minWidth: 170 }}>
                {$t('wd.KundenLinkKarte.gueltigBisLeerOhne')}
                <input type="date" value={form.bis} onChange={(ev) => setForm({ ...form, bis: ev.target.value })} />
              </label>
              <button type="button" className="btn ghost small" onClick={() => setForm({ ...form, bis: saisonEnde() })}>
                {$tj('wd.KundenLinkKarte.saisonende', { datumText: datumText(saisonEnde()) })}
              </button>
              <button type="submit" className="btn small" disabled={busy}>
                {$t('wd.KundenLinkKarte.speichern')}
              </button>
            </form>
          )}
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button
              className="btn ghost small"
              disabled={busy}
              onClick={() => {
                if (window.confirm($t('wd.KundenLinkKarte.neuenLinkErzeugenDer')))
                  void tun(async () => (await api.erzeugen(property.id, true), $t('wd.KundenLinkKarte.neuerLinkErstelltDer')));
              }}
            >
              <RefreshCw className="i" aria-hidden />{$t('wd.KundenLinkKarte.neuenLinkErzeugen')}
            </button>
            <button
              className="btn ghost small"
              style={{ color: 'var(--st-canceled, #dc2626)' }}
              disabled={busy}
              onClick={() => {
                if (window.confirm($t('wd.KundenLinkKarte.kundenLinkWiderrufenDein')))
                  void tun(async () => (await api.widerrufen(property.id), $t('wd.KundenLinkKarte.linkWiderrufenErFunktioniert')));
              }}
            >
              <XCircle className="i" aria-hidden />{$t('wd.KundenLinkKarte.widerrufen')}
            </button>
          </div>
        </>
      )}
      {msg && (
        <div className={msg.tone === 'error' ? 'error-box' : 'info-box'} style={{ marginTop: 10 }}>
          {msg.text}
        </div>
      )}
      {bericht && state.data && (
        <div style={{ borderTop: '1px solid var(--border)', marginTop: 16, paddingTop: 14 }}>
          <AuftraggeberBerichtTeil
            propertyId={property.id}
            objektName={property.name}
            objektAdresse={property.address ?? null}
            betrieb={betrieb}
            zone={bericht.zone}
            pro={pro}
            api={bericht.api}
            ops={bericht.ops}
            neuLaden={link ? `${link.token}|${link.gueltigBis ?? ''}|${link.abgelaufen}` : 'kein'}
            onLinkGeaendert={state.reload}
            berichtsSprache={berichtsSpracheVon(betriebOrg)}
          />
        </div>
      )}
    </div>
  );
}
