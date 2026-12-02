/**
 * Google Apps Script Backend — Harmonia Student House Jatinangor
 *
 * Cara deploy di Google Apps Script:
 * 1. Buka https://script.google.com atau Google Sheet Anda -> Extensions -> Apps Script.
 * 2. Tempel seluruh kode ini ke file Code.gs.
 * 3. (Opsional) Isi SPREADSHEET_ID jika script berdiri sendiri (standalone).
 *    Jika script dibuat dari dalam Google Sheet (container-bound), biarkan kosong.
 * 4. Klik Deploy -> New deployment -> Web app:
 *    - Execute as: Me (el.property76@gmail.com)
 *    - Who has access: Anyone
 * 5. Salin URL Web App (/exec) ke environment variable VITE_APPS_SCRIPT_URL bila ingin memakai relay Apps Script.
 */

const SPREADSHEET_ID = '';
const DEFAULT_FILE_TITLE = 'Harmonia Student House — Laporan Lead Sales';

const HEADERS = [
  'ID Laporan',
  'Tanggal Laporan',
  'Nama Sales',
  'Nama Prospek',
  'Nomor Telepon',
  'Sumber Lead',
  'Status Prospek',
  'Tanggal Survey',
  'Hari Survey',
  'Jam Survey',
  'Keterangan Tambahan',
  'Waktu Input',
];

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function getTargetSpreadsheet() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim()) {
    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());
  }

  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }

  const files = DriveApp.getFilesByName(DEFAULT_FILE_TITLE);
  if (files.hasNext()) {
    return SpreadsheetApp.open(files.next());
  }

  return SpreadsheetApp.create(DEFAULT_FILE_TITLE);
}

function sanitizeSheetTitle(rawTitle) {
  const cleaned = String(rawTitle || 'Lead Sales')
    .replace(/[[\]*?:/\\]/g, '_')
    .trim();
  return (cleaned || 'Lead Sales').slice(0, 95);
}

function ensureUserSheet(spreadsheet, sheetName) {
  const safeName = sanitizeSheetTitle(sheetName);
  let sheet = spreadsheet.getSheetByName(safeName);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(safeName);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    const headerRange = sheet.getRange(1, 1, 1, HEADERS.length);
    headerRange
      .setBackground('#14533C')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setFontSize(10)
      .setVerticalAlignment('middle');
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function formatDateId(isoDate) {
  if (!isoDate) return '-';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return String(isoDate);
  return parts[2] + '/' + parts[1] + '/' + parts[0];
}

function doGet() {
  const spreadsheet = getTargetSpreadsheet();
  return jsonResponse({
    ok: true,
    spreadsheetId: spreadsheet.getId(),
    spreadsheetUrl: spreadsheet.getUrl(),
    title: spreadsheet.getName(),
  });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    const rawBody = (e && e.postData && e.postData.contents) || '{}';
    const body = JSON.parse(rawBody);

    const incomingLeads = Array.isArray(body.leads)
      ? body.leads
      : body.lead
      ? [body.lead]
      : [];

    if (incomingLeads.length === 0) {
      return jsonResponse({
        ok: false,
        error: 'Tidak ada data lead yang dikirim.',
      });
    }

    const tabName =
      body.sheetTabTitle ||
      body.userPhone ||
      body.userEmail ||
      body.ownerEmail ||
      'Lead Sales';

    const spreadsheet = getTargetSpreadsheet();
    const sheet = ensureUserSheet(spreadsheet, tabName);

    // Deduplicate based on ID Laporan (Column A)
    const lastRow = sheet.getLastRow();
    const existingIds = new Set();
    if (lastRow > 1) {
      const idValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idValues.length; i++) {
        const val = String(idValues[i][0] || '').trim();
        if (val) existingIds.add(val);
      }
    }

    const ordered = incomingLeads
      .slice()
      .sort(function (a, b) {
        return (
          new Date(a.createdAt || 0).getTime() -
          new Date(b.createdAt || 0).getTime()
        );
      })
      .filter(function (lead) {
        return lead && lead.id && !existingIds.has(String(lead.id));
      });

    if (ordered.length > 0) {
      const rows = ordered.map(function (lead) {
        return [
          String(lead.id || ''),
          formatDateId(lead.reportDate),
          String(lead.salesName || ''),
          String(lead.prospectName || ''),
          "'" + String(lead.phoneNumber || ''),
          String(lead.source || ''),
          String(lead.status || ''),
          lead.surveyDate ? formatDateId(lead.surveyDate) : '-',
          String(lead.surveyDay || '-'),
          String(lead.surveyTime || '-'),
          String(lead.notes || '-'),
          lead.createdAt
            ? new Date(lead.createdAt).toLocaleString('id-ID')
            : new Date().toLocaleString('id-ID'),
        ];
      });

      const startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rows.length, HEADERS.length).setValues(rows);
    }

    return jsonResponse({
      ok: true,
      spreadsheetId: spreadsheet.getId(),
      spreadsheetUrl: spreadsheet.getUrl() + '#gid=' + sheet.getSheetId(),
      sheetName: sheet.getName(),
      insertedCount: ordered.length,
    });
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: err && err.message ? err.message : String(err),
    });
  } finally {
    lock.releaseLock();
  }
}
