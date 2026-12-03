// Schutz gegen Einbetten in fremde Seiten (Clickjacking, Check 03.12.2026): GitHub Pages sendet kein X-Frame-Options.
// Das Dashboard zeigt sich in einem fremden iframe nicht an — gleiche Herkunft und der Vite-Dev-Server (Store-Bild-Generator
// mit 390-px-iframe) bleiben erlaubt.
//   Aufruf:  node tests/einbett-schutz.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const L = await lade('src/lib/einbettSchutz.ts');
const ort = (hostname, origin) => ({ hostname, origin });
const oben = {};
const fremd = () => { throw new Error('SecurityError'); };

const selbst = {};
check('nicht eingebettet → anzeigen', L.istFremdEingebettet({ self: selbst, top: selbst, location: ort('dashboard.dexware.app', 'https://dashboard.dexware.app') }, fremd) === false);
check('fremde Seite bettet ein → nicht anzeigen', L.istFremdEingebettet({ self: {}, top: oben, location: ort('dashboard.dexware.app', 'https://dashboard.dexware.app') }, fremd) === true);
check('fremde, lesbare Herkunft → nicht anzeigen', L.istFremdEingebettet({ self: {}, top: oben, location: ort('dashboard.dexware.app', 'https://dashboard.dexware.app') }, () => 'https://boese.example') === true);
check('gleiche Herkunft bettet ein → anzeigen', L.istFremdEingebettet({ self: {}, top: oben, location: ort('dashboard.dexware.app', 'https://dashboard.dexware.app') }, () => 'https://dashboard.dexware.app') === false);
check('Dev-Server localhost im iframe → anzeigen', L.istFremdEingebettet({ self: {}, top: oben, location: ort('localhost', 'http://localhost:5173') }, fremd) === false);
check('Dev-Server 127.0.0.1 im iframe → anzeigen', L.istFremdEingebettet({ self: {}, top: oben, location: ort('127.0.0.1', 'http://127.0.0.1:5173') }, fremd) === false);

const main = await quelle('src/main.tsx');
check('main.tsx rendert die App nur ohne fremde Einbettung', /if \(fremdEingebettet\(\)\)/.test(main) && /else \{\s*createRoot\(root\)\.render/.test(main));

ende('einbett-schutz');
