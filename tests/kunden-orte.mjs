// Wächter: echte Orte von Kunden (Gemeinden, Ortsteile) gehören nie in Beispieldaten, Vorschau, Kommentare oder Tests —
// sie landen sonst auf Bildschirmfotos (Team-Lead 01.12.2026). Die Namen stehen hier NUR als Prüfsumme (SHA-256 des
// kleingeschriebenen Worts, erste 16 Zeichen), damit der Wächter selbst keinen Namen ins Repo schreibt. Neuen Kunden-Ort
// ergänzen: node -e "console.log(require('crypto').createHash('sha256').update('wort').digest('hex').slice(0, 16))"
// Erfundene Orte für Beispiele: Musterhausen, Beispielstadt, Musterstadt.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const KUNDEN_ORTE = new Set(['badb6f30e1eceeb2', '3b04675609b15770', '3a64f2c7f0ef6473', 'da83859962a40675', '032f92af177bd515']);

/** Prüfsumme eines Worts (wie in KUNDEN_ORTE). */
export const pruefsumme = (wort) => createHash('sha256').update(String(wort).toLowerCase()).digest('hex').slice(0, 16);

/** Wörter des Texts, die ein Kunden-Ort sind (leer = sauber); `liste` nur für die Gegenprobe im Test. */
export function kundenOrte(text, liste = KUNDEN_ORTE) {
  const woerter = new Set(String(text).toLowerCase().match(/\p{L}+/gu) ?? []);
  return [...woerter].filter((w) => liste.has(pruefsumme(w)));
}

/** Alle Textdateien unter `ordner` (rekursiv, ohne node_modules/dist), deren Inhalt einen Kunden-Ort nennt → [Datei, Wörter]. */
export function kundenOrteIn(ordner, endungen = /\.(ts|tsx|mjs|js|css|md|html|json)$/i) {
  const treffer = [];
  const lauf = (d) => {
    for (const n of readdirSync(d)) {
      if (n === 'node_modules' || n === 'dist' || n.startsWith('.') || n === 'package-lock.json') continue;
      const p = path.join(d, n);
      if (statSync(p).isDirectory()) lauf(p);
      else if (endungen.test(n)) {
        const w = kundenOrte(readFileSync(p, 'utf8'));
        if (w.length) treffer.push([p, w]);
      }
    }
  };
  lauf(ordner);
  return treffer;
}
