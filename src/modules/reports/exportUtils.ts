import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ReportTableData {
  title: string;
  subtitle?: string;
  columns: string[];
  rows: (string | number)[][];
}

function pdfSafeText(val: string | number): string {
  return String(val).replace(/₹/g, 'Rs. ');
}

export function exportReportToExcel(fileNameBase: string, tables: ReportTableData[]): void {
  const wb = XLSX.utils.book_new();
  for (const tbl of tables) {
    const sheetRows = [tbl.columns, ...tbl.rows];
    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    const safeSheetName = tbl.title.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'Report';
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  }
  XLSX.writeFile(wb, `${fileNameBase}.xlsx`);
}

export function exportReportToPDF(
  fileNameBase: string,
  farmName: string,
  table: ReportTableData
): void {
  const doc = new jsPDF({ orientation: table.columns.length > 6 ? 'landscape' : 'portrait' });

  doc.setFontSize(16);
  doc.setTextColor(27, 94, 32);
  doc.text(pdfSafeText(`${farmName} - ${table.title}`), 14, 16);

  doc.setFontSize(10);
  doc.setTextColor(90, 90, 90);
  const sub = table.subtitle ?? `Generated on ${new Date().toLocaleDateString('en-IN')}`;
  doc.text(pdfSafeText(sub), 14, 23);

  autoTable(doc, {
    startY: 28,
    head: [table.columns.map(pdfSafeText)],
    body: table.rows.map((r) => r.map(pdfSafeText)),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [27, 94, 32], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [246, 249, 246] },
  });

  doc.save(`${fileNameBase}.pdf`);
}
