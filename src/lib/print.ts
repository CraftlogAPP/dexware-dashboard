// App-neutraler Druck-Helfer: Bericht-HTML in neuem Fenster öffnen und den
// Browser-Druckdialog starten (dort „Als PDF speichern").
import { isIOS } from './pwa';
import { festeStuecke } from './festeStuecke.ts';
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
      // kurze Pause, damit eingebettete Base64-Fotos gerendert sind
      setTimeout(() => win.print(), 300);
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
