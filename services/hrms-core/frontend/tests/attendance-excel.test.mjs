import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { attendanceTemplate, COLUMNS, parseAttendanceWorkbook } from '../src/features/attendance-leave/excel.js';
const today = '2026-12-10';
test('the original prefixed biometric export imports directly and still checks the selected date', async () => {
  const bytes = await readFile(new URL('./fixtures/biometric-prefixed-17-dec.xlsx', import.meta.url));
  const roster = [{ id: 'asha', code: '001', status: 'Active' }];
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, '2026-12-15'),
    /Date mismatch\. You selected 15 Dec 2026\. This file contains 17 Dec 2026/);
  const rows = await parseAttendanceWorkbook(bytes, roster, '2026-12-17');
  assert.equal(rows.length, 1);
  const [row] = rows;
  assert.equal(row.employeeCode, '001');
  assert.equal(row.status, 'Present');
  assert.equal(row.checkIn, '2026-12-17T09:00');
  assert.equal(row.checkOut, '2026-12-17T18:00');
  assert.deepEqual(row.issues, []);
});
const people = [{ id: 'e1', code: 'HV0001', name: 'Alex', status: 'Active', entity: 'company-a', joined: '2020-01-01' }];
async function make(rows, headers = COLUMNS, sheetName = 'Attendance') {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  sheet.addRow(headers); rows.forEach(row => sheet.addRow(row));
  return workbook.xlsx.writeBuffer();
}
test('download is an actual XLSX workbook with fixed headers, guide and existing employee codes', async () => {
  const buffer = await attendanceTemplate(today, people);
  const workbook = new ExcelJS.Workbook(); await workbook.xlsx.load(buffer);
  assert.deepEqual(workbook.getWorksheet('Attendance').getRow(1).values.slice(1), COLUMNS);
  assert.equal(workbook.getWorksheet('Attendance').getCell('A2').value, 'HV0001');
  assert.equal(workbook.getWorksheet('Attendance').getCell('E2').value, '');
  assert.ok(workbook.getWorksheet('Instructions'));
  assert.equal(workbook.getWorksheet('Attendance').getCell('A2').numFmt, '@');
});
test('actual workbook import supports text and Excel date cells and derives overnight hours', async () => {
  const buffer = await make([['HV0001', new Date('2026-12-10T00:00:00Z'), new Date('2026-12-10T23:00:00Z'), new Date('2026-12-11T07:00:00Z'), 'Present', 'Night shift']]);
  const rows = await parseAttendanceWorkbook(buffer, people, today);
  assert.deepEqual(rows[0].issues, []); assert.equal(rows[0].hours, 8);
  const text = await make([['HV0001', today, '', '', 'Absent', '']]);
  assert.deepEqual((await parseAttendanceWorkbook(text, people, today))[0].issues, []);
});
test('unrecognised templates, formulas, malformed workbooks and empty files fail before save', async () => {
  await assert.rejects(parseAttendanceWorkbook(await make([], COLUMNS, 'Other'), people, today), /biometric report/);
  await assert.rejects(parseAttendanceWorkbook(await make([], ['Wrong']), people, today), /columns were changed/);
  await assert.rejects(parseAttendanceWorkbook(await make([]), people, today), /no records/);
  await assert.rejects(parseAttendanceWorkbook(new Uint8Array([1, 2, 3]), people, today), /could not be read/);
  await assert.rejects(parseAttendanceWorkbook(await make([['HV0001', today, { formula: 'NOW()' }, '', 'Present']]), people, today), /Formulas/);
});

test('biometric monthly export selects a historical day across sheets and flags ambiguous rows', async () => {
  const book = new ExcelJS.Workbook();
  const roster = ['001', '002', '003', '004'].map(code => ({ code, id: code, status: 'Active' }));
  for (const location of ['Site A', 'Site B']) {
    const sheet = book.addWorksheet(location);
    if (location === 'Site A') sheet.addRow(['Legend']);
    sheet.addRow(['', '', '', '', new Date(today), '', new Date('2026-12-11')]);
    sheet.addRow(['SNo', 'E. Code', 'Name', '', 'IN', 'OUT', 'IN', 'OUT']);
    sheet.addRow(['Department']);
    if (location === 'Site A') {
      sheet.addRow([1, '001', '', '', '09:00', new Date('1899-12-30T18:00:00Z'), '10:00', '11:00']);
      sheet.addRow([2, '002', '', '', 'X', '18:00']);
      sheet.addRow([3, '003', '', '', '22:00', '06:00']);
      sheet.addRow([4, '004', '', '', 'L']);
    } else sheet.addRow([1, '004', '', '', 0.25, 0.5]);
  }
  book.addWorksheet('Notes').addRow(['Unrelated summary']);
  const bytes = await book.xlsx.writeBuffer();
  const rows = await parseAttendanceWorkbook(bytes, roster, today);
  assert.equal(rows.length, 5);
  assert.equal(rows[0].hours, 9);
  assert.deepEqual(rows[0].issues, []);
  assert.equal(rows[0].sheetName, 'Site A');
  assert.ok(rows.slice(1).every(row => row.issues.length));
  assert.ok(rows.slice(3).every(row => row.issues.includes('Duplicate employee/date in this file')));
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, '2026-12-12'), /Date mismatch\. You selected 12 Dec 2026\. This file contains 10 Dec 2026, 11 Dec 2026\./);
});

test('a biometric report needs a readable date before the importer can report a mismatch', async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Biometric');
  sheet.addRow(['SNo', 'E. Code', 'Name', '', 'IN', 'OUT']);
  sheet.addRow([1, '001', 'Asha Demo', '', '09:00', '18:00']);
  await assert.rejects(parseAttendanceWorkbook(await book.xlsx.writeBuffer(), people, today), /Missing report date/);
});

test('a range reads dated pairs across sheets, ignoring blank days and flagging only same-day duplicates', async () => {
  const book = new ExcelJS.Workbook();
  const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
  const roster = ['001', '002'].map(code => ({ id: code, code, status: 'Active' }));
  for (const site of ['Main', 'Annex']) {
    const sheet = book.addWorksheet(site);
    sheet.addRow(['', '', '', '', ...dates.flatMap(date => [new Date(date), ''])]);
    sheet.addRow(['SNo', 'E. Code', 'Name', '', ...dates.flatMap(() => ['IN', 'OUT'])]);
    if (site === 'Main') {
      sheet.addRow([1, '001', 'Asha', '', '08:00', '17:00', '09:00', '18:00', '10:00', '18:00', '09:00', '17:00']);
      sheet.addRow([2, '002', 'Sam', '', '', '', '', '', 'X', '']);
    } else sheet.addRow([1, '001', 'Asha', '', '', '', '', '', '11:00', '18:00']);
  }
  const bytes = await book.xlsx.writeBuffer();
  const rows = await parseAttendanceWorkbook(bytes, roster, dates[1], dates[2]);
  assert.deepEqual(rows.map(row => [row.employeeCode, row.date]), [['001', dates[1]], ['001', dates[2]], ['002', dates[2]], ['001', dates[2]]]);
  assert.deepEqual(rows[0].issues, []);
  assert.ok([rows[1], rows[3]].every(row => row.issues.includes('Duplicate employee/date in this file')));
  assert.ok(rows[2].issues.some(issue => issue.includes('Review IN/OUT')));
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, '2026-12-10', '2026-12-12'), /Date mismatch/);
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, dates[2], dates[1]), /valid start and end/);
});
