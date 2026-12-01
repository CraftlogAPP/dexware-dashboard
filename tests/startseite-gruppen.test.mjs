// Startseite wie der Hub (Entscheid Team-Lead/Alex 01.12.2026): WinterDex zuerst, dann „Prüf-Paket (Dexware Suite)“
// mit genau den Apps im Suite-Abo, dann „Weitere Apps von Dexware“. Angemeldete Apps bleiben als „Deine Apps“ oben.
//   Aufruf:  node tests/startseite-gruppen.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const { APPS, inSuite } = await lade('src/apps/registry.ts');
const G = await lade('src/pages/startGruppen.ts');
const gelistet = APPS.filter((a) => !a.unlisted);
const ids = (g) => g.apps.map((a) => a.id);

const ohne = G.startGruppen(gelistet, new Set());
check('ohne Anmeldung: erst „Apps“ mit WinterDex', ohne[0].titel === 'Apps' && JSON.stringify(ids(ohne[0])) === '["winterdex"]');
check('dann „Prüf-Paket (Dexware Suite)“', ohne[1].titel === 'Prüf-Paket (Dexware Suite)');
check('Prüf-Paket = genau die Apps im Suite-Abo', ohne[1].apps.every((a) => inSuite(a)) && ohne[1].apps.length === gelistet.filter((a) => inSuite(a)).length, ids(ohne[1]));
check('Prüf-Paket hat die 9 Suite-Apps', ohne[1].apps.length === 9, ids(ohne[1]));
check('dann „Weitere Apps von Dexware“ ohne Suite-Apps und ohne WinterDex', ohne[2].titel === 'Weitere Apps von Dexware' && ohne[2].apps.every((a) => !inSuite(a) && a.id !== 'winterdex'), ids(ohne[2]));
check('keine App doppelt, keine verloren', ohne.flatMap(ids).length === gelistet.length && new Set(ohne.flatMap(ids)).size === gelistet.length);

const mit = G.startGruppen(gelistet, new Set(['kfzdex', 'winterdex', 'leiterdex']));
check('angemeldet: „Deine Apps“ zuerst, WinterDex vorn', mit[0].titel === 'Deine Apps' && ids(mit[0])[0] === 'winterdex' && ids(mit[0]).length === 3);
check('angemeldet: eigene Apps nicht doppelt in den Blöcken', !mit.slice(1).flatMap(ids).some((id) => ['kfzdex', 'winterdex', 'leiterdex'].includes(id)));
check('angemeldet: Prüf-Paket vor Weiteren', mit[1].titel === 'Prüf-Paket (Dexware Suite)' && mit[2].titel === 'Weitere Apps von Dexware');
check('Startseite nutzt startGruppen', quelle('src/pages/Home.tsx').includes('startGruppen(visible, signedInIds)'));
ende();
