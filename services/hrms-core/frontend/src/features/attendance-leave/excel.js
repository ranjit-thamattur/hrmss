import { ATTENDANCE_STATUSES, BIOMETRIC_CODES, validDate, validateAttendanceRows } from './model.js';
export const COLUMNS = ['Employee Code', 'Attendance Date', 'Check-in Date & Time', 'Check-out Date & Time', 'Status', 'Remarks'];
export const MAX_IMPORT_ROWS = 5000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
async function workbook() {
  const module = await import('exceljs');
  const Excel = module.default || module;
  return new Excel.Workbook();
}
export async function attendanceTemplate(today, people = []) {
  const book = await workbook();
  const sheet = book.addWorksheet('Attendance');
  sheet.addRow(COLUMNS);
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF355E50' } };
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.columns = COLUMNS.map((header, index) => ({ width: index === 5 ? 45 : index === 0 ? 22 : 26 }));
  // Employee/date are suggestions; HR must supply the actual status and working times.
  for (const employee of people.filter(p => !['Exited', 'Inactive', 'Deactivated'].includes(p.status)).slice(0, MAX_IMPORT_ROWS)) sheet.addRow([employee.code, today, '', '', '', '']);
  if (!people.length) sheet.addRow(['', today, '', '', '', '']);
  sheet.eachRow(row => row.eachCell({ includeEmpty: true }, cell => { cell.numFmt = '@'; }));
  for (let number = 2; number <= Math.max(100, people.length + 1); number++) {
    if (number > MAX_IMPORT_ROWS + 1) break;
    sheet.getCell('E' + number).dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + ATTENDANCE_STATUSES.join(',') + '"'] };
  }
  const guide = book.addWorksheet('Instructions');
  [
    ['Today’s attendance · fixed import format', ''],
    ['Attendance date', today + ' in the workspace timezone. Only today is accepted.'],
    ['Employee Code', 'Use the existing directory code exactly. New employees are not created by import.'],
    ['Date format', 'YYYY-MM-DD. Keep cells as text; Excel date cells are also accepted.'],
    ['Working times', 'YYYY-MM-DD HH:mm, for example ' + today + ' 09:00. Supply both times, or leave both blank for status-only attendance.'],
    ['Overnight work', 'Use the next calendar date for checkout. Duration must be positive and at most 24 hours.'],
    ['Status', ATTENDANCE_STATUSES.join(', ')],
    ['Non-working statuses', 'Leave both working-time cells empty. An imported On leave status does not create a leave application.'],
    ['Rows', 'Fill Status for rows you want to import. Remove unused employee rows. Maximum ' + MAX_IMPORT_ROWS + ' rows / 5 MB.'],
    ['Existing records', 'Choose Skip or Replace during preview. No silent duplication.'],
    ['Duration', 'Elapsed hours only; no automatic break, overtime or payroll calculation.'],
    ['File handling', 'The workbook stays in this browser. No biometric vendor API is connected.'],
  ].forEach(row => guide.addRow(row));
  guide.columns = [{ width: 35 }, { width: 110 }];
  guide.eachRow(row => { row.alignment = { vertical: 'top', wrapText: true }; row.height = 36; });
  return book.xlsx.writeBuffer();
}
function dateCell(value, withTime) {
  let date;
  if (value instanceof Date) date = value;
  else if (typeof value === 'number') date = new Date(Math.round((value - 25569) * 86400000));
  if (date && !Number.isNaN(date.getTime())) return date.toISOString().slice(0, withTime ? 16 : 10);
  return String(value ?? '').trim();
}
function textCell(cell) {
  const value = cell.value;
  if (value && typeof value === 'object' && !(value instanceof Date)) throw new Error('Formulas, links and rich-text cells are not supported. Paste plain values into the attendance template.');
  return value;
}
// The vendor exports an OOXML workbook, including when the filename ends in .xls.
function biometricDay(value) {
  const text = dateCell(value, false);
  return validDate(text) ? text : '';
}

function biometricTime(cell) {
  const value = cell.value;
  if (value instanceof Date) return value.toISOString().slice(11, 16);
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.round(value * 1440) % 1440;
    return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
  }
  const match = /^(\d{1,2}):([0-5]\d)$/.exec(String(value ?? '').trim());
  return match && Number(match[1]) < 24 ? match[1].padStart(2, '0') + ':' + match[2] : '';
}

function biometricMark(cell) {
  if (cell.value && typeof cell.value === 'object') return 'unsupported cell';
  return cell.text.trim().toUpperCase();
}

function biometricPair(entry, exit) {
  const start = biometricTime(entry), end = biometricTime(exit);
  if (start && end && end > start) return { status: 'Present', start, end };
  const inMark = start ? '' : biometricMark(entry);
  const outMark = end ? '' : biometricMark(exit);
  const code = inMark || outMark;
  // Repeated marks (X/X) mean one record. Different marks need a decision.
  if (Object.hasOwn(BIOMETRIC_CODES, code) && (!outMark || outMark === code)) {
    return { status: BIOMETRIC_CODES[code].status, biometricCode: code, start, end };
  }
  // A clock time alone cannot establish the checkout date for an overnight shift.
  return { start, end, status: '', review: 'Review IN/OUT: ' + (start || inMark || 'blank') + ' / ' + (end || outMark || 'blank') };
}

function biometricRows(book, people, from, to) {
  const raw = [];
  const counts = new Map();
  const reportDates = new Set();
  let foundReport = false;
  for (const sheet of book.worksheets) {
    const header = sheet.getRows(1, Math.min(sheet.rowCount, 10))?.find(row =>
      row.getCell(2).text.trim() === 'E. Code' && row.getCell(1).text.trim() === 'SNo');
    if (!header) continue;
    foundReport = true;
    if (header.number < 2) continue;
    const dates = sheet.getRow(header.number - 1);
    const columns = [];
    header.eachCell((cell, index) => {
      if (cell.text.trim() !== 'IN' || header.getCell(index + 1).text.trim() !== 'OUT') return;
      const date = biometricDay(dates.getCell(index).value);
      if (!date) return;
      reportDates.add(date);
      if (from <= date && date <= to) columns.push({ date, index });
    });
    if (!columns.length) continue;
    sheet.eachRow(row => {
      if (row.number <= header.number || !/^\d+$/.test(row.getCell(1).text.trim())) return;
      const employeeCode = row.getCell(2).text.trim();
      for (const { date, index } of columns) {
        const entry = row.getCell(index), exit = row.getCell(index + 1);
        if (!entry.text.trim() && !exit.text.trim()) continue;
        const { start, end, ...result } = biometricPair(entry, exit);
        raw.push({ employeeCode, date, rowNumber: row.number, sheetName: sheet.name, ...result,
          checkIn: start ? date + 'T' + start : '', checkOut: end ? date + 'T' + end : '' });
        if (raw.length > MAX_IMPORT_ROWS) throw new Error('Import at most 5000 employee/date records at once. Select a shorter date range.');
        const key = employeeCode + '|' + date;
        counts.set(key, (counts.get(key) || 0) + 1);
      }
    });
  }
  if (!foundReport) throw new Error('Choose a biometric report with SNo, E. Code and dated IN/OUT columns.');
  if (!reportDates.size) throw new Error('Missing report date. Place an Excel date or YYYY-MM-DD directly above each IN/OUT pair.');
  if (![...reportDates].some(date => from <= date && date <= to)) {
    const format = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    const dates = [...reportDates].sort().map(date => format.format(new Date(date)));
    const listed = dates.length > 5 ? dates.slice(0, 5).join(', ') + ' and ' + (dates.length - 5) + ' more' : dates.join(', ');
    const selected = format.format(new Date(from)) + (to === from ? '' : ' to ' + format.format(new Date(to)));
    throw new Error('Date mismatch. You selected ' + selected + '. This file contains ' + listed + '. Select a date in the file or choose the correct export.');
  }
  if (!raw.length) throw new Error('There are no recorded punches or status markers for the selected dates.');
  return validateAttendanceRows(raw, people, from, to).map((row, index) => {
    const source = raw[index];
    if (counts.get(row.employeeCode + '|' + row.date) > 1 && !row.issues.includes('Duplicate employee/date in this file')) row.issues.push('Duplicate employee/date in this file');
    return { ...row, sheetName: source.sheetName };
  });
}

export async function loadExcelWorkbook(buffer, errorMessage = 'The workbook could not be read, so its attendance dates could not be checked. Open the file in Excel, save a copy as Excel Workbook (.xlsx), and upload that copy.') {
  const book = await workbook();
  try {
    await book.xlsx.load(buffer);
    if (book.worksheets.length) return book;
  } catch {
    // Some exporters qualify SpreadsheetML elements (e.g. x:workbook).
  }
  try {
    const { workbookForExcelJs } = await import('./prefixedWorkbook.js');
    const normalized = await workbookForExcelJs(buffer);
    if (normalized) {
      const retry = await workbook();
      await retry.xlsx.load(normalized);
      if (retry.worksheets.length) return retry;
    }
  } catch {
    // Unreadable archives and invalid XML share the file-reading error below.
  }
  throw new Error(errorMessage);
}

export async function parseAttendanceWorkbook(buffer, people, from, to = from) {
  if (!validDate(from) || !validDate(to) || from > to) throw new Error('Choose a valid start and end date.');
  const book = await loadExcelWorkbook(buffer);
  const sheet = book.getWorksheet('Attendance');
  if (!sheet || sheet.getRows(1, Math.min(sheet.rowCount, 10))?.some(row => row.getCell(2).text.trim() === 'E. Code')) return biometricRows(book, people, from, to);
  const headers = COLUMNS.map((_, index) => String(textCell(sheet.getCell(1, index + 1)) || '').trim());
  if (headers.some((value, index) => value !== COLUMNS[index]) || sheet.getRow(1).cellCount > COLUMNS.length) throw new Error('The template columns were changed. Download a fresh template and keep its six headers in order.');
  if (sheet.actualRowCount - 1 > MAX_IMPORT_ROWS || sheet.rowCount > MAX_IMPORT_ROWS + 1) throw new Error('Import at most ' + MAX_IMPORT_ROWS + ' attendance rows at a time.');
  const raw = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const values = COLUMNS.map((_, index) => textCell(row.getCell(index + 1)));
    if (values.every(value => value === null || value === undefined || value === '')) return;
    raw.push({ rowNumber: number, employeeCode: values[0], date: dateCell(values[1], false), checkIn: dateCell(values[2], true), checkOut: dateCell(values[3], true), status: values[4], remarks: values[5] });
  });
  if (!raw.length) throw new Error('The Attendance sheet has no records. Fill in today’s attendance first.');
  const selected = from === to ? raw : raw.filter(row => !validDate(row.date) || (from <= row.date && row.date <= to));
  if (!selected.length) throw new Error('Date mismatch. There are no attendance records within the selected dates.');
  return validateAttendanceRows(selected, people, from, to);
}
export function downloadFile(filename, contents, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; document.body.appendChild(anchor);
  try { anchor.click(); } finally { anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
