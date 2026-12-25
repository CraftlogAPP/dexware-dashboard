// App-neutraler Druck-Helfer: Bericht-HTML in neuem Fenster öffnen und den
// Browser-Druckdialog starten (dort „Als PDF speichern").
import { isIOS } from './pwa';
import { festeStuecke } from './festeStuecke.ts';
import { istFoto } from './photos.ts';
import { $t, $sprache } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

/**
 * So wird aus dem Druckfenster ein PDF — je Gerät. Am iPhone gibt es „Als PDF speichern“ nicht (Feldtest 24.11.):
 * dort oben im Druckfenster „Teilen“ → „In Dateien sichern“ (oder direkt senden).
 */
export function pdfSaveHint(): string {
  if (isIOS()) return $t('rahmen.lib.print.alsPdfImDruckfenster');
  if (/Android/i.test(navigator.userAgent)) return $t('rahmen.lib.print.alsPdfImDruckdialog');
  return $t('rahmen.lib.print.imDruckdialogAlsPdf');
}

/** Fotos in den Berichten (nicht Logo, Unterschrift, Karte). tests/foto-fehlt-pdf.test.mjs prüft, dass jede Fotostelle dabei ist. */
const FOTOS = '.photos img, .photo-block img, .pg img, img.dimg';
/** Die Fotos eines Eintrags. Ein ganzer Anhang mit bekannter Gesamtzahl trägt data-fotos und seine eigenen Sätze (data-satz, ohne ein einziges Foto data-satz-keins). */
const GRUPPE = '.photos, .photo-block, .pg, td';
/** So lange darf beim Warten auf die Fotos kein weiteres mehr fertig werden, dann gelten die übrigen als nicht ladbar. */
const FOTO_STILLSTAND_MS = 60_000;

/** „4 Fotos gehören zu diesem Eintrag, davon 3 in diesem Dokument.“ */
function fotosImDokument(gesamt: number, drin: number, fahrt: boolean): string {
  if (fahrt) {
    if (gesamt === 1) return $t('rahmen.lib.print.fahrtFotoNichtImDokument', { gesamt });
    return drin ? $t('rahmen.lib.print.fahrtFotosImDokument', { gesamt, drin, '#': gesamt }) : $t('rahmen.lib.print.fahrtFotosNichtImDokument', { gesamt, '#': gesamt });
  }
  if (gesamt === 1) return $t('rahmen.lib.print.fotoNichtImDokument', { gesamt });
  return drin ? $t('rahmen.lib.print.fotosImDokument', { gesamt, drin, '#': gesamt }) : $t('rahmen.lib.print.fotosNichtImDokument', { gesamt, '#': gesamt });
}

/** Kein Foto fehlt still: Was nicht geladen ist, kommt heraus, und darunter steht, wie viele Fotos es gibt und wie viele davon im Dokument sind. */
function fehlendeFotosNennen(doc: Document, fotos: readonly HTMLImageElement[]): void {
  const gruppen = new Map<Element, { gesamt: number; drin: number }>();
  for (const g of doc.querySelectorAll<HTMLElement>('[data-fotos]')) gruppen.set(g, { gesamt: Number(g.dataset.fotos), drin: 0 });
  for (const bild of fotos) {
    const da = bild.complete && bild.naturalWidth > 0 && istFoto(bild.src);
    const anhang = bild.closest('[data-fotos]');
    const g = anhang ?? bild.closest(GRUPPE);
    if (g) {
      const z = gruppen.get(g) ?? { gesamt: 0, drin: 0 };
      if (!anhang) z.gesamt++;
      if (da) z.drin++;
      gruppen.set(g, z);
    }
    if (da) continue;
    // Mietzeuge: Zeit und Prüfsumme gehören zu genau diesem Foto, deshalb steht der Satz an seiner Stelle
    const satz = bild.dataset.fehlt;
    if (satz) {
      const kasten = doc.createElement('span');
      kasten.className = 'foto-fehlt';
      kasten.textContent = satz;
      (bild.closest('.mk') ?? bild).replaceWith(kasten);
    } else (bild.closest('figure') ?? bild).remove();
  }
  for (const [g, { gesamt: imBericht, drin }] of gruppen) {
    if (drin >= imBericht || g.querySelector('.foto-fehlt')) continue;
    const zeile = doc.createElement('div');
    const { satz, satzKeins, bezug, fotosGesamt, eintrag } = (g as HTMLElement).dataset;
    // Fehlten schon beim Erstellen welche, steht dazu ein Satz im Bericht. Stimmt seine Zahl nicht mehr, gilt nur der neue mit der ganzen Zahl.
    const gesamt = Math.max(imBericht, Number(fotosGesamt) || 0);
    for (const n of doc.querySelectorAll<HTMLElement>('[data-foto-satz]')) if (n.dataset.fotoSatz === eintrag && Number(n.dataset.drin) !== drin) n.remove();
    zeile.textContent = (drin ? satz : satzKeins)?.replace('{gesamt}', String(gesamt)).replace('{drin}', String(drin)) ?? fotosImDokument(gesamt, drin, bezug === 'fahrt');
    zeile.style.cssText = 'flex:1 0 100%;margin:4px 0;font-size:11px;font-weight:700;color:#B91C1C';
    if (g.matches('[data-fotos]')) g.prepend(zeile);
    else g.append(zeile);
  }
}

/** Wartet, bis jedes Bild geladen oder gescheitert ist. Solange laufend welche dazukommen, gibt es keine Grenze. `nochOffen` bekommt beim Warten die Zahl der übrigen.
 *  Die Uhr gehört zum Fenster der Fotos: Liegt das Dashboard hinter dem Druckfenster, bremst der Browser dessen Uhr, nach Minuten bis auf einmal je Minute. */
export async function bilderAbwarten(bilder: readonly HTMLImageElement[], nochOffen?: (n: number) => void): Promise<void> {
  const fenster = bilder[0]?.ownerDocument.defaultView ?? window;
  let rest = bilder.length;
  let seit = Date.now();
  for (;;) {
    const jetzt = bilder.filter((b) => !b.complete).length;
    if (jetzt < rest) seit = Date.now();
    rest = jetzt;
    if (!jetzt || Date.now() - seit >= FOTO_STILLSTAND_MS) return;
    nochOffen?.(jetzt);
    await new Promise((r) => fenster.setTimeout(r, 200));
  }
}

/** Druckt, sobald die Fotos da sind. So lange steht oben im Fenster, wie viele schon geladen sind. */
async function druckeMitFotos(win: Window): Promise<void> {
  const doc = win.document;
  const fotos = [...doc.querySelectorAll<HTMLImageElement>(FOTOS)];
  const leiste = doc.createElement('div');
  leiste.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;padding:10px;text-align:center;font:600 14px system-ui,sans-serif;background:#16202B;color:#fff';
  await bilderAbwarten(fotos, (offen) => {
    leiste.textContent = `${$t('rahmen.lib.print.fotosWerdenGeladen')} ${fotos.length - offen}/${fotos.length}`;
    doc.body.append(leiste);
  });
  if (win.closed) return;
  leiste.remove();
  fehlendeFotosNennen(doc, fotos);
  // kurze Pause, damit eingebettete Base64-Fotos gerendert sind
  win.setTimeout(() => win.print(), 300);
}

function writeAndPrint(win: Window, html: string): void {
  win.document.open();
  win.document.write(festeStuecke(html)); // „06:20 Uhr“, „13,8 km“ brechen in schmalen Spalten nicht mittendrin um
  win.document.close();
  // Nicht nur aufs load-Event verlassen — je nach Browser hat es nach
  // document.close() bereits gefeuert und der Listener käme zu spät.
  const printOnce = (() => {
    let done = false;
    return () => {
      if (done || win.closed) return;
      done = true;
      void druckeMitFotos(win);
    };
  })();
  if (win.document.readyState === 'complete') {
    printOnce();
  } else {
    win.addEventListener('load', printOnce);
    setTimeout(printOnce, 1500); // Fallback, falls load nie feuert
  }
}

/** Öffnet den Bericht in einem neuen Fenster und startet den Druckdialog. Nur verwenden, wenn das HTML schon fertig ist. */
export function openReportWindow(html: string): boolean {
  const win = window.open('', '_blank');
  if (!win) return false;
  writeAndPrint(win, html);
  return true;
}

/**
 * Für Berichte, deren Daten erst geladen werden: Das Fenster geht SOFORT beim Klick auf („Bericht wird erstellt …“),
 * der Bericht kommt nach. Öffnete man es erst nach dem Laden, blockten Browser es als Pop-up — Safari am iPhone schon
 * nach kurzer Zeit, Chrome nach wenigen Sekunden (viele Fotos, langsames Netz).
 * MUSS direkt im Klick aufgerufen werden (vor dem ersten await). false = vom Browser blockiert.
 * Scheitert `build`, schließt sich das Fenster wieder und der Fehler geht an den Aufrufer.
 */
export async function openReportWindowAfter(build: () => Promise<string>): Promise<boolean> {
  const win = window.open('', '_blank');
  if (!win) return false;
  try {
    win.document.write(
      `<!doctype html><html lang="${$sprache()}"><head><meta charset="utf-8"><title>${$t('rahmen.lib.print.berichtWirdErstellt')}</title></head>` +
        `<body style="font:16px -apple-system,Segoe UI,Roboto,Arial,sans-serif;margin:32px;color:#16202b">${$t('rahmen.lib.print.berichtWirdErstellt')}</body></html>`,
    );
    win.document.close();
  } catch {
    /* nur Anzeige */
  }
  let html: string;
  try {
    html = await build();
  } catch (e) {
    try {
      win.close();
    } catch {
      /* schon zu */
    }
    throw e;
  }
  if (!win.closed) writeAndPrint(win, html);
  return true;
}
