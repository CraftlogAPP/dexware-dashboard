// „Nachweis automatisch per Mail“ (Auftraggeber-Bericht, 15.12.2026) — Teil der Karte „Kunden-Link“ auf der Objekt-Seite.
// Der Betrieb trägt die Mailadresse des Auftraggebers ein und schaltet ein; dann kommt nach jedem Tag mit Einsatz gegen
// 18 Uhr eine Mail mit den Einsätzen und dem Link zur Nachweis-Seite (eine Sammelmail je Adresse). Gleiche Einstellung,
// gleiche Server-Funktionen und Texte wie in der App (WinterDex mobile/src/components/AuftraggeberBerichtKarte.tsx).
// Nur Inhaber/Verwalter (die Karte blendet sich sonst aus; der Server prüft selbst). Einschalten nur mit Pro (prüft der
// Server; Gratis sieht den Hinweis mit Weg zu „Abo“). Vorschau „So sieht die Mail aus“: die echte Mail-HTML aus
// auftraggeberMail.ts (dieselbe Quelle wie der Versand) in einem abgeschotteten Rahmen (sandbox, keine Skripte).
// Logik + Texte: auftraggeberBericht.ts.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Mail } from 'lucide-react';
import { Modal } from '../components/form';
import { absenderAnzeige, berichtHtml, berichtModell, tagLang, type BerichtModell } from './auftraggeberMail';
import { sprache } from '../i18n/index.ts';
import {
  MAX_RUECKLAUF,
  TEXT_ADRESSE,
  TEXT_ADRESSE_ANTWORT,
  TEXT_ADRESSE_AUFTRAGGEBER,
  TEXT_BERICHT_FREISCHALTUNG,
  TEXT_BERICHT_PRO,
  adresseNormal,
  berichtFehler,
  einschaltFrage,
  mailZeile,
  plakette,
  vorschauDaten,
  zustandText,
  type BerichtApi,
  type BerichtStand,
  type VorschauEinsatz,
} from './auftraggeberBericht';
import { $t, $tj } from '../i18n/index.ts';
import '../i18n/de/wd.ts';

type Phase = 'laden' | 'bereit' | 'fehler' | 'freischaltung';
type Meldung = { tone: 'error' | 'info' | 'pro'; text: string };

export function AuftraggeberBerichtTeil({
  propertyId,
  objektName,
  objektAdresse,
  betrieb,
  zone,
  pro,
  api,
  ops,
  neuLaden,
  onLinkGeaendert,
  berichtsSprache,
}: {
  propertyId: string;
  objektName: string;
  objektAdresse?: string | null;
  betrieb: string;
  /** Zeitzone des Betriebs (nachweisZone) — Uhrzeiten in Vorschau und „zuletzt“ */
  zone: string;
  /** Pro für die ANZEIGE (Gratis-Hinweis); einschalten prüft der Server selbst */
  pro: boolean;
  api: BerichtApi;
  /** Einsätze des Objekts (Objekt-Seite) — für die Vorschau mit dem letzten Einsatztag */
  ops?: readonly VorschauEinsatz[];
  /** ändert sich (Kunden-Link erstellt, widerrufen, geändert) → Stand neu laden — ohne Link pausiert die Mail */
  neuLaden?: string;
  /** Einschalten hat einen Kunden-Link erzeugt → Karte lädt den Link neu */
  onLinkGeaendert: () => void;
  /** Berichtssprache des Betriebs (berichtsSpracheVon) — Mail und Vorschau in dieser Sprache; fehlt = Deutsch */
  berichtsSprache?: string;
}) {
  const [phase, setPhase] = useState<Phase>('laden');
  const [stand, setStand] = useState<BerichtStand | null>(null);
  const [email, setEmail] = useState('');
  const [antwortOffen, setAntwortOffen] = useState(false);
  const [antwort, setAntwort] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Meldung | null>(null);
  const [vorschau, setVorschau] = useState<{ modell: BerichtModell; html: string; beispiel: boolean; tag: string } | null>(null);
  const laeuft = useRef(false);

  const uebernehmen = useCallback((s: BerichtStand) => {
    setStand(s);
    setEmail(s.email ?? s.vorschlag ?? '');
    setAntwort(s.antwortAnEigen ? (s.antwortAn ?? '') : '');
  }, []);

  const laden = useCallback(async () => {
    try {
      uebernehmen(await api.stand(propertyId));
      setPhase('bereit');
    } catch (e) {
      setPhase(berichtFehler(e).art === 'freischaltung' ? 'freischaltung' : 'fehler');
    }
  }, [api, propertyId, uebernehmen]);

  useEffect(() => {
    void laden();
  }, [laden, neuLaden]);

  /** Ein Server-Aufruf nach dem anderen; Ergebnis-Satz als Meldung, Fehler als Satz (Pro → Hinweis mit Weg zu „Abo“). */
  const ausfuehren = async (fn: () => Promise<string | null>) => {
    if (laeuft.current) return;
    laeuft.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ tone: 'info', text });
    } catch (e) {
      const f = berichtFehler(e);
      if (f.art === 'freischaltung') setPhase('freischaltung');
      else setMsg({ tone: f.art === 'pro' ? 'pro' : 'error', text: f.message });
      if (f.art === 'abgemeldet' || f.art === 'ruecklauf' || f.art === 'objekt') void laden();
    } finally {
      laeuft.current = false;
      setBusy(false);
    }
  };

  const nachSetzen = (s: BerichtStand, vorher: BerichtStand | null) => {
    uebernehmen(s);
    if (s.link && !vorher?.link) onLinkGeaendert();
  };

  const einschalten = () => {
    const a = adresseNormal(email);
    if (!a) return setMsg({ tone: 'error', text: TEXT_ADRESSE_AUFTRAGGEBER });
    if (!pro) return setMsg({ tone: 'pro', text: TEXT_BERICHT_PRO });
    if (!window.confirm(einschaltFrage(a, objektName))) return;
    void ausfuehren(async () => {
      const vorher = stand;
      nachSetzen(await api.setzen(propertyId, a, true, false), vorher);
      return $t('wd.AuftraggeberBerichtTeil.nachweisPerMailEingeschaltet');
    });
  };

  const ausschalten = () =>
    void ausfuehren(async () => {
      nachSetzen(await api.setzen(propertyId, adresseNormal(email) ?? stand?.email ?? '', false, false), stand);
      return $t('wd.AuftraggeberBerichtTeil.nachweisPerMailAusgeschaltet');
    });

  const adresseSpeichern = () => {
    const a = adresseNormal(email);
    if (!a) return setMsg({ tone: 'error', text: TEXT_ADRESSE });
    void ausfuehren(async () => {
      nachSetzen(await api.setzen(propertyId, a, true, false), stand);
      return $t('wd.AuftraggeberBerichtTeil.neueAdresseGespeichert');
    });
  };

  const erneut = () =>
    void ausfuehren(async () => {
      if (!stand?.email) return null;
      nachSetzen(await api.setzen(propertyId, stand.email, true, true), stand);
      return $t('wd.AuftraggeberBerichtTeil.adresseWiederFreigegeben');
    });

  const antwortSpeichern = () => {
    const leer = !antwort.trim();
    if (!leer && !adresseNormal(antwort)) return setMsg({ tone: 'error', text: TEXT_ADRESSE_ANTWORT });
    void ausfuehren(async () => {
      uebernehmen(await api.antwortAn(propertyId, leer ? '' : antwort));
      setAntwortOffen(false);
      return $t('wd.AuftraggeberBerichtTeil.gespeichert');
    });
  };

  const vorschauZeigen = () =>
    void ausfuehren(async () => {
      const basis = { betrieb, objekt: objektName, adresse: objektAdresse ?? null, zone, ops: ops ?? [], sprache: berichtsSprache };
      const erst = vorschauDaten(basis);
      const fotos = erst.ids.length ? await api.fotos(erst.ids).catch(() => ({})) : {};
      const { daten, beispiel, tag } = vorschauDaten({ ...basis, fotos });
      const modell = berichtModell(daten);
      setVorschau({ modell, html: berichtHtml(modell), beispiel, tag });
      return null;
    });

  // ------------------------------------------------------------------------------------------------- Ansicht
  const kopf = (
    <div className="karten-kopf">
      <Mail className="i" aria-hidden />{$t('wd.AuftraggeberBerichtTeil.nachweisAutomatischPerMail')}
    </div>
  );
  const meldung = msg && (
    <div className={msg.tone === 'error' ? 'error-box' : 'info-box'} style={{ marginTop: 10 }} role={msg.tone === 'error' ? 'alert' : 'status'}>
      {msg.text}
      {msg.tone === 'pro' && (
        <>
          {' '}
          <Link to="../abo">{$t('wd.AuftraggeberBerichtTeil.zuPro')}</Link>
        </>
      )}
    </div>
  );

  if (phase !== 'bereit' || !stand)
    return (
      <div className="wd-bericht" data-bericht={phase}>
        {kopf}
        {phase === 'laden' ? (
          <div className="muted small" style={{ marginTop: 6 }}>
            {$t('wd.AuftraggeberBerichtTeil.wirdGeladen')}
          </div>
        ) : (
          <div className={phase === 'freischaltung' ? 'info-box' : 'error-box'} style={{ marginTop: 8 }}>
            {phase === 'freischaltung' ? TEXT_BERICHT_FREISCHALTUNG : $t('wd.AuftraggeberBerichtTeil.dieEinstellungKonnteNicht')}{' '}
            <button type="button" className="btn ghost small" onClick={() => void laden()}>
              {$t('wd.AuftraggeberBerichtTeil.erneutVersuchen')}
            </button>
          </div>
        )}
      </div>
    );

  const s = stand;
  const an = !!s.email && s.an;
  const zustand = zustandText(s);
  const marke = plakette(s);
  const geaendert = an && adresseNormal(email) !== s.email;
  const zeile = mailZeile(s, zone);
  const ohnePro = !pro;

  return (
    <div className="wd-bericht" data-bericht={an ? 'an' : 'aus'}>
      {kopf}
      <p className="muted small" style={{ margin: '6px 0 10px' }}>
        {s.auftraggeber ? $t('wd.AuftraggeberBerichtTeil.bekommt', { auftraggeber: s.auftraggeber }) : $t('wd.AuftraggeberBerichtTeil.deinAuftraggeberBekommt')}{$t('wd.AuftraggeberBerichtTeil.nachJedemTagMit')}
      </p>

      {ohnePro && !an ? (
        <div className="info-box" data-bericht-pro>
          {TEXT_BERICHT_PRO} <Link to="../abo">{$t('wd.AuftraggeberBerichtTeil.zuPro')}</Link>
        </div>
      ) : (
        <>
          <label className="checkbox-field" style={{ fontWeight: 650 }}>
            <input type="checkbox" checked={an} disabled={busy} onChange={(ev) => (ev.target.checked ? einschalten() : ausschalten())} />
            {$t('wd.AuftraggeberBerichtTeil.nachweisAutomatischSchicken')}
          </label>
          <form
            className="row"
            style={{ gap: 8, alignItems: 'flex-end', marginTop: 8 }}
            onSubmit={(ev) => {
              ev.preventDefault();
              if (geaendert) adresseSpeichern();
            }}
          >
            <label className="field" style={{ margin: 0, flex: '1 1 260px', minWidth: 0 }}>
              {$t('wd.AuftraggeberBerichtTeil.mailadresseDesAuftraggebers')}
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="name@firma.at"
                value={email}
                disabled={busy}
                onChange={(ev) => setEmail(ev.target.value)}
              />
            </label>
            {geaendert && (
              <button type="submit" className="btn small" disabled={busy}>
                {$t('wd.AuftraggeberBerichtTeil.neueAdresseSpeichern')}
              </button>
            )}
          </form>
          {!s.email && s.vorschlag && email === s.vorschlag && <div className="muted small" style={{ marginTop: 4 }}>{$t('wd.AuftraggeberBerichtTeil.ausKontaktDesObjekts')}</div>}

          {s.email && (
            <div className="row" style={{ gap: 8, marginTop: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }} data-bericht-zustand>
              <span className={`badge${marke.ton === 'muted' ? '' : ` ${marke.ton}`}`}>{marke.text}</span>
              <span className="muted small" style={{ flex: 1, minWidth: 0 }}>
                {zustand.text}
              </span>
            </div>
          )}
          {an && s.status === 'ruecklauf' && s.ruecklaufN < MAX_RUECKLAUF && (
            <button type="button" className="btn ghost small" style={{ marginTop: 8 }} disabled={busy} onClick={erneut}>
              {$t('wd.AuftraggeberBerichtTeil.adresseGeprueftErneutVersuchen')}
            </button>
          )}
          {an && ohnePro && (
            <div className="muted small" style={{ marginTop: 6 }}>
              {$t('wd.AuftraggeberBerichtTeil.ohneWinterdexProGehen')}<Link to="../abo">{$t('wd.AuftraggeberBerichtTeil.proVerlaengern')}</Link>
            </div>
          )}
          {zeile && <div className="muted small" style={{ marginTop: 6 }}>{zeile}</div>}
          {an && s.weitereObjekte > 0 && (
            <div className="muted small" style={{ marginTop: 4 }}>
              {$t('wd.AuftraggeberBerichtTeil.gemeinsameMailMit')}{s.weitereObjekte === 1 ? $t('wd.AuftraggeberBerichtTeil.t1WeiterenObjekt') : $t('wd.AuftraggeberBerichtTeil.weiterenObjekten', { weitereObjekte: s.weitereObjekte, '#': s.weitereObjekte })}{$t('wd.AuftraggeberBerichtTeil.anDieseAdresse')}
            </div>
          )}
        </>
      )}

      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        <button type="button" className="btn ghost small" disabled={busy} onClick={vorschauZeigen}>
          <Eye className="i" aria-hidden />{$t('wd.AuftraggeberBerichtTeil.soSiehtDieMail')}
        </button>
      </div>

      {(!ohnePro || an) && (
        <div className="small" style={{ marginTop: 10 }} data-bericht-antwort>
          <span className="muted">{$t('wd.AuftraggeberBerichtTeil.antwortenDeinesAuftraggebersGehe')}{s.antwortAn || $t('wd.AuftraggeberBerichtTeil.deineAnmeldeAdresse')}</span>{' '}
          {!antwortOffen && (
            <button type="button" className="btn ghost small" disabled={busy} onClick={() => setAntwortOffen(true)}>
              {$t('wd.AuftraggeberBerichtTeil.aendern')}
            </button>
          )}
          {antwortOffen && (
            <form
              className="row"
              style={{ gap: 8, alignItems: 'flex-end', marginTop: 8 }}
              onSubmit={(ev) => {
                ev.preventDefault();
                antwortSpeichern();
              }}
            >
              <label className="field" style={{ margin: 0, flex: '1 1 260px', minWidth: 0 }}>
                {$t('wd.AuftraggeberBerichtTeil.antwortenGehenAnGilt')}
                <input
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  spellCheck={false}
                  placeholder={s.antwortAnEigen ? '' : $t('wd.AuftraggeberBerichtTeil.leerDeineAnmeldeAdresse')}
                  value={antwort}
                  disabled={busy}
                  autoFocus
                  onChange={(ev) => setAntwort(ev.target.value)}
                />
              </label>
              <button type="submit" className="btn small" disabled={busy}>
                {$t('wd.AuftraggeberBerichtTeil.uebernehmen')}
              </button>
              <button type="button" className="btn ghost small" disabled={busy} onClick={() => setAntwortOffen(false)}>
                {$t('wd.AuftraggeberBerichtTeil.abbrechen')}
              </button>
            </form>
          )}
        </div>
      )}
      {meldung}
      <p className="muted small" style={{ margin: '10px 0 0' }}>
        {$t('wd.AuftraggeberBerichtTeil.dieMailKommtVon')}
      </p>

      {vorschau && (
        <Modal title={$t('wd.AuftraggeberBerichtTeil.soSiehtDieMail2')} onClose={() => setVorschau(null)} dirty={false}>
          <div className="wd-bericht-vorschau">
            {vorschau.beispiel ? (
              <div className="info-box" style={{ marginBottom: 10 }}>
                {$t('wd.AuftraggeberBerichtTeil.beispielSobaldEsAn')}
              </div>
            ) : (
              <div className="muted small" style={{ marginBottom: 10 }}>
                {$tj('wd.AuftraggeberBerichtTeil.mitDenEinsaetzenVom', { tagLang: tagLang(vorschau.tag, sprache()) })}
              </div>
            )}
            <div className="small" style={{ display: 'grid', gap: 2, marginBottom: 10 }}>
              <div>
                <span className="muted">{$t('wd.AuftraggeberBerichtTeil.von')}</span>
                {absenderAnzeige(vorschau.modell.betrieb, undefined, undefined, vorschau.modell.sprache)}
              </div>
              <div>
                <span className="muted">{$t('wd.AuftraggeberBerichtTeil.an')}</span>
                {adresseNormal(email) || $t('wd.AuftraggeberBerichtTeil.adresseDeinesAuftraggebers')}
              </div>
              {s.antwortAn && (
                <div>
                  <span className="muted">{$t('wd.AuftraggeberBerichtTeil.antwortAn')}</span>
                  {s.antwortAn}
                </div>
              )}
              <div style={{ fontWeight: 650 }}>
                <span className="muted" style={{ fontWeight: 400 }}>
                  {$tj('wd.AuftraggeberBerichtTeil.betreff', { w: ' ' })}
                </span>
                {vorschau.modell.betreff}
              </div>
            </div>
            <iframe
              title={$t('wd.AuftraggeberBerichtTeil.vorschauDerMail')}
              sandbox=""
              referrerPolicy="no-referrer"
              srcDoc={vorschau.html}
              style={{ width: '100%', height: '62vh', border: '1px solid var(--border)', borderRadius: 12, background: '#fff', display: 'block' }}
            />
            <p className="muted small" style={{ margin: '8px 0 0' }}>
              {$t('wd.AuftraggeberBerichtTeil.linksSindInDer')}
            </p>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              <button type="button" className="btn small" onClick={() => setVorschau(null)}>
                {$t('wd.AuftraggeberBerichtTeil.schliessen')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
