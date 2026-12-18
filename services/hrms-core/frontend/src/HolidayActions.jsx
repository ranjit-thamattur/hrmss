import { useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { planHolidayImport, readHolidayCalendar } from './holidayCalendarImport.js';

export function HolidayActions({ holidays, addHoliday, onImport }) {
  const dialog = useRef(null);
  const readId = useRef(0);
  const [importing, setImporting] = useState(false);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  function open() {
    setImporting(false); setRows(null); setError(''); setBusy(false);
    dialog.current.showModal();
  }
  async function select(file) {
    const id = ++readId.current;
    setRows(null); setError(''); setBusy(Boolean(file));
    if (!file) return;
    try {
      if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024) throw new Error('Choose an .xlsx file up to 5 MB.');
      const result = await readHolidayCalendar(await file.arrayBuffer());
      if (id === readId.current) setRows(result);
    } catch (problem) { if (id === readId.current) setError(problem.message); }
    finally { if (id === readId.current) setBusy(false); }
  }
  let preview, conflict;
  if (rows) {
    try { preview = planHolidayImport(holidays, rows); }
    catch (problem) { conflict = problem.message; }
  }
  return <>
    <button type="button" className="ob-btn ob-btn--primary" onClick={open}><Plus size={15} />Add holiday</button>
    <dialog ref={dialog} className="ob-holiday-dialog" aria-labelledby="holiday-action-title" onClose={() => { readId.current++; }}>
      <h3 id="holiday-action-title">{importing ? 'Import calendar' : 'Add to holiday calendar'}</h3>
      {importing ? <>
        <p>Use one row per holiday on the Holidays sheet. Enter the date, holiday name and type.</p>
        <a href={import.meta.env.BASE_URL + 'templates/holiday-calendar.xlsx'} download>Download Excel template</a>
        <label>Calendar workbook<input type="file" accept=".xlsx" onChange={e => select(e.target.files[0])} /></label>
        {busy && <p role="status">Reading workbook…</p>}
        {(error || conflict) && <p role="alert">{error || conflict}</p>}
        {preview && <p role="status">{preview.additions.length} to add · {preview.skipped} duplicates skipped</p>}
      </> : null}
      <div className="ob-holiday-buttons">
        <button type="button" className="ob-btn" onClick={() => dialog.current.close()}>Cancel</button>
        {importing ? <button type="button" className="ob-btn ob-btn--primary" disabled={!preview?.additions.length}
          onClick={() => { onImport(preview.additions); dialog.current.close(); }}>Import holidays</button> : <>
          <button type="button" className="ob-btn" onClick={() => { dialog.current.close(); addHoliday(); }}>Add holiday</button>
          <button type="button" className="ob-btn ob-btn--primary" onClick={() => setImporting(true)}>Import calendar</button>
        </>}
      </div>
    </dialog>
  </>;
}
