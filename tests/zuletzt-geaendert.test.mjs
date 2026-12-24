// A4 „Zuletzt geändert vor X Min.“ (Entscheid 01.12.2026: Hinweis statt Feld-Zusammenführung): Bearbeiten-Dialoge von
// TourDex, CraftDex und DokuDex zeigen einen frischen Stand an und fragen beim Speichern nach, wenn der Eintrag
// inzwischen (meist in der App) geändert wurde — sonst ginge beim Abgleich eine Seite still verloren.
//   Aufruf:  node tests/zuletzt-geaendert.test.mjs
import './i18n-quelle.mjs';
import { check, ende, fakeClient, lade, quelle } from './q-helfer.mjs';

const Z = await lade('src/lib/zuletztGeaendert.ts');
const jetzt = Date.parse('2026-12-01T12:00:00Z');
const vor = (min) => new Date(jetzt - min * 60000).toISOString();

check('„gerade eben“', Z.vorText(vor(0.5), jetzt) === 'gerade eben');
check('„vor 4 Min.“', Z.vorText(vor(4), jetzt) === 'vor 4 Min.');
check('„vor 2 Std.“', Z.vorText(vor(130), jetzt) === 'vor 2 Std.');
check('älter: Datum', /^am \d\d\.\d\d\.2026$/.test(Z.vorText(vor(60 * 30), jetzt)));
check('frisch bis 60 Min.', Z.istFrisch(vor(59), jetzt) && !Z.istFrisch(vor(61), jetzt));
const tour = Z.standHinweis(vor(4), 'diese Fahrt', 'die ganze Fahrt', true, jetzt);
check('TourDex-Hinweis: App überschreibt die ganze Fahrt', tour === 'Zuletzt geändert vor 4 Min. (in der App oder hier). Bearbeitet jemand diese Fahrt gerade in der App, überschreibt die App beim Abgleich die ganze Fahrt — auch deine Änderung hier. Im Zweifel kurz abstimmen.', tour);
check('CraftDex/DokuDex-Hinweis: zuletzt gespeicherter Stand gilt', /gilt beim Abgleich der zuletzt gespeicherte Stand für das ganze Projekt/.test(Z.standHinweis(vor(10), 'dieses Projekt', 'das ganze Projekt', false, jetzt)));
check('kein Hinweis bei altem oder unbekanntem Stand', Z.standHinweis(vor(90), 'x', 'y', false, jetzt) === null && Z.standHinweis(null, 'x', 'y', false, jetzt) === null);
check('inzwischen geändert erkannt', Z.inzwischenGeaendert(vor(10), vor(2)) && !Z.inzwischenGeaendert(vor(10), vor(10)) && !Z.inzwischenGeaendert(null, vor(2)));

const sb = fakeClient({ sync_items: [{ collection: 'trips', item_id: 't1', updated_at: vor(3) }, { collection: 'vehicles', item_id: 't1', updated_at: vor(500) }], documents: [{ client_id: 'd1', updated_at: vor(7) }] });
check('Stand lesen: TourDex über collection + item_id', (await Z.standLesen(sb, { tabelle: 'sync_items', filter: { collection: 'trips', item_id: 't1' } })) === vor(3));
check('Stand lesen: DokuDex über client_id', (await Z.standLesen(sb, { tabelle: 'documents', filter: { client_id: 'd1' } })) === vor(7));
check('Stand lesen: fehlt → null', (await Z.standLesen(sb, { tabelle: 'documents', filter: { client_id: 'nix' } })) === null);

// Rückfrage beim Speichern: Nein → Fehler, nichts gespeichert; Ja → weiter
const fragen = [];
globalThis.window = { confirm: (t) => (fragen.push(t), fragen.length > 1) };
let f = null;
try { await Z.standVorSpeichern(sb, { tabelle: 'documents', filter: { client_id: 'd1' } }, vor(30), 'Dieses Dokument'); } catch (e) { f = e; }
check('inzwischen geändert + Nein → nicht gespeichert', !!f && f.message === Z.NICHT_GESPEICHERT && /^Dieses Dokument wurde inzwischen geändert \(vor 7 Min\.\)|^Dieses Dokument wurde inzwischen geändert \(/.test(fragen[0]));
f = null;
try { await Z.standVorSpeichern(sb, { tabelle: 'documents', filter: { client_id: 'd1' } }, vor(30), 'Dieses Dokument'); } catch (e) { f = e; }
check('inzwischen geändert + Ja → speichern', f === null && fragen.length === 2);
await Z.standVorSpeichern(sb, { tabelle: 'documents', filter: { client_id: 'd1' } }, vor(7), 'Dieses Dokument');
check('unverändert → keine Rückfrage', fragen.length === 2);

const t = quelle('src/tourdex/dialogs.tsx');
check('TourDex-Dialog: Stand über sync_items/trips, Prüfung vor dem Speichern, Hinweis', t.includes("{ tabelle: 'sync_items', filter: { collection: 'trips', item_id: existing.id } }") && t.includes("await standVorSpeichern(client, ort, stand, 'Diese Fahrt');") && t.includes("hinweis={standHinweis(stand, 'diese Fahrt', 'die ganze Fahrt', true)}"));
const c = quelle('src/craftdex/dialogs.tsx');
check('CraftDex-Dialog: nur beim Bearbeiten', c.includes("editing === 'new' ? null : { tabelle: 'projects', filter: { id: editing.id } }") && c.includes("await standVorSpeichern(client, ort, stand, 'Dieses Projekt');"));
const d = quelle('src/dokudex/dialogs.tsx');
check('DokuDex-Dialog: über client_id', d.includes("{ tabelle: 'documents', filter: { client_id: editing.id } }") && d.includes("await standVorSpeichern(client, ort, stand, 'Dieses Dokument');"));
check('FormDialog zeigt den Hinweis oben', quelle('src/components/form.tsx').includes('{hinweis && <div className="info-box">{hinweis}</div>}'));
ende();
