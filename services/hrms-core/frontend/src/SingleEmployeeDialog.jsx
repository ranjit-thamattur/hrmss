import { useEffect, useId, useRef, useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { addEmployeeRecords } from './employeeOnboarding.js';
import { assignableDepartments } from './departmentAccess.js';
import { employeeBirthDateProblem, joiningDateProblem, EARLIEST_BIRTH_DATE, GENDERS, localToday } from './employeePersonalDetails.js';
import { configuredTypes } from './employmentTypes.js';

export function EmployeeDateInput({ name, defaultValue = '', required = true, birthDate, onBirthChange }) {
  const [value, setValue] = useState(defaultValue);
  const errorId = useId();
  const isBirth = name === 'date_of_birth';
  const problem = isBirth ? employeeBirthDateProblem(value) : joiningDateProblem(value, birthDate);
  return <>
    <input name={name} type="date" required={required} min={isBirth ? EARLIEST_BIRTH_DATE : '1950-01-01'}
      max={isBirth ? localToday() : undefined} ref={input => { input?.setCustomValidity(problem); }}
      defaultValue={defaultValue} onChange={event => {
        setValue(event.target.value);
        if (isBirth) onBirthChange(event.target.value);
      }}
      aria-invalid={Boolean(problem)} aria-describedby={problem ? errorId : undefined} />
    {problem && <small id={errorId} role="alert" style={{ color: '#b42318' }}>{problem}</small>}
  </>;
}

export function SingleEmployeeDialog({ setup, onSave, onClose, reservedCodes = [] }) {
  const [entityCode, setEntityCode] = useState(setup.entities[0]?.code || '');
  const [error, setError] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const ref = useRef(null);
  const entity = setup.entities.find(item => item.code === entityCode);
  const outlets = setup.outlets.filter(item => item.entity === entity?.id && item.status !== 'Inactive');
  const departments = assignableDepartments(setup, entityCode);
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.querySelector('input')?.focus();
    const keydown = event => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab') return;
      const elements = [...ref.current.querySelectorAll('button,input,select')].filter(item => !item.disabled);
      const first = elements[0], last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keydown);
    return () => { document.removeEventListener('keydown', keydown); previous?.focus(); };
  }, []);
  const submit = event => {
    event.preventDefault();
    try {
      const record = Object.fromEntries(new FormData(event.currentTarget));
      const next = addEmployeeRecords(setup, [record], reservedCodes);
      onSave(next, next.employeeImport.importedRecords.at(-1));
      onClose();
    } catch (problem) { setError(problem.message); }
  };
  const select = (name, label, records, value, change) => <label><span>{label} *</span><select name={name} required {...(value !== undefined ? { value, onChange: change } : { defaultValue: '' })}><option value="">Select {label.toLowerCase()}</option>{records.map(item => <option key={item.code} value={item.code}>{item.name || item.short} · {item.code}</option>)}</select></label>;
  return <div className="ob-modal-layer"><button className="ob-modal-scrim" aria-label="Close employee dialog" onClick={onClose} /><form ref={ref} className="ob-modal employee-entry" role="dialog" aria-modal="true" aria-labelledby="employee-entry-title" onSubmit={submit}><header><div><UserPlus size={20} /><div><h3 id="employee-entry-title">Add employee</h3><p>One person, with the same checks as CSV import. Frontend preview only.</p></div></div><button type="button" className="ob-icon-btn" aria-label="Close" onClick={onClose}><X size={18} /></button></header><div className="ob-modal__fields">{error && <p className="gw-error wide" role="alert">{error}</p>}
    <label><span>First name *</span><input name="first_name" required maxLength={100} /></label><label><span>Last name *</span><input name="last_name" required maxLength={100} /></label>
    <label><span>Date of birth *</span><EmployeeDateInput name="date_of_birth" onBirthChange={setBirthDate} /></label><label><span>Gender *</span><select name="gender" required defaultValue=""><option value="">Select gender</option>{GENDERS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    {select('legal_entity_code', 'Legal entity', setup.entities, entityCode, event => setEntityCode(event.target.value))}
    <div key={entityCode}>{select('location_code', 'Outlet', outlets)}</div>
    <div key={`departments-${entityCode}`}>{select('department_code', 'Department', departments)}</div>{select('designation_code', 'Designation', setup.designations)}
    <label><span>Employment type</span><select name="employment_type_code" defaultValue=""><option value="">Unspecified</option>{configuredTypes(setup).map(type => <option key={type.value} value={type.value}>{type.label}</option>)}</select></label>
    <label><span>Email</span><input name="email" type="email" /></label><label><span>Phone *</span><input name="phone" type="tel" required /></label>
    <label><span>Joining date *</span><EmployeeDateInput name="date_of_joining" birthDate={birthDate} /></label><label><span>Monthly gross</span><input name="monthly_gross" type="number" min="0" step="0.01" /></label>
    <label className="wide"><span>Employee number (optional)</span><input name="employee_number" /><small>Leave blank to use the configured numbering series.</small></label>
    {!outlets.length && <p className="wide">Create an active outlet for this company in step 2 before adding an employee.</p>}
    {!departments.length && <p className="wide">No active departments are available to this company. Ask the Master admin to enable one and select this company in Step 5.</p>}
    </div><footer><button type="button" className="ob-btn" onClick={onClose}>Cancel</button><button type="submit" className="ob-btn ob-btn--primary" disabled={!outlets.length || !departments.length || !setup.designations.length}>Add employee</button></footer></form></div>;
}
