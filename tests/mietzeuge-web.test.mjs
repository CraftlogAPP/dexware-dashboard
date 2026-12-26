// Mietzeuge im Browser (02.12.2026): Logik der Web-Ansicht ohne Server.
//   [1] Mietakte laden wie der Abgleich der App (membership → org → Tabellen je org_id, Räume mit entfernten)
//   [2] Wohnungen/Protokolle/Räume wie die App: Reihenfolge, Räume vom Abschluss (snap), Vergleich Einzug ↔ Auszug
//   [3] Wohnungs-Paket NUR vom Server (flat.unlocked_at), kein Kauf und kein Testschalter im Browser
//   [4] Beweiskette unangetastet: im Bereich kein Schreiben (insert/update/upsert/delete/rpc/upload/remove)
//   [5] PDF wie App: Prüfcode + QR + Prüfseite, Fotos nur sichere Quellen, Unterschrift nur Pfad, Texte maskiert
//   [6] Kaution: Zeitplan nach Landesregel, Monatsende gekappt, Kalendertage in Ortszeit
//   [6c] Andere Länder: neutral wie die App, Währung des Landes; DE, AT und CH unverändert
//   [7] Registry/Anmeldung: unlisted, eigene Marke, kein Suite-Abo, anon-Schlüssel
//   Aufruf: node tests/mietzeuge-web.test.mjs
process.env.TZ = 'Europe/Vienna';
import { check, ende, lade, quelle } from './q-helfer.mjs';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const code = (f) => quelle(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const A = await lade('src/mietzeuge/lib/akte.ts');
const D = await lade('src/mietzeuge/data.ts');
const PDF = await lade('src/mietzeuge/pdf.ts');
const DEP = await lade('src/mietzeuge/lib/deposit.ts');
const U = await lade('src/mietzeuge/lib/util.ts');
const MK = await lade('src/mietzeuge/lib/marks.ts');
const { daten } = await lade('src/dev/beispiel/mietzeuge.ts');
const C = await lade('src/dev/beispiel/client.ts');

console.log('\n[1 Mietakte laden]');
const sb = C.beispielClient(daten);
const akte = await D.loadAkte(sb, daten.nutzer.id);
{
  check('Mietakte über membership → org', akte?.org.name === 'Lena Hoffmann' && akte.org.land === 'DE' && akte.role === 'owner');
  check('alle Tabellen der Mietakte', akte.flats.length === 2 && akte.protocols.length === 4 && akte.items.length > 100 && akte.readings.length === 4 && akte.defects.length === 3);
  check('fremdes Konto ohne Mietakte → null', (await D.loadAkte(sb, 'b0000099-0000-4000-8000-000000000001')) === null);
  // Abfragen: je org_id, gelöschte nur bei Räumen (abgeschlossene Protokolle zeigen ihre Räume von damals)
  const log = [];
  const spion = {
    from: (t) => {
      const q = { t, f: [] };
      log.push(q);
      const b = {
        select: () => b,
        eq: (c, v) => (q.f.push(`${c}=${v}`), b),
        order: () => b,
        limit: () => b,
        range: () => b,
        maybeSingle: async () => ({ data: t === 'membership' ? { org_id: 'o1', role: 'owner' } : { id: 'o1', name: 'X', land: 'AT' }, error: null }),
        then: (res) => res({ data: [], error: null }),
      };
      return b;
    },
  };
  await D.loadAkte(spion, 'u1');
  const f = Object.fromEntries(log.map((q) => [q.t, q.f.join('&')]));
  check('membership nach eigenem Konto, org nach id', f.membership === 'user_id=u1' && f.org === 'id=o1');
  check('flat/protocol/item/reading/defect: org_id + deleted=false', ['flat', 'protocol', 'item', 'reading', 'defect'].every((t) => f[t] === 'org_id=o1&deleted=false'), f);
  check('room: org_id auch mit entfernten Räumen', f.room === 'org_id=o1');
}

console.log('\n[2 Wohnungen, Protokolle, Räume, Vergleich]');
{
  const flats = A.flatsSorted(akte.flats);
  check('aktuelle Wohnung zuerst, ausgezogene danach', flats[0].name === 'Lindenstraße 12' && flats[1].name === 'Gartenweg 5');
  check('Beispielwohnung (is_demo) zuletzt, gelöschte weg', A.flatsSorted([{ ...flats[0], id: 'd', is_demo: true }, { ...flats[1], id: 'x', deleted: true }, flats[1]]).map((x) => x.id).join() === `${flats[1].id},d`);
  const f1 = flats[0];
  const ps = A.protocolsOf(akte, f1.id);
  check('Protokolle neueste zuerst', ps[0].kind === 'interim' && ps[1].kind === 'move_in');
  const p = ps[1];
  // Raum nach dem Abschluss umbenannt und ein anderer entfernt: das Protokoll zeigt die Namen von damals
  const a2 = structuredClone(akte);
  const wohn = a2.rooms.find((r) => r.flat_id === f1.id && r.name === 'Wohnzimmer');
  wohn.name = 'Wohn-Ess-Zimmer';
  const bad = a2.rooms.find((r) => r.flat_id === f1.id && r.name === 'Bad');
  bad.deleted = true;
  const namen = A.protocolRooms(a2, p).map((r) => r.name);
  check('abgeschlossenes Protokoll: Räume mit Namen vom Abschluss, auch entfernte', namen.includes('Wohnzimmer') && namen.includes('Bad') && !namen.includes('Wohn-Ess-Zimmer'));
  check('Entwurf: aktuelle Räume (ohne entfernte)', !A.protocolRooms(a2, { ...p, status: 'draft' }).some((r) => r.name === 'Bad'));
  const pr = A.progress(A.itemsOf(akte, p.id));
  check('Fortschritt Einzug: alle Punkte erfasst, 4 Mängel, 9 Fotos', pr.done === pr.total && pr.defects === 4 && pr.photos === 9, pr);
  check('Prüfcode-Stand: Einzug mit Code, Zwischenstand nur Prüfsumme', A.sealState(p) === 'code' && A.sealState(ps[0]) === 'hash' && A.sealState({ ...ps[0], status: 'draft' }) === 'draft');
  check('Unterschriften: beide / allein / fehlt', A.signState(p).text === 'Beide haben unterschrieben' && A.signState(ps[0]).text === 'Unterschrieben (allein)' && A.signState({ ...p, sign_other_svg: null }).text === 'Nur Mieter/in hat unterschrieben');
  const f2 = flats[1];
  const vor = A.moveInOf(akte, f2.id);
  const nach = A.moveOutOf(akte, f2.id);
  const rows = A.compare(akte, vor, nach).filter((r) => r.before?.state === 'defect' || r.after?.state === 'defect');
  const k = (kind) => rows.filter((r) => r.kind === kind).length;
  check('Vergleich Gartenweg: 1 schon beim Einzug, 1 neu, 1 inzwischen behoben', k('preexisting') === 1 && k('new_defect') === 1 && k('fixed') === 1, rows.map((r) => r.kind));
  check('Link zur Prüfseite wie die App', A.verifyUrl('K7Q2-M9XA-4TPC') === 'https://mietzeuge.dexware.app/verify/?c=K7Q2-M9XA-4TPC');
}

console.log('\n[3 Wohnungs-Paket nur vom Server]');
{
  check('freigeschaltet nur mit unlocked_at (oder Beispielwohnung)', A.isUnlocked({ unlocked_at: '2026-01-01T00:00:00Z' }) && A.isUnlocked({ is_demo: true }) && !A.isUnlocked({ unlocked_at: null }) && !A.isUnlocked(null));
  const src = ['src/mietzeuge/MietzeugeArea.tsx', 'src/mietzeuge/parts.tsx', 'src/mietzeuge/data.ts', 'src/mietzeuge/lib/akte.ts', ...readdirSync(path.resolve(import.meta.dirname, '../src/mietzeuge/pages')).map((f) => `src/mietzeuge/pages/${f}`)].map(code).join('\n');
  check('kein Kauf, kein Freischalten, kein Testschalter im Browser', !/unlock_flat|claim_guest|purchase|paddle|revenuecat|webCheckout|testUnlock|pay\.rev\.cat/i.test(src));
  check('Vergleich als PDF nur mit Paket (sonst Hinweis „in der App freischalten“)', /\{unlocked \? \(\s*<button[^>]*onClick=\{\(\) => void vergleich\(\)\}/.test(quelle('src/mietzeuge/pages/Protokolle.tsx')) && /if \(!before \|\| !after \|\| !unlocked\) return;/.test(quelle('src/mietzeuge/pages/Protokolle.tsx')));
}

console.log('\n[4 Beweiskette unangetastet — nur lesen]');
{
  const alle = [];
  const sammle = (d) => {
    for (const f of readdirSync(d)) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) sammle(p);
      else if (/\.(ts|tsx)$/.test(f)) alle.push(path.relative(path.resolve(import.meta.dirname, '..'), p).replace(/\\/g, '/'));
    }
  };
  sammle(path.resolve(import.meta.dirname, '../src/mietzeuge'));
  const schreibt = alle.filter((f) => /\.(insert|update|upsert|delete|upload|remove|rpc)\(/.test(code(f)));
  check('src/mietzeuge schreibt nichts (kein insert/update/upsert/delete/rpc/upload/remove)', schreibt.length === 0, schreibt);
  check('Fotos nur über signierte Links aus dem Bucket „mietakte“', /export const BUCKET = 'mietakte'/.test(quelle('src/mietzeuge/data.ts')) && /createSignedUrls/.test(quelle('src/mietzeuge/data.ts')));
}

console.log('\n[5 PDF wie die App]');
{
  const p = akte.protocols.find((x) => x.seal_code === 'K7Q2-M9XA-4TPC');
  const urls = Object.fromEntries(Object.entries(daten.fotos).map(([k, v]) => [k.replace(/^mietakte\//, ''), v]));
  const html = PDF.protocolHtml(akte, p, urls);
  check('Prüfcode, Server-Zeitstempel, Prüfsumme und Link zur Prüfseite', html.includes('Prüfcode K7Q2-M9XA-4TPC') && html.includes('Server-Zeitstempel') && html.includes(p.chain_hash) && html.includes('https://mietzeuge.dexware.app/verify/?c=K7Q2-M9XA-4TPC'));
  check('QR-Code zur Prüfseite (SVG)', /<div class="qr"><svg[\s\S]*?<\/svg><\/div>/.test(html));
  check('Fotos eingebettet mit Prüfsumme, Galerie-Foto gekennzeichnet, Markierung als Ebene', (html.match(/<figure/g) ?? []).length >= 9 && html.includes('aus der Galerie – nicht in der App aufgenommen') && html.includes('rot markiert (Original unverändert)') && /#[0-9a-f]{16}/.test(html));
  check('Räume mit Namen vom Abschluss, Zähler, Schlüssel, Unterschriften', /<h2>Wohnzimmer <span class="muted"[^>]*>· \d+ Prüfpunkte/.test(html) && html.includes('Zählerstände') && html.includes('18342,6') && html.includes('Wohnungsschlüssel') && (html.match(/<svg viewBox="0 0 300 120"/g) ?? []).length === 2);
  // Gegenproben: fremde Bildquelle, Skript im Text, kaputte Unterschrift
  const a2 = structuredClone(akte);
  const it = a2.items.find((i) => i.protocol_id === p.id && i.files?.length);
  it.note = '<img src=x onerror=alert(1)>';
  it.files = [{ path: 'o/1.jpg', name: 'x', mime: 'image/jpeg', sha256: 'a'.repeat(64) }];
  const p2 = { ...a2.protocols.find((x) => x.id === p.id), sign_tenant_svg: 'M0 0"/><script>alert(1)</script>' };
  const h2 = PDF.protocolHtml(a2, p2, { 'o/1.jpg': 'https://boese.example/x.jpg' });
  check('fremde Bildadresse wird nicht eingebettet (nur data:/Supabase-Links)', !h2.includes('boese.example'));
  check('Texte maskiert, kaputte Unterschrift wird nicht eingesetzt', !h2.includes('<img src=x') && h2.includes('&lt;img src=x') && !h2.includes('<script>'));
  check('Markierung nur mit gültigen Zahlen', MK.marksSvg({ aspect: 1.3, strokes: [[0.1, 0.2, 'x']] }) === '' && MK.marksSvg({ aspect: 1.3, strokes: [[0.1, 0.2, 0.3, 0.4]] }).startsWith('<svg'));
  const f2 = A.flatsSorted(akte.flats)[1];
  const cmp = PDF.compareHtml(akte, A.moveInOf(akte, f2.id), A.moveOutOf(akte, f2.id), urls);
  check('Vergleichsbericht: Kennzahlen + beide Prüfcodes', /Schon beim Einzug<b>1<\/b>/.test(cmp) && /Neu seit Einzug<b>1<\/b>/.test(cmp) && cmp.includes('T6LB-Q4ZM-9XRA') && cmp.includes('P2WF-7CJN-5KUS'));
  const p3 = akte.protocols.find((x) => x.kind === 'interim');
  check('ohne Prüfcode: ehrlicher Hinweis „Prüfsumme ohne Server-Zeitstempel“', PDF.protocolHtml(akte, p3, urls).includes('Prüfsumme ohne Server-Zeitstempel'));
  // Angleichung an die App (fix/pdf-schnell 02.12.2026)
  check('A4 und Seitenfuß „Seite x von y“ (@page)', /@page \{ size: A4;/.test(html) && /counter\(page\) " von " counter\(pages\)/.test(html));
  check('Fotos ganz, ohne Zuschnitt (kein object-fit: cover, Rahmen mit max-width/max-height)', !/object-fit:\s*cover/.test(PDF.PDF_CSS) && /\.photos img \{ display: block; max-width: 118pt; max-height: 118pt; width: auto; height: auto; \}/.test(PDF.PDF_CSS) && (html.match(/<div class="rahmen"><(img|div class="mk")/g) ?? []).length >= 9);
  check('Markierung in Bildgröße (Breite UND Höhe, kein Verzerren)', /<div class="mk" style="width:[\d.]+pt;height:[\d.]+pt">/.test(html));
  check('„PDF erstellt am …“ und Tabellenkopf auf jeder Seite', /PDF erstellt am \d\d\.\d\d\.\d{4}, \d\d:\d\d Uhr/.test(html) && /thead \{ display: table-header-group; \}/.test(html) && /<thead><tr><th>Prüfpunkt<\/th>/.test(html));
  check('immer hell (color-scheme light, weißer Grund)', /color-scheme: light only/.test(html) && /html, body \{ background: #FFFFFF; \}/.test(html));
  check('Unterschrift über der Linie (border-bottom), Linie nicht mehr oben', /\.sig svg, \.sig \.leer \{[^}]*border-bottom/.test(PDF.PDF_CSS) && !/\.sig div \{[^}]*border-top/.test(PDF.PDF_CSS));
  const mitMangel = akte.protocols.map((x) => PDF.protocolHtml(akte, x, urls)).find((h) => /<span class="pill red">/.test(h));
  check('Mängel im Überblick, wenn Mängel da sind', !!mitMangel && mitMangel.includes('<h2>Mängel im Überblick</h2>'));
  const ohneHash = { ...p3, chain_hash: null, seal_code: null, status: 'signed' };
  check('abgeschlossen ohne Prüfsumme → „Abgeschlossen am …“, nicht „Entwurf“', /<b>Abgeschlossen am \d{1,2}\.\d{1,2}\.\d{4}<\/b>/.test(PDF.protocolHtml(akte, ohneHash, urls)) && !PDF.protocolHtml(akte, ohneHash, urls).includes('<b>Entwurf</b>'));
  check('Entwurf bleibt „Entwurf“', PDF.protocolHtml(akte, { ...ohneHash, status: 'draft', signed_at: null }, urls).includes('<b>Entwurf</b>'));
  const fz = A.flatsSorted(akte.flats).find((x) => akte.protocols.some((q) => q.flat_id === x.id && q.kind === 'interim'));
  const zw = fz && akte.protocols.find((q) => q.flat_id === fz.id && q.kind === 'interim');
  const ein = fz && A.moveInOf(akte, fz.id);
  const cmpZw = zw && ein ? PDF.compareHtml(akte, ein, zw, urls) : '';
  check('Vergleich mit Zwischenstand heißt auch so (nicht „Auszug“)', !!cmpZw && cmpZw.includes('Vergleich Einzug ↔ Zwischenstand') && !cmpZw.includes('<b>Auszug '));
  check('Seitenfuß-Text: Anführungszeichen/Backslash aus Daten werden entfernt (CSS bleibt heil)', PDF.pageCss('Auszug "x" \\ y').includes('content: "Mietzeuge · Auszug x  y";'));
}

console.log('\n[5b PDF: Rückmeldung und Zeitgrenze]');
{
  const warte = (ms, wert, fehler) => new Promise((ja, nein) => setTimeout(() => (fehler ? nein(fehler) : ja(wert)), ms));
  check('Zeitgrenze: schnelle Antwort kommt durch', (await U.mitFrist(warte(5, 'ok'), 200, 'zu lange')) === 'ok');
  let meldung = '';
  try { await U.mitFrist(new Promise(() => {}), 30, U.PDF_LADEN_ZU_LANGE); } catch (e) { meldung = e.message; }
  check('Zeitgrenze: hängendes Netz → klare Meldung „Bitte erneut versuchen“', meldung === U.PDF_LADEN_ZU_LANGE && /Bitte erneut versuchen/.test(meldung));
  let anders = '';
  try { await U.mitFrist(warte(5, null, new Error('kaputt')), 200, 'zu lange'); } catch (e) { anders = e.message; }
  check('Zeitgrenze: anderer Fehler bleibt erhalten', anders === 'kaputt');
  const proto = quelle('src/mietzeuge/pages/Protokoll.tsx');
  const liste = quelle('src/mietzeuge/pages/Protokolle.tsx');
  for (const [name, s, fn] of [['Protokoll', proto, 'pdf'], ['Vergleich', liste, 'vergleich']]) {
    check(`${name}: Knopf gesperrt mit Kreis und Text während der Vorbereitung`, /disabled=\{pdfBusy\} aria-busy=\{pdfBusy\}/.test(s) && /className="spinner"/.test(s) && /wird vorbereitet …/.test(s));
    check(`${name}: Doppelklick-Sperre und Freigabe im finally`, new RegExp(`async function ${fn}\\(\\) \\{[\\s\\S]*?if \\(pdfLaeuft\\.current\\) return;[\\s\\S]*?finally \\{\\s*pdfLaeuft\\.current = false;\\s*setPdfBusy\\(false\\);`).test(s));
    check(`${name}: Foto-Links mit Zeitgrenze (30 s)`, /mitFrist\(signedUrls\(/.test(s) && /30_000, PDF_LADEN_ZU_LANGE\)/.test(s));
  }
}

console.log('\n[6 Kaution]');
{
  const flats = A.flatsSorted(akte.flats);
  const s1 = DEP.depositStatus(flats[0], 'DE');
  check('laufende Miete: „Kaution hinterlegt“, offen = Betrag', s1.state === 'running' && s1.open === 2340);
  const heute = new Date(2026, 11, 2, 9, 0);
  const s2 = DEP.depositStatus({ ...flats[1], move_out: '2026-07-05' }, 'DE', heute);
  check('Gartenweg (Auszug 05.07.): DE nach 3 Monaten nachfragen (fällig), nach 6 Monaten schriftlich (05.01.2027)', s2.state === 'due' && s2.timeline[0].day === '2026-10-05' && s2.timeline[0].done && s2.timeline[1].day === '2027-01-05' && !s2.timeline[1].done);
  check('AT: 1 und 2 Monate, CH: 1 und 12 Monate', DEP.depositRule('AT').steps.map((x) => x.months).join() === '1,2' && DEP.depositRule('CH').steps.map((x) => x.months).join() === '1,12');
  check('Monatsende gekappt: 31.01. + 1 Monat = 28.02. (2027) bzw. 29.02. (2028)', U.addMonths('2027-01-31', 1) === '2027-02-28' && U.addMonths('2028-01-31', 1) === '2028-02-29');
  check('Kalendertag in Ortszeit (Wien kurz nach Mitternacht)', U.localDay(new Date('2026-12-01T23:30:00Z')) === '2026-12-02');
}

console.log('\n[6b Keine falsche Entwarnung (wie App c0a6d66)]');
{
  const flat = A.flatsSorted(akte.flats)[1];
  const vor = A.moveInOf(akte, flat.id);
  const nach = A.moveOutOf(akte, flat.id);
  const raum = A.protocolRooms(akte, vor)[0];
  const punkt = (id, protocol_id, point, state) => ({ id, protocol_id, room_id: raum.id, point, state, files: [] });
  /** Vergleich nur aus diesen Punkten: [Punkt, Einzug, Auszug], null = nicht erfasst */
  const mit = (...z) => ({ ...akte, items: z.flatMap(([p, e, n], i) => [e && punkt(`e${i}`, vor.id, p, e), n && punkt(`n${i}`, nach.id, p, n)].filter(Boolean)) });
  const [p1, p2, p3] = [...new Set(A.itemsOf(akte, vor.id).map((i) => i.point))].filter((p) => p !== 'other');
  const pdf = (a) => PDF.compareHtml(a, vor, nach, {});
  const arten = (a) => A.compare(a, vor, nach).map((r) => r.kind).join();
  check('alles geprüft, kein Mangel → „Keine Mängel in beiden Protokollen.“', pdf(mit([p1, 'ok', 'ok'], [p2, 'na', 'na'])).includes('<p>Keine Mängel in beiden Protokollen.</p>'));
  const offen = pdf(mit([p1, 'ok', 'open'], [p2, 'ok', 'open'], [p3, 'open', 'ok']));
  check('nie geprüfte Punkte: kein „Keine Mängel in beiden“, Zahl steht dabei', !offen.includes('Keine Mängel in beiden') && offen.includes('Keine Mängel festgehalten. <b>Beim Einzug ist 1 von 3 Punkten nicht geprüft. Beim Auszug sind 2 von 3 Punkten nicht geprüft.</b>'), offen.match(/<p>Keine[^]*?<\/p>/)?.[0]);
  const gemischt = pdf(mit([p1, 'defect', 'open'], [p2, 'ok', 'ok']));
  check('neben einem Mangel: Satz oben, Grün nur für „In Ordnung“', gemischt.includes('<p><b>Beim Auszug ist 1 von 2 Punkten nicht geprüft.</b></p>') && gemischt.includes('<span class="pill red">') && !gemischt.includes('<span class="pill green">') && /<span class="pill ">[^<]+<\/span>/.test(gemischt));
  check('„Nicht vorhanden“ nach einem Mangel ist nicht „unverändert“', arten(mit([p1, 'defect', 'na'], [p2, 'na', 'na'], [p3, 'ok', 'ok'])).split(',').sort().join() === 'same,same,unknown', arten(mit([p1, 'defect', 'na'], [p2, 'na', 'na'], [p3, 'ok', 'ok'])));
  const sonst = A.compare(mit(['other', 'ok', 'ok'], ['other', null, 'defect']), vor, nach);
  check('mehrere „Sonstiges“ in einem Raum: jeder eine eigene Zeile, auch der zweite mit Mangel', sonst.length === 3 && sonst.every((r) => r.kind === 'unknown') && sonst.some((r) => r.after?.state === 'defect'), sonst);
  check('derselbe Punkt doppelt: der Mangel zählt', arten(mit([p1, 'ok', 'ok'], [p1, null, 'defect'])) === 'new_defect');

  const ohne = { ...A.flatsSorted(akte.flats)[0], move_out: null };
  const protos = [{ kind: 'move_out', status: 'signed', date: '2026-12-01' }, { kind: 'move_out', status: 'draft', date: '2026-12-20' }, { kind: 'move_in', status: 'signed', date: '2026-12-22' }];
  const laut = DEP.auszugLautProtokoll(protos);
  const st = DEP.depositStatus(ohne, 'DE', undefined, laut);
  check('Auszugsprotokoll abgeschlossen, Datum fehlt → „Auszugsdatum fehlt“ statt „Alles gut“', laut === '2026-12-01' && st.state === 'date_missing' && st.tone === 'amber' && st.title === 'Auszugsdatum fehlt' && !st.text.includes('Alles gut'), st);
  check('nur ein Entwurf oder gar kein Auszugsprotokoll → wie bisher', DEP.auszugLautProtokoll([protos[1], protos[2]]) === null && DEP.depositStatus(ohne, 'DE', undefined, null).state === 'running');
  check('eingetragener Auszug bleibt, Kaution schon zurück bleibt grün', DEP.depositStatus({ ...ohne, move_out: '2026-07-05' }, 'DE', new Date(2026, 11, 2, 9), laut).state === 'due' && DEP.depositStatus({ ...ohne, deposit_returned_on: '2026-12-10', deposit_returned_amount: ohne.deposit_amount }, 'DE', undefined, laut).state === 'returned');
  for (const s of ['Kaution', 'Uebersicht']) check(`${s}: rechnet mit dem Auszugsprotokoll`, /depositStatus\(flat, land, undefined, auszugLautProtokoll\(/.test(quelle(`src/mietzeuge/pages/${s}.tsx`)));
}

console.log('\n[6c Andere Länder]');
{
  const RECHT = /§|BGB|MRG|Art\. ?\d|gesetzlich|Rechtsprechung|Nettokaltmiet|Sperrkonto|Raten|Deutschland|Österreich|Schweiz/i;
  const LAENDER = ['BE', 'BG', 'CZ', 'DK', 'FI', 'FR', 'GB', 'HU', 'IE', 'IT', 'LI', 'LU', 'NL', 'NO', 'PL', 'RO', 'SE', 'XX'];
  const texte = (r) => [r.max, r.returns, r.source, ...r.steps.flatMap((x) => [x.title, x.text])].join(' ');
  for (const art of [null, 'guarantee', 'insurance']) check(`kein fremdes Recht, keine Frist (${art ?? 'Kaution'})`, LAENDER.every((l) => !RECHT.test(texte(DEP.depositRule(l, art))) && DEP.depositRule(l, art).steps.map((x) => x.months).join() === '1,3'), LAENDER.filter((l) => RECHT.test(texte(DEP.depositRule(l, art)))));
  check('DE, AT und CH: eigener Rechtssatz wie bisher', DEP.depositRule('DE').source.startsWith('§ 551 BGB') && DEP.depositRule('AT').source.startsWith('§ 16b MRG') && DEP.depositRule('CH').source.startsWith('Art. 257e OR'));
  const weg = { ...A.flatsSorted(akte.flats)[1], move_out: '2026-01-05' };
  const st = (l) => DEP.depositStatus(weg, l, new Date(2026, 11, 26, 9)).state;
  check('ohne bekannte Frist nie „überfällig“, in DE, AT und CH weiter', LAENDER.every((l) => st(l) === 'due') && ['DE', 'AT'].every((l) => st(l) === 'overdue') && DEP.depositStatus(weg, 'CH', new Date(2027, 1, 1)).state === 'overdue', LAENDER.map(st));
  const geld = (l) => U.money(1500, l, 2).replace(/[\u00a0\u202f]/g, ' ');
  check('Währung des Landes', geld('GB') === '1.500,00 GBP' && geld('PL') === '1.500,00 PLN' && geld('SE') === '1.500,00 SEK' && geld('FR') === '1.500,00 €' && geld('BG') === '1.500,00 €' && geld('LI') === geld('CH'), ['GB', 'PL', 'SE', 'FR', 'BG', 'LI'].map(geld));
  check('DE, AT und CH: Beträge wie bisher', geld('DE') === '1.500,00 €' && /^1.500,00 €$/.test(geld('AT')) && /^CHF 1.500.00$/.test(geld('CH')) && U.money(1500) === U.money(1500, 'DE'), ['DE', 'AT', 'CH'].map(geld));
  check('Überschrift: Name nur mit eigenem Recht, sonst die der App', quelle('src/mietzeuge/pages/Kaution.tsx').includes("{hatLandesrecht(land) ? `Was gilt (${landName(land)})?` : 'Was gilt für die Kaution?'}"));
  const app = process.env.MIETZEUGE_REPO;
  if (app) {
    const { readFileSync } = await import('node:fs');
    const wort = readFileSync(path.join(app, 'mobile/src/i18n/de/kaution.ts'), 'utf8') + "'";
    const r = DEP.depositRule('FR');
    check('Sätze Wort für Wort wie in der App', [r.max, r.returns, r.source, ...r.steps.flatMap((x) => [x.title, x.text]), 'Was gilt für die Kaution?'].every((x) => wort.includes(`'${x}'`)));
    const regeln = readFileSync(path.join(app, 'mobile/src/lib/landRegeln.ts'), 'utf8');
    const zeile = (t) => t.match(/const WAEHRUNG[^\r\n]+/)?.[0];
    check('Währungen wie in der App', !!zeile(regeln) && zeile(regeln) === zeile(quelle('src/mietzeuge/lib/landRegeln.ts')));
  }
}

console.log('\n[7 Registry]');
{
  const reg = quelle('src/apps/registry.ts');
  const eintrag = /id: 'mietzeuge',[\s\S]*?\n  \},/.exec(reg)?.[0] ?? '';
  check('Mietzeuge: auf der Startseite (seit 02.12.2026), notInSuite, eigeneMarke, privatApp', /unlisted: false/.test(eintrag) && /notInSuite: true/.test(eintrag) && /eigeneMarke: true/.test(eintrag) && /privatApp: true/.test(eintrag) && /supabase: MIETZEUGE_SUPABASE/.test(eintrag));
  const key = /MIETZEUGE_SUPABASE[\s\S]*?anonKey:\s*'([^']+)'/.exec(reg)?.[1] ?? '';
  const claim = JSON.parse(Buffer.from(key.split('.')[1] ?? '', 'base64url').toString() || '{}');
  check('nur der öffentliche anon-Schlüssel des Projekts zvdhyrsoxsgskuvclfjw', claim.role === 'anon' && claim.ref === 'zvdhyrsoxsgskuvclfjw');
  check('kein Web-Kauf eingetragen', !/revenueCat|webCheckout|paddleKasse/.test(eintrag));
  check('App-Symbol vorhanden (public/icons/mietzeuge.png)', statSync(path.resolve(import.meta.dirname, '../public/icons/mietzeuge.png')).size > 1000);
  check('Bereich in App.tsx eingetragen', /mietzeuge: lazy\(\(\) =>\s*import\('\.\/mietzeuge\/MietzeugeArea'\)/.test(quelle('src/App.tsx')));
}

ende();
