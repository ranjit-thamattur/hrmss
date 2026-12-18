import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ExcelJS from 'exceljs';
import { readHolidayCalendar, planHolidayImport } from '../src/holidayCalendarImport.js';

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
