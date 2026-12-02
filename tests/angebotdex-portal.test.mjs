// Qualitätsrunde 01.12.2026 – AngebotDex-Portal (src/installateurdex): Angebotsmodus wie die App, Gratis-Angebote wie die
// App, Stempeluhr nur noch als „Zeiten (alt)“ (Alex 01.12.2026).
//   • modusAus: gemerkte Wahl vor Daten, Werkstatt nur mit echten Anlagen/Einsätzen, nicht prüfbar/ladend → Werkstatt
//   • ausstellenVorabGesperrt: Rechnungen ohne Pro gesperrt, Angebote entscheidet der Server (2 je Monat)
//   • Texte: Server-„pro“ bei Angeboten = Gratis-Angebote verbraucht; Abo-Seite wie Kaufseite der App
//   • Quelltext-Wächter: Menü je Modus, keine Vorab-Sperre für Angebote, Logo auf Angeboten, kein „InstallateurDex“ mehr
//   Aufruf:  node tests/angebotdex-portal.test.mjs   (Node ab 22.18, liest die .ts-Dateien direkt)
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');

const M = await web('src/installateurdex/modusRegel.ts');

let ok = 0;
let fail = 0;
function check(name, cond, info) {
  if (cond) ok++;
  else {
    fail++;
    console.log('✗', name, info === undefined ? '' : JSON.stringify(info));
  }
}

// ── Modus ────────────────────────────────────────────────────────────────────
check('neuer Betrieb ohne Werkstatt-Daten → Angebote', M.modusAus(null, { werkstatt: false }) === 'angebot');
check('Bestand mit Anlagen/Einsätzen → Werkstatt', M.modusAus(null, { werkstatt: true }) === 'werkstatt');
check('wird geladen → Werkstatt (nichts verschwindet)', M.modusAus(null, undefined) === 'werkstatt');
check('nicht prüfbar → Werkstatt', M.modusAus(null, null) === 'werkstatt');
check('selbst „Werkstatt“ gewählt schlägt Daten', M.modusAus('1', { werkstatt: false }) === 'werkstatt');
check('selbst „Angebote“ gewählt schlägt Daten', M.modusAus('0', { werkstatt: true }) === 'angebot');
check('Merk-Schlüssel je Betrieb', M.modusKey('abc') === 'idx-werkstatt:abc');

// ── Ausstellen ───────────────────────────────────────────────────────────────
check('Angebot ohne Pro: Server entscheidet', !M.ausstellenVorabGesperrt('quote', false));
check('Rechnung ohne Pro: gesperrt', M.ausstellenVorabGesperrt('invoice', false));
check('Rechnung mit Pro: frei', !M.ausstellenVorabGesperrt('invoice', true));
check('Gratis-Grenze wie App/Server = 2', M.GRATIS_ANGEBOTE_JE_MONAT === 2);
const tq = M.proFehlerText('quote', 'AngebotDex');
check('Angebot-Text: Gratis-Angebote verbraucht, Entwurf bleibt', /2 kostenlosen Angebote/.test(tq) && /Entwurf bleibt gespeichert/.test(tq) && /AngebotDex Pro/.test(tq), tq);
check('Rechnungs-Text nennt den App-Namen', /Rechnungen ausstellen gibt es mit AngebotDex Pro/.test(M.proFehlerText('invoice', 'AngebotDex')));

// ── Abo-Texte ────────────────────────────────────────────────────────────────
const a = M.aboTexte('angebot', 'AngebotDex');
check('Gratis (Angebote): 2 Angebote, 5 KI-Proben, Logo', /2 Angebote im Monat/.test(a.gratis) && /5 KI-Proben/.test(a.gratis) && /Logo/.test(a.gratis), a.gratis);
check('Gratis (Angebote): keine Anlagen-Grenze', !/Anlagen/.test(a.gratis), a.gratis);
check('Gratis: kein falsches „Angebote bleiben Entwürfe“', !/Angebote bleiben Entwürfe/.test(a.gratis));
check('Pro (Angebote): unbegrenzt, Rechnungen, KI-Minuten', /unbegrenzt Angebote/.test(a.pro) && /Rechnungen/.test(a.pro) && /300 Minuten/.test(a.pro));
const w = M.aboTexte('werkstatt', 'AngebotDex');
check('Gratis (Werkstatt): Angebote + 3 Anlagen', /2 Angebote im Monat/.test(w.gratis) && /3 Anlagen/.test(w.gratis), w.gratis);

// ── Quelltext-Wächter ────────────────────────────────────────────────────────
const portal = lies('src/installateurdex/Portal.tsx');
check('Portal: Modus-Provider um die Routen', /<ModusProvider>\s*<Routes>/.test(portal));
// Stufe B (Team-Lead/Alex 01.12.2026): EINE Oberfläche für alle, Werkstatt nur als Zusatz „Anlagen & Wartung“
check('Portal: Start = Angebotsliste für alle mit Recht', /if \(can\('rechnungen'\)\) return <Navigate to=\{`\$\{base\}\/rechnungen`\} replace \/>;/.test(portal));
check('Portal: Werkstatt-Übersicht bleibt erreichbar (/werkstatt)', /<Route path="werkstatt" element=\{<Start \/>\} \/>/.test(portal));
const gruppen = (portal.match(/function groupsFor[\s\S]*?\n}\n/) ?? [''])[0];
const haupt = (gruppen.match(/id: 'haupt'[\s\S]*?\],\n\s*\},/) ?? [''])[0];
check('Portal: Hauptmenü ohne Werkstatt-Einträge', !!haupt && /ANGEBOTE/.test(haupt) && /PREISLISTE/.test(haupt) && !/ANFRAGEN|PLANTAFEL|WARTUNG|auswertungen|pruefpunkte/.test(haupt), haupt);
check('Portal: Zusatz „Anlagen & Wartung“ nur mit Werkstatt, einklappbar, mit allem Bestand', /\.\.\.\(werkstatt\s*\?\s*\[\s*\{\s*id: 'werkstatt',\s*title: 'Anlagen & Wartung',\s*collapsible: true/.test(gruppen) && ['ANFRAGEN', 'WARTUNG', 'PLANTAFEL', "'auswertungen/garantie'", "'auswertungen/kaeltemittel'", "'pruefpunkte'", "'einstellungen#preise'", "'profil'"].every((k) => gruppen.includes(k)));
check('Portal: kein zweites Menü mehr (kein Tagesgeschäft/Büro/Berichte-Block)', !/title: 'Tagesgeschäft'|title: 'Büro'|title: 'Berichte'|function angebotGroups/.test(portal));
check('Portal: Zeiten nur noch als „Zeiten (alt)“ und nur mit Bestand', /label: 'Zeiten \(alt\)'/.test(portal) && /zeitenAlt \? \[ZEITEN\]/.test(portal) && !/label: 'Zeiten', icon: Clock/.test(portal));
check('Portal: Einführung nie mehr von selbst', !/merkVerfuegbar/.test(portal) && !/setIntroOpen\(true\);\s*\}, \[/.test(portal));
check('Portal: Umschalter „Anlagen & Wartung ein-/ausblenden“', /setWerkstatt\(!werkstatt\)/.test(portal) && portal.includes('Anlagen & Wartung einblenden') && portal.includes('Anlagen & Wartung ausblenden'));
check('Portal: Handy-Leiste für alle gleich (mit Werkstatt: Anfragen)', /const mobile = bereit \? mobileFor\(werkstatt, isOwner, can\) : \[\];/.test(portal));
check('Portal: Gruppen merken sich auf/zu je Gruppe', /const gruppeKey = \(id: string\) => `idx-nav-\$\{id\}:\$\{userKey\}`;/.test(portal) && /toggleGruppe\(g\.id\)/.test(portal));
const beleg = lies('src/installateurdex/geld/Beleg.tsx');
check('Beleg: keine Vorab-Sperre für Angebote', /if \(ausstellenVorabGesperrt\(draft\.kind, pro\)\)/.test(beleg) && !/if \(!pro\) \{\n\s*setNotice\(\{ tone: 'error', text: <>Ausstellen gibt es mit/.test(beleg));
check('Beleg: Angebote mit Logo/Firmenfarbe wie die App', /buildInvoiceHtml\(doc\(\), \{ pro: pro \|\| quote,/.test(beleg));
check('Beleg: kein „InstallateurDex Pro“ mehr', !/InstallateurDex Pro/.test(beleg));
const api = lies('src/installateurdex/geld/api.ts');
check('api: Fehlertext je Belegart', /ISSUE_ERROR\(r\.error, inv\.kind\)/.test(api) && !/InstallateurDex Pro/.test(api));
const abo = lies('src/installateurdex/pages/Abo.tsx');
check('Abo: Texte aus aboTexte, nicht mehr „Angebote bleiben Entwürfe“', /aboTexte\(useModus\(\)\.modus, app\.name\)/.test(abo) && !/Angebote bleiben Entwürfe/.test(abo));
const liste = lies('src/installateurdex/geld/Rechnungen.tsx');
check('Liste: für alle „Neues Angebot“ zuerst und Filter „Alle“', /const defFilter: Filter = 'all';/.test(liste) && /<h1>Angebote &amp; Rechnungen<\/h1>\s*<div className="row">\s*<Link className="btn small" to=\{`\$\{base\}\/rechnungen\/neu\?art=angebot`\}>/.test(liste));
check('Liste: Leerzustand für Angebote', liste.includes('Noch keine Angebote.'));
const intro = lies('src/installateurdex/Einfuehrung.tsx');
check('Einführung: App-Name statt „InstallateurDex“', !/InstallateurDex/.test(intro));
const zeiten = lies('src/installateurdex/planung/Zeiten.tsx');
check('Zeiten: Überschrift „Zeiten (alt)“ + Hinweis Stempeluhr', zeiten.includes('<h1>Zeiten (alt)</h1>') && zeiten.includes('Die Stempeluhr ist nicht mehr Teil von'));
const data = lies('src/installateurdex/data.ts');
check('Daten: Werkstatt-Spuren ohne Beispiel-Objekte', /werkstattSpuren\(\)/.test(data) && /eq\('is_demo', true\)/.test(data) && /not\('site_id', 'in', liste\)/.test(data));

console.log(`angebotdex-portal: ${ok} ok, ${fail} falsch`);
process.exit(fail ? 1 : 0);
