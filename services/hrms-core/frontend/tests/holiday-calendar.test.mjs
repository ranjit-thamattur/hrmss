import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { duplicateHolidayDates, holidayConflict, previousYearHolidays, readHolidayCalendar, planHolidayImport } from '../src/holidayCalendarImport.js';

test('the downloadable holiday template imports and repeated rows skip older display dates', async () => {
  const file = await readFile(new URL('../public/templates/holiday-calendar.xlsx', import.meta.url));
  const rows = await readHolidayCalendar(file);
  const first = planHolidayImport([], [...rows, rows[0]]);
  assert.equal(first.additions.length, 3);
  assert.equal(first.skipped, 1);
  const saved = first.additions.map((row, i) => i ? row : { ...row, date: '01 Jan 2027' });
  assert.equal(planHolidayImport(saved, rows).skipped, 3);
  assert.throws(() => planHolidayImport(saved, [{ ...rows[0], type: 'Optional' }]), /Row 2.*different type/);
});

test('Excel dates work and invalid workbook data fails before any holidays are saved', async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Holidays');
  sheet.addRow(['Date', 'Holiday name', 'Type']);
  sheet.addRow([new Date('2027-02-12T00:00:00Z'), 'Team day', 'paid']);
  const read = async () => readHolidayCalendar(await book.xlsx.writeBuffer());
  assert.deepEqual(await read(), [{ date: '2027-02-12', name: 'Team day', type: 'Paid', number: 2 }]);
  sheet.addRow(['2027-02-30', 'Broken date', 'Paid']);
  await assert.rejects(read(), /Row 3.*date/);
  sheet.getCell('A3').value = '2027-02-28';
  sheet.getCell('C3').value = 'Unknown';
  await assert.rejects(read(), /Row 3.*Optional/);
  sheet.getCell('B3').value = null;
  await assert.rejects(read(), /Row 3.*name/);
  sheet.getCell('A1').value = 'Wrong header';
  await assert.rejects(read(), /headers/);
});

test('258 one holiday per calendar date across add, Excel, copy and review', () => {
  const jan = { date: '2027-01-26', name: 'Republic Day', type: 'National', number: 2 };
  const apr = { date: '2027-04-14', name: 'April holiday', type: 'Paid', number: 3 };
  const saved = [{ ...apr, date: '14 Apr 2027' }, { ...jan, date: '26 Jan 2027' }];
  assert.match(holidayConflict(saved, jan.date), /already/);
  assert.equal(holidayConflict([], jan.date), '');
  assert.match(holidayConflict([{ date: '01 Sept 2027' }], '2027-09-01'), /already/);
  assert.deepEqual(duplicateHolidayDates([...saved, jan, apr, apr]), [jan.date, apr.date]);
  assert.deepEqual(duplicateHolidayDates(saved), []);
  const conflict = { ...jan, name: 'Another event' };
  assert.throws(() => planHolidayImport(saved, [conflict]), /2027-01-26.*already/);
  assert.throws(() => planHolidayImport([], [jan, conflict]), /already/);
  assert.deepEqual(previousYearHolidays([...saved, { ...conflict, date: '2026-01-26' }], 2027), []);
  assert.deepEqual(previousYearHolidays([jan, jan, apr], 2028).map(row => row.date), ['2028-01-26', '2028-04-14']);
});
