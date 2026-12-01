import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  formatIndonesianDate,
  getTodayIsoDate,
  LeadRecord,
  TARGET_OWNER_EMAIL,
} from '../types/lead';

export function exportLeadsToExcel(
  leads: LeadRecord[],
  filterLabel = 'Semua Data'
): void {
  const today = getTodayIsoDate();

  const headerInfo = [
    ['LAPORAN LEAD SALES — HARMONIA STUDENT HOUSE JATINANGOR'],
    [`Filter: ${filterLabel}`, `Tanggal Ekspor: ${formatIndonesianDate(today)}`, `Tujuan Sheet: ${TARGET_OWNER_EMAIL}`],
    [],
    [
      'No',
      'Tanggal Laporan',
      'Nama Sales',
      'Nama Prospek',
      'Nomor Telepon',
      'Sumber',
      'Status Prospek',
      'Tanggal Survey',
      'Hari Survey',
      'Jam Survey',
      'Keterangan Tambahan',
      'Status Sinkronisasi',
    ],
  ];

  const rows = leads.map((lead, index) => [
    index + 1,
    formatIndonesianDate(lead.reportDate),
    lead.salesName,
    lead.prospectName,
    lead.phoneNumber,
    lead.source,
    lead.status,
    lead.surveyDate ? formatIndonesianDate(lead.surveyDate) : '-',
    lead.surveyDay || '-',
    lead.surveyTime || '-',
    lead.notes || '-',
    lead.syncState === 'synced' ? 'Terkirim ke Google Sheet' : 'Tersimpan Lokal',
  ]);

  const worksheet = XLSX.utils.aoa_to_sheet([...headerInfo, ...rows]);

  worksheet['!cols'] = [
    { wch: 5 },
    { wch: 16 },
    { wch: 18 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 36 },
    { wch: 22 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Lead Sales Harmonia');

  XLSX.writeFile(
    workbook,
    `Laporan_Lead_Harmonia_Jatinangor_${today}.xlsx`
  );
}

export function exportLeadsToPdf(
  leads: LeadRecord[],
  filterLabel = 'Semua Data'
): void {
  const today = getTodayIsoDate();
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const hotCount = leads.filter((l) => l.status === 'Hot').length;
  const warmCount = leads.filter((l) => l.status === 'Warm').length;
  const coldCount = leads.filter((l) => l.status === 'Cold').length;
  const spamCount = leads.filter((l) => l.status === 'Spam').length;

  // Architectural header bar
  doc.setFillColor(20, 83, 60); // #14533C
  doc.rect(0, 0, 297, 26, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('HARMONIA STUDENT HOUSE JATINANGOR', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    `Laporan Lead Sales · Filter: ${filterLabel} · Dicetak: ${formatIndonesianDate(today)}`,
    14,
    18.5
  );

  doc.setFontSize(8.5);
  doc.text(`Google Sheet Target: ${TARGET_OWNER_EMAIL}`, 283, 18.5, {
    align: 'right',
  });

  // Summary strip
  doc.setTextColor(19, 28, 24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Ringkasan: Total ${leads.length} Prospek   |   Hot: ${hotCount}   |   Warm: ${warmCount}   |   Cold: ${coldCount}   |   Spam: ${spamCount}`,
    14,
    34
  );

  const tableRows = leads.map((lead, index) => [
    String(index + 1),
    formatIndonesianDate(lead.reportDate),
    lead.salesName,
    lead.prospectName,
    lead.phoneNumber,
    lead.source,
    lead.status,
    lead.surveyDate
      ? `${formatIndonesianDate(lead.surveyDate)}\n${lead.surveyDay || '-'} · ${
          lead.surveyTime || '-'
        }`
      : '-',
    lead.notes || '-',
    lead.syncState === 'synced' ? 'Terkirim' : 'Lokal',
  ]);

  autoTable(doc, {
    startY: 39,
    head: [
      [
        'No',
        'Tgl Lapor',
        'Sales',
        'Nama Prospek',
        'No. Telepon',
        'Sumber',
        'Status',
        'Jadwal Survey',
        'Keterangan Tambahan',
        'Sinkron',
      ],
    ],
    body: tableRows,
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [19, 28, 24],
      lineColor: [226, 230, 227],
      lineWidth: 0.2,
      valign: 'middle',
    },
    headStyles: {
      fillColor: [241, 244, 242],
      textColor: [19, 28, 24],
      fontStyle: 'bold',
      lineWidth: 0.2,
      lineColor: [209, 216, 211],
    },
    alternateRowStyles: {
      fillColor: [250, 251, 250],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 22 },
      2: { cellWidth: 25 },
      3: { cellWidth: 34 },
      4: { cellWidth: 28 },
      5: { cellWidth: 18 },
      6: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      7: { cellWidth: 34 },
      8: { cellWidth: 62 },
      9: { cellWidth: 18, halign: 'center' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 6) {
        const val = String(hookData.cell.raw);
        if (val === 'Hot') {
          hookData.cell.styles.textColor = [180, 35, 24];
        } else if (val === 'Warm') {
          hookData.cell.styles.textColor = [180, 123, 43];
        } else if (val === 'Cold') {
          hookData.cell.styles.textColor = [29, 78, 216];
        } else {
          hookData.cell.styles.textColor = [82, 96, 88];
        }
      }
    },
    didDrawPage: (data) => {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(82, 96, 88);
      doc.text(
        `Harmonia Student House Jatinangor · Halaman ${data.pageNumber} dari ${pageCount}`,
        14,
        202
      );
    },
  });

  doc.save(`Laporan_Lead_Harmonia_Jatinangor_${today}.pdf`);
}
