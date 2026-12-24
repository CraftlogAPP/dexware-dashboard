// „Nachweis automatisch per Mail“ (WinterDex Auftraggeber-Bericht, 15.12.2026) in der Karte „Kunden-Link“ der Objekt-Seite.
// Ohne Browser, ohne Netz (Supabase ist eine Attrappe), erfundene Daten. Gerät auf UTC: Tage und Uhrzeiten in Wiener Zeit.
//   [1] Mail-Quelle: wortgleiche Kopie der App-Quelle (Fingerabdruck), ohne Abhängigkeiten
//   [2] Server-Antwort lesen, Adresse wie der Server, Zustand als Satz + Plakette, „Bisher … · zuletzt …“ in Ortszeit
//   [3] Fehler-Zuordnung (Hints) und Sätze — Pro, wird freigeschaltet, Rolle, Adresse, abbestellt, Rücklauf, Netz
//   [4] Server-Aufrufe mit Attrappe: Funktionen + Parameter, Fehler als BerichtFehler, Fotozahl (still bei Fehler)
//   [5] Vorschau: letzter Einsatztag in Wiener Zeit, ohne Stornos, GPS wie der Server, keine Namen/Notizen, Beispiel ohne
//       Einsätze (05:12 Wiener Zeit); die echte Mail-HTML (Betreff, Platzhalter-Links)
//   [6] Quelltext-Wächter: Karte nur für Inhaber/Verwalter, Rückfrage vor dem Einschalten, Gratis → „Abo“, Vorschau im
//       abgeschotteten Rahmen, Neuladen nach Link-Änderung, Objekt-Seite gibt die Einsätze mit, keine Protokolle
//   [7] nur mit WINTERDEX_MOBILE=<Pfad zu WinterDex/mobile>: Kopie byte-gleich, Sätze wortgleich mit der App
//   Aufruf:  node tests/auftraggeber-bericht-karte.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

process.env.TZ = 'UTC';

const here = path.dirname(fileURLToPath(import.meta.url));
registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if (/^\.\.?\//.test(spec) && !/\.[a-z]+$/i.test(spec)) return next(`${spec}.ts`, ctx);
      throw e;
    }
  },
});
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + String(typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 400)}`);
};
const J = (x) => JSON.stringify(x);

const M = await web('src/winterdex/auftraggeberMail.ts');
const B = await web('src/winterdex/auftraggeberBericht.ts');
const W = 'Europe/Vienna';

/** Fingerabdruck der App-Quelle (WinterDex mobile/src/lib/auftraggeberMail.ts, Zeilenenden LF). Ändert sich die Quelle dort,
 * die Datei hierher kopieren und die neue sha hier und im App-Test (scripts/test-auftraggeber-bericht.js) eintragen. */
const MAIL_SHA = '073d5d1a88fc8f8c41a171d18da91c4f06f8368390063fc7b40f396206db3975'; // Update 2: Englisch für Betriebe in den USA (EN_US), Streumengen in lb/gal (App f2d2d6c), Datenschutz-Link ohne Hinweis „englische Seite“ (eigene Sprachfassungen, 18.12.2026), nb „rim/glatt føre“

console.log('\n[1] Mail-Quelle');
{
  const quelle = lies('src/winterdex/auftraggeberMail.ts');
  const sha = createHash('sha256').update(quelle).digest('hex');
  check('Kopie = Stand der App-Quelle (Fingerabdruck)', sha === MAIL_SHA, sha);
  check('ohne Abhängigkeiten (kein import)', !/^import /m.test(quelle));
  check('Kopf nennt die Dashboard-Kopie', /Dashboard: wortgleiche Kopie in dexware-dashboard src\/winterdex\/auftraggeberMail\.ts/.test(quelle));
}

console.log('\n[2] Stand, Adresse, Zustand');
{
  const leer = B.berichtStandLesen(null);
  check('kaputte Antwort → aus, ohne Adresse', leer.an === false && leer.email === null && leer.mails === 0 && leer.link === false && B.berichtStandLesen([1]).an === false);
  const st = B.berichtStandLesen({
    email: 'a@b.at', an: true, status: 'ruecklauf', ruecklauf_n: 1, weitere_objekte: 2, vorschlag: 'x@y.at', auftraggeber: 'HV Muster',
    antwort_an: 'o@b.at', antwort_an_eigen: true, link: true, link_abgelaufen: false, mails: 3, letzte_mail_at: '2026-12-15T17:02:00Z', status_at: 'x', ab: 'y',
  });
  check('Antwort gelesen (alle Felder)', st.email === 'a@b.at' && st.an && st.status === 'ruecklauf' && st.ruecklaufN === 1 && st.weitereObjekte === 2 && st.vorschlag === 'x@y.at' && st.auftraggeber === 'HV Muster' && st.antwortAn === 'o@b.at' && st.antwortAnEigen && st.link && !st.linkAbgelaufen && st.mails === 3, st);
  check('unbekannter Status → null', B.berichtStandLesen({ status: 'irgendwas' }).status === null);
  check('Adresse: klein + getrimmt', B.adresseNormal('  Max.Muster@Firma.AT ') === 'max.muster@firma.at');
  check('Adresse: ungültig → null', ['', 'a@b', 'a b@c.at', 'a..b@c.at', '.a@c.at', 'a.@c.at', 'a@-c.at', 'a@c-.at', 'ä@c.at', null].every((x) => B.adresseNormal(x) === null));
  check('Adresse: zu lang → null', B.adresseNormal(`${'a'.repeat(250)}@b.at`) === null);
  check('Zustand aus', B.zustandText(leer).ton === 'muted' && B.zustandText(leer).text === 'Aus – dein Auftraggeber bekommt keine Mails.' && B.plakette(leer).text === 'Aus');
  const aktiv = { ...st, status: 'aktiv' };
  check('Zustand aktiv: „abends“, „An Tagen ohne Einsatz kommt keine“ → Plakette „Aktiv“',
    B.zustandText(aktiv).text === 'Aktiv – nach jedem Tag mit Einsatz kommt abends eine Mail. An Tagen ohne Einsatz kommt keine.' && B.plakette(aktiv).text === 'Aktiv' && B.plakette(aktiv).ton === 'green');
  check('Rücklauf: prüfen + erneut / nach 3×: andere Adresse → „Gestoppt“',
    /erneut versuchen/.test(B.zustandText(st).text) && /andere Adresse/.test(B.zustandText({ ...st, ruecklaufN: 3 }).text) && B.plakette(st).text === 'Gestoppt');
  check('abgemeldet / Beschwerde → „Abbestellt“',
    /abbestellt/.test(B.zustandText({ ...st, status: 'abgemeldet' }).text) && /Spam/.test(B.zustandText({ ...st, status: 'beschwerde' }).text) && B.plakette({ ...st, status: 'beschwerde' }).text === 'Abbestellt');
  check('Link abgelaufen → pausiert', /^Pausiert: Der Kunden-Link ist abgelaufen/.test(B.zustandText({ ...aktiv, linkAbgelaufen: true }).text));
  check('Link widerrufen → pausiert, nicht „Aktiv“ (der Server schickt ohne Link nichts)',
    /^Pausiert: Der Kunden-Link wurde widerrufen/.test(B.zustandText({ ...aktiv, link: false }).text) && B.plakette({ ...aktiv, link: false }).text === 'Gestoppt');
  check('Mail-Zeile in Wiener Zeit (Gerät UTC: 17:02 → 18:02)', B.mailZeile(st, W) === 'Bisher 3 Mails · zuletzt 15.12.2026, 18:02 Uhr', B.mailZeile(st, W));
  check('Mail-Zeile: 1 Mail / keine', B.mailZeile({ mails: 1, letzteMailAt: '2026-12-15T17:02:00Z' }, W).startsWith('Bisher 1 Mail ·') && B.mailZeile({ mails: 0, letzteMailAt: null }, W) === '');
  const frage = B.einschaltFrage('a@b.at', 'WEG Lindenweg 4');
  check('Rückfrage wie die App: Adresse, Objekt, „Frühere Einsätze werden nicht geschickt“',
    frage.startsWith('Nachweis automatisch schicken?\n\nAb heute bekommt a@b.at nach jedem Tag mit Einsatz abends den Nachweis für „WEG Lindenweg 4“.') && /Frühere Einsätze werden nicht geschickt/.test(frage) && /Bitte nur einschalten/.test(frage));
  check('Rückfrage ohne Objektname → „dieses Objekt“', /„dieses Objekt“/.test(B.einschaltFrage('a@b.at', ' ')));
}

console.log('\n[3] Fehler');
{
  const f = (hint, message = 'x', code = 'P0001') => ({ hint, code, message });
  const arten = [
    [f('bericht_pro'), 'pro'], [f('', 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.'), 'pro'], [f(null, 'x', 'PGRST202'), 'freischaltung'],
    [f(null, 'function public.auftraggeber_bericht_stand(uuid) does not exist', '42883'), 'freischaltung'], [f('kunden_link_rolle'), 'rolle'],
    [f('kunden_link_objekt'), 'objekt'], [f('bericht_adresse'), 'adresse'], [f('bericht_link_abgelaufen'), 'link_abgelaufen'],
    [f('bericht_abgemeldet'), 'abgemeldet'], [f('bericht_ruecklauf'), 'ruecklauf'], [new Error('Failed to fetch'), 'sonst'],
  ];
  const falsch = arten.filter(([e, a]) => B.berichtFehlerArt(e) !== a).map(([e, a]) => `${e.hint ?? e.message}→${B.berichtFehlerArt(e)}≠${a}`);
  check('Hints → Arten', falsch.length === 0, falsch);
  check('Pro → fester Satz', B.berichtFehler(f('bericht_pro', 'egal')).message === 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.');
  check('wird freigeschaltet → fester Satz', B.berichtFehler(f(null, 'x', 'PGRST202')).message === 'Der Nachweis per Mail wird gerade freigeschaltet – bitte später erneut versuchen.');
  check('Rolle → „nur Inhaber und Verwalter“', B.berichtFehler(f('kunden_link_rolle', 'egal')).message === 'Den Nachweis per Mail verwalten nur Inhaber und Verwalter.');
  const ab = 'Diese Adresse hat die Nachweis-Mails abbestellt. Wieder anmelden kann sich nur der Empfänger selbst (Link in der letzten Mail).';
  check('Server-Sätze mit Hint bleiben wörtlich', B.berichtFehler(f('bericht_abgemeldet', ab)).message === ab);
  check('Netz → „Keine Verbindung …“', B.berichtFehler(new TypeError('Failed to fetch')).message === 'Keine Verbindung zum Server — bitte gleich noch einmal versuchen.');
  const x = B.berichtFehler(f('bericht_pro'));
  check('BerichtFehler bleibt erhalten (kein doppeltes Einpacken)', B.berichtFehler(x) === x && B.berichtFehlerArt(x) === 'pro' && x instanceof Error);
}

console.log('\n[4] Server-Aufrufe (Attrappe)');
{
  const aufrufe = [];
  let antwort = { data: { email: 'a@b.at', an: true, status: 'aktiv', link: true }, error: null };
  let tabelle = { data: [{ id: 'o1', photo_count: 2 }, { id: 'o2', photo_count: null }], error: null };
  const sb = {
    rpc: async (name, args) => (aufrufe.push({ name, args }), antwort),
    from: (t) => ({ select: (cols) => ({ in: async (feld, werte) => (aufrufe.push({ t, cols, feld, werte }), tabelle) }) }),
  };
  const api = B.berichtApi(sb);
  const s1 = await api.stand('p1');
  await api.setzen('p1', 'a@b.at', true, false);
  await api.setzen('p1', 'a@b.at', false, true);
  await api.antwortAn('p1', 'o@b.at');
  check('Funktionen + Parameter wie in der App', J(aufrufe) === J([
    { name: 'auftraggeber_bericht_stand', args: { p_property: 'p1' } },
    { name: 'auftraggeber_bericht_setzen', args: { p_property: 'p1', p_email: 'a@b.at', p_an: true, p_erneut: false } },
    { name: 'auftraggeber_bericht_setzen', args: { p_property: 'p1', p_email: 'a@b.at', p_an: false, p_erneut: true } },
    { name: 'auftraggeber_bericht_antwort', args: { p_property: 'p1', p_antwort_an: 'o@b.at' } },
  ]), aufrufe);
  check('Antwort gelesen', s1.email === 'a@b.at' && s1.status === 'aktiv' && s1.link);
  antwort = { data: null, error: { message: 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.', code: 'P0001', hint: 'bericht_pro' } };
  let fang = null;
  await api.setzen('p1', 'a@b.at', true, false).catch((e) => (fang = e));
  check('Server-Ablehnung → BerichtFehler „pro“', fang instanceof B.BerichtFehler && fang.art === 'pro' && fang.message === 'Den Nachweis automatisch per Mail gibt es mit WinterDex Pro.');
  aufrufe.length = 0;
  const fotos = await api.fotos(['o1', 'o2']);
  check('Fotozahl: operation.photo_count für genau diese Einsätze', J(fotos) === J({ o1: 2, o2: 0 }) && J(aufrufe) === J([{ t: 'operation', cols: 'id, photo_count', feld: 'id', werte: ['o1', 'o2'] }]), { fotos, aufrufe });
  tabelle = { data: null, error: { message: 'column operation.photo_count does not exist' } };
  check('Fotozahl: Fehler → leer (Vorschau nennt dann keine Fotos)', J(await api.fotos(['o1'])) === '{}');
  aufrufe.length = 0;
  check('Fotozahl: ohne Einsätze kein Aufruf', J(await api.fotos([])) === '{}' && aufrufe.length === 0);
}

console.log('\n[5] Vorschau');
{
  const op = (id, started_at, mehr = {}) => ({ id, started_at, ended_at: null, action: 'cleared_gritted', grit_material: 'Splitt', grit_amount: null, lat: 48.2, gps_accuracy_m: 10, distance_m: 20, canceled: false, weather: null, ...mehr });
  const ops = [
    op('a', '2026-12-14T04:12:00Z', { ended_at: '2026-12-14T04:38:00Z', entry_hash: 'ABCDEF0123456789ff', performer_name: 'Max Mustermann', notes: 'Schlüssel unter der Matte', weather: { temp_c: -3.1, snowfall_cm: 2, code: 71, quelle_text: 'x' } }),
    // 00:30 Wiener Zeit am 15.12. (UTC wäre noch der 14.) → letzter Einsatztag = 15.12.
    op('b', '2026-12-14T23:30:00Z', { lat: null, end_lat: null, nachgetragen: true, received_at: '2026-12-15T03:00:00Z' }),
    op('c', '2026-12-15T07:00:00Z', { canceled: true }),
    op('d', '2026-12-15T06:00:00Z', { distance_m: 400, end_lat: 48.2, end_distance_m: 50, end_accuracy_m: 5, end_mocked: true }),
  ];
  check('Absender wie die Edge Function: „{Betrieb} über WinterDex“ <support@dexware.app>', M.absenderAnzeige('Muster GmbH') === 'Muster GmbH über WinterDex <support@dexware.app>' && M.absenderName('') === 'Dexware Support', M.absenderAnzeige('Muster GmbH'));
  const r = B.vorschauDaten({ betrieb: 'Muster GmbH', objekt: 'WEG Lindenweg 4', adresse: 'Lindenweg 4', zone: W, ops, fotos: { b: 1, d: 3 } });
  const e = r.daten.objekte[0].einsaetze;
  check('letzter Einsatztag in Wiener Zeit (15.12.), Storno nicht drin', r.tag === '2026-12-15' && J(e.map((x) => x.id)) === J(['b', 'd']) && J(r.ids) === J(['b', 'd']) && !r.beispiel, { tag: r.tag, ids: r.ids });
  check('GPS wie der Server: ohne Stempel / Fake-GPS am Ende zählt nicht', e[0].gps === 'ohne' && e[1].gps === 'gps', e.map((x) => x.gps));
  check('Fotozahl aus der Abfrage, Nachgetragen + Eingang übernommen', e[0].fotos === 1 && e[1].fotos === 3 && e[0].nachgetragen === true && e[0].eingang === '2026-12-15T03:00:00Z');
  check('Zone + Platzhalter-Links + Datenschutz', r.daten.zone === W && r.daten.objekte[0].link === 'https://dashboard.dexware.app/nachweis#…' && r.daten.abmeldenUrl === 'https://dashboard.dexware.app/abmelden#…' && r.daten.datenschutzUrl === 'https://winterdex.dexware.app/datenschutz.html#auftraggeber-bericht');
  const r14 = B.vorschauDaten({ betrieb: 'Muster GmbH', objekt: 'WEG', zone: W, ops: [ops[0]] });
  const a = r14.daten.objekte[0].einsaetze[0];
  check('Prüfcode = erste 12 Zeichen, vor Ort per GPS, Wetter nur Kernwerte', a.pruefcode === 'ABCDEF012345' && a.gps === 'vor_ort' && J(a.wetter) === J({ temp_c: -3.1, snowfall_cm: 2, precip_mm: null, wind_kmh: null }) && a.fotos === null, a);
  check('keine Namen, keine Notizen in den Daten', !/Mustermann|Matte/.test(J(r14.daten)));
  const m = M.berichtModell(r14.daten);
  const html = M.berichtHtml(m);
  check('Mail: Betreff mit Betrieb, Tag und Objekt', m.betreff === 'Muster GmbH: Winterdienst-Nachweis 14.12.2026 – WEG', m.betreff);
  check('Mail: Uhrzeit in Wiener Zeit (05:12–05:38)', /05:12–05:38 Uhr/.test(html));
  check('Mail-HTML ohne Namen/Notizen, ohne Skript', !/Mustermann|Matte/.test(html) && !/<script/i.test(html));
  const leer = B.vorschauDaten({ betrieb: 'Muster GmbH', objekt: '', zone: W, ops: [ops[2]], jetzt: new Date('2026-12-15T22:30:00Z') });
  const bsp = leer.daten.objekte[0].einsaetze[0];
  check('ohne Einsätze (nur Storno) → Beispiel am heutigen Tag in Wiener Zeit, 05:12 Uhr',
    leer.beispiel && leer.tag === '2026-12-15' && bsp.beginn === '2026-12-15T04:12:00.000Z' && leer.ids.length === 0 && M.berichtModell(leer.daten).objekte[0].name === 'Objekt', { tag: leer.tag, beginn: bsp.beginn });
  const sommer = B.vorschauDaten({ betrieb: 'X', objekt: 'Y', zone: W, ops: [], jetzt: new Date('2027-07-01T10:00:00Z') });
  check('Beispiel im Sommer: 05:12 MESZ = 03:12 UTC', sommer.daten.objekte[0].einsaetze[0].beginn === '2027-07-01T03:12:00.000Z');
}

console.log('\n[5b] Vorschau für einen Betrieb in den USA (Update 2): wie der Server an der Zeitzone erkannt');
{
  const US = 'America/Chicago';
  const v = B.vorschauDaten({ betrieb: 'Acme Snow', objekt: 'Main St 1', zone: US, ops: [], jetzt: new Date('2026-12-15T15:00:00Z'), sprache: 'en' });
  const m = M.berichtModell(v.daten);
  const text = M.berichtText(m);
  check('US-Zone + Englisch: „Cleared + treated“, „Sand (~22.05 lb)“, Dec 15, 2026, 12 h, °F — wie die Mail vom Server',
    m.variante === 'en-US' && m.sprache === 'en' && /Cleared \+ treated/.test(text) && /Sand \(~22\.05 lb\)/.test(text) && !/\bkg\b/.test(text) && /Dec 15, 2026/.test(m.betreff)
      && /5:12–5:38 AM/.test(text) && /27\.5 °F · Snowfall 0\.6 in/.test(text) && !/Grit|°C/.test(text), text);
  const gb = M.berichtModell(B.vorschauDaten({ betrieb: 'Acme Snow', objekt: 'Main St 1', zone: 'Europe/London', ops: [], jetzt: new Date('2026-12-15T15:00:00Z'), sprache: 'en' }).daten);
  check('britische Zone: Englisch wie bisher („Grit“, „15 Dec 2026“, 24 h, °C)', gb.variante === undefined && /Grit \(approx\. 10 kg\)/.test(M.berichtText(gb)) && /15 Dec 2026/.test(gb.betreff) && /05:12–05:38/.test(M.berichtText(gb)));
}

console.log('\n[6] Quelltext-Wächter');
{
  const karte = lies('src/winterdex/KundenLinkKarte.tsx');
  const teil = lies('src/winterdex/AuftraggeberBerichtTeil.tsx');
  const seite = lies('src/winterdex/pages/PropertyDetail.tsx');
  const daten = lies('src/winterdex/auftraggeberBericht.ts');
  check('Karte nur für Inhaber/Verwalter (sonst nichts gezeigt)', /const darf = org\?\.role === 'owner' \|\| org\?\.role === 'admin';/.test(karte) && /if \(!darf\) return null;/.test(karte));
  check('Karte zeigt den Teil „Nachweis automatisch per Mail“ mit Pro der Karte, Zone des Betriebs, Neuladen nach Link-Änderung',
    /<AuftraggeberBerichtTeil/.test(karte) && /pro=\{pro\}/.test(karte) && /zone: betriebsZone\(org\?\.org\)/.test(karte) && /onLinkGeaendert=\{state\.reload\}/.test(karte) && /neuLaden=\{link \?/.test(karte));
  check('Teil lädt neu, wenn sich der Link ändert', /\}, \[laden, neuLaden\]\);/.test(teil));
  check('Objekt-Seite gibt die Einsätze für die Vorschau mit', /<KundenLinkKarte property=\{property\} ops=\{ops\} \/>/.test(seite));
  check('Einschalten: Adresse prüfen → Gratis-Hinweis → Rückfrage → Server',
    /const einschalten = \(\) => \{\n\s+const a = adresseNormal\(email\);\n\s+if \(!a\) return setMsg[^\n]+\n\s+if \(!pro\) return setMsg\(\{ tone: 'pro', text: TEXT_BERICHT_PRO \}\);\n\s+if \(!window\.confirm\(einschaltFrage\(a, objektName\)\)\) return;/.test(teil));
  check('Gratis (aus): Hinweis mit Weg zu „Abo“ statt Schalter', /\{ohnePro && !an \? \(\n\s+<div className="info-box" data-bericht-pro>\n\s+\{TEXT_BERICHT_PRO\} <Link to="\.\.\/abo">Zu Pro<\/Link>/.test(teil));
  check('Pro-Ablehnung des Servers: Hinweis mit Weg zu „Abo“', /msg\.tone === 'pro' && \(/.test(teil) && /<Link to="\.\.\/abo">Zu Pro<\/Link>/.test(teil));
  check('Vorschau: echte Mail-HTML im abgeschotteten Rahmen (sandbox ohne Rechte, kein Referrer)', /<iframe[\s\S]{0,80}sandbox=""[\s\S]{0,80}referrerPolicy="no-referrer"[\s\S]{0,40}srcDoc=\{vorschau\.html\}/.test(teil) && /berichtHtml\(modell\)/.test(teil));
  check('Abbestellt-Hinweis unter der Karte', /dann kannst du sie nicht wieder einschalten\./.test(teil));
  const quellen = [teil, daten, lies('src/winterdex/auftraggeberMail.ts')].join('\n');
  check('keine Protokolle (Adressen nie in der Konsole), kein localStorage', !/console\.(log|warn|error|info)/.test(quellen) && !/localStorage|sessionStorage/.test(quellen));
  check('Beispieldaten nur in der Vorschau-Seite (dev)', !/hv-beispiel|from '\.\.\/dev\//.test(karte + teil + daten + seite) && /seite'\) === 'kunden-link'/.test(lies('src/dev/Vorschau.tsx')));
  check('Datum nie über toISOString().slice(0, 10)', !/toISOString\(\)\.slice\(0, ?10\)/.test(quellen));
}

const mobil = process.env.WINTERDEX_MOBILE;
if (mobil && existsSync(path.join(mobil, 'src/lib/auftraggeberMail.ts'))) {
  console.log('\n[7] Abgleich mit der App');
  const app = (f) => readFileSync(path.join(mobil, f), 'utf8').replace(/\r\n/g, '\n');
  check('Mail-Quelle byte-gleich mit der App', app('src/lib/auftraggeberMail.ts') === lies('src/winterdex/auftraggeberMail.ts'));
  const text0 = app('src/lib/auftraggeberBerichtText.ts');
  const karte0 = app('src/components/AuftraggeberBerichtKarte.tsx');
  const vorschau0 = app('src/components/AuftraggeberMailVorschau.tsx');
  // Seit der Mehrsprachigkeit der App (16.12.2026) stehen die Sätze im deutschen Wörterbuch der App (src/i18n/de) —
  // verglichen wird gegen Quelltext UND Wörterbuch; Platzhalter (${…} hier, {{…}} dort) zählen gleich.
  const appDe = existsSync(path.join(mobil, 'src/i18n/de/index.ts'))
    ? Object.values((await (await import('../tools/i18n/app-woerter.mjs')).appWoerterLaden(path.join(mobil, 'src/i18n'), ['de'])).de).join('\n')
    : '';
  const norm = (s) => s.replace(/\$\{[^}]*\}/g, '§').replace(/\{\{\w+\}\}/g, '§').replace(/\s+/g, ' ');
  const korpus = norm([text0, karte0, vorschau0, appDe].join('\n'));
  const inApp = (s) => korpus.includes(norm(s));
  const text = korpus;
  const karteApp = korpus;
  const saetze = [B.zustandText({ email: 'a@b.at', an: false }).text];
  for (const st of [{ status: 'aktiv', link: true }, { status: 'abgemeldet' }, { status: 'beschwerde' }, { status: 'ruecklauf', ruecklaufN: 1 }, { status: 'ruecklauf', ruecklaufN: 3 }, { status: 'aktiv', linkAbgelaufen: true, link: true }, { status: 'aktiv', link: false }])
    saetze.push(B.zustandText({ email: 'a@b.at', an: true, ...st }).text);
  const fehlt = saetze.filter((s) => !inApp(s.replace(B.MAIL_UHRZEIT, '${MAIL_UHRZEIT}')) && !inApp(s));
  check('Zustands-Sätze wortgleich mit der App', fehlt.length === 0, fehlt);
  const feste = [B.TEXT_BERICHT_PRO, B.TEXT_BERICHT_FREISCHALTUNG, B.TEXT_BERICHT_ROLLE, B.TEXT_ADRESSE_AUFTRAGGEBER, B.TEXT_ADRESSE, B.TEXT_ADRESSE_ANTWORT];
  const fehltFest = feste.filter((s) => !inApp(s));
  check('feste Sätze (Pro, freischalten, Rolle, Adresse) wortgleich mit der App', fehltFest.length === 0, fehltFest);
  check('Absender in beiden Vorschauen aus dem Mail-Modul', /\{absenderAnzeige\(modell\.betrieb[,)]/.test(vorschau0) && /\{absenderAnzeige\(vorschau\.modell\.betrieb[,)]/.test(lies('src/winterdex/AuftraggeberBerichtTeil.tsx')));
  const rueck = B.einschaltFrage('${a}', '').split('\n\n');
  check('Rückfrage wortgleich mit der App (Titel + Text)', inApp(rueck[0]) && inApp('Frühere Einsätze werden nicht geschickt.') && inApp(rueck[2]));
  for (const s of ['Gemeinsame Mail mit', 'Ohne WinterDex Pro gehen keine Mails raus, bis Pro wieder aktiv ist.', 'Aus „Kontakt“ des Objekts übernommen – bitte prüfen.', 'Die Mail kommt von Dexware im Namen deines Betriebs. Dein Auftraggeber kann sie mit einem Klick abbestellen – dann kannst du sie nicht wieder einschalten.', 'nach jedem Tag mit Einsatz abends den Nachweis per Mail – mit Uhrzeit, GPS-Bestätigung und Link zu den Fotos. Ohne Konto, ohne App.', 'Beispiel – sobald es an diesem Objekt Einsätze gibt, zeigt die Vorschau die echten des letzten Einsatztags.'])
    check(`Satz auch in der App: „${s.slice(0, 50)}…“`, inApp(s));
} else console.log('\n[7] Abgleich mit der App übersprungen (WINTERDEX_MOBILE nicht gesetzt)');

console.log('\n[8] Versand 17:00 UTC (18 Uhr nur im Winter in Mitteleuropa, sonst 17 bis 20 Uhr): keine Sprache nennt eine feste Uhrzeit');
{
  // „abends“ wie in der App (kunde.bericht.mailUhrzeit)
  const W = { de: 'abends', en: 'in the evening', cs: 'večer', da: 'om aftenen', fr: 'le soir', it: 'la sera', hu: 'este', nl: '’s avonds', nb: 'om kvelden', pl: 'wieczorem', ro: 'seara', fi: 'illalla', sv: 'på kvällen', bg: 'вечерта' };
  const S = ['wd.AuftraggeberBerichtTeil.nachJedemTagMit', 'wd.auftraggeberBericht.aktivNachJedemTag', 'wd.auftraggeberBericht.nachweisAutomatischSchickenAb'];
  const DE = (await import('../tools/i18n/lib.mjs')).deutschLaden([path.join(here, '..', 'src/i18n/de/wd.ts')]);
  const app = mobil && existsSync(path.join(mobil, 'src/i18n/de/index.ts')) ? await (await import('../tools/i18n/app-woerter.mjs')).appWoerterLaden(path.join(mobil, 'src/i18n'), Object.keys(W)) : null;
  for (const [s, abends] of Object.entries(W)) {
    const j = s === 'de' ? DE : JSON.parse(lies(`src/i18n/${s}/wd.json`));
    const saetze = S.map((k) => j[k].replaceAll('{{MAIL_UHRZEIT}}', j['wd.auftraggeberBericht.mailUhrzeit']));
    // Bulgarisch sagt je nach Satz „вечер“ oder „вечерта“
    check(`${s}: alle drei Sätze mit „${abends}“, ohne Uhrzeit`, j['wd.auftraggeberBericht.mailUhrzeit'] === abends && saetze.every((x) => x.includes(s === 'bg' ? 'вечер' : abends) && !/\d/.test(x)), saetze);
    if (app) check(`${s}: Wort und Zustands-Satz wie in der App`, app[s]['kunde.bericht.mailUhrzeit'] === abends && app[s]['kunde.zustand.aktiv'].replace('{{uhrzeit}}', '{{MAIL_UHRZEIT}}') === j['wd.auftraggeberBericht.aktivNachJedemTag'], [app[s]['kunde.zustand.aktiv'], j['wd.auftraggeberBericht.aktivNachJedemTag']]);
  }
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
