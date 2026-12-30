import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { tenantEmployees, emptyWorkspace } from '../src/tenantWorkspaceModel.js';
import { attendanceTemplate, COLUMNS, parseAttendanceWorkbook } from '../src/features/attendance-leave/excel.js';
import { attendanceChange, attendanceIssues, correctAttendance, emptyState, importAttendance, readState, saveState } from '../src/features/attendance-leave/model.js';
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
  assert.equal(rows[1].biometricCode, 'X');
  assert.equal(rows[1].checkOut, today + 'T18:00');
  assert.deepEqual(rows[1].issues, []);
  assert.ok(rows[2].issues.some(issue => issue.includes('22:00 / 06:00')));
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
  assert.equal(rows[2].biometricCode, 'X');
  assert.deepEqual(rows[2].issues, []);
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, '2026-12-10', '2026-12-12'), /Date mismatch/);
  await assert.rejects(parseAttendanceWorkbook(bytes, roster, dates[2], dates[1]), /valid start and end/);
});

const hr = { role: 'hr', name: 'Test HR' };
const dates = Array.from({ length: 8 }, (_, i) => '2026-12-' + (10 + i));
async function markedWorkbook(pairs) {
  const days = dates.slice(0, pairs.length);
  return make([
    ['SNo', 'E. Code', 'Name', '', ...days.flatMap(() => ['IN', 'OUT'])],
    [1, 'HV0001', 'Alex', '', ...pairs.flat()],
  ], ['', '', '', '', ...days.flatMap(date => [date, ''])], 'Report');
}

test('238 single-day and range previews match for all six marks, preserving actual punches only', async () => {
  const roster = [{ ...people[0], joined: dates[1], leavingDate: dates[5] }];
  const bytes = await markedWorkbook([['N', ''], ['J', ''], [' x ', '04:37'], ['09:00', 'H'], ['', 'A'], ['L', ''], ['X', 'X'], ['H', '13:00']]);
  const rows = await parseAttendanceWorkbook(bytes, roster, today, dates.at(-1));
  assert.deepEqual(rows.map(row => row.biometricCode), ['N', 'J', 'X', 'H', 'A', 'L', 'X', 'H']);
  assert.deepEqual(rows.map(row => row.status), ['Not yet employed', 'Present', 'Present', 'Half day', 'Non-working day', 'Employment ended', 'Present', 'Half day']);
  for (const row of rows) {
    assert.deepEqual(row.issues, []);
    assert.equal(row.hours, null);
    assert.deepEqual(await parseAttendanceWorkbook(bytes, roster, row.date), [row]);
    const single = importAttendance(emptyState('t'), [row], 'skip', hr, 'day.xlsx', row.date);
    assert.equal(single.changed[0].biometricCode, row.biometricCode);
  }
  assert.equal(rows[2].checkOut, dates[2] + 'T04:37');
  assert.equal(rows[2].checkIn, '');
  assert.equal(rows[3].checkIn, dates[3] + 'T09:00');
  const result = importAttendance(emptyState('t'), rows, 'skip', hr, 'bulk.xlsx', today, dates.at(-1));
  assert.equal(result.batch.inserted, 8);
  const store = new Map();
  const storage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  saveState(result.state, 0, storage);
  const { state } = readState('t', storage);
  assert.deepEqual(state.attendance, result.changed);
  assert.deepEqual(dates.flatMap(day => attendanceIssues(state, roster, day)).map(row => row.biometricCode), ['J', 'X', 'X']);
  const accepted = correctAttendance(state, result.changed[2].id, rows[2], 'Confirmed by supervisor', hr);
  assert.equal(accepted.row.hours, null);
  assert.equal(accepted.row.checkOut, rows[2].checkOut);
  assert.deepEqual(attendanceIssues(accepted.state, roster, dates[2]), []);
  assert.equal(roster[0].status, 'Active');
});

test('238 blocks contradictions, unknown marks, duplicate marks across types and unconfirmed overnight shifts', async () => {
  const bytes = await markedWorkbook([['N', ''], ['A', '09:00'], ['17:00', 'L'], ['H', 'X'], ['Z', ''], ['23:20', '08:02'], ['09:00', ''], ['09:00', 'X']]);
  const rows = await parseAttendanceWorkbook(bytes, people, today, dates.at(-1));
  assert.match(rows[0].issues.join(), /joining date/);
  for (const row of rows.slice(1, 3)) assert.match(row.issues.join(), /conflicts/);
  for (const row of rows.slice(3, 7)) assert.match(row.issues.join(), /Review IN\/OUT/);
  assert.equal(rows[5].hours, null);
  assert.throws(() => importAttendance(emptyState('t'), rows, 'skip', hr, 'file.xlsx', today, dates.at(-1)), /blocking/);
  const valid = rows.filter(row => !row.issues.length);
  assert.deepEqual(valid.map(row => row.biometricCode), ['X']);
  assert.equal(valid[0].checkIn, dates[7] + 'T09:00');
  const [before] = await parseAttendanceWorkbook(await markedWorkbook([['J', '']]), [{ ...people[0], joined: dates[1] }], today);
  assert.match(before.issues.join(), /before the joining date/);
});

test('238 switching J to X needs an explicit replacement even though both are Present', async () => {
  const parse = async code => parseAttendanceWorkbook(await markedWorkbook([[code, '']]), people, today);
  const first = importAttendance(emptyState('t'), await parse('J'), 'skip', hr, 'day.xlsx', today);
  const incoming = await parse('X');
  const change = attendanceChange(first.changed[0], incoming[0]);
  assert.deepEqual(change.fields, ['biometricCode']);
  const replace = confirmations => importAttendance(first.state, incoming, confirmations, hr, 'day.xlsx', today);
  assert.equal(replace('skip').state.attendance[0].biometricCode, 'J');
  const updated = replace(new Set([change.token])).changed[0];
  assert.equal(updated.biometricCode, 'X');
  assert.equal(updated.corrections[0].before.biometricCode, 'J');
  assert.equal(attendanceChange(updated, incoming[0]), null);
});

test('259 L is blocked for HR review unless the recorded last working day has arrived', async () => {
  const bytes = await markedWorkbook([['L', ''], ['', 'L']]);
  const person = { id: 'e', code: 'HV0001', status: 'Active' };
  const roster = exits => tenantEmployees({}, {}, { ...emptyWorkspace(), people: [person], exits });
  const exit = { employee: person.id, lastDay: dates[1], status: 'Notice period' };
  for (const exits of [[], [exit], [{ ...exit, lastDay: today, status: 'Cancelled' }]]) {
    const rows = await parseAttendanceWorkbook(bytes, roster(exits), today);
    assert.match(rows[0].issues.join(), /HR review.*leaving date/);
    assert.throws(() => importAttendance(emptyState('t'), rows, 'skip', hr, 'day.xlsx', today), /blocking/);
  }
  const range = await parseAttendanceWorkbook(bytes, roster([exit]), today, dates[1]);
  assert.match(range[0].issues.join(), /HR review/);
  assert.deepEqual(range[1].issues, []);
  const departed = roster([{ ...exit, status: 'Settled', lastDay: today }]);
  const rows = await parseAttendanceWorkbook(bytes, departed, today, dates[1]);
  const result = importAttendance(emptyState('t'), rows, 'skip', hr, 'bulk.xlsx', today, dates[1]);
  assert.equal(result.batch.inserted, 2);
  assert.deepEqual(attendanceIssues(result.state, departed, today), []);
  assert.match(attendanceIssues(result.state, [person], today)[0].issue, /HR review/);
});
