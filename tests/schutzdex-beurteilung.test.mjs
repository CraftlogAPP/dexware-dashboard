// SchutzDex Gefährdungsbeurteilung im Browser (07.12.2026): Prüfung wie die App, Speichern nur vor der Selbsterklärung,
// Selbsterklärung einmalig, KI-Aufruf mit Anmelde-Token, Druck-HTML ohne eingeschleustes HTML.
//   Aufruf:  node tests/schutzdex-beurteilung.test.mjs
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const B = await lade('src/schutzdex/beurteilung.ts');

// ── Prüfung wie aiValidate.ts der App
const gut = { titel: 'Werkstatt', content: [{ bereich: 'Werkstatt', gefaehrdung: 'Quetschen', risiko: 'Hoch', massnahmen: ['Schutzhaube', ' '] }] };
const p = B.pruefeEntwurf(gut);
check('Risiko wird klein geschrieben', p.content[0].risiko === 'hoch');
check('leere Maßnahmen fallen weg', p.content[0].massnahmen.length === 1);
const wirft = (v) => { try { B.pruefeEntwurf(v); return false; } catch { return true; } };
check('ohne Titel → Fehler', wirft({ ...gut, titel: ' ' }));
check('ohne Gefährdung → Fehler', wirft({ titel: 'x', content: [] }));
check('ohne Maßnahme → Fehler', wirft({ titel: 'x', content: [{ gefaehrdung: 'a', risiko: 'mittel', massnahmen: [''] }] }));
check('falsche Risiko-Stufe → Fehler', wirft({ titel: 'x', content: [{ gefaehrdung: 'a', risiko: 'extrem', massnahmen: ['m'] }] }));
check('kaputter Bestand → keine Ausnahme, Stufe mittel', B.safeGefaehrdungen([{ gefaehrdung: 'a', risiko: '?' }, null, 'x'])[0].risiko === 'mittel');
check('Bestand ohne Array → leer', B.safeGefaehrdungen({}).length === 0);

// ── Speichern / Erklären (Fake-Server, nie ein echter)
const db = { assessment: [] };
const sb = fakeClient(db);
await B.createAssessment(sb, { orgId: 'o1', entwurf: p, land: 'DE', branche: 'Kfz', taetigkeit: null, generiertVon: 'manuell' });
check('Anlegen schreibt genau eine Zeile', db.assessment.length === 1 && db.assessment[0].org_id === 'o1');
// Der Nachbau vergibt keine ID (die echte Tabelle: default gen_random_uuid()) → hier selbst setzen
const id = (db.assessment[0].id ??= 'a1');
check('Quelle „manuell“ wird gespeichert', db.assessment[0].generiert_von === 'manuell');
await B.updateAssessmentContent(sb, id, { titel: 'Neu', content: p.content });
check('vor der Erklärung änderbar', db.assessment[0].titel === 'Neu');
await B.declareAssessment(sb, id, 'Max Muster');
check('Erklärung setzt Datum, Name, Status aktiv', !!db.assessment[0].erklaert_am && db.assessment[0].erklaert_von === 'Max Muster' && db.assessment[0].status === 'aktiv');
const erstes = db.assessment[0].erklaert_am;
await B.declareAssessment(sb, id, 'Jemand anderes');
check('zweite Erklärung ändert nichts', db.assessment[0].erklaert_von === 'Max Muster' && db.assessment[0].erklaert_am === erstes);
let gesperrt = false;
try { await B.updateAssessmentContent(sb, id, { titel: 'Später', content: p.content }); } catch { gesperrt = true; }
check('nach der Erklärung nicht mehr änderbar (Fehler, nichts geändert)', gesperrt && db.assessment[0].titel === 'Neu');

// ── KI-Aufruf: Token als Bearer, 402 → Pro-Text, ohne Sitzung kein Aufruf
const echtFetch = globalThis.fetch;
let gesendet = null;
globalThis.fetch = async (url, init) => { gesendet = { url, init }; return new Response(JSON.stringify(gut), { status: 200 }); };
const e = await B.kiEntwurf({ access_token: 'tok' }, { land: 'AT', branche: 'Reinigung' });
check('KI: richtige Adresse', gesendet.url === `${B.KI_URL}/generate-assessment`);
check('KI: Anmelde-Token als Bearer', gesendet.init.headers.Authorization === 'Bearer tok');
check('KI: Antwort geprüft', e.content[0].risiko === 'hoch');
globalThis.fetch = async () => new Response(JSON.stringify({ error: 'pro_required' }), { status: 402 });
let text402 = '';
try { await B.kiEntwurf({ access_token: 'tok' }, { land: 'DE', branche: 'x' }); } catch (err) { text402 = err.message; }
check('KI: 402 → Hinweis auf SchutzDex Pro', /SchutzDex Pro/.test(text402));
gesendet = null;
globalThis.fetch = async (url, init) => { gesendet = { url, init }; return new Response('{}'); };
let ohne = false;
try { await B.kiEntwurf(null, { land: 'DE', branche: 'x' }); } catch { ohne = true; }
check('KI: ohne Anmeldung kein Aufruf', ohne && gesendet === null);
globalThis.fetch = echtFetch;

// ── Druck-HTML
const html = B.selbsterklaerungHtml(
  { ...db.assessment[0], titel: '<script>x</script>', land: 'AT', content: [{ bereich: 'B', gefaehrdung: '<img src=x onerror=1>', risiko: 'hoch', massnahmen: ['M'] }] },
  'Betrieb & Co',
);
check('Druck: kein eingeschleustes HTML', !html.includes('<script>x') && !html.includes('<img src=x'));
check('Druck: Rechtsgrundlage nach Land (AT → ASchG)', html.includes('ASchG'));
check('Druck: Erklärende Person + Betrieb', html.includes('Max Muster') && html.includes('Betrieb &amp; Co'));
check('Aufsichtsstelle AT', B.aufsichtsstelle('AT') === 'das Arbeitsinspektorat' && B.aufsichtsstelle(null) === 'die Berufsgenossenschaft');

// ── Einbindung
const area = await quelle('src/schutzdex/SchutzdexArea.tsx');
check('Routen + Menüpunkt eingebunden', /path="gefaehrdungsbeurteilung\/:id"/.test(area) && /Gefährdungsbeurteilung<\/NavLink>/.test(area));
const seite = await quelle('src/schutzdex/pages/Beurteilungen.tsx');
check('Neu + Erklären + Drucken fragen Pro (Grenze, nicht Anzeige)', (seite.match(/proFrage\(\)/g) ?? []).length >= 3);
check('Druckfenster öffnet im Klick (openReportWindowAfter)', /openReportWindowAfter/.test(seite) && !/openReportWindow\(/.test(seite));

ende('schutzdex-beurteilung');
