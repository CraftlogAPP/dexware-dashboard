// ObjektDex-Bereich (src/objektdex): Verwalter legen Objekte und Leistungen an (12.12.2026, im ObjektDex-Repo
// supabase/NACHTRAG-VERWALTER-OBJEKTE-2026-12-12.sql). Hier: Gates der Seiten (Inhaber + Verwalter statt nur Inhaber),
// was beim Inhaber bleibt (Auftraggeber-Links, Stornos, Übernahme aus WinterDex), Gratis-Grenze je Rolle
// („Pro bucht der Inhaber des Betriebs.“ statt Kaufweg) und die Texte.
//   Aufruf:  node tests/objektdex-verwalter.test.mjs   (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau ObjektDex 21.12.2026)
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const web = (f) => import(pathToFileURL(path.join(here, '..', f)).href);
const ohneKommentar = (s) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

let ok = 0;
let fail = 0;
function check(name, cond, info) {
  if (cond) ok++;
  else {
    fail++;
    console.log('✗', name, info === undefined ? '' : JSON.stringify(info));
  }
}

// ── Gratis-Grenze je Rolle ───────────────────────────────────────────────────
const GR = await web('src/objektdex/grenze.ts');
const inh = GR.objektGrenzeText(false, 2);
const ver = GR.objektGrenzeText(false, 2, false);
check('Inhaber an der Grenze: Kaufweg in der App', /Pro schließt du in der ObjektDex-App unter „Abo“ ab\./.test(inh ?? ''), inh);
check('Verwalter an der Grenze: „Pro bucht der Inhaber des Betriebs.“, kein Kaufweg', /Pro bucht der Inhaber des Betriebs\./.test(ver ?? '') && !/unter „Abo“/.test(ver ?? ''), ver);
check('beide: „Alternativ ein anderes Objekt pausieren.“', /Alternativ ein anderes Objekt pausieren\.$/.test(inh ?? '') && /Alternativ ein anderes Objekt pausieren\.$/.test(ver ?? ''));
check('unter der Grenze / mit Pro: für beide frei', GR.objektGrenzeText(false, 1, false) === null && GR.objektGrenzeText(true, 9, false) === null);
check('Server-Ablehnung je Rolle, OBJEKT_GRENZE_SERVER = Inhaber-Satz',
  GR.OBJEKT_GRENZE_SERVER === GR.objektGrenzeServer(true) && /Pro bucht der Inhaber/.test(GR.objektGrenzeServer(false)) && !/unter „Abo“/.test(GR.objektGrenzeServer(false)));

// importObjekte.ts zieht React-freie Helfer, aber auch winterdex/lib — nur den Text prüfen
const imp = lies('src/objektdex/importObjekte.ts');
check('Import: limitText(d, allowance, inhaber) mit proWeg(inhaber)', /export function limitText\(d: Pick<ObjektImportDaten, 'pro' \| 'aktiv'>, allowance: number, inhaber = true\)/.test(imp) &&
  /\$\{proWeg\(inhaber\)\}/.test(imp) && /limitText: \(allowance\) => limitText\(d, allowance, inhaber\)/.test(imp) && !/Pro schließt du/.test(imp));

// ── Seiten: Inhaber + Verwalter ──────────────────────────────────────────────
const props = ohneKommentar(lies('src/objektdex/pages/Properties.tsx'));
check('Objekte: „Objekt anlegen“ und „Leistungen für mehrere Objekte“ für Verwalter', /const verwaltet = isOwnerOrAdmin\(role\);/.test(props) &&
  /\{verwaltet && \(\s*<div className="row kopf-knoepfe" style=\{\{ gap: 8 \}\}>\s*<Link className="btn ghost" to=\{`\$\{base\}\/objekte\/leistungen`\}>/.test(props));
check('Objekte: Excel-Import für Verwalter, „aus WinterDex“ nur Inhaber', /\{verwaltet && \(\s*<p className="small"[\s\S]{0,120}\{role === 'owner' && dexwareAngeboteSichtbar\(\) && \(\s*<>\s*<Link to=\{`\$\{base\}\/aus-winterdex`\}>aus WinterDex<\/Link>/.test(props) &&
  /<Link to=\{`\$\{base\}\/objekte\/import`\}>aus einer Excel-Liste<\/Link>/.test(props));
const imPage = ohneKommentar(lies('src/objektdex/pages/ObjekteImport.tsx'));
check('Excel-Import-Seite: Inhaber und Verwalter, Grenze je Rolle', /\{!isOwnerOrAdmin\(role\) \? \(\s*<div className="info-box">Objekte legen in ObjektDex der Inhaber und die Verwalter an\.<\/div>/.test(imPage) &&
  /objektImportAdapter\(data, state\.data, inhaber\)/.test(imPage) && /const inhaber = role === 'owner';/.test(imPage));
const leist = ohneKommentar(lies('src/objektdex/pages/Leistungen.tsx'));
check('Leistungen für mehrere Objekte: Inhaber und Verwalter', /if \(!isOwnerOrAdmin\(role\)\) return <div className="info-box">Leistungen legen in ObjektDex der Inhaber und die Verwalter an\.<\/div>;/.test(leist));
const ov = ohneKommentar(lies('src/objektdex/pages/Overview.tsx'));
check('Heute leer: „Objekt anlegen“/Excel für Verwalter, WinterDex-Übernahme nur Inhaber', /\{isOwnerOrAdmin\(role\) \? \(\s*<div className="od-empty-wege">/.test(ov) &&
  /\{role === 'owner' && dexwareAngeboteSichtbar\(\) && \(\s*<Link className="btn ghost small" to=\{`\$\{base\}\/aus-winterdex`\}>/.test(ov) && /Der Inhaber oder ein Verwalter legt sie/.test(ov));
const pd = ohneKommentar(lies('src/objektdex/pages/PropertyDetail.tsx'));
check('Objekt: Bearbeiten, Pausieren/Aktivieren, Leistungen (＋, Ändern, Beenden) für Verwalter', /const verwaltet = isOwnerOrAdmin\(role\);/.test(pd) &&
  /\{verwaltet && \(\s*<>\s*<button className="btn ghost small" onClick=\{\(\) => setEditing\(true\)\}>/.test(pd) &&
  /\{verwaltet && \(\s*<div className="row"[^>]*>\s*\{festeTermine && \([\s\S]{0,260}?\)\}\s*<button className="btn small" onClick=\{\(\) => setSvcEdit\('new'\)\}>/.test(pd) && /\{verwaltet && <th><\/th>\}/.test(pd) &&
  /\{verwaltet && \(\s*<td className="od-actions">/.test(pd));
check('Objekt: Auftraggeber-Link bleibt beim Inhaber', /\{owner && \(\s*<Link className="btn ghost small" to=\{`\$\{base\}\/links\?objekt=\$\{p\.id\}`\}>\s*Auftraggeber-Link/.test(pd));
check('Objekt: Gratis-Grenze/Server-Ablehnung mit der Rolle', /grenzePruefen\(data, owner\)/.test(pd) && /mitGrenzText\(data\.setPropertyActive\(p\.id, !p\.active\), owner\)/.test(pd) &&
  /grenzePruefen\(data, inhaber, neuId\)/.test(pd) && /mitGrenzText\(data\.saveProperty\(eingabe, seit\), inhaber\)/.test(pd) && /objektGrenzeServer\(inhaber\)/.test(pd) && !/OBJEKT_GRENZE_SERVER/.test(pd));

// ── bleibt beim Inhaber ──────────────────────────────────────────────────────
check('Auftraggeber-Links: Seite und Menü nur Inhaber', /if \(role !== 'owner'\) return <div className="info-box">Auftraggeber-Links verwaltet nur der Inhaber/.test(lies('src/objektdex/pages/Links.tsx')) &&
  /\{role === 'owner' && <NavLink to=\{`\$\{base\}\/links`\}>/.test(lies('src/objektdex/ObjektdexArea.tsx')));
const ops = lies('src/objektdex/pages/Operations.tsx');
check('Stornieren nur Inhaber', (ops.match(/\{role === 'owner' && /g) || []).length === 2);
const aw = lies('src/objektdex/pages/AusWinterdex.tsx');
check('Übernahme aus WinterDex nur Inhaber, Verwalter bekommt den Weg zu „Objekte“', /\) : role !== 'owner' \? \(/.test(aw) && /Die Übernahme aus WinterDex macht der Inhaber\./.test(aw) &&
  /role === 'admin' && <> Als Verwalter legst du Objekte unter/.test(aw));

// ── Texte ────────────────────────────────────────────────────────────────────
const data = lies('src/objektdex/data.ts');
check('Fehler nennen Inhaber und Verwalter', /Objekte verwalten nur Inhaber und Verwalter/.test(data) && /nur Inhaber und Verwalter können Objekte pausieren/.test(data) &&
  (data.match(/Leistungen verwalten nur Inhaber und Verwalter/g) || []).length === 2 && !/verwaltet nur der Inhaber/.test(data));
const team = lies('src/objektdex/pages/Team.tsx');
check('Team: Einleitung und „zum Verwalter machen?“ nennen Objekte und Leistungen', /Der Inhaber und die Verwalter \(vom Inhaber ernannt\) verwalten Objekte und Leistungen/.test(team) &&
  /Verwalter dürfen zusätzlich Objekte und Leistungen anlegen und verwalten/.test(team) && !/Objekte, Leistungen, Stornos, Auftraggeber-Links und das Abo bleiben bei dir/.test(team));
check('nirgends mehr „Objekte legt in ObjektDex nur der Inhaber an“', !['Properties', 'ObjekteImport', 'Leistungen', 'Overview', 'AusWinterdex'].some((f) => /legt in ObjektDex nur der Inhaber an/.test(lies(`src/objektdex/pages/${f}.tsx`))));

console.log(`\nobjektdex-verwalter: ${ok} ok, ${fail} Fehler`);
process.exit(fail ? 1 : 0);
