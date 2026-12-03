// Fotos als reines Base64 (CraftDex photoBase64, DokuDex imageBase64) im Dashboard anzeigen (Check 03.12.2026):
// CraftDex zeigte rohe Base64-Zeichen als <img src> → kaputtes Bild. Daten-Adressen werden in Chrome/Edge nicht in
// neuem Tab geöffnet → Blob-Adresse.
//   Aufruf:  node tests/daten-bild.test.mjs
import { check, ende, lade, quelle } from './q-helfer.mjs';

const L = await lade('src/lib/datenBild.ts');
check('rohes Base64 bekommt den data:-Kopf', L.datenBild('/9j/4AAQ') === 'data:image/jpeg;base64,/9j/4AAQ');
check('vollständige Daten-Adresse bleibt', L.datenBild('data:image/png;base64,iVBOR') === 'data:image/png;base64,iVBOR');
check('Leerzeichen am Rand werden entfernt', L.datenBild(' /9j/ \n') === 'data:image/jpeg;base64,/9j/');

const craft = await quelle('src/craftdex/pages/ProjectDetail.tsx');
check('CraftDex: Projekt- und Schritt-Fotos über datenBild', (craft.match(/src: datenBild\(/g) ?? []).length === 2);
check('CraftDex: Foto öffnet als Blob', /onClick=\{\(e\) => oeffneDatenBild\(e, ph\.src\)\}/.test(craft));
const doku = await quelle('src/dokudex/pages/DocumentDetail.tsx');
check('DokuDex: Scan über datenBild und als Blob öffnen', /datenBild\(d\.imageBase64\)/.test(doku) && /oeffneDatenBild\(e, imageSrc\)/.test(doku));

ende('daten-bild');
