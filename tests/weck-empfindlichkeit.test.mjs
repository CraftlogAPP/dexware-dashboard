// WinterDex: „Wecken bei“ (Weck-Empfindlichkeit je Betrieb, 10.12.2026) im Dashboard — ohne Browser und ohne Netz.
//   [1] Werte und Texte (gleich wie die App: WinterDex mobile/src/lib/weckEmpfindlichkeit.ts)
//   [2] Laden: Spalte fehlt (Nachtrag noch nicht eingespielt) → null (Wahl unsichtbar); Speichern über weck_empfindlichkeit_setzen
//   [3] Quelltext: Wahl in der Karte Wetter-Guide/Glätte-Frühwarnung, nur Inhaber + Verwalter ändern, Mitarbeiter sehen sie
//   [4] Hilfe: Erklärung unter jeder Stufe, Hinweis „Neu: Einsatz-Wecker“, Einführung (PDF) in der Navigation
//
//   Aufruf:  node tests/weck-empfindlichkeit.test.mjs        (Node ab 22.18, liest die .ts-Dateien direkt)
import './i18n-quelle.mjs'; // Quelltext-Prüfungen sehen den deutschen Wortlaut (Sprach-Umbau)
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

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
const lies = (f) => readFileSync(path.join(here, '..', f), 'utf8').replace(/\r\n/g, '\n');
const W = await import(pathToFileURL(path.join(here, '..', 'src/winterdex/weckEmpfindlichkeit.ts')).href);

let ok = 0;
let fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? '  ok  ' : 'FEHLER'}  ${name}${cond || !extra ? '' : '  → ' + extra}`);
};
const fehlerVon = async (fn) => {
  try {
    await fn();
    return null;
  } catch (e) {
    return e.message;
  }
};

console.log('\n[1] Werte und Texte');
{
  check('drei Stufen: auto · jede · eis_schnee', JSON.stringify(W.WECK_STUFEN) === '["auto","jede","eis_schnee"]');
  check('Beschriftung wie in der App', W.WECK_TITEL === 'Wecken bei' && W.WECK_NAME.auto === 'Automatisch (empfohlen)' && W.WECK_NAME.jede === 'Jeder Glättegefahr (auch Reif)' && W.WECK_NAME.eis_schnee === 'Nur Eis und Schnee');
  check('Mitarbeiter: „Eingestellt von der Leitung“', W.WECK_LEITUNG === 'Eingestellt von der Leitung');
  check('leer/unbekannt → Automatisch (wie der Worker)', W.weckStufeAus(null) === 'auto' && W.weckStufeAus('x') === 'auto' && W.weckStufeAus('jede') === 'jede' && W.weckStufeAus('eis_schnee') === 'eis_schnee');
  check('streng (Worker 0.9.22): Automatisch nennt die klaren Lagen, Reif + Unsicheres still; Leitung kann selbst wecken',
    /^Geweckt wird nur bei klarer Lage: .*Schnee ab 2 cm.*ab Orange\. Reif und unsichere Lagen kommen still/.test(W.WECK_HILFE.auto) && /^Noch strenger: /.test(W.WECK_HILFE.eis_schnee) &&
      /Im Zweifel weckt WinterDex nicht – die Leitung kann jederzeit selbst alle wecken \(Einsatz anordnen\)\.$/.test(W.WECK_GILT) && !/Schnee, Eisregen und überfrierende Nässe wecken immer|fehlen diese Daten/.test(Object.values(W.WECK_HILFE).join(' ') + W.WECK_GILT));
  check('Erklärung je Stufe, nie „verpasst nichts“/„garantiert“', Object.keys(W.WECK_HILFE).join() === 'auto,jede,eis_schnee' && !/verpasst|garantier/i.test(Object.values(W.WECK_HILFE).join(' ') + W.WECK_GILT));
}

console.log('\n[2] Laden und Speichern (Supabase-Attrappe)');
{
  const leser = (antwort) => ({ from: () => ({ select: (c) => ({ eq: () => ({ maybeSingle: async () => (c === 'weck_empfindlichkeit' ? antwort : { data: null, error: { message: 'falsche Spalte ' + c } }) }) }) }) });
  check('Spalte fehlt (42703) → null = Wahl unsichtbar', (await W.ladeWeckStufe(leser({ data: null, error: { code: '42703', message: 'column org.weck_empfindlichkeit does not exist' } }), 'o')) === null);
  check('Netz weg (wirft) → null', (await W.ladeWeckStufe({ from: () => { throw new TypeError('fetch failed'); } }, 'o')) === null);
  check('leer → Automatisch', (await W.ladeWeckStufe(leser({ data: { weck_empfindlichkeit: null }, error: null }), 'o')) === 'auto');
  check('eis_schnee → eis_schnee', (await W.ladeWeckStufe(leser({ data: { weck_empfindlichkeit: 'eis_schnee' }, error: null }), 'o')) === 'eis_schnee');
  let gerufen = null;
  const rpc = (antwort) => ({ rpc: async (f, args) => ((gerufen = { f, args }), antwort) });
  check('Speichern ruft weck_empfindlichkeit_setzen(p_org, p_stufe)', (await W.speichereWeckStufe(rpc({ data: 'jede', error: null }), 'org-1', 'jede')) === 'jede' && gerufen.f === 'weck_empfindlichkeit_setzen' && gerufen.args.p_org === 'org-1' && gerufen.args.p_stufe === 'jede', JSON.stringify(gerufen));
  check('„auto“ → Antwort auto (Server speichert leer)', (await W.speichereWeckStufe(rpc({ data: 'auto', error: null }), 'o', 'auto')) === 'auto');
  gerufen = null;
  check('unbekannte Auswahl → Fehler ohne Server-Aufruf', (await fehlerVon(() => W.speichereWeckStufe(rpc({ data: null, error: null }), 'o', 'laut'))) === 'Unbekannte Auswahl.' && gerufen === null);
  check('Server lehnt ab (Mitarbeiter) → verständliche Meldung', (await fehlerVon(() => W.speichereWeckStufe(rpc({ data: null, error: { code: '42501', message: 'nur Inhaber' } }), 'o', 'jede'))) === 'Nur Inhaber oder Verwalter können das ändern.');
  check('Serverfehler → „Nicht gespeichert: …“', (await fehlerVon(() => W.speichereWeckStufe(rpc({ data: null, error: { code: 'XX000', message: 'internal' } }), 'o', 'jede'))) === 'Nicht gespeichert: internal');
}

console.log('\n[3] Quelltext');
{
  const team = lies('src/components/TeamPage.tsx');
  const karte = lies('src/winterdex/GlaetteFruehwarnung.tsx');
  check('Team-Seite: Karte nur bei WinterDex (Betrieb in DE/AT/CH), Inhaber + Verwalter (canTeam) dürfen ändern', /app\.id === 'winterdex' && orgCtx && faehigFuer\(orgCtx\.org\.land\)\.glaetteWeckung && <GlaetteFruehwarnung client=\{client\} orgId=\{orgCtx\.org\.id\} darf=\{canTeam\} \/>/.test(team));
  check('Wahl wird je Betrieb geladen und nur gezeigt, wenn die Spalte da ist', /useAsync\(\(\) => ladeWeckStufe\(client, orgId\), \[client, orgId\]\)/.test(karte) && /\{weck != null && <WeckWahl wert=\{weck\} darf=\{darf\} busy=\{weckBusy\} aendern=\{weckAendern\} \/>\}/.test(karte));
  check('Karte bleibt unsichtbar ohne Uhrzeit, ohne Wahl und ohne Wetter-Guide', /if \(wert == null && weck == null && !live\) return null;/.test(karte));
  check('Inhaber/Verwalter: drei Auswahlknöpfe (WECK_STUFEN), gesperrt während des Speicherns', /<fieldset (?:ref=\{hinrollen\} )?className="wg-weck" disabled=\{busy\}/.test(karte) && /\{WECK_STUFEN\.map\(\(s\) => \(\s*<label key=\{s\}>\s*<input type="radio" name="wg-weck" value=\{s\} checked=\{wert === s\} onChange=\{\(\) => void aendern\(s\)\} \/>/.test(karte));
  check('Mitarbeiter: nur Anzeige + „Eingestellt von der Leitung“', /if \(!darf\)\s*return \(/.test(karte) && /\{WECK_TITEL\}: <b>\{WECK_NAME\[wert\]\}<\/b> — \{WECK_LEITUNG\}\./.test(karte));
  check('Mitarbeiter: Erklärung zur gewählten Stufe + „gilt für den ganzen Betrieb“', /\{WECK_HILFE\[wert\]\} \{WECK_GILT\}/.test(karte));
  check('Inhaber/Verwalter: unter JEDER Stufe ihre Erklärung, darunter „gilt für den ganzen Betrieb“', /<span className="wg-weck-name">\{WECK_NAME\[s\]\}<\/span>\s*<span className="muted small wg-weck-text">\{WECK_HILFE\[s\]\}<\/span>/.test(karte) && /id="wg-weck-hilfe"[^>]*>\s*\{WECK_GILT\}\s*<\/p>\s*<\/fieldset>/.test(karte));
  check('Speichern über speichereWeckStufe, Meldung „Gespeichert — Wecken bei: …“, Fehler sichtbar', /speichereWeckStufe\(client, orgId, s\)/.test(karte) && /Gespeichert — \{WECK_TITEL\}: \{WECK_NAME\[weckOk\]\}\./.test(karte) && /\{weckErr && <div className="error-box"/.test(karte));
}

console.log('\n[4] Hilfe');
{
  const area = lies('src/winterdex/WinterdexArea.tsx');
  const links = lies('src/winterdex/hilfeLinks.ts');
  const neu = lies('src/winterdex/NeuWeckerHinweis.tsx');
  const uebersicht = lies('src/winterdex/pages/Overview.tsx');
  const steuerung = lies('src/winterdex/EinsatzSteuerung.tsx');
  check('Einführung (PDF): feste Adresse auf winterdex.dexware.app', /EINFUEHRUNG_URL = 'https:\/\/winterdex\.dexware\.app\/assets\/einfuehrung\.pdf'/.test(links));
  check('Einführung + Fahrer-Anleitung: im Ausland die Fassung in der eigenen Sprache, Deutsch unverändert', /\$sprache\(\) === 'de' \? url : url\.replace\(\/\\\.pdf\$\/, `-\$\{\$sprache\(\)\}\.pdf`\)/.test(links));
  check('Navigation: „Einführung (PDF)“ vor „Fehler melden“, neuer Tab ohne Opener', /<a href=\{einfuehrungUrl\(\)\} target="_blank" rel="noopener noreferrer"[^>]*>\s*<BookOpen className="i" aria-hidden \/> Einführung \(PDF\)\s*<\/a>\s*(\{\/\*[^*]*\*\/\}\s*<a href=\{fahrerUrl\(\)\}[^>]*>\s*<Car className="i" aria-hidden \/> Anleitung für Fahrer \(PDF\)\s*<\/a>\s*)?<NavLink to=\{`\$\{base\}\/rueckmeldung`\}>/.test(area));
  check('Navigation: „Anleitung für Fahrer (PDF)“ direkt nach der Einführung, feste Adresse, neuer Tab ohne Opener', /FAHRER_URL = 'https:\/\/winterdex\.dexware\.app\/assets\/fahrer\.pdf'/.test(links) && /Einführung \(PDF\)\s*<\/a>\s*\{\/\*[^*]*\*\/\}\s*<a href=\{fahrerUrl\(\)\} target="_blank" rel="noopener noreferrer"[^>]*>\s*<Car className="i" aria-hidden \/> Anleitung für Fahrer \(PDF\)\s*<\/a>/.test(area));
  check('Hinweis „Neu: Einsatz-Wecker“ nur für Inhaber/Verwalter auf der Übersicht (Betrieb in DE/AT/CH)', /\{chef && \(state\.data\?\.properties\.length \?\? 0\) > 0 && faehigFuer\(orgCtx\.org\.land\)\.glaetteWeckung && <NeuWeckerHinweis team="team" \/>\}/.test(uebersicht));
  check('Hinweis: einmal (Merker beim Zeigen), „Alles klar“, Weg zu „Wecken bei“ und zur Einführung', /neuWeckerFaellig\(uid, angelegt, Date\.now\(\)\)/.test(neu) && /if \(stand === 'offen'\) neuWeckerMerken\(uid\);/.test(neu) && /Alles klar/.test(neu) && /<Link className="btn ghost" to=\{`\$\{team\}#wecken`\}>/.test(neu) && /href=\{einfuehrungUrl\(\)\}/.test(neu));
  const karte = lies('src/winterdex/GlaetteFruehwarnung.tsx');
  const guide = lies('src/winterdex/wetterGuide.ts');
  check('„Wecken bei“ = eine Wahl je Betrieb, nur Inhaber und Verwalter, Menüweg wie in der App (Einstellungen → Mitteilungen einstellen)', /Eine Wahl für den ganzen Betrieb: .*Ändern können nur Inhaber und Verwalter – hier oder in der App unter Einstellungen → Mitteilungen einstellen\. Die Mitarbeiter sehen die Wahl nur\./.test(karte) && /„Wecken bei“ gelten für den ganzen Betrieb – die legen nur Inhaber und Verwalter fest\./.test(guide) && /Inhaber und Verwalter legen für den ganzen Betrieb fest/.test(neu) && /Einstellungen → Mitteilungen einstellen/.test(neu));
  check('Hinweis „Neu“: Automatisch = nur klare Lage, Leitung kann selbst alle wecken', /geweckt wird nur bei klarer Lage, Reif und\s+unsichere Lagen kommen still\. Im Zweifel weckt WinterDex nicht – die Leitung kann jederzeit selbst alle wecken\s+\(Einsatz anordnen\)\./.test(neu) && !/wenn die Wetterdaten\s+sicher nur Reif zeigen/.test(neu));
  check('Einsatz anordnen: Einleitung sagt, wann das Handy klingelt', /Unter „Handy klingelt“ legst du fest, ob das Handy sofort, erst zur Einsatzzeit oder gar nicht wie ein\s+Wecker klingelt\./.test(steuerung));
}

console.log(`\n${fail === 0 ? 'ALLES GRÜN' : 'FEHLER'}: ${ok} ok, ${fail} Fehler`);
process.exit(fail === 0 ? 0 : 1);
