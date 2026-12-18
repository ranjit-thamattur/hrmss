import { loadExcelWorkbook } from './features/attendance-leave/excel.js';
import { normalizeHoliday, validDate } from './features/attendance-leave/model.js';

export const holidayTypes = ['National', 'Paid', 'Optional'];
const headers = ['Date', 'Holiday name', 'Type'];

export async function readHolidayCalendar(bytes) {
  if (bytes.byteLength > 5 * 1024 * 1024) throw new Error('Choose a workbook up to 5 MB.');
  const book = await loadExcelWorkbook(bytes, 'Could not read the Excel workbook. Choose an .xlsx calendar.');
  const sheet = book.getWorksheet('Holidays');
  if (!sheet || headers.some((label, index) => sheet.getCell(1, index + 1).text.trim() !== label)) {
    throw new Error('Use the Holidays sheet with these headers in row 1: Date, Holiday name, Type.');
  }
  if (sheet.rowCount > 5001) throw new Error('Import up to 5,000 holidays per file.');
  const holidays = [];
  sheet.eachRow((row, number) => {
    if (number === 1) return;
    const [rawDate, rawName, rawType] = headers.map((_, index) => row.getCell(index + 1).value);
    if ([rawDate, rawName, rawType].every(v => v == null || v === '')) return;
    const date = rawDate instanceof Date && Number.isFinite(rawDate.getTime()) ? rawDate.toISOString().slice(0, 10) : rawDate;
    if (!validDate(date)) throw new Error('Row ' + number + ': use an Excel date or YYYY-MM-DD.');
    const name = typeof rawName === 'string' && rawName.trim();
    if (!name) throw new Error('Row ' + number + ': enter a holiday name.');
    const type = holidayTypes.find(option => option.toLowerCase() === String(rawType).trim().toLowerCase());
    if (!type) throw new Error('Row ' + number + ': choose National, Paid or Optional.');
    holidays.push({ date, name, type, number });
  });
  if (!holidays.length) throw new Error('Add at least one holiday below the headers.');
  return holidays;
}

export function planHolidayImport(existing, incoming) {
  const key = row => JSON.stringify([normalizeHoliday(row.date), row.name.trim().toLowerCase()]);
  const known = new Map(existing.map(row => [key(row), row.type]));
  const additions = [];
  for (const row of incoming) {
    const identity = key(row);
    if (known.has(identity)) {
      if (known.get(identity) !== row.type) throw new Error('Row ' + row.number + ': ' + row.name + ' already has a different type on ' + row.date + '. Check the calendar and file.');
      continue;
    }
    additions.push({ date: row.date, name: row.name, type: row.type });
    known.set(identity, row.type);
  }
  return { additions, skipped: incoming.length - additions.length };
}
