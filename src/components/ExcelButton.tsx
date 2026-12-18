// Knopf „Excel-Liste“ — Baustein für alle App-Bereiche (Datei bauen: src/lib/xlsx.ts).
// Kümmert sich um Warten, Doppelklick und Meldungen; die Seite liefert nur `onExport` (Daten laden + downloadXlsx).
// Hinweise statt Fehler (z. B. „gehört zu Pro“, „Zeitraum wählen“): `throw new ExportNotice('…')` — erscheint blau.
// CSV daneben (für Lohn-/Rechnungsprogramme): <ExcelButton art="csv" onExport={…} /> — kleiner, unauffälliger Knopf
// „CSV“ mit derselben Logik; Datei mit einer Zeile über downloadCsv (lib/csvDownload.ts).

import { useRef, useState, type ReactNode } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { ExportNotice } from '../lib/xlsx';
import { $t } from '../i18n/index.ts';
import '../i18n/de/rahmen.ts';

export function ExcelButton({
  onExport,
  art = 'excel',
  label = art === 'csv' ? 'CSV' : $t('rahmen.components.ExcelButton.excelListe'),
  title,
  disabled,
  className = art === 'csv' ? 'btn ghost small' : 'btn ghost',
  children,
}: {
  onExport: () => Promise<void>;
  /** „csv“: kleiner Zweitknopf neben der Excel-Liste (eigenes Symbol, Text „CSV“) */
  art?: 'excel' | 'csv';
  label?: string;
  title?: string;
  disabled?: boolean;
  className?: string;
  /** zusätzlicher Inhalt im Knopf (z. B. ein „Pro“-Abzeichen) */
  children?: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ notice: boolean; text: string; link?: { href: string; label: string } } | null>(null);
  const running = useRef(false); // Doppelklick: nur ein Export gleichzeitig (State kommt einen Takt zu spät)

  async function run() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setMsg(null);
    try {
      await onExport();
    } catch (e) {
      if (e instanceof ExportNotice) setMsg({ notice: true, text: e.message, link: e.link });
      else
        setMsg({
          notice: false,
          text: e instanceof Error ? e.message : art === 'csv' ? $t('rahmen.components.ExcelButton.dieCsvDateiKonnte') : $t('rahmen.components.ExcelButton.dieExcelListeKonnte'),
        });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className={className} onClick={() => void run()} disabled={busy || disabled} title={title} aria-busy={busy}>
        {art === 'csv' ? <FileText className="i" aria-hidden /> : <FileSpreadsheet className="i" aria-hidden />}{' '}
        {busy ? $t('rahmen.components.ExcelButton.wirdErstellt') : label}
        {children}
      </button>
      {msg && (
        // excel-msg: in einer Knopf-/Filterzeile (flex-wrap) eigene Zeile über die volle Breite
        <div className={`${msg.notice ? 'info-box' : 'error-box'} excel-msg`} role={msg.notice ? 'status' : 'alert'}>
          {msg.text}
          {msg.link && (
            <>
              {' '}
              <a href={msg.link.href}>{msg.link.label}</a>
            </>
          )}
        </div>
      )}
    </>
  );
}
